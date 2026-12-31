import { readFileSync } from "node:fs";
import { expect } from "chai";
import hre from "hardhat";
import { loadFixture, setBalance } from "@nomicfoundation/hardhat-network-helpers";

const { ethers } = hre;
const FEE = ethers.parseEther("0.025");
const PRICE = ethers.parseEther("1");
const URI = "ipfs://bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi";
const ZERO = ethers.ZeroAddress;
const Mode = { Accept: 0, Reject: 1, BurnGas: 2, CallBack: 3 };

async function deploy() {
  const [owner, seller, buyer, other] = await ethers.getSigners();
  const market = await ethers.deployContract("NFTMarketplace");
  const address = await market.getAddress();
  const call = (name, ...args) => market.interface.encodeFunctionData(name, args);
  const newWallet = () => ethers.deployContract("TestWallet", [address], { value: ethers.parseEther("10") });
  return { market, address, call, newWallet, owner, seller, buyer, other };
}

// Token 1, minted and listed by `seller` for PRICE.
async function deployWithListing() {
  const context = await deploy();
  await context.market.connect(context.seller).createToken(URI, PRICE, { value: FEE });
  return context;
}

// Token 1, sold to `buyer`.
async function deployWithSale() {
  const context = await deployWithListing();
  await context.market.connect(context.buyer).createMarketSale(1, { value: PRICE });
  return context;
}

// Token 1, listed for PRICE by a contract wallet that behaves as `mode` when it is paid.
async function deployWithWalletListing(mode, getCallbacks = () => []) {
  const context = await deploy();
  const wallet = await context.newWallet();
  await wallet.mintMany(1, URI, PRICE);
  await wallet.setMode(mode, getCallbacks(context, await wallet.getAddress()));
  return { ...context, wallet };
}

const ids = (items) => items.map((item) => Number(item.tokenId));
const range = (from, to) => Array.from({ length: Math.max(0, from - to + 1) }, (_, i) => from - i);
const balanceOf = (address) => ethers.provider.getBalance(address);

// Walks through a list page by page, like the website.
async function allIds(fetchPage, size = 100) {
  const all = [];
  for (;;) {
    const page = ids(await fetchPage(all.at(-1) ?? 0, size));
    all.push(...page);
    if (page.length < size) return all;
  }
}

