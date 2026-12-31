import { EXPLORER_URL } from '../../utils/chain';

/** Text about a transaction that was sent, with a link to it on the explorer. */
const TransactionText = ({ hash, children }) => (
  <span>
    {children}{' '}
    <a href={`${EXPLORER_URL}/tx/${hash}`} target="_blank" rel="noopener noreferrer" className="underline whitespace-nowrap">View</a>
  </span>
);

export default TransactionText;
