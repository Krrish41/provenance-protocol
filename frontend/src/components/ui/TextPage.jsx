/** A page to read: title on dark, text on light. `sections` is a list of { title, children }. */
const TextPage = ({ title, note, sections }) => (
  <>
    <div className="page pt-12 md:pt-20 pb-10 md:pb-14">
      <h1 className="display text-white">{title}</h1>
      {note && <p className="mt-4 text-lg text-mist">{note}</p>}
    </div>
    <div className="flex-grow bg-pale text-ink">
      <div className="page py-6 md:py-10">
        {sections.map((section) => (
          <section key={section.title} className="grid lg:grid-cols-[1fr_1.7fr] gap-x-16 gap-y-3 py-9 md:py-12 border-b border-ink/20 last:border-0">
            <h2 className="text-xl md:text-2xl font-bold leading-tight">{section.title}</h2>
            <div className="text-lg max-w-3xl space-y-4">{section.children}</div>
          </section>
        ))}
      </div>
    </div>
  </>
);

export default TextPage;
