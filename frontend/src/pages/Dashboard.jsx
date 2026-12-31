import { useState } from 'react';
import { useConnection } from 'wagmi';
import { Link } from 'react-router-dom';
import { LayoutGrid, ListFilter, Plus } from 'lucide-react';
import NFTModal from '../components/ui/NFTModal';
import NFTList from '../components/ui/NFTList';
import ConnectPrompt from '../components/ui/ConnectPrompt';
import ManagementNFTCard from '../components/ui/ManagementNFTCard';
import { useAccountCount, useHeldNfts, useListedNfts } from '../hooks/useMarket';

const Section = ({ icon, title, subtitle, list, isListed, empty, onSelect }) => (
  <section>
    <div className="flex items-center gap-4 mb-10">
      {icon}
      <div>
        <h2 className="text-2xl md:text-3xl font-bold text-white uppercase tracking-tight">{title}</h2>
        <p className="text-gray-400 text-base">{subtitle}</p>
      </div>
      <div className={`h-[1px] flex-grow bg-gradient-to-r ${isListed ? 'from-emerald-500/30' : 'from-[#45A29E]/30'} to-transparent ml-4 hidden md:block`} />
    </div>

    <NFTList
      list={list}
      empty={(
        <div className="py-20 px-4 border-2 border-dashed border-[#45A29E]/10 rounded-3xl text-center bg-black/20 flex flex-col items-center justify-center gap-4">
          {empty}
        </div>
      )}
      renderCard={(nft) => <ManagementNFTCard key={nft.tokenId} item={nft} onClick={onSelect} />}
    />
  </section>
);

const ConnectedDashboard = ({ address }) => {
  const listed = useListedNfts(address);
  const held = useHeldNfts(address);
  const count = useAccountCount(address);
  const [selectedId, setSelectedId] = useState(null);

  const selectedNft = [...listed.nfts, ...held.nfts].find(({ tokenId }) => tokenId === selectedId);
  const select = ({ tokenId }) => setSelectedId(tokenId);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      {/* Header */}
      <div className="animate-rise flex flex-col md:flex-row justify-between items-start md:items-center mb-16 gap-6">
        <div>
          <h1 className="text-4xl md:text-6xl font-bold text-white mb-2 flex flex-wrap items-center gap-x-4 uppercase tracking-tighter">
            PROVENANCE <span className="text-[#66FCF1]">DASHBOARD</span>
          </h1>
          <p className="text-[#45A29E] font-mono text-base tracking-wide">
            CONNECTED AS: {address.slice(0, 6)}...{address.slice(-4)}
          </p>
        </div>

        <div className="bg-[#1e2024] px-6 py-3 rounded-2xl border border-[#45A29E]/30 backdrop-blur-sm">
          <p className="text-gray-400 text-sm uppercase font-bold tracking-wider mb-1">Total Assets</p>
          <p className="text-2xl font-bold text-[#66FCF1] font-mono">
            {count ?? '–'} <span className="text-base text-[#45A29E]">{count === 1 ? 'Item' : 'Items'}</span>
          </p>
        </div>
      </div>

      <div className="space-y-24">
        <Section
          isListed
          title="Active Listings"
          subtitle="Your NFTs that are for sale right now."
          icon={(
            <div className="w-12 h-12 shrink-0 bg-emerald-500/10 rounded-xl flex items-center justify-center border border-emerald-500/20">
              <ListFilter className="text-emerald-400" size={24} />
            </div>
          )}
          list={listed}
          onSelect={select}
          empty={(
            <>
              <p className="text-[#C5C6C7] font-medium">You don't have any items listed for sale.</p>
              <Link
                to="/mint"
                className="bg-[#66FCF1] text-[#0B0C10] px-8 py-3 rounded-lg hover:bg-[#45A29E] transition-all text-sm uppercase font-bold tracking-wider flex items-center gap-2 shadow-[0_0_20px_rgba(102,252,241,0.2)]"
              >
                <Plus size={18} /> Mint New Asset
              </Link>
            </>
          )}
        />

        <Section
          title="Personal Holdings"
          subtitle="NFTs in your wallet that are not for sale."
          icon={(
            <div className="w-12 h-12 shrink-0 bg-[#66FCF1]/10 rounded-xl flex items-center justify-center border border-[#66FCF1]/20">
              <LayoutGrid className="text-[#66FCF1]" size={24} />
            </div>
          )}
          list={held}
          onSelect={select}
          empty={(
            <>
              <p className="text-[#C5C6C7] font-medium">Your collection is currently empty.</p>
              <Link
                to="/explore"
                className="inline-block text-[#66FCF1] border border-[#66FCF1] px-8 py-3 rounded-lg hover:bg-[#66FCF1]/10 transition-all text-sm uppercase font-bold tracking-wider"
              >
                Explore Marketplace
              </Link>
            </>
          )}
        />
      </div>

      {selectedNft && <NFTModal nft={selectedNft} onClose={() => setSelectedId(null)} />}
    </div>
  );
};

const Dashboard = () => {
  const { address } = useConnection();
  if (!address) {
    return <ConnectPrompt>Your dashboard shows the NFTs of your wallet, so it has to know which wallet is yours.</ConnectPrompt>;
  }
  // The key gives every account its own state, so nothing of the previous one stays on screen.
  return <ConnectedDashboard key={address} address={address} />;
};

export default Dashboard;
