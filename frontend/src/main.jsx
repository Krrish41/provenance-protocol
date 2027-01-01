import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { WagmiProvider } from 'wagmi';
import { QueryClientProvider, QueryClient } from '@tanstack/react-query';
import './index.css';

import App from './App.jsx';
import ErrorBoundary from './components/ui/ErrorBoundary';
import { WalletModalProvider } from './context/WalletModalContext';
import { prepareScene } from './seal/client';
import { config } from './utils/wagmi';

// The room of the start page is built in a worker while React still draws the page.
if (window.location.pathname === '/') prepareScene('hall');

const queryClient = new QueryClient({
  // Without this, a request made while the browser is offline would wait forever instead of showing an error.
  defaultOptions: { queries: { networkMode: 'always' }, mutations: { networkMode: 'always' } },
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <WagmiProvider config={config}>
        <QueryClientProvider client={queryClient}>
          <WalletModalProvider>
            <App />
          </WalletModalProvider>
        </QueryClientProvider>
      </WagmiProvider>
    </ErrorBoundary>
  </StrictMode>,
);
