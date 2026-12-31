import { useState } from 'react';
import { parseEther } from 'viem';
import toast from 'react-hot-toast';
import { useTransaction } from './useTransaction';

/** Buys one asset at a time. `buyingId` is the token that is being bought, or null. */
export function useBuy() {
  const runTransaction = useTransaction();
  const [buyingId, setBuyingId] = useState(null);

  const buy = async ({ tokenId, price }) => {
    if (buyingId !== null) return toast.error('Please finish the open purchase first.');
    setBuyingId(tokenId);
    await runTransaction(
      () => ({ functionName: 'createMarketSale', args: [BigInt(tokenId)], value: parseEther(price) }),
      'Purchase successful!',
    );
    setBuyingId(null);
  };
  return { buy, buyingId };
}
