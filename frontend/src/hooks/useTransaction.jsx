import toast from 'react-hot-toast';
import TransactionText from '../components/ui/TransactionText';
import { describeError } from '../utils/errors';
import { useSendCall } from './useMarket';

/** Returns a function that runs a marketplace call, shows its progress as one message and says if it worked. */
export function useTransaction() {
  const sendCall = useSendCall();

  return async (getCall, successText) => {
    const id = toast.loading('Trying the transaction out. Nothing is sent yet.');
    let hash;
    try {
      await sendCall({
        ...(await getCall()),
        onChecked: () => toast.loading('Confirm the transaction in your wallet...', { id }),
        onSent: (sent) => {
          hash = sent;
          toast.loading(<TransactionText hash={hash}>Transaction sent. Waiting for confirmation...</TransactionText>, { id });
        },
      });
      toast.success(successText, { id });
      return true;
    } catch (error) {
      const text = describeError(error);
      // Once something was sent, there is time to look it up on the explorer.
      if (hash) toast.error(<TransactionText hash={hash}>{text}</TransactionText>, { id, duration: 20_000 });
      else toast.error(text, { id });
      return false;
    }
  };
}
