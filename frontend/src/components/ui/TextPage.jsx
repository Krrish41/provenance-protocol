/** A page to read. `sections` is a list of { title, children }. */
const TextPage = ({ title, note, sections }) => (
  <div className="page flex-grow pt-12 md:pt-20 pb-16">
    <h1 className="display text-white">{title}</h1>
    {note && <p className="mt-4 text-lg text-mist">{note}</p>}
    <div className="mt-10 md:mt-14 border-t border-line">
      {sections.map((section) => (
        <section key={section.title} className="grid lg:grid-cols-[1fr_1.7fr] gap-x-16 gap-y-3 py-9 md:py-12 border-b border-line last:border-0">
          <h2 className="text-xl md:text-2xl font-bold leading-tight text-white">{section.title}</h2>
          <div className="text-lg max-w-3xl space-y-4">{section.children}</div>
        </section>
      ))}
    </div>
  </div>
);

export default TextPage;
