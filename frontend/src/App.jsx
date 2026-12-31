import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Layout from './components/layout/Layout';
import ScrollToTop from './components/ui/ScrollToTop';
import Home from './pages/Home';

// Home is part of the first download. Every other page is a file of its own.
const loadExplore = () => import('./pages/Explore');
const loadToken = () => import('./pages/Token');
const loadMint = () => import('./pages/Mint');
const loadDashboard = () => import('./pages/Dashboard');

const Explore = lazy(loadExplore);
const Token = lazy(loadToken);
const Mint = lazy(loadMint);
const Dashboard = lazy(loadDashboard);
const ProtocolDocs = lazy(() => import('./pages/ProtocolDocs'));
const Contact = lazy(() => import('./pages/Contact'));
const TermsOfService = lazy(() => import('./pages/legal/TermsOfService'));
const PrivacyPolicy = lazy(() => import('./pages/legal/PrivacyPolicy'));
const NotFound = lazy(() => import('./pages/NotFound'));

function App() {
  // The main pages are fetched once the first one is ready. Then they open at once, even on a bad connection.
  useEffect(() => {
    for (const load of [loadExplore, loadToken, loadMint, loadDashboard]) load().catch(() => {});
  }, []);

  return (
    <Router>
      <ScrollToTop />
      <Layout>
        <Suspense fallback={<div className="min-h-svh" />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="/token/:id" element={<Token />} />
            <Route path="/mint" element={<Mint />} />
            <Route path="/my-provenance" element={<Dashboard />} />
            <Route path="/protocol-docs" element={<ProtocolDocs />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/terms" element={<TermsOfService />} />
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </Layout>
    </Router>
  );
}

export default App;
