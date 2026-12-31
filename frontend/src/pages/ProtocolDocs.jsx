import { Database, Shield, Activity, Workflow } from 'lucide-react';

const ProtocolDocs = () => {
  return (
    <div className="animate-rise py-12 px-4 md:px-0 max-w-4xl mx-auto">
      <h1 className="text-3xl md:text-4xl font-bold text-white mb-12 border-b border-[#45A29E]/30 pb-4 text-center tracking-tight">
        Protocol Architecture
      </h1>

      <div className="space-y-12 md:space-y-16">
        
        <section className="bg-[#1e2024]/50 border border-[#45A29E]/30 rounded-xl p-6 md:p-8 backdrop-blur-sm">
          <div className="flex items-center gap-3 md:gap-4 mb-6">
            <div className="p-2 md:p-3 bg-[#66FCF1]/10 rounded-lg text-[#66FCF1]">
              <Workflow className="w-6 h-6 md:w-8 md:h-8" />
            </div>
            <h3 className="text-xl md:text-2xl font-bold text-[#66FCF1]">1. How It Works</h3>
          </div>
          <p className="text-[#C5C6C7] leading-relaxed mb-4 text-sm md:text-base">
            The Provenance Protocol acts as a decentralized escrow and registry system. When a user mints a digital asset, its image is stored on the InterPlanetary File System (IPFS). Its name, its description and the address of the image are stored in the token itself.
          </p>
          <p className="text-[#C5C6C7] leading-relaxed text-sm md:text-base">
            Upon listing, the smart contract takes temporary custody of the ERC-721 token (escrow). When a buyer meets the asking price, the protocol executes an atomic swap: the payment goes to the seller and the asset goes directly to the buyer's wallet. The protocol earns a fixed fee per listing and takes nothing from the sale.
          </p>
        </section>

        <section className="bg-[#1e2024]/50 border border-[#45A29E]/30 rounded-xl p-6 md:p-8 backdrop-blur-sm">
          <div className="flex items-center gap-3 md:gap-4 mb-6">
            <div className="p-2 md:p-3 bg-[#66FCF1]/10 rounded-lg text-[#66FCF1]">
              <Activity className="w-6 h-6 md:w-8 md:h-8" />
            </div>
            <h3 className="text-xl md:text-2xl font-bold text-[#66FCF1]">2. Asset Lifecycle</h3>
          </div>
          <ol className="list-decimal list-inside text-[#C5C6C7] space-y-4 ml-2 text-sm md:text-base">
            <li><strong className="text-white">Creation:</strong> The image is uploaded to IPFS via Pinata.</li>
            <li><strong className="text-white">Metadata Generation:</strong> The name, the description and the image address are packed into a small JSON document.</li>
            <li><strong className="text-white">Tokenization:</strong> The document is passed to the SCAI Mainnet smart contract, which stores it in a unique ERC-721 token.</li>
            <li><strong className="text-white">Market Listing:</strong> The token is listed at a fixed SCAI price, awaiting decentralized execution.</li>
          </ol>
        </section>

        <section className="bg-[#1e2024]/50 border border-[#45A29E]/30 rounded-xl p-6 md:p-8 backdrop-blur-sm">
          <div className="flex items-center gap-3 md:gap-4 mb-6">
            <div className="p-2 md:p-3 bg-[#66FCF1]/10 rounded-lg text-[#66FCF1]">
              <Database className="w-6 h-6 md:w-8 md:h-8" />
            </div>
            <h3 className="text-xl md:text-2xl font-bold text-[#66FCF1]">3. Protocol Architecture</h3>
          </div>
          <p className="text-[#C5C6C7] leading-relaxed mb-4 text-sm md:text-base">
            The system relies on the <strong className="text-[#66FCF1]">SCAI Mainnet</strong> for consensus and state management. The core contract inherits from OpenZeppelin's extensively audited standard libraries to ensure ERC-721 compliance.
          </p>
          <p className="text-[#C5C6C7] leading-relaxed text-sm md:text-base">
            By deploying on SCAI, the protocol gets a new block about every two seconds and very low gas costs, solving the primary friction points found in legacy Ethereum-based marketplaces.
          </p>
        </section>

        <section className="bg-[#1e2024]/50 border border-[#45A29E]/30 rounded-xl p-6 md:p-8 backdrop-blur-sm">
          <div className="flex items-center gap-3 md:gap-4 mb-6">
            <div className="p-2 md:p-3 bg-[#66FCF1]/10 rounded-lg text-[#66FCF1]">
              <Shield className="w-6 h-6 md:w-8 md:h-8" />
            </div>
            <h3 className="text-xl md:text-2xl font-bold text-[#66FCF1]">4. Governance & Security</h3>
          </div>
          <p className="text-[#C5C6C7] leading-relaxed mb-4 text-sm md:text-base">
            Security is paramount. The primary <strong className="text-[#66FCF1]">NFTMarketplace.sol</strong> contract utilizes a <code className="bg-[#0B0C10] px-2 py-1 rounded text-[#45A29E] text-xs">ReentrancyGuard</code> on all value-transferring functions to prevent recursive fallback attacks. If a seller's wallet refuses a payment, the sale still goes through and the money waits in the contract for that seller.
          </p>
          <p className="text-[#C5C6C7] leading-relaxed">
            The contract cannot be upgraded, so its rules stay as they were deployed. The owner of the contract can change the listing fee and withdraw collected fees, but cannot touch assets, prices or the money of sellers. Future iterations will transition control to a DAO-governed decentralized autonomous structure utilizing the native SCAI token for voting weight.
          </p>
        </section>

      </div>
    </div>
  );
};

export default ProtocolDocs;
