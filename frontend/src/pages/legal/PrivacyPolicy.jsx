import TextPage from '../../components/ui/TextPage';

const SECTIONS = [
  {
    title: '1. Data Collection',
    children: <p>Provenance Protocol does not ask for personal data and does not build user profiles. To stop spam, our server counts image uploads per IP address and deletes these counters after a day at the latest. We do not use cookies for tracking, and we do not require users to provide emails, names, or addresses to use the interface.</p>,
  },
  {
    title: '2. Blockchain Transparency',
    children: <p>All transactions initiated through the protocol are recorded on the SCAI Mainnet. Public blockchain data, including wallet addresses, NFT metadata, and transaction history, are immutable and visible to anyone on the network. Images are stored publicly on IPFS exactly as you upload them, so remove any private information from a photo first.</p>,
  },
  {
    title: '3. Third-Party Services',
    children: <p>This interface may interact with third-party providers such as Vercel for hosting, IPFS (via Pinata) for media storage, RPC nodes for blockchain connectivity and the explorer of SCAI for the history of an NFT. These services may have their own privacy policies regarding data handling.</p>,
  },
];

const PrivacyPolicy = () => <TextPage title="Privacy Policy" note="Last updated: 31st December 2026" sections={SECTIONS} />;

export default PrivacyPolicy;
