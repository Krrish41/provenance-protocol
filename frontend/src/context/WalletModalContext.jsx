import { useState, useMemo, useCallback } from 'react';
import { WalletModalContext } from './useWalletModal';

export const WalletModalProvider = ({ children }) => {
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);

  const openWalletModal = useCallback(() => setIsWalletModalOpen(true), []);
  const closeWalletModal = useCallback(() => setIsWalletModalOpen(false), []);

  const value = useMemo(() => ({
    isWalletModalOpen,
    openWalletModal,
    closeWalletModal
  }), [isWalletModalOpen, openWalletModal, closeWalletModal]);

  return (
    <WalletModalContext.Provider value={value}>
      {children}
    </WalletModalContext.Provider>
  );
};
