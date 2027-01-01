import TextPage from '../components/ui/TextPage';
import { EXPLORER_URL } from '../utils/chain';
import { MARKETPLACE_ADDRESS } from '../utils/contract';

const SECTIONS = [
  {
    title: 'How it works',
    children: (
      <>
        <p>Each piece in the gallery is an NFT, a token on SCAI Mainnet. When you mint one, the image is stored on IPFS. Its name, its description and the address of the image are stored in the token itself.</p>
        <p>While a token is for sale, the contract holds it. When a buyer pays the asking price, the payment goes to the seller and the token to the buyer, in the same transaction. The protocol earns a fixed fee per listing and takes nothing from the sale.</p>
      </>
    ),
  },
  {
    title: 'From an image to a listing',
    children: (
      <ol className="list-decimal pl-6 space-y-3">
        <li>The image is uploaded to IPFS via Pinata.</li>
        <li>Name, description and the address of the image are packed into a small JSON document.</li>
        <li>The document is passed to the contract on SCAI Mainnet, which stores it in a new ERC-721 token.</li>
        <li>The token is listed at a fixed price in SCAI until somebody buys it or you take it back.</li>
      </ol>
    ),
  },
  {
    title: 'What the seal shows',
    children: (
      <>
        <p>The seal of a token is drawn from its data. Its 64 teeth are the 64 characters of the transaction that minted it: 0 is the shortest tooth, f the longest. The characters stand in the ring below their teeth, clockwise from the top. The image lies in the middle, and its strongest colour is the light of the seal.</p>
        <p>A seal that you make on the start page has the SHA-256 of your file as its edge, which also has 64 characters. It is worked out in your browser, and nothing is uploaded.</p>
        <p>The history of a token comes from the public explorer of SCAI. If the explorer does not answer, the seal has a smooth edge and the page says so. Buying and selling do not depend on it.</p>
      </>
    ),
  },
  {
    title: 'The network',
    children: (
      <>
        <p>SCAI Mainnet makes a new block about every two seconds. The network fee is small: minting the first NFT cost 0.0006 SCAI on 31st December 2026.</p>
        <p>
          The contract stands at{' '}
          <a href={`${EXPLORER_URL}/address/${MARKETPLACE_ADDRESS}`} target="_blank" rel="noopener noreferrer" className="font-mono underline underline-offset-4 break-all">{MARKETPLACE_ADDRESS}</a>.
        </p>
      </>
    ),
  },
  {
    title: 'Security and control',
    children: (
      <>
        <p>The contract builds on OpenZeppelin's audited contracts for the ERC-721 standard. The marketplace itself has not been audited by a third party.</p>
        <p>Every market function that moves tokens or money is guarded, so no wallet can call back into a sale that is still running. If a seller's wallet refuses a payment, the sale still goes through and the money waits in the contract for that seller.</p>
        <p>The contract cannot be upgraded, so its rules stay as they were deployed. Its owner can change the listing fee and withdraw collected fees, but cannot touch tokens, prices or the money of sellers.</p>
      </>
    ),
  },
];

const ProtocolDocs = () => <TextPage title="Architecture" sections={SECTIONS} />;

export default ProtocolDocs;
