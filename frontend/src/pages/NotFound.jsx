import { Link } from 'react-router-dom';

const NotFound = () => (
  <div className="page flex-grow flex flex-col justify-center items-start min-h-[70vh] py-12">
    <h1 className="display text-white">Page not found</h1>
    <p className="mt-5 mb-8 text-lg">There is nothing at this address.</p>
    <Link to="/explore" className="btn-main">Go to the gallery</Link>
  </div>
);

export default NotFound;
