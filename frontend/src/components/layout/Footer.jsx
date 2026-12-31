import { Link } from 'react-router-dom';

const linkClass = 'inline-flex items-center min-h-11 min-w-11 underline-offset-4 hover:underline hover:text-lime transition-colors';

const Footer = () => (
  <footer className="relative border-t border-line/60 text-sm text-mist">
    <div className="page flex flex-wrap items-center justify-between gap-x-10 gap-y-1 py-5">
      <p>
        Provenance Protocol,{' '}
        <a href="https://github.com/Krrish41/provenance-protocol" target="_blank" rel="noopener noreferrer" className={linkClass}>code on GitHub</a>
      </p>
      <nav aria-label="Legal and contact" className="flex flex-wrap gap-x-8">
        <Link to="/contact" className={linkClass}>Contact</Link>
        <Link to="/privacy" className={linkClass}>Privacy Policy</Link>
        <Link to="/terms" className={linkClass}>Terms of Service</Link>
      </nav>
    </div>
  </footer>
);

export default Footer;
