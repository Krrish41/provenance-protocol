import { Link } from 'react-router-dom';

const linkClass = 'inline-flex items-center min-h-11 text-[#C5C6C7] hover:text-[#66FCF1] transition-colors';

const Footer = () => (
  <footer className="border-t border-[#45A29E]/20 py-10 bg-[#0B0C10] mt-20">
    <div className="container mx-auto px-4 flex flex-col items-center gap-2">
      <nav aria-label="Legal and contact" className="flex flex-wrap justify-center gap-x-8 text-sm font-medium uppercase tracking-wider">
        <Link to="/contact" className={linkClass}>Contact</Link>
        <Link to="/privacy" className={linkClass}>Privacy Policy</Link>
        <Link to="/terms" className={linkClass}>Terms of Service</Link>
      </nav>
      <p className="text-sm text-gray-400">
        Provenance Protocol,{' '}
        <a href="https://github.com/Krrish41/provenance-protocol" target="_blank" rel="noopener noreferrer" className="inline-flex items-center min-h-11 underline underline-offset-4 hover:text-[#66FCF1] transition-colors">code on GitHub</a>
      </p>
    </div>
  </footer>
);

export default Footer;
