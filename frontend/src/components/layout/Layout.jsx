import { Toaster } from 'react-hot-toast';
import Navbar from './Navbar';
import Footer from './Footer';

const TOAST = {
  style: {
    maxWidth: 'min(520px, calc(100vw - 32px))',
    padding: '14px 18px',
    border: '1px solid var(--color-line)',
    borderRadius: 'var(--radius-lg)',
    background: 'var(--color-raised)',
    color: '#fff',
    fontSize: '16px',
    boxShadow: '0 18px 50px rgb(0 0 0 / 0.45)',
  },
  success: { duration: 5000, iconTheme: { primary: '#8fe3b4', secondary: '#0a2324' } },
  error: {
    duration: 7000,
    iconTheme: { primary: '#ffa398', secondary: '#0a2324' },
    style: { borderColor: '#ffa398' },
  },
};

const Layout = ({ children }) => (
  <div className="min-h-screen flex flex-col overflow-x-clip">
    <Toaster position="top-center" containerStyle={{ top: 88 }} toastOptions={TOAST} />
    <Navbar />
    <main className="flex-grow flex flex-col">{children}</main>
    <Footer />
  </div>
);

export default Layout;
