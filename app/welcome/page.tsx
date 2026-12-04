import EntryWelcome from '../entry-welcome';

export default function WelcomePage() {
  return (
    <main className="entry-page">
      <header className="site-header">
        <div>
          <p className="eyebrow">A clearer path, one step at a time</p>
          <h1>Virtual Caseworker</h1>
        </div>
      </header>
      <EntryWelcome />
    </main>
  );
}
