import NFTMarketplaceArtifact from './NFTMarketplace.json';
import deployment from './deployment.json'; // written by the owner page in contracts/

export const MARKETPLACE_ADDRESS = import.meta.env.SITE_TEST_MARKET ?? deployment.address;
export const NFTMarketplaceABI = NFTMarketplaceArtifact.abi;

export const marketplace = { address: MARKETPLACE_ADDRESS, abi: NFTMarketplaceABI };
