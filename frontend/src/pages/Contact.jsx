const Contact = () => (
  <div className="page flex-grow flex flex-col justify-center items-start min-h-[70vh] py-12">
    <h1 className="display text-white">Contact & Support</h1>
    <p className="mt-6 text-lg max-w-xl">
      Write for help with the website, for questions about the contract or to report a security problem. If it is about a transaction, please send its hash. Nobody needs your private key or your recovery phrase for that.
    </p>
    <a href="mailto:krrish4173@gmail.com" className="mt-8 inline-flex items-center min-h-11 text-xl md:text-3xl font-bold text-lime underline underline-offset-8 decoration-2 hover:text-white transition-colors break-all">
      krrish4173@gmail.com
    </a>
  </div>
);

export default Contact;
