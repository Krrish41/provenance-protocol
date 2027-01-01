import { useState, useRef, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useBalance, useConfig, useConnection, useSwitchChain } from 'wagmi';
import { formatEther } from 'viem';
import toast from 'react-hot-toast';
import { Menu, X, LogOut, AlertTriangle, ChevronDown } from 'lucide-react';
import CopyButton from '../ui/CopyButton';
import ProvenanceWalletModal from '../ui/ProvenanceWalletModal';
import { useWalletModal } from '../../context/useWalletModal';
import { ensureSCAINetwork, SCAI_CHAIN_ID } from '../../utils/chain';
import { shorten } from '../../utils/format';
import { disconnectAll } from '../../utils/wagmi';

const LINKS = [
  { name: 'Gallery', path: '/explore' },
  { name: 'Mint', path: '/mint' },
  { name: 'Dashboard', path: '/my-provenance' },
  { name: 'Architecture', path: '/protocol-docs' },
];

/** Address, balance and the way out, for the window on a computer and the menu on a phone. */
const Account = ({ address, balance, onDisconnect }) => (
  <div className="space-y-4">
    <div>
      <p className="text-sm text-mist">Your address</p>
      <div className="flex items-center justify-between">
        <p className="text-white font-mono text-lg">{shorten(address)}</p>
        <CopyButton value={address} what="Address" />
      </div>
    </div>
    <div>
      <p className="text-sm text-mist">Balance</p>
      <p className="text-white text-xl font-bold tabular-nums">{balance ? `${parseFloat(formatEther(balance.value)).toFixed(2)} SCAI` : 'Not known yet'}</p>
    </div>
    <button type="button" onClick={onDisconnect} className="btn w-full">
      <LogOut size={18} /> Disconnect
    </button>
  </div>
);

const Navbar = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const dropdownRef = useRef(null);
  const { isWalletModalOpen, openWalletModal, closeWalletModal } = useWalletModal();
  const { pathname } = useLocation();
  const { address, isConnected, chainId } = useConnection();
  const config = useConfig();
  const { mutateAsync: switchChain } = useSwitchChain();
  const { data: balance } = useBalance({ address, chainId: SCAI_CHAIN_ID });
  const isWrongNetwork = isConnected && chainId !== SCAI_CHAIN_ID;

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (!dropdownRef.current?.contains(event.target)) setIsProfileOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const closeMenu = () => setIsMenuOpen(false);
  const disconnect = () => {
    disconnectAll(config);
    setIsProfileOpen(false);
    closeMenu();
  };
  const switchNetwork = async () => {
    try {
      await ensureSCAINetwork(chainId, switchChain);
    } catch (error) {
      toast.error(error.message);
    }
  };

  return (
    <>
      <header data-open={isMenuOpen || undefined} className="bar sticky top-0 z-50 h-18">
        <div className="page h-full flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 min-h-11 group" onClick={closeMenu}>
            <img src="/favicon.svg" alt="" width="34" height="34" className="transition-transform duration-700 ease-out group-hover:rotate-90" />
            <span className="text-lg font-extrabold text-white [font-stretch:112%]">Provenance</span>
          </Link>

          <nav aria-label="Main" className="hidden lg:flex items-center gap-2">
            {LINKS.map(({ name, path }) => (
              <Link
                key={path}
                to={path}
                aria-current={pathname === path ? 'page' : undefined}
                className="relative inline-flex items-center min-h-11 px-4 text-base font-semibold text-silver hover:text-lime transition-colors aria-[current=page]:text-white after:absolute after:inset-x-4 after:bottom-1 after:h-0.5 after:bg-lime after:origin-left after:scale-x-0 after:transition-transform after:duration-300 hover:after:scale-x-100 aria-[current=page]:after:scale-x-100"
              >
                {name}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            {isWrongNetwork && (
              <button type="button" onClick={switchNetwork} className="btn btn-warn !px-3" aria-label="Switch to SCAI">
                <AlertTriangle size={18} className="shrink-0" />
                <span>Switch<span className="hidden sm:inline"> to SCAI</span></span>
              </button>
            )}

            <div className="hidden lg:block relative" ref={dropdownRef}>
              {isConnected ? (
                <>
                  <button
                    type="button"
                    onClick={() => setIsProfileOpen(!isProfileOpen)}
                    aria-label="Wallet"
                    aria-expanded={isProfileOpen}
                    className="btn !px-4"
                  >
                    <span className="w-2 h-2 rounded-full bg-good" />
                    <span className="font-mono">{shorten(address)}</span>
                    <ChevronDown size={18} className={`transition-transform ${isProfileOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {isProfileOpen && (
                    <div className="animate-pop origin-top-right absolute right-0 top-full mt-3 w-72 p-5 bg-surface border border-line rounded-xl shadow-[0_24px_60px_rgb(0_0_0/0.5)]">
                      <Account address={address} balance={balance} onDisconnect={disconnect} />
                    </div>
                  )}
                </>
              ) : (
                <button type="button" onClick={openWalletModal} className="btn">Connect wallet</button>
              )}
            </div>

            <button
              type="button"
              className="lg:hidden text-lime flex items-center justify-center w-11 h-11 -mr-2 rounded-lg"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              aria-label="Toggle Menu"
              aria-expanded={isMenuOpen}
            >
              {isMenuOpen ? <X size={28} /> : <Menu size={28} />}
            </button>
          </div>
        </div>

        {isMenuOpen && (
          <div className="animate-fade lg:hidden absolute top-full inset-x-0 h-[calc(100dvh-4.5rem)] overflow-y-auto bg-deep page py-4 flex flex-col">
            <nav aria-label="Main" className="flex flex-col">
              {LINKS.map(({ name, path }) => (
                <Link
                  key={path}
                  to={path}
                  onClick={closeMenu}
                  aria-current={pathname === path ? 'page' : undefined}
                  className="flex items-center min-h-16 border-b border-line/60 text-2xl font-extrabold [font-stretch:112%] text-silver aria-[current=page]:text-lime"
                >
                  {name}
                </Link>
              ))}
            </nav>
            <div className="mt-auto pt-8 pb-4">
              {isConnected ? (
                <Account address={address} balance={balance} onDisconnect={disconnect} />
              ) : (
                <button type="button" onClick={() => { openWalletModal(); closeMenu(); }} className="btn-main w-full">Connect wallet</button>
              )}
            </div>
          </div>
        )}
      </header>

      <ProvenanceWalletModal isOpen={isWalletModalOpen} onClose={closeWalletModal} />
    </>
  );
};

export default Navbar;
