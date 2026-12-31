import { useEffect, useRef, useState } from 'react';
import { useConnect, useConnection, useConnectors } from 'wagmi';
import { X, Loader2, Download, ExternalLink, ShieldCheck, Wallet, AlertCircle, Globe } from 'lucide-react';
import { useDialog } from '../../hooks/useDialog';
import { describeError } from '../../utils/errors';

const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
const isSocialBrowser = /Twitter|Instagram|FBAV|Telegram/i.test(navigator.userAgent);

const VIEWS = {
  CHOOSE: 'choose',
  CONNECTING: 'connecting',
  INSTALL: 'install',
  OPEN_APP: 'open-app',
  SOCIAL_BROWSER: 'social-browser',
  ERROR: 'error',
};

// The two wallets that are offered even when they are not installed.
const WALLET_LINKS = {
  MetaMask: { download: 'https://metamask.io/download/', open: 'https://metamask.app.link/dapp/' },
  Rainbow: { download: 'https://rainbow.me/download', open: 'https://rnbwapp.com/dapp/' },
};

/**
 * One entry per wallet. A wallet that announced itself (its id looks like "io.metamask") wins over our generic one.
 * A wallet that does not announce itself is still offered, as "Browser Wallet".
 */
function listWallets(connectors) {
  const hasAnnounced = connectors.some(({ id }) => id.includes('.'));
  const byName = new Map();
  for (const connector of connectors) {
    const isGeneric = connector.id === 'injected';
    if (isGeneric && (hasAnnounced || !window.ethereum)) continue;
    const name = isGeneric ? 'Browser Wallet' : connector.name;
    if (!byName.has(name) || connector.id.includes('.')) byName.set(name, connector);
  }
  return [...byName].map(([name, connector]) => ({ name, connector }));
}

/** Inside a wallet app's own browser, connects once per visit. After "Disconnect" it stays disconnected. */
function useAutoConnectInWalletApp() {
  const { status } = useConnection();
  const { mutate: connect } = useConnect();
  const connectors = useConnectors();
  const isDone = useRef(false);

  useEffect(() => {
    if (status === 'connected') isDone.current = true;
    if (isDone.current || status !== 'disconnected' || !isMobile) return;

    const connectOnce = () => {
      if (isDone.current) return;
      isDone.current = true;
      connect({ connector: connectors.find(({ id }) => id === 'injected') });
    };
    if (window.ethereum) return connectOnce();
    // Some wallet apps add their wallet a moment after the page has started.
    window.addEventListener('ethereum#initialized', connectOnce, { once: true });
    return () => window.removeEventListener('ethereum#initialized', connectOnce);
  }, [status, connect, connectors]);
}

const ViewBox = ({ children, className = 'gap-6' }) => (
  <div className={`animate-rise flex flex-col items-center w-full py-4 ${className}`}>
    {children}
  </div>
);

