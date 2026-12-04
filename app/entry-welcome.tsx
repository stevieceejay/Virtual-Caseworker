import Link from 'next/link';

export default function EntryWelcome() {
  return (
    <section className="entry-hero" aria-labelledby="entry-title">
      <div className="entry-copy">
        <h2 id="entry-title">A place to begin</h2>
        <p>Coming home after incarceration or on probation or parole? Choose a goal that matters to you and make a plan for your next step.</p>
        <div className="entry-actions">
          <Link className="entry-cta" href="/?start=1">Get started <span aria-hidden="true">→</span></Link>
          <p>You’ll start by choosing a goal that matters to you.</p>
          <Link className="entry-sign-in" href="/sign-in">I already have an account</Link>
        </div>
      </div>
      <div className="entry-illustration" aria-hidden="true" />
    </section>
  );
}
