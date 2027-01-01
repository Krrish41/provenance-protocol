const LoadError = ({ onRetry }) => (
  <div role="alert" className="py-16 max-w-xl">
    <p className="text-2xl font-bold text-white">Could not reach the SCAI network</p>
    <p className="mt-3 text-lg">Your pieces are safe on the chain. Only this page could not load them.</p>
    <button type="button" onClick={() => onRetry()} className="btn-main mt-7">Try again</button>
  </div>
);

export default LoadError;
