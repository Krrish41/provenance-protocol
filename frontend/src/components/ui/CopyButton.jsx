import toast from 'react-hot-toast';
import { Copy } from 'lucide-react';

/** Copies a long value such as an address or a transaction hash. `what` says in the message and to screen readers what it is. */
const CopyButton = ({ value, what, children }) => {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${what} copied`);
    } catch {
      toast.error('Your browser did not allow copying. Please select the text instead.');
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy ${what.toLowerCase()}`}
      className="inline-flex items-center justify-center gap-2 min-h-10 min-w-10 px-2 rounded-lg text-[#66FCF1] hover:bg-[#66FCF1]/10 transition-colors"
    >
      <Copy size={18} className="shrink-0" />
      {children}
    </button>
  );
};

export default CopyButton;
