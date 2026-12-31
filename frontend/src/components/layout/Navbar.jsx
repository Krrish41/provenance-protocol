import { useState, useRef, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useBalance, useConfig, useConnection, useSwitchChain } from 'wagmi';
import { formatEther } from 'viem';
import toast from 'react-hot-toast';
import { Boxes, Menu, X, LogOut, User, AlertTriangle } from 'lucide-react';
import CopyButton from '../ui/CopyButton';
import ProvenanceWalletModal from '../ui/ProvenanceWalletModal';
import { useWalletModal } from '../../context/useWalletModal';
import { ensureSCAINetwork, SCAI_CHAIN_ID } from '../../utils/chain';
import { disconnectAll } from '../../utils/wagmi';

const Navbar = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const dropdownRef = useRef(null);
  const { isWalletModalOpen, openWalletModal, closeWalletModal } = useWalletModal();
  const location = useLocation();
  const { address, isConnected, chainId } = useConnection();
  const config = useConfig();
  const { mutateAsync: switchChain } = useSwitchChain();
  
  const isWrongNetwork = isConnected && chainId !== SCAI_CHAIN_ID;
  
  const { data: balance } = useBalance({ address, chainId: SCAI_CHAIN_ID });

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleMenu = () => setIsMenuOpen(!isMenuOpen);
  const closeMenu = () => setIsMenuOpen(false);

  const navLinks = [
    { name: 'Explore', path: '/explore' },
    { name: 'Mint', path: '/mint' },
    { name: 'Dashboard', path: '/my-provenance' },
    { name: 'Architecture', path: '/protocol-docs' },
  ];

  const formatAddress = (addr) => {
    return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
  };

  const formatBalance = (bal) => {
    if (!bal) return '...';
    return parseFloat(formatEther(bal.value)).toFixed(2);
  };

  return (
    <>
      <nav className="border-b border-[#45A29E]/30 bg-[#0B0C10]/80 backdrop-blur-md sticky top-0 z-50 h-20">
        <div className="container mx-auto px-4 h-full flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 min-h-11 group" onClick={closeMenu}>
            <Boxes className="w-8 h-8 text-[#66FCF1] transition-transform group-hover:scale-110" />
            <span className="text-lg font-bold text-white tracking-wider">Provenance</span>
          </Link>
          
          {/* Desktop Nav */}
          <div className="hidden lg:flex items-center gap-4 xl:gap-8">
            {navLinks.map((link) => (
              <NavLink key={link.path} to={link.path} active={location.pathname === link.path}>
                {link.name}
              </NavLink>
            ))}
          </div>

          <div className="flex items-center gap-3">
            {/* Network Indicator / Switch Action */}
            {isConnected && (
              isWrongNetwork ? (
                <button 
                  onClick={async () => {
                    try {
                      await ensureSCAINetwork(chainId, switchChain);
                    } catch (error) {
                      toast.error(error.message);
                    }
                  }}
                  className="flex items-center gap-2 h-11 px-3 rounded-lg border border-red-500/70 bg-red-950/40 text-red-400 hover:bg-red-900/60 transition-all font-mono text-sm font-semibold shadow-[0_0_12px_rgba(239,68,68,0.3)]"
                  aria-label="Switch to SCAI"
                >
                  <AlertTriangle size={18} className="shrink-0" />
                  <span>Switch<span className="hidden sm:inline"> to SCAI</span></span>
                </button>
              ) : (
                <div className="hidden lg:flex items-center gap-2 h-11 px-3 rounded-lg border border-[#45A29E] bg-[#1e2024]/50 text-white font-mono text-base font-semibold">
                  <span className="w-2 h-2 rounded-full bg-[#66FCF1] animate-pulse" />
                  <span>SCAI</span>
                </div>
              )
            )}

            <div className="hidden lg:block relative" ref={dropdownRef}>
              {isConnected ? (
                <div className="flex items-center gap-3">
                  {/* Profile Avatar Trigger */}
                  <button
                    type="button"
                    onClick={() => setIsProfileOpen(!isProfileOpen)}
                    aria-label="Wallet"
                    aria-expanded={isProfileOpen}
                    className="flex items-center justify-center w-11 h-11 rounded-lg border border-[#45A29E] bg-[#1e2024]/50 text-[#66FCF1] hover:scale-105 active:scale-95 hover:border-[#66FCF1] hover:shadow-[0_0_15px_rgba(102,252,241,0.3)] transition-all duration-300 relative group"
                  >
                    <User size={20} />
                  </button>

                  {/* Desktop Dropdown */}
                  {isProfileOpen && (
                    <div
                      className="animate-pop absolute right-0 mt-2 w-72 bg-[#0B0C10] border border-[#45A29E] rounded-lg shadow-[0_10px_40px_rgba(0,0,0,0.6)] z-50 overflow-hidden"
                      style={{ top: '100%' }}
                    >
                      <div className="p-4 space-y-4">
                        <div className="space-y-1">
                          <p className="text-gray-400 text-sm uppercase font-mono tracking-wider">Your Address</p>
                          <div className="flex items-center justify-between">
                            <p className="text-white font-mono text-base">{formatAddress(address)}</p>
                            <CopyButton value={address} what="Address" />
                          </div>
                        </div>
                        
                        <div className="space-y-1">
                          <p className="text-gray-400 text-sm uppercase font-mono tracking-wider">SCAI Balance</p>
                          <p className="text-white font-mono text-lg font-bold">
                            {formatBalance(balance)} <span className="text-base">SCAI</span>
                          </p>
                        </div>

                        <div className="border-b border-[#45A29E]/20" />

                        <button 
                          onClick={() => {
                            disconnectAll(config);
                            setIsProfileOpen(false);
                          }}
                          className="w-full flex items-center justify-between min-h-11 p-2 rounded-lg hover:bg-[#1e2024] text-[#C5C6C7] hover:text-red-400 transition-all duration-200 group"
                        >
                          <span className="text-sm uppercase font-bold tracking-widest">Disconnect</span>
                          <LogOut size={18} className="group-hover:translate-x-1 transition-transform" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <button 
                  onClick={openWalletModal} 
                  className="provenance-btn"
                >
                  Connect Wallet
                </button>
              )}
            </div>

            {/* Mobile Menu Toggle */}
            <button 
              className="lg:hidden text-[#66FCF1] flex items-center justify-center w-11 h-11 -mr-2 rounded-lg" 
              onClick={toggleMenu}
              aria-label="Toggle Menu"
              aria-expanded={isMenuOpen}
            >
              {isMenuOpen ? <X size={28} /> : <Menu size={28} />}
            </button>
          </div>
        </div>

        {/* Mobile Menu Overlay */}
        {isMenuOpen && (
          <div
            className="animate-fade lg:hidden absolute top-20 left-0 w-full bg-[#0B0C10] border-b border-[#45A29E]/30 py-4 px-4 flex flex-col gap-1 z-40 backdrop-blur-xl shadow-2xl overflow-hidden"
          >
            {navLinks.map((link) => (
              <Link
                key={link.path}
                to={link.path}
                onClick={closeMenu}
                className={`text-lg uppercase tracking-widest font-bold flex items-center min-h-11 ${
                  location.pathname === link.path ? 'text-[#66FCF1]' : 'text-[#C5C6C7]'
                }`}
              >
                {link.name}
              </Link>
            ))}
            
            <div className="pt-4 border-t border-[#45A29E]/10">
              {isConnected ? (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col p-4 rounded-lg border border-[#45A29E]/30 bg-[#0B0C10]/80 backdrop-blur-sm w-full mb-3">
                    <div className="flex items-center justify-between text-base font-mono text-white mb-1">
                      {formatAddress(address)}
                      <CopyButton value={address} what="Address" />
                    </div>
                    <div className="text-lg font-bold text-white tracking-wide">
                      {formatBalance(balance)} <span className="text-sm text-gray-400 font-normal uppercase">SCAI</span>
                    </div>
                  </div>
                  <button 
                    onClick={() => { disconnectAll(config); closeMenu(); }}
                    className="w-full flex items-center justify-center py-3 rounded-lg text-sm tracking-widest uppercase font-semibold text-[#ff4d4d] bg-[#ff4d4d]/5 border border-[#ff4d4d]/20 transition-all active:bg-[#ff4d4d]/10"
                  >
                    <LogOut size={18} className="mr-2" />
                    Disconnect
                  </button>
                </div>
              ) : (
                <button 
                  onClick={() => { openWalletModal(); closeMenu(); }} 
                  className="provenance-btn w-full py-4 text-lg"
                >
                  Connect Wallet
                </button>
              )}
            </div>
          </div>
        )}
      </nav>

      {/* Custom Wallet Modal */}
      <ProvenanceWalletModal 
        isOpen={isWalletModalOpen} 
        onClose={closeWalletModal} 
      />
    </>
  );
};

const NavLink = ({ to, children, active }) => (
  <Link 
    to={to} 
    className={`inline-flex items-center min-h-11 px-2 transition-colors uppercase tracking-widest text-base font-bold ${
      active ? 'text-[#66FCF1]' : 'text-[#C5C6C7] hover:text-[#66FCF1]'
    }`}
  >
    {children}
  </Link>
);

export default Navbar;
