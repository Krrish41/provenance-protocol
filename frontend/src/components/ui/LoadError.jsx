const LoadError = ({ onRetry }) => (
  <div role="alert" className="text-center py-20 px-4 text-[#C5C6C7] bg-[#1e2024]/30 rounded-xl border border-red-500/30">
    <p className="text-xl mb-2">Could not reach the SCAI network</p>
    <p className="text-sm text-[#45A29E] mb-8">Your assets are safe on the chain. Only this page could not load them.</p>
    <button type="button" onClick={() => onRetry()} className="provenance-btn mx-auto">Try Again</button>
  </div>
);

export default LoadError;
