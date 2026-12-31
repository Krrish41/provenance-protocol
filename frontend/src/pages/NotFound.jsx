import { Link } from 'react-router-dom';

const NotFound = () => (
  <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
    <h1 className="text-2xl md:text-3xl font-bold text-white uppercase tracking-wide mb-4">Page not found</h1>
    <p className="text-[#C5C6C7] mb-10">There is nothing at this address.</p>
    <Link to="/explore" className="provenance-btn">Explore Market</Link>
  </div>
);

export default NotFound;
