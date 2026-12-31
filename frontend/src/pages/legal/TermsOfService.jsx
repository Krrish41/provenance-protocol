import TextPage from '../../components/ui/TextPage';

const SECTIONS = [
  {
    title: '1. Non-Custodial Protocol',
    children: <p>Provenance Protocol provides a non-custodial interface for interacting with digital assets on the SCAI Mainnet. While an NFT is listed, the smart contract holds it, and only its seller can take it back. We never hold your NFTs, your funds or your private keys. All transactions are executed directly by the users through smart contracts.</p>,
  },
  {
    title: '2. User Responsibility',
    children: <p>Users are solely responsible for managing their private keys and maintaining the security of their digital wallets. Provenance Protocol cannot recover lost keys or reverse transactions initiated by the user.</p>,
  },
  {
    title: '3. Risks and "As Is" Warranty',
    children: <p>Interacting with smart contracts carries inherent risks, including but not limited to protocol bugs or network failures. The service is provided "as is" and "as available" without warranties of any kind.</p>,
  },
  {
    title: '4. Compliance and SCAI Mainnet',
    children: <p>By using this interface, you acknowledge that all transactions occur on the SCAI Mainnet, a decentralized blockchain network. You are responsible for ensuring your use of the protocol complies with all applicable laws and regulations in your jurisdiction.</p>,
  },
];

const TermsOfService = () => <TextPage title="Terms of Service" note="Last updated: 31st December 2026" sections={SECTIONS} />;

export default TermsOfService;
