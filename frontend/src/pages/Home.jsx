import { useState } from 'react';
import { formatEther } from 'viem';
import Latest from '../components/home/Latest';
import Opening from '../components/home/Opening';
import { useListingFee } from '../hooks/useMarket';
import { formatPrice } from '../utils/format';
import { parsePrice } from '../utils/market';

const Price = () => {
  const [input, setInput] = useState('2.5');
  const listingFee = useListingFee();
  const price = parsePrice(input);
  const amount = price ? formatPrice(formatEther(price)) : null;
  const line = amount?.length > 9 ? 'wrap-anywhere' : 'whitespace-nowrap';

  return (
    <section className="page py-24 md:py-36">
      <div className="grid md:grid-cols-[1fr_auto] items-end gap-x-16 gap-y-8">
        <div className="max-w-2xl">
          <h2 className="text-2xl md:text-3xl font-bold text-white">What a sale brings</h2>
          <p className="mt-5 text-lg">
            There is no commission. Listing costs a fixed fee{listingFee !== undefined && <> of <strong className="text-white">{formatEther(listingFee)} SCAI</strong></>}, whatever the price. The network takes a little for each transaction: 0.0006 SCAI for the mint of piece 1.
          </p>
        </div>
        <div>
          <label htmlFor="try-price" className="block text-lg mb-2">Your price in SCAI</label>
          <input
            id="try-price"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            maxLength={20}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="field !text-3xl font-extrabold tabular-nums md:max-w-80 !py-2"
          />
        </div>
      </div>
      <p aria-live="polite" className="sum mt-14 md:mt-20 text-white break-words">
        {amount
          ? <>The buyer pays <span className={line}>{amount} SCAI.</span>{' '}<br />You get <span className={line}>{amount} SCAI.</span></>
          : 'A price is a number above 0.'}
      </p>
    </section>
  );
};

const Home = () => (
  <>
    <Opening />
    <Latest />
    <Price />
  </>
);

export default Home;
