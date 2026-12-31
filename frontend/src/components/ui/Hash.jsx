import { ExternalLink } from 'lucide-react';
import CopyButton from './CopyButton';
import { EXPLORER_URL } from '../../utils/chain';
import { shorten } from '../../utils/format';

/** A transaction hash in one line: whole where there is room for it, shortened on small screens or with `isShort`. */
const Hash = ({ hash, isShort }) => (
  <div>
    <code title={hash} className="block font-mono text-white text-lg whitespace-nowrap">
      {!isShort && <span className="hidden min-[1360px]:inline">{hash}</span>}
      <span className={isShort ? '' : 'min-[1360px]:hidden'}>{shorten(hash, 10, 8)}</span>
    </code>
    <div className="flex flex-wrap gap-x-4 -ml-2 text-base font-semibold">
      <CopyButton value={hash} what="Transaction hash">Copy</CopyButton>
      <a href={`${EXPLORER_URL}/tx/${hash}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 min-h-11 px-2 rounded-lg text-lime hover:bg-lime/15 transition-colors">
        <ExternalLink size={18} className="shrink-0" /> View on Explorer
      </a>
    </div>
  </div>
);

export default Hash;
