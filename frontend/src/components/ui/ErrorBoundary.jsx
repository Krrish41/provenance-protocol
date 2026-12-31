import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Uncaught error:', error, errorInfo);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="page min-h-screen flex flex-col justify-center items-start">
        <h1 className="display text-white">Something Went Wrong</h1>
        <p className="mt-5 mb-8 text-lg max-w-md">The page ran into an unexpected problem. Reloading it usually helps.</p>
        <button type="button" onClick={() => window.location.reload()} className="btn-main">Reload Page</button>
      </div>
    );
  }
}

export default ErrorBoundary;
