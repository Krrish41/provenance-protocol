import { EyeOff, Database, Share2 } from 'lucide-react';

const PrivacyPolicy = () => {
  return (
    <div className="animate-rise py-8 max-w-4xl mx-auto px-4">
      <h1 className="text-2xl md:text-3xl font-bold text-white uppercase tracking-wide mb-3">Privacy Policy</h1>
      <p className="text-gray-400 mb-10 font-mono uppercase tracking-wider text-sm">Last Updated: 31st December 2026</p>

      <div className="space-y-6 md:space-y-8">
        <section className="bg-[#1e2024]/40 border border-[#45A29E]/20 rounded-xl p-5 md:p-8">
          <div className="flex items-center gap-4 mb-4 text-[#66FCF1]">
            <EyeOff className="w-5 h-5 md:w-6 md:h-6 shrink-0" />
            <h3 className="text-lg font-bold text-white">1. Data Collection</h3>
          </div>
          <p className="text-[#C5C6C7] leading-relaxed">
            Provenance Protocol does not ask for personal data and does not build user profiles. To stop spam, our server counts image uploads per IP address and deletes these counters after a day at the latest. We do not use cookies for tracking, and we do not require users to provide emails, names, or addresses to use the interface.
          </p>
        </section>

        <section className="bg-[#1e2024]/40 border border-[#45A29E]/20 rounded-xl p-5 md:p-8">
          <div className="flex items-center gap-4 mb-4 text-[#66FCF1]">
            <Database className="w-5 h-5 md:w-6 md:h-6 shrink-0" />
            <h3 className="text-lg font-bold text-white">2. Blockchain Transparency</h3>
          </div>
          <p className="text-[#C5C6C7] leading-relaxed">
            All transactions initiated through the protocol are recorded on the SCAI Mainnet. Public blockchain data, including wallet addresses, NFT metadata, and transaction history, are immutable and visible to anyone on the network. Images are stored publicly on IPFS exactly as you upload them, so remove any private information from a photo first.
          </p>
        </section>

        <section className="bg-[#1e2024]/40 border border-[#45A29E]/20 rounded-xl p-5 md:p-8">
          <div className="flex items-center gap-4 mb-4 text-[#66FCF1]">
            <Share2 className="w-5 h-5 md:w-6 md:h-6 shrink-0" />
            <h3 className="text-lg font-bold text-white">3. Third-Party Services</h3>
          </div>
          <p className="text-[#C5C6C7] leading-relaxed">
            This interface may interact with third-party providers such as Vercel for hosting, IPFS (via Pinata) for media storage and RPC nodes for blockchain connectivity. These services may have their own privacy policies regarding data handling.
          </p>
        </section>
      </div>
    </div>
  );
};

export default PrivacyPolicy;
