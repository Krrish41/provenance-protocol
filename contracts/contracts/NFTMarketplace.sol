// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import "@openzeppelin/contracts/access/Ownable2Step.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/utils/Address.sol";
import "@openzeppelin/contracts/utils/math/Math.sol";
import "@openzeppelin/contracts/utils/structs/BitMaps.sol";

/**
 * An NFT collection with a fixed-price market.
 *
 * Money: the listing fee belongs to the owner from the moment of listing, and a sale never touches it.
 * The buyer's payment goes straight to the seller. If the seller's wallet cannot take it, the sale still
 * completes and the seller collects the payment with withdrawHeldPayout().
 */
contract NFTMarketplace is ERC721URIStorage, Ownable2Step, ReentrancyGuard {
    using BitMaps for BitMaps.BitMap;

    struct Listing {
        address payable seller; // zero while the token is not listed
        uint256 price;
    }

    // What the website shows. Decoded by field name through the ABI.
    struct MarketItem {
        uint256 tokenId;
        address seller; // zero while the token is not listed
        address holder; // this contract while the token is listed
        uint256 price; // zero while the token is not listed
        string uri;
    }

    // Without a limit, a few tokens with huge addresses could make every list too large to load.
    uint256 public constant MAX_URI_LENGTH = 4096;
    uint256 public constant MAX_PAGE_SIZE = 100;
    // Enough for contract wallets, but a seller cannot burn an unlimited amount of the buyer's gas.
    uint256 private constant PAYOUT_GAS = 100_000;

    uint256 public listingPrice = 0.025 ether;
    uint256 public totalSupply; // token ids run from 1 to totalSupply
    uint256 public totalHeldPayouts;

    mapping(uint256 => Listing) public listings;
    mapping(address => uint256) public listedCount;
    mapping(address => uint256) public heldPayouts;

    // One bit per token id. A list page reads one storage slot per 256 tokens, so it stays cheap forever.
    // The contract itself holds exactly the listed tokens.
    mapping(address => BitMaps.BitMap) private _heldBy;
    mapping(address => BitMaps.BitMap) private _listedBy;

    event ItemListed(uint256 indexed tokenId, address indexed seller, uint256 price);
    event ItemSold(uint256 indexed tokenId, address indexed seller, address indexed buyer, uint256 price);
    event ListingCanceled(uint256 indexed tokenId, address indexed seller);
    event ListingPriceUpdated(uint256 listingPrice);
    event FeesWithdrawn(address indexed owner, uint256 amount);
    event PayoutHeld(address indexed seller, uint256 amount);
    event HeldPayoutWithdrawn(address indexed seller, address indexed to, uint256 amount);

    error PriceMustBeGreaterThanZero();
    error PriceMustBeEqualToListingPrice();
    error InvalidTokenURI();
    error PleaseSubmitAskingPrice();
    error ItemNotListed();
    error NotItemOwner();
    error CannotBuyOwnItem();
    error UseResellTokenToList();
    error NothingToWithdraw();
    error InvalidRecipient();
    error OwnershipCannotBeRenounced();

    constructor() ERC721("SCAI NFT Marketplace", "SNFT") {}

    /* ---------- Trading ---------- */

    /* Mints a token to the caller and lists it. The payment must be the listing fee. */
    function createToken(string calldata uri, uint256 price) external payable nonReentrant returns (uint256 tokenId) {
        if (bytes(uri).length == 0 || bytes(uri).length > MAX_URI_LENGTH) revert InvalidTokenURI();

        tokenId = ++totalSupply;
        _mint(msg.sender, tokenId);
        _setTokenURI(tokenId, uri);
        _list(tokenId, price);
    }

    /* Lists a token that the caller holds, whether it was bought here or received from another wallet. */
    function resellToken(uint256 tokenId, uint256 price) external payable nonReentrant {
        if (_ownerOf(tokenId) != msg.sender) revert NotItemOwner();
        _list(tokenId, price);
    }

    function createMarketSale(uint256 tokenId) external payable nonReentrant {
        Listing memory listing = listings[tokenId];
        if (listing.seller == address(0)) revert ItemNotListed();
        if (listing.seller == msg.sender) revert CannotBuyOwnItem();
        if (msg.value != listing.price) revert PleaseSubmitAskingPrice();

        _unlist(tokenId, listing.seller, msg.sender);
        emit ItemSold(tokenId, listing.seller, msg.sender, msg.value);

        (bool paid, ) = listing.seller.call{value: msg.value, gas: PAYOUT_GAS}("");
        if (!paid) {
            heldPayouts[listing.seller] += msg.value;
            totalHeldPayouts += msg.value;
            emit PayoutHeld(listing.seller, msg.value);
        }
    }

    /* Returns the token to the seller. The listing fee is not refunded. */
    function cancelListing(uint256 tokenId) external nonReentrant {
        if (listings[tokenId].seller != msg.sender) revert NotItemOwner();
        _unlist(tokenId, msg.sender, msg.sender);
        emit ListingCanceled(tokenId, msg.sender);
    }

    /* For sellers whose wallet could not take a payment. They may have it sent to another address. */
    function withdrawHeldPayout(address payable to) external nonReentrant {
        if (to == address(0)) revert InvalidRecipient();
        uint256 amount = heldPayouts[msg.sender];
        if (amount == 0) revert NothingToWithdraw();

        heldPayouts[msg.sender] = 0;
        totalHeldPayouts -= amount;
        emit HeldPayoutWithdrawn(msg.sender, to, amount);
        Address.sendValue(to, amount);
    }

    /* ---------- Owner ---------- */

    /* Applies to new listings only. Zero is allowed. */
    function updateListingPrice(uint256 newListingPrice) external onlyOwner {
        listingPrice = newListingPrice;
        emit ListingPriceUpdated(newListingPrice);
    }

    /* Everything in the contract that is not owed to a seller. */
    function collectedFees() public view returns (uint256) {
        return address(this).balance - totalHeldPayouts;
    }

    function withdrawFees() external onlyOwner nonReentrant {
        uint256 amount = collectedFees();
        if (amount == 0) revert NothingToWithdraw();
        emit FeesWithdrawn(msg.sender, amount);
        Address.sendValue(payable(msg.sender), amount);
    }

    /* Without an owner, the fees could never be withdrawn again. Use transferOwnership and acceptOwnership. */
    function renounceOwnership() public pure override {
        revert OwnershipCannotBeRenounced();
    }

    /* ---------- Lists, newest token first ---------- */

    /*
     * Each function returns up to `limit` tokens with an id below `before`. Start with 0, then pass the last
     * id of the previous page. A sale between two pages neither repeats nor hides other tokens.
     */
    function fetchMarketItems(uint256 before, uint256 limit) external view returns (MarketItem[] memory) {
        return _page(_heldBy[address(this)], before, limit);
    }

    function fetchItemsListedBy(address seller, uint256 before, uint256 limit) external view returns (MarketItem[] memory) {
        return _page(_listedBy[seller], before, limit);
    }

    function fetchItemsHeldBy(address holder, uint256 before, uint256 limit) external view returns (MarketItem[] memory) {
        return _page(_heldBy[holder], before, limit);
    }

    function _page(BitMaps.BitMap storage set, uint256 before, uint256 limit) private view returns (MarketItem[] memory items) {
        uint256 last = before == 0 || before > totalSupply ? totalSupply : before - 1;
        uint256[] memory ids = new uint256[](Math.min(limit, MAX_PAGE_SIZE));
        uint256 found = 0;

        uint256 bucket = last >> 8;
        uint256 bits = set._data[bucket] & (type(uint256).max >> (255 - (last & 0xff)));
        while (found < ids.length) {
            if (bits == 0) {
                if (bucket == 0) break;
                bits = set._data[--bucket];
                continue;
            }
            uint256 highest = Math.log2(bits);
            bits ^= 1 << highest;
            ids[found++] = (bucket << 8) | highest;
        }

        items = new MarketItem[](found);
        for (uint256 i = 0; i < found; i++) {
            Listing storage listing = listings[ids[i]];
            items[i] = MarketItem(ids[i], listing.seller, _ownerOf(ids[i]), listing.price, tokenURI(ids[i]));
        }
    }

    /* ---------- Internals ---------- */

    /* A token sent here directly would have no seller and could never leave, so only listings may enter. */
    function transferFrom(address from, address to, uint256 tokenId) public override(ERC721, IERC721) {
        if (to == address(this)) revert UseResellTokenToList();
        super.transferFrom(from, to, tokenId);
    }

    /* The other safeTransferFrom ends here as well. */
    function safeTransferFrom(address from, address to, uint256 tokenId, bytes memory data) public override(ERC721, IERC721) {
        if (to == address(this)) revert UseResellTokenToList();
        super.safeTransferFrom(from, to, tokenId, data);
    }

    function _list(uint256 tokenId, uint256 price) private {
        if (price == 0) revert PriceMustBeGreaterThanZero();
        if (msg.value != listingPrice) revert PriceMustBeEqualToListingPrice();

        listings[tokenId] = Listing(payable(msg.sender), price);
        _listedBy[msg.sender].set(tokenId);
        listedCount[msg.sender]++;

        _transfer(msg.sender, address(this), tokenId);
        emit ItemListed(tokenId, msg.sender, price);
    }

    function _unlist(uint256 tokenId, address seller, address to) private {
        delete listings[tokenId];
        _listedBy[seller].unset(tokenId);
        listedCount[seller]--;

        _transfer(address(this), to, tokenId);
    }

    /* Keeps the list of every holder correct, also for transfers made outside the marketplace. */
    function _afterTokenTransfer(address from, address to, uint256 tokenId, uint256 batchSize) internal override {
        super._afterTokenTransfer(from, to, tokenId, batchSize);
        _heldBy[from].unset(tokenId);
        _heldBy[to].set(tokenId);
    }
}