const WalletDialog = ({ onClose }) => {
  const { mutateAsync: connect } = useConnect();
  const connectors = useConnectors();
  const [view, setView] = useState(VIEWS.CHOOSE);
  const [selected, setSelected] = useState(null); // { name, connector }
  const [errorText, setErrorText] = useState('');
  const latestAttempt = useRef(0);
  const dialog = useDialog(onClose);
  const links = WALLET_LINKS[selected?.name];

  const backToList = () => {
    latestAttempt.current++;
    setSelected(null);
    setView(VIEWS.CHOOSE);
  };

  const handleSelect = async (wallet) => {
    const { connector } = wallet;
    const attempt = ++latestAttempt.current;
    const show = (nextView) => attempt === latestAttempt.current && setView(nextView);

    setSelected(wallet);
    const provider = await connector.getProvider().catch(() => undefined);
    if (!provider) {
      return show(!isMobile ? VIEWS.INSTALL : isSocialBrowser ? VIEWS.SOCIAL_BROWSER : VIEWS.OPEN_APP);
    }

    show(VIEWS.CONNECTING);
    try {
      await connect({ connector });
      onClose();
    } catch (error) {
      if (attempt === latestAttempt.current) setErrorText(describeError(error));
      show(VIEWS.ERROR);
    }
  };

  return (
    <div className="animate-fade fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <div onClick={onClose} className="absolute inset-0 bg-black/80 backdrop-blur-md" />

      <div
        {...dialog}
        aria-label="Connect wallet"
        className="animate-pop relative bg-[#0B0C10] border border-[#45A29E] rounded-lg w-full max-w-2xl flex flex-col md:flex-row min-h-[460px] max-h-[85vh] overflow-y-auto shadow-[0_0_50px_rgba(0,0,0,0.5)] outline-none"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 text-[#45A29E] hover:text-[#66FCF1] transition-colors z-20"
        >
          <X size={24} />
        </button>

        {/* Left Pane - Provider List */}
        <div className="w-full md:w-1/3 border-b md:border-b-0 md:border-r border-[#45A29E]/30 p-6 flex flex-col gap-4">
          <h3 className="text-[#66FCF1] font-mono text-xs uppercase tracking-[0.2em] mb-4">Select Provider</h3>
          <div className="flex flex-col gap-2">
            {listWallets(connectors).map((wallet) => (
              <button
                key={wallet.connector.uid}
                type="button"
                onClick={() => handleSelect(wallet)}
                className={`flex items-center gap-3 p-3 rounded border transition-all duration-200 text-left ${
                  selected?.name === wallet.name
                    ? 'bg-[#66FCF1]/10 border-[#66FCF1] text-[#66FCF1]'
                    : 'bg-[#1e2024]/50 border-transparent text-[#C5C6C7] hover:border-[#45A29E] hover:bg-[#1e2024]'
                }`}
              >
                <div className="w-8 h-8 shrink-0 rounded-full bg-[#0B0C10] flex items-center justify-center border border-[#45A29E]/30 overflow-hidden">
                  {wallet.connector.icon ? <img src={wallet.connector.icon.trim()} alt="" className="w-5 h-5" /> : <Wallet size={16} />}
                </div>
                <span className="font-mono text-sm">{wallet.name}</span>
              </button>
            ))}
          </div>
          <div className="mt-auto pt-6 border-t border-[#45A29E]/10 hidden md:block">
            <div className="flex items-center gap-2 text-[#45A29E] text-[10px] font-mono uppercase tracking-widest">
              <ShieldCheck size={12} />
              Secure Auth
            </div>
          </div>
        </div>

        {/* Right Pane - Dynamic States */}
        <div className="flex-1 p-6 md:p-10 flex flex-col items-center justify-center text-center relative bg-[#0B0C10]">
          {view === VIEWS.CHOOSE && (
            <ViewBox key={view} className="gap-4">
              <div className="w-16 h-16 rounded-full border-2 border-dashed border-[#45A29E]/30 flex items-center justify-center text-[#45A29E]">
                <Wallet size={32} />
              </div>
              <p className="text-[#45A29E] font-mono text-sm max-w-[200px] leading-relaxed">
                {isMobile ? 'Tap a provider to start.' : 'Select a provider from the menu to authenticate.'}
              </p>
            </ViewBox>
          )}

          {view === VIEWS.OPEN_APP && (
            <ViewBox key={view}>
              <div className="w-20 h-20 bg-[#66FCF1]/10 rounded-2xl flex items-center justify-center text-[#66FCF1] border border-[#66FCF1]/30">
                <Wallet size={40} />
              </div>
              <div className="space-y-2">
                <h2 className="text-[#C5C6C7] text-2xl font-bold">Connect Mobile App</h2>
                <p className="text-[#45A29E] text-[10px] font-mono uppercase tracking-[0.2em]">{selected.name} Selected</p>
              </div>
              <div className="flex flex-col gap-3 w-full max-w-[280px]">
                {/* Opens this page inside the wallet app's own browser */}
                <a
                  href={links.open + window.location.host + window.location.pathname}
                  className="w-full bg-[#66FCF1] text-[#0B0C10] py-2.5 px-4 rounded text-sm font-semibold tracking-wide uppercase text-center shadow-[0_0_20px_rgba(102,252,241,0.2)] transition-all active:scale-95"
                >
                  Open {selected.name} App
                </a>
                <a
                  href={links.download}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full border border-[#45A29E]/50 text-[#45A29E] py-2.5 px-4 rounded text-sm font-semibold tracking-wide uppercase hover:text-[#66FCF1] hover:border-[#66FCF1] transition-all"
                >
                  Get {selected.name}
                </a>
              </div>
            </ViewBox>
          )}

          {view === VIEWS.SOCIAL_BROWSER && (
            <ViewBox key={view}>
              <div className="w-20 h-20 bg-orange-500/10 rounded-2xl flex items-center justify-center text-orange-500 border border-orange-500/30">
                <Globe size={40} />
              </div>
              <div className="space-y-2">
                <h2 className="text-orange-500 text-xl font-bold uppercase tracking-tight">In-App Browser Detected</h2>
                <p className="text-[#C5C6C7] text-sm max-w-[280px]">
                  Social browsers block secure wallet links. Please tap the <span className="font-bold text-white">(•••)</span> menu and select <span className="font-bold text-white">"Open in System Browser"</span> to continue.
                </p>
              </div>
            </ViewBox>
          )}

          {view === VIEWS.INSTALL && (
            <ViewBox key={view}>
              <div className="w-20 h-20 bg-[#66FCF1]/10 rounded-2xl flex items-center justify-center text-[#66FCF1] border border-[#66FCF1]/30">
                <Download size={40} />
              </div>
              <div className="space-y-2">
                <h2 className="text-[#C5C6C7] text-2xl font-bold tracking-tight">{selected.name} Not Detected</h2>
                <p className="text-[#45A29E] text-sm max-w-[280px] mx-auto">
                  You must install the browser extension to interact with the SCAI Mainnet.
                </p>
              </div>
              <div className="flex flex-col gap-4 w-full max-w-[240px]">
                <a href={links.download} target="_blank" rel="noreferrer" className="provenance-btn !py-3 font-bold">
                  Install {selected.name}
                  <ExternalLink size={16} className="ml-2" />
                </a>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="text-[#45A29E] text-xs font-mono hover:text-[#66FCF1] transition-colors underline underline-offset-4"
                >
                  I installed it - Refresh
                </button>
              </div>
            </ViewBox>
          )}

          {view === VIEWS.ERROR && (
            <ViewBox key={view} className="gap-4">
              <AlertCircle size={48} className="text-red-500 mb-2" />
              <h3 className="text-white font-bold text-lg">Connection Failed</h3>
              <p role="alert" className="text-[#45A29E] text-sm max-w-[260px]">{errorText}</p>
              <button
                type="button"
                onClick={backToList}
                className="mt-4 text-[#66FCF1] text-xs uppercase tracking-widest hover:underline"
              >
                Back to List
              </button>
            </ViewBox>
          )}

          {view === VIEWS.CONNECTING && (
            <ViewBox key={view}>
              <div className="relative">
                <div className="absolute inset-0 bg-[#66FCF1] rounded-full blur-xl opacity-20 animate-pulse" />
                <div className="relative w-20 h-20 rounded-full border-2 border-[#66FCF1] flex items-center justify-center">
                  <Loader2 size={32} className="text-[#66FCF1] animate-spin" />
                </div>
              </div>
              <div className="space-y-2">
                <h3 className="text-white text-lg font-mono animate-pulse uppercase tracking-wider">Awaiting Approval...</h3>
                <p className="text-[#45A29E] text-xs">Confirm the connection request in your wallet.</p>
              </div>
            </ViewBox>
          )}
        </div>
      </div>
    </div>
  );
};

const ProvenanceWalletModal = ({ isOpen, onClose }) => {
  useAutoConnectInWalletApp();
  // The dialog is a separate component, so every opening starts with a fresh state.
  return isOpen && <WalletDialog onClose={onClose} />;
};

export default ProvenanceWalletModal;