describe("NFTMarketplace", function () {
  describe("Minting and listing", function () {
    it("mints a token, stores its URI and holds it until it is sold", async function () {
      const { market, address, seller } = await loadFixture(deploy);
      const mint = market.connect(seller).createToken(URI, PRICE, { value: FEE });
      await expect(mint).to.emit(market, "ItemListed").withArgs(1, seller.address, PRICE);
      await expect(mint).to.emit(market, "Transfer").withArgs(ZERO, seller.address, 1);

      const [item] = await market.fetchMarketItems(0, 10);
      expect(item.toArray()).to.deep.equal([1n, seller.address, address, PRICE, URI]);
      expect(await market.ownerOf(1)).to.equal(address);
      expect(await market.tokenURI(1)).to.equal(URI);
      expect(await market.totalSupply()).to.equal(1n);
      expect(await market.listedCount(seller.address)).to.equal(1n);
    });

    it("rejects a listing fee that is too low or too high, for new and for bought tokens", async function () {
      const { market, seller, buyer } = await loadFixture(deployWithSale);
      for (const value of [0n, FEE - 1n, FEE + 1n]) {
        await expect(market.connect(seller).createToken(URI, PRICE, { value }))
          .to.be.revertedWithCustomError(market, "PriceMustBeEqualToListingPrice");
        await expect(market.connect(buyer).resellToken(1, PRICE, { value }))
          .to.be.revertedWithCustomError(market, "PriceMustBeEqualToListingPrice");
      }
    });

    it("rejects a price of zero for new and for bought tokens", async function () {
      const { market, seller, buyer } = await loadFixture(deployWithSale);
      await expect(market.connect(seller).createToken(URI, 0, { value: FEE }))
        .to.be.revertedWithCustomError(market, "PriceMustBeGreaterThanZero");
      await expect(market.connect(buyer).resellToken(1, 0, { value: FEE }))
        .to.be.revertedWithCustomError(market, "PriceMustBeGreaterThanZero");
    });

    it("accepts the smallest and the largest possible price", async function () {
      const { market, seller, buyer } = await loadFixture(deploy);
      await market.connect(seller).createToken(URI, 1, { value: FEE });
      await market.connect(seller).createToken(URI, ethers.MaxUint256, { value: FEE });
      await market.connect(buyer).createMarketSale(1, { value: 1 });
      await expect(market.connect(buyer).createMarketSale(2, { value: 1 }))
        .to.be.revertedWithCustomError(market, "PleaseSubmitAskingPrice");
      await market.connect(seller).cancelListing(2);
    });

    it("rejects a URI that is empty or so long that it would block the lists", async function () {
      const { market, seller } = await loadFixture(deploy);
      const max = Number(await market.MAX_URI_LENGTH());
      for (const uri of ["", "x".repeat(max + 1)]) {
        await expect(market.connect(seller).createToken(uri, PRICE, { value: FEE }))
          .to.be.revertedWithCustomError(market, "InvalidTokenURI");
      }
      await market.connect(seller).createToken("x".repeat(max), PRICE, { value: FEE });
      expect((await market.fetchMarketItems(0, 1))[0].uri).to.have.length(max);
    });
  });

  describe("Buying", function () {
    it("moves the token to the buyer and the full price to the seller", async function () {
      const { market, address, seller, buyer } = await loadFixture(deployWithListing);
      const sale = market.connect(buyer).createMarketSale(1, { value: PRICE });
      await expect(sale).to.changeEtherBalances([buyer, seller, address], [-PRICE, PRICE, 0n]);
      await expect(sale).to.emit(market, "ItemSold").withArgs(1, seller.address, buyer.address, PRICE);

      expect(await market.ownerOf(1)).to.equal(buyer.address);
      expect(await market.fetchMarketItems(0, 10)).to.have.length(0);
      expect(await market.fetchItemsListedBy(seller.address, 0, 10)).to.have.length(0);
      const [item] = await market.fetchItemsHeldBy(buyer.address, 0, 10);
      expect(item.toArray()).to.deep.equal([1n, ZERO, buyer.address, 0n, URI]);
    });

    it("rejects a payment that is too low or too high", async function () {
      const { market, buyer } = await loadFixture(deployWithListing);
      for (const value of [0n, PRICE - 1n, PRICE + 1n]) {
        await expect(market.connect(buyer).createMarketSale(1, { value }))
          .to.be.revertedWithCustomError(market, "PleaseSubmitAskingPrice");
      }
    });

    it("rejects tokens that are sold, cancelled or do not exist", async function () {
      const { market, seller, buyer, other } = await loadFixture(deployWithSale);
      await market.connect(seller).createToken(URI, PRICE, { value: FEE });
      await market.connect(seller).cancelListing(2);
      for (const [id, value] of [[1, PRICE], [1, 0n], [2, PRICE], [99, 0n], [0, 0n], [ethers.MaxUint256, 0n]]) {
        await expect(market.connect(other).createMarketSale(id, { value }))
          .to.be.revertedWithCustomError(market, "ItemNotListed");
      }
      expect(await market.ownerOf(1)).to.equal(buyer.address);
    });

    it("does not let sellers buy their own token", async function () {
      const { market, seller } = await loadFixture(deployWithListing);
      await expect(market.connect(seller).createMarketSale(1, { value: PRICE }))
        .to.be.revertedWithCustomError(market, "CannotBuyOwnItem");
    });

    it("never charges a buyer a price that was changed in the meantime", async function () {
      const { market, seller, buyer } = await loadFixture(deployWithListing);
      await market.connect(seller).cancelListing(1);
      await market.connect(seller).resellToken(1, PRICE * 50n, { value: FEE });
      await expect(market.connect(buyer).createMarketSale(1, { value: PRICE }))
        .to.be.revertedWithCustomError(market, "PleaseSubmitAskingPrice");
    });
  });

  describe("Payouts to contract wallets", function () {
    it("pays a wallet that accepts the money", async function () {
      const { market, buyer, wallet } = await deployWithWalletListing(Mode.Accept);
      await market.connect(buyer).createMarketSale(1, { value: PRICE });
      expect(await wallet.received()).to.equal(PRICE);
      expect(await market.totalHeldPayouts()).to.equal(0n);
    });

    for (const mode of ["Reject", "BurnGas"]) {
      it(`completes the sale and keeps the money for a seller that answers with ${mode}`, async function () {
        const { market, address, call, owner, buyer, other, wallet } = await deployWithWalletListing(Mode[mode]);
        const seller = await wallet.getAddress();
        const sale = await market.connect(buyer).createMarketSale(1, { value: PRICE });
        await expect(sale).to.emit(market, "PayoutHeld").withArgs(seller, PRICE);
        expect((await sale.wait()).gasUsed).to.be.lessThan(500_000n);
        expect(await market.ownerOf(1)).to.equal(buyer.address);
        expect(await market.heldPayouts(seller)).to.equal(PRICE);

        // The owner gets the fee and nothing of the seller's money.
        await expect(market.connect(owner).withdrawFees()).to.changeEtherBalance(owner, FEE);
        await expect(market.connect(owner).withdrawFees()).to.be.revertedWithCustomError(market, "NothingToWithdraw");
        expect(await balanceOf(address)).to.equal(PRICE);

        await expect(wallet.run(call("withdrawHeldPayout", seller), 0)).to.be.reverted;
        await expect(wallet.run(call("withdrawHeldPayout", ZERO), 0)).to.be.revertedWithCustomError(market, "InvalidRecipient");
        await expect(wallet.run(call("withdrawHeldPayout", other.address), 0)).to.changeEtherBalance(other, PRICE);
        await expect(wallet.run(call("withdrawHeldPayout", other.address), 0))
          .to.be.revertedWithCustomError(market, "NothingToWithdraw");
        expect(await balanceOf(address)).to.equal(0n);
      });
    }

    it("adds up several held payouts", async function () {
      const { market, call, buyer, other, wallet } = await deployWithWalletListing(Mode.Reject);
      await wallet.mintMany(2, URI, PRICE);
      for (const id of [1, 2, 3]) await market.connect(buyer).createMarketSale(id, { value: PRICE });
      expect(await market.totalHeldPayouts()).to.equal(PRICE * 3n);
      await expect(wallet.run(call("withdrawHeldPayout", other.address), 0)).to.changeEtherBalance(other, PRICE * 3n);
      expect(await market.totalHeldPayouts()).to.equal(0n);
    });

    it("does not let anyone take a payout that belongs to somebody else", async function () {
      const { market, buyer, owner, other } = await deployWithWalletListing(Mode.Reject);
      await market.connect(buyer).createMarketSale(1, { value: PRICE });
      for (const signer of [owner, buyer, other]) {
        await expect(market.connect(signer).withdrawHeldPayout(signer.address))
          .to.be.revertedWithCustomError(market, "NothingToWithdraw");
      }
    });

    it("blocks every trade and withdrawal that a seller tries while being paid", async function () {
      const attempts = [
        ["cancelListing", 1], ["cancelListing", 2], ["createMarketSale", 2], ["createToken", URI, PRICE],
        ["resellToken", 1, PRICE], ["withdrawHeldPayout", ethers.ZeroAddress], ["withdrawFees"],
      ];
      for (const attempt of attempts) {
        const { market, address, buyer, wallet } = await deployWithWalletListing(Mode.CallBack, ({ call }) => [call(...attempt)]);
        await wallet.mintMany(1, URI, PRICE);
        await market.connect(buyer).createMarketSale(1, { value: PRICE });
        expect(await wallet.received(), attempt[0]).to.equal(PRICE);
        expect(await wallet.callbacksBlocked(), attempt[0]).to.equal(1n);
        expect(await market.ownerOf(1)).to.equal(buyer.address);
        expect(await market.ownerOf(2)).to.equal(address);
      }
    });

    it("does not pay twice when a wallet calls back during its withdrawal", async function () {
      const { market, address, call, buyer, wallet } = await deployWithWalletListing(Mode.Reject);
      const self = await wallet.getAddress();
      await market.connect(buyer).createMarketSale(1, { value: PRICE });
      await setBalance(address, PRICE * 5n + FEE);
      await wallet.setMode(Mode.CallBack, [call("withdrawHeldPayout", self)]);
      await wallet.run(call("withdrawHeldPayout", self), 0);
      expect(await wallet.received()).to.equal(PRICE);
      expect(await wallet.callbacksBlocked()).to.equal(1n);
    });

    it("cannot be tricked into holding a payout by a buyer who sends too little gas", async function () {
      const { market, buyer, wallet } = await deployWithWalletListing(Mode.Accept);
      for (let gasLimit = 60_000; gasLimit <= 300_000; gasLimit += 4_000) {
        const snapshot = await ethers.provider.send("evm_snapshot");
        await market.connect(buyer).createMarketSale(1, { value: PRICE, gasLimit }).then((tx) => tx.wait()).catch(() => {});
        expect(await market.heldPayouts(await wallet.getAddress()), `gas ${gasLimit}`).to.equal(0n);
        await ethers.provider.send("evm_revert", [snapshot]);
      }
    });
  });

  describe("Cancelling and reselling", function () {
    it("returns a cancelled token to its seller", async function () {
      const { market, seller } = await loadFixture(deployWithListing);
      await expect(market.connect(seller).cancelListing(1))
        .to.emit(market, "ListingCanceled").withArgs(1, seller.address);
      expect(await market.ownerOf(1)).to.equal(seller.address);
      expect(await market.fetchMarketItems(0, 10)).to.have.length(0);
      expect(ids(await market.fetchItemsHeldBy(seller.address, 0, 10))).to.deep.equal([1]);
      expect(await market.listedCount(seller.address)).to.equal(0n);
    });

    it("lets only the seller cancel, and only once", async function () {
      const { market, owner, seller, other } = await loadFixture(deployWithListing);
      for (const signer of [owner, other]) {
        await expect(market.connect(signer).cancelListing(1)).to.be.revertedWithCustomError(market, "NotItemOwner");
      }
      await market.connect(seller).cancelListing(1);
      await expect(market.connect(seller).cancelListing(1)).to.be.revertedWithCustomError(market, "NotItemOwner");
      await expect(market.connect(seller).cancelListing(77)).to.be.revertedWithCustomError(market, "NotItemOwner");
    });

    it("lists a bought token again and pays its new seller", async function () {
      const { market, buyer, other } = await loadFixture(deployWithSale);
      const newPrice = PRICE * 3n;
      await expect(market.connect(buyer).resellToken(1, newPrice, { value: FEE }))
        .to.emit(market, "ItemListed").withArgs(1, buyer.address, newPrice);
      await expect(market.connect(other).createMarketSale(1, { value: newPrice })).to.changeEtherBalance(buyer, newPrice);
    });

    it("lets only the holder resell, and never twice", async function () {
      const { market, seller, buyer, other } = await loadFixture(deployWithSale);
      const list = (signer, id = 1) => market.connect(signer).resellToken(id, PRICE, { value: FEE });
      for (const signer of [seller, other]) await expect(list(signer)).to.be.revertedWithCustomError(market, "NotItemOwner");
      await expect(list(buyer, 99)).to.be.revertedWithCustomError(market, "NotItemOwner");
      await list(buyer);
      await expect(list(buyer)).to.be.revertedWithCustomError(market, "NotItemOwner");
    });
  });

  describe("Transfers outside the marketplace", function () {
    it("shows the token to the new holder, who can sell it", async function () {
      const { market, buyer, other } = await loadFixture(deployWithSale);
      await market.connect(buyer).transferFrom(buyer.address, other.address, 1);
      expect(await market.fetchItemsHeldBy(buyer.address, 0, 10)).to.have.length(0);
      expect(ids(await market.fetchItemsHeldBy(other.address, 0, 10))).to.deep.equal([1]);

      await market.connect(other).resellToken(1, PRICE, { value: FEE });
      await expect(market.connect(buyer).createMarketSale(1, { value: PRICE })).to.changeEtherBalance(other, PRICE);
    });

    it("keeps the list correct when a holder sends a token to themselves", async function () {
      const { market, buyer } = await loadFixture(deployWithSale);
      await market.connect(buyer).transferFrom(buyer.address, buyer.address, 1);
      expect(ids(await market.fetchItemsHeldBy(buyer.address, 0, 10))).to.deep.equal([1]);
    });

    it("refuses tokens sent straight to the marketplace, where they would be stuck", async function () {
      const { market, address, buyer } = await loadFixture(deployWithSale);
      const as = market.connect(buyer);
      for (const send of [
        () => as.transferFrom(buyer.address, address, 1),
        () => as["safeTransferFrom(address,address,uint256)"](buyer.address, address, 1),
        () => as["safeTransferFrom(address,address,uint256,bytes)"](buyer.address, address, 1, "0x"),
      ]) await expect(send()).to.be.revertedWithCustomError(market, "UseResellTokenToList");
    });

    it("lets nobody move a listed token, not even with an approval from before", async function () {
      const { market, address, seller, buyer, other } = await loadFixture(deployWithSale);
      await market.connect(buyer).approve(other.address, 1);
      await market.connect(buyer).setApprovalForAll(other.address, true);
      await market.connect(buyer).resellToken(1, PRICE, { value: FEE });
      for (const signer of [buyer, other, seller]) {
        await expect(market.connect(signer).transferFrom(address, signer.address, 1)).to.be.reverted;
        await expect(market.connect(signer).approve(signer.address, 1)).to.be.reverted;
      }
    });
  });

  describe("Listing fees", function () {
    it("lets the owner withdraw every fee at any time, also from cancelled listings", async function () {
      const { market, address, owner, seller, buyer } = await loadFixture(deployWithSale);
      await market.connect(seller).createToken(URI, PRICE, { value: FEE });
      await market.connect(seller).cancelListing(2);
      await market.connect(buyer).resellToken(1, PRICE, { value: FEE });
      expect(await market.collectedFees()).to.equal(FEE * 3n);

      const withdrawal = market.connect(owner).withdrawFees();
      await expect(withdrawal).to.changeEtherBalances([address, owner], [-FEE * 3n, FEE * 3n]);
      await expect(withdrawal).to.emit(market, "FeesWithdrawn").withArgs(owner.address, FEE * 3n);

      // With an empty contract, open listings can still be sold.
      await expect(market.connect(seller).createMarketSale(1, { value: PRICE })).to.changeEtherBalance(buyer, PRICE);
    });

    it("sells and cancels old listings after any change of the fee", async function () {
      const { market, owner, seller, buyer } = await loadFixture(deployWithListing);
      await market.connect(seller).createToken(URI, PRICE, { value: FEE });
      await market.connect(owner).withdrawFees();
      for (const fee of [ethers.parseEther("5"), 0n, ethers.MaxUint256]) {
        const snapshot = await ethers.provider.send("evm_snapshot");
        await market.connect(owner).updateListingPrice(fee);
        await expect(market.connect(buyer).createMarketSale(1, { value: PRICE })).to.changeEtherBalance(seller, PRICE);
        await market.connect(seller).cancelListing(2);
        await ethers.provider.send("evm_revert", [snapshot]);
      }
    });

    it("works with a fee of zero and refuses money that nobody asked for", async function () {
      const { market, owner, seller, buyer } = await loadFixture(deploy);
      await expect(market.connect(owner).updateListingPrice(0)).to.emit(market, "ListingPriceUpdated").withArgs(0);
      await market.connect(seller).createToken(URI, PRICE);
      await expect(market.connect(seller).createToken(URI, PRICE, { value: 1 }))
        .to.be.revertedWithCustomError(market, "PriceMustBeEqualToListingPrice");
      await expect(market.connect(buyer).createMarketSale(1, { value: PRICE })).to.changeEtherBalance(seller, PRICE);
      await market.connect(buyer).resellToken(1, PRICE);
      await expect(market.connect(owner).withdrawFees()).to.be.revertedWithCustomError(market, "NothingToWithdraw");
    });

    it("refuses plain payments, and gives money that was forced in to the owner", async function () {
      const { market, address, owner, seller } = await loadFixture(deployWithListing);
      await expect(seller.sendTransaction({ to: address, value: 1 })).to.be.reverted;
      await setBalance(address, FEE + 7n);
      await expect(market.connect(owner).withdrawFees()).to.changeEtherBalance(owner, FEE + 7n);
    });

    it("lets only the owner change the fee or withdraw", async function () {
      const { market, seller } = await loadFixture(deployWithListing);
      for (const attempt of [() => market.connect(seller).updateListingPrice(1), () => market.connect(seller).withdrawFees()]) {
        await expect(attempt()).to.be.revertedWith("Ownable: caller is not the owner");
      }
    });
  });

  describe("Ownership", function () {
    it("moves only after the new owner has accepted", async function () {
      const { market, owner, seller, other } = await loadFixture(deployWithListing);
      await market.connect(owner).transferOwnership(other.address);
      expect(await market.owner()).to.equal(owner.address);
      await market.connect(owner).withdrawFees();
      await expect(market.connect(seller).acceptOwnership()).to.be.reverted;

      await market.connect(other).acceptOwnership();
      expect(await market.owner()).to.equal(other.address);
      await expect(market.connect(owner).updateListingPrice(1)).to.be.revertedWith("Ownable: caller is not the owner");
      await market.connect(other).updateListingPrice(1);
    });

    it("can take back a transfer to a wrong address", async function () {
      const { market, owner, other } = await loadFixture(deploy);
      await market.connect(owner).transferOwnership(other.address);
      await market.connect(owner).transferOwnership(ZERO);
      await expect(market.connect(other).acceptOwnership()).to.be.reverted;
      expect(await market.owner()).to.equal(owner.address);
    });

    it("cannot be given up by accident, and only the owner can hand it over", async function () {
      const { market, owner, other } = await loadFixture(deploy);
      await expect(market.connect(owner).renounceOwnership()).to.be.revertedWithCustomError(market, "OwnershipCannotBeRenounced");
      await expect(market.connect(other).transferOwnership(other.address)).to.be.revertedWith("Ownable: caller is not the owner");
      expect(await market.owner()).to.equal(owner.address);
    });
  });

  describe("Lists with many tokens", function () {
    const COUNT = 1100; // more than four blocks of 256

    async function deployCrowded() {
      const context = await deploy();
      const wallet = await context.newWallet();
      await setBalance(await wallet.getAddress(), ethers.parseEther("1000"));
      for (let left = COUNT; left > 0; left -= 50) await wallet.mintMany(Math.min(left, 50), URI, PRICE);
      return { ...context, wallet };
    }

    it("returns every token exactly once, newest first, for every page size", async function () {
      const { market, wallet } = await loadFixture(deployCrowded);
      for (const size of [100, 24, 7]) {
        expect(await allIds((before) => market.fetchMarketItems(before, size), size)).to.deep.equal(range(COUNT, 1));
      }
      expect(await allIds(async (before, size) => market.fetchItemsListedBy(await wallet.getAddress(), before, size)))
        .to.deep.equal(range(COUNT, 1));
    });

    it("is exact around the borders of the storage blocks", async function () {
      const { market } = await loadFixture(deployCrowded);
      for (const before of [1, 2, 255, 256, 257, 258, 511, 512, 513, COUNT, COUNT + 1, COUNT + 2]) {
        const newest = Math.min(before - 1, COUNT);
        expect(ids(await market.fetchMarketItems(before, 3)), `before ${before}`).to.deep.equal(range(newest, Math.max(1, newest - 2)));
      }
      expect(ids(await market.fetchMarketItems(ethers.MaxUint256, 1))).to.deep.equal([COUNT]);
      expect(await market.fetchMarketItems(0, 0)).to.have.length(0);
      expect(await market.fetchMarketItems(0, ethers.MaxUint256)).to.have.length(100);
    });

    it("does not repeat or skip anything when tokens are sold between two pages", async function () {
      const { market, buyer } = await loadFixture(deployCrowded);
      const first = ids(await market.fetchMarketItems(0, 10));
      for (const id of [first[3], first.at(-1), first.at(-1) - 1]) await market.connect(buyer).createMarketSale(id, { value: PRICE });
      const second = ids(await market.fetchMarketItems(first.at(-1), 10));
      expect(second).to.deep.equal(range(first.at(-1) - 2, first.at(-1) - 11));
    });

    it("finds a few old tokens among many, cheaply", async function () {
      const { market, call, address, buyer } = await loadFixture(deployCrowded);
      await market.connect(buyer).createMarketSale(5, { value: PRICE });
      await market.connect(buyer).createMarketSale(900, { value: PRICE });
      expect(ids(await market.fetchItemsHeldBy(buyer.address, 0, 24))).to.deep.equal([900, 5]);
      const gas = await ethers.provider.estimateGas({ to: address, data: call("fetchItemsHeldBy", buyer.address, 0, 24) });
      expect(gas).to.be.lessThan(120_000n);
    });

    it("costs the same to trade no matter how many tokens exist", async function () {
      const gasOf = async ({ market, seller, buyer }) => {
        const mint = await (await market.connect(seller).createToken(URI, PRICE, { value: FEE })).wait();
        const id = await market.totalSupply();
        const buy = await (await market.connect(buyer).createMarketSale(id, { value: PRICE })).wait();
        return [mint.gasUsed, buy.gasUsed];
      };
      const [emptyMint, emptyBuy] = await gasOf(await loadFixture(deploy));
      const [fullMint, fullBuy] = await gasOf(await loadFixture(deployCrowded));
      expect(fullMint).to.be.lessThan(emptyMint + 30_000n);
      expect(fullBuy).to.be.lessThan(emptyBuy + 30_000n);
    });
  });

  // Compares the contract with a simple model after thousands of random valid and invalid actions.
  for (const firstSeed of [20261231, 7, 424242]) {
    it(`keeps every list and every coin correct through random actions (seed ${firstSeed})`, async function () {
      const { market, address, owner } = await deploy();
      const users = (await ethers.getSigners()).slice(1, 6);
      const tokens = new Map(); // id -> { holder, price }, price 0 while not listed
      let fees = 0n;
      let fee = FEE;
      let seed = firstSeed;
      const random = (n) => {
        seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
        return (seed >>> 8) % n;
      };

      for (let step = 0; step < 450; step++) {
        const user = users[random(users.length)];
        const as = market.connect(user);
        const id = random(tokens.size + 2); // sometimes 0 or an id that does not exist
        const token = tokens.get(id);
        const price = BigInt(random(1000));
        const wrong = BigInt(random(8) === 0);
        const actions = [
          [() => as.createToken(URI, price, { value: fee + wrong }), price > 0n && !wrong, () => {
            tokens.set(tokens.size + 1, { holder: user, price });
            fees += fee;
          }],
          [() => as.createMarketSale(id, { value: (token?.price ?? 0n) + wrong }), token?.price > 0n && !wrong && token.holder !== user, () => {
            Object.assign(token, { holder: user, price: 0n });
          }],
          [() => as.cancelListing(id), token?.price > 0n && token.holder === user, () => { token.price = 0n; }],
          [() => as.resellToken(id, price, { value: fee + wrong }), token?.price === 0n && token.holder === user && price > 0n && !wrong, () => {
            token.price = price;
            fees += fee;
          }],
          [() => as.transferFrom(user.address, users[random(users.length)].address, id), token?.price === 0n && token.holder === user, async (tx) => {
            const to = market.interface.decodeFunctionData("transferFrom", tx.data).to;
            token.holder = users.find(({ address: a }) => a === to);
          }],
          [() => market.connect(owner).updateListingPrice(price), true, () => { fee = price; }],
          [() => market.connect(owner).withdrawFees(), fees > 0n, () => { fees = 0n; }],
        ];
        // Mostly trades; the owner acts now and then.
        const [act, isAllowed, apply] = actions[random(12) === 0 ? 5 + random(2) : random(5)];
        const tx = await act().catch(() => null);
        expect(!!tx, `step ${step}`).to.equal(!!isAllowed);
        if (tx) await apply(tx);
        expect(await balanceOf(address), `step ${step}`).to.equal(fees);
      }

      const expected = (test) => [...tokens].filter(([, token]) => test(token)).map(([id]) => id).reverse();
      expect(tokens.size).to.be.greaterThan(50);
      expect(await allIds((before) => market.fetchMarketItems(before, 5), 5)).to.deep.equal(expected((t) => t.price > 0n));
      for (const user of users) {
        const listed = expected((t) => t.price > 0n && t.holder === user);
        const held = expected((t) => t.price === 0n && t.holder === user);
        expect(await allIds((before) => market.fetchItemsListedBy(user.address, before, 5), 5)).to.deep.equal(listed);
        expect(await allIds((before) => market.fetchItemsHeldBy(user.address, before, 5), 5)).to.deep.equal(held);
        expect(await market.listedCount(user.address)).to.equal(BigInt(listed.length));
        expect(await market.balanceOf(user.address)).to.equal(BigInt(held.length));
      }
      for (const [id, { holder, price }] of tokens) {
        expect(await market.ownerOf(id)).to.equal(price ? address : holder.address);
        expect((await market.listings(id)).price).to.equal(price);
      }
    });
  }

  it("matches the ABI file that the frontend uses", async function () {
    const file = new URL("../../frontend/src/utils/NFTMarketplace.json", import.meta.url);
    const { abi } = await hre.artifacts.readArtifact("NFTMarketplace");
    expect(JSON.parse(readFileSync(file, "utf8")).abi, "run: npm run export-abi").to.deep.equal(abi);
  });
});
