import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0C10] flex items-center justify-center p-4">
          <div className="animate-pop bg-[#1e2024]/80 border border-[#45A29E]/30 backdrop-blur-md rounded-2xl p-8 max-w-lg w-full text-center shadow-[0_0_40px_rgba(69,162,158,0.1)]">
            <div className="w-16 h-16 mx-auto bg-[#45A29E]/10 rounded-full flex items-center justify-center mb-6 border border-[#45A29E]/30">
              <svg className="w-8 h-8 text-[#45A29E]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            
            <h2 className="text-2xl font-bold text-white uppercase tracking-tight mb-4">
              Protocol Interruption
            </h2>
            
            <p className="text-[#C5C6C7] mb-8">
              The page ran into an unexpected problem. Reloading it usually helps.
            </p>
            
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="provenance-btn w-full !py-3 interactive"
            >
              Reload Protocol
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
