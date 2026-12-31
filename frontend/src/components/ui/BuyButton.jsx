import { useBuyButton } from '../../hooks/useBuyButton';

const BuyButton = ({ nft, isBuying, onBuy, className = '' }) => {
  const button = useBuyButton(nft, onBuy);

  return (
    <button
      type="button"
      onClick={() => button.action?.()}
      disabled={button.disabled || isBuying}
      className={`${button.isWarning ? 'btn btn-warn' : 'btn-main'} whitespace-nowrap ${className}`}
    >
      {isBuying ? 'Buying...' : button.text}
    </button>
  );
};

export default BuyButton;
