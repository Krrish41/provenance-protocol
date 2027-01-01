import { useEffect, useRef, useState } from 'react';
import { useConnect, useConnection, useConnectors } from 'wagmi';
import { X, Loader2, ExternalLink, Wallet } from 'lucide-react';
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

const View = ({ title, children }) => (
  <div className="space-y-4 text-base">
    <h3 className="text-xl font-bold text-white">{title}</h3>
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
      <div onClick={onClose} className="absolute inset-0 bg-black/70" />

      <div
        {...dialog}
        aria-label="Connect wallet"
        className="animate-pop relative bg-surface border border-line rounded-xl w-full max-w-2xl grid md:grid-cols-[2fr_3fr] md:min-h-[420px] max-h-[88vh] overflow-y-auto shadow-[0_30px_90px_rgb(0_0_0/0.6)] outline-none"
      >
        <button type="button" onClick={onClose} aria-label="Close" className="absolute top-2 right-2 z-20 flex items-center justify-center w-11 h-11 rounded-lg text-silver hover:text-lime transition-colors cursor-pointer">
          <X size={24} />
        </button>

        <div className="p-5 md:p-6 md:bg-deep/40">
          <h2 className="text-lg font-bold text-white mb-4 min-h-7 pr-10">Choose a wallet</h2>
          <div className="flex flex-col gap-2">
            {listWallets(connectors).map((wallet) => (
              <button
                key={wallet.connector.uid}
                type="button"
                onClick={() => handleSelect(wallet)}
                className={`flex items-center gap-3 min-h-14 px-3 rounded-lg border text-left text-base font-semibold transition-colors cursor-pointer ${
                  selected?.name === wallet.name ? 'bg-raised border-lime text-white' : 'border-line text-silver hover:border-lime hover:text-white'
                }`}
              >
                <span className="w-8 h-8 shrink-0 flex items-center justify-center text-lime">
                  {wallet.connector.icon ? <img src={wallet.connector.icon.trim()} alt="" className="w-7 h-7 rounded-lg" /> : <Wallet size={22} />}
                </span>
                <span>{wallet.name}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="p-5 md:p-10 max-md:pt-1 flex flex-col justify-center">
          {view === VIEWS.CHOOSE && (
            <View title="Your wallet is your account">
              <p>There is no password and no sign-up. This site sees your address and asks you before every transaction. It never sees your private key.</p>
            </View>
          )}

          {view === VIEWS.OPEN_APP && (
            <View title={`Open this page in ${selected.name}`}>
              <p>On a phone, the site has to run in the browser of the wallet app.</p>
              {/* Opens this page inside the wallet app's own browser */}
              <a href={links.open + window.location.host + window.location.pathname} className="btn-main w-full">Open the {selected.name} app</a>
              <a href={links.download} target="_blank" rel="noreferrer" className="btn w-full">Get {selected.name}</a>
            </View>
          )}

          {view === VIEWS.SOCIAL_BROWSER && (
            <View title="This browser cannot open a wallet">
              <p>You are inside the browser of a social app, and it blocks links to wallets. Tap the menu <span className="font-bold text-white">(•••)</span> and choose to open the page in your normal browser.</p>
            </View>
          )}

          {view === VIEWS.INSTALL && (
            <View title={`${selected.name} is not installed`}>
              <p>Add its extension to this browser. Then come back and reload the page.</p>
              <a href={links.download} target="_blank" rel="noreferrer" className="btn-main w-full">Install {selected.name} <ExternalLink size={18} /></a>
              <button type="button" onClick={() => window.location.reload()} className="btn w-full">I installed it, reload</button>
            </View>
          )}

          {view === VIEWS.ERROR && (
            <View title="The wallet is not connected">
              <p role="alert">{errorText}</p>
              <button type="button" onClick={backToList} className="btn">Back to the list</button>
            </View>
          )}

          {view === VIEWS.CONNECTING && (
            <View title={<span className="flex items-center gap-3"><Loader2 size={24} className="animate-spin text-lime shrink-0" /> Waiting for {selected.name}</span>}>
              <p>Confirm the connection in your wallet. If no window has opened, click the symbol of the wallet in your browser.</p>
              <button type="button" onClick={backToList} className="btn">Back to the list</button>
            </View>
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
