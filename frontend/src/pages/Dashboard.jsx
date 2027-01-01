import { useConnection } from 'wagmi';
import { Link } from 'react-router-dom';
import NFTList from '../components/ui/NFTList';
import ConnectPrompt from '../components/ui/ConnectPrompt';
import ManagementNFTCard from '../components/ui/ManagementNFTCard';
import { useAccountCount, useHeldNfts, useListedNfts } from '../hooks/useMarket';
import SealFlat from '../seal/SealFlat';
import { shorten } from '../utils/format';

const Section = ({ title, subtitle, list, empty }) => (
  <section className="border-t border-line pt-8">
    <h2 className="text-xl md:text-2xl font-bold text-white">{title}</h2>
    <p className="mt-1 mb-8 text-lg">{subtitle}</p>
    <NFTList
      list={list}
      empty={<div className="pb-6">{empty}</div>}
      renderList={(nfts) => (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
          {nfts.map((nft) => <ManagementNFTCard key={nft.tokenId} item={nft} />)}
        </div>
      )}
    />
  </section>
);

const ConnectedDashboard = ({ address }) => {
  const listed = useListedNfts(address);
  const held = useHeldNfts(address);
  const count = useAccountCount(address);

  return (
    <div className="page pt-10 md:pt-16 pb-24">
      <div className="flex items-center justify-between gap-6">
        <h1 className="display text-white min-w-0">Dashboard</h1>
        <div role="img" aria-label="The pattern of your address" className="shrink-0 w-28 h-28 md:w-44 md:h-44 md:-mb-16">
          <SealFlat address={address} className="w-full h-full" />
        </div>
      </div>
      <p className="mt-5 flex flex-wrap gap-x-10 gap-y-1 text-lg">
        <span>Connected as <span className="font-mono text-white">{shorten(address)}</span></span>
        <span className="font-bold text-white">{count ?? '–'} {count === 1 ? 'piece' : 'pieces'}</span>
      </p>
      <p className="mt-1 mb-14 text-base text-mist">The rings are your address, one for each of its 20 bytes, drawn in your browser.</p>

      <div className="space-y-20">
        <Section
          title="For sale"
          subtitle="Your pieces that anyone can buy right now."
          list={listed}
          empty={(
            <>
              <p className="text-lg text-white">You have no pieces for sale.</p>
              <Link to="/mint" className="btn-main mt-5">Mint a piece</Link>
            </>
          )}
        />
        <Section
          title="In your wallet"
          subtitle="Your pieces that are not for sale."
          list={held}
          empty={(
            <>
              <p className="text-lg text-white">There are no pieces in your wallet.</p>
              <Link to="/explore" className="btn mt-5">Go to the gallery</Link>
            </>
          )}
        />
      </div>
    </div>
  );
};

const Dashboard = () => {
  const { address } = useConnection();
  if (!address) {
    return <ConnectPrompt>Your dashboard shows the pieces of your wallet, so it has to know which wallet is yours.</ConnectPrompt>;
  }
  // The key gives every account its own state, so nothing of the previous one stays on screen.
  return <ConnectedDashboard key={address} address={address} />;
};

export default Dashboard;
