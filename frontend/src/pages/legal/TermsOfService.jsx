import { Scale, ShieldAlert, Key, Zap } from 'lucide-react';

const TermsOfService = () => {
  return (
    <div className="animate-rise py-8 max-w-4xl mx-auto px-4">
      <h1 className="text-2xl md:text-3xl font-bold text-white uppercase tracking-wide mb-3">Terms of Service</h1>
      <p className="text-gray-400 mb-10 font-mono uppercase tracking-wider text-sm">Last Updated: 31st December 2026</p>

      <div className="space-y-6 md:space-y-8">
        <section className="bg-[#1e2024]/40 border border-[#45A29E]/20 rounded-xl p-5 md:p-8">
          <div className="flex items-center gap-4 mb-4 text-[#66FCF1]">
            <Scale className="w-5 h-5 md:w-6 md:h-6 shrink-0" />
            <h3 className="text-lg font-bold text-white">1. Non-Custodial Protocol</h3>
          </div>
          <p className="text-[#C5C6C7] leading-relaxed">
            Provenance Protocol provides a non-custodial interface for interacting with digital assets on the SCAI Mainnet. While an NFT is listed, the smart contract holds it, and only its seller can take it back. We never hold your NFTs, your funds or your private keys. All transactions are executed directly by the users through smart contracts.
          </p>
        </section>

        <section className="bg-[#1e2024]/40 border border-[#45A29E]/20 rounded-xl p-5 md:p-8">
          <div className="flex items-center gap-4 mb-4 text-[#66FCF1]">
            <Key className="w-5 h-5 md:w-6 md:h-6 shrink-0" />
            <h3 className="text-lg font-bold text-white">2. User Responsibility</h3>
          </div>
          <p className="text-[#C5C6C7] leading-relaxed">
            Users are solely responsible for managing their private keys and maintaining the security of their digital wallets. Provenance Protocol cannot recover lost keys or reverse transactions initiated by the user.
          </p>
        </section>

        <section className="bg-[#1e2024]/40 border border-[#45A29E]/20 rounded-xl p-5 md:p-8">
          <div className="flex items-center gap-4 mb-4 text-[#66FCF1]">
            <ShieldAlert className="w-5 h-5 md:w-6 md:h-6 shrink-0" />
            <h3 className="text-lg font-bold text-white">3. Risks and "As Is" Warranty</h3>
          </div>
          <p className="text-[#C5C6C7] leading-relaxed">
            Interacting with smart contracts carries inherent risks, including but not limited to protocol bugs or network failures. The service is provided "as is" and "as available" without warranties of any kind.
          </p>
        </section>

        <section className="bg-[#1e2024]/40 border border-[#45A29E]/20 rounded-xl p-5 md:p-8">
          <div className="flex items-center gap-4 mb-4 text-[#66FCF1]">
            <Zap className="w-5 h-5 md:w-6 md:h-6 shrink-0" />
            <h3 className="text-lg font-bold text-white">4. Compliance and SCAI Mainnet</h3>
          </div>
          <p className="text-[#C5C6C7] leading-relaxed">
            By using this interface, you acknowledge that all transactions occur on the SCAI Mainnet, a decentralized blockchain network. You are responsible for ensuring your use of the protocol complies with all applicable laws and regulations in your jurisdiction.
          </p>
        </section>
      </div>
    </div>
  );
};

export default TermsOfService;
