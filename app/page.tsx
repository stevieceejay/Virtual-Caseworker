import { Show, UserButton } from '@clerk/nextjs';
import { Suspense } from 'react';
import Journey from './journey';
import Welcome from './welcome';

export default function HomePage() {
  return (
    <main>
      <header className="site-header">
        <div>
          <p className="eyebrow">A clearer path, one step at a time</p>
          <h1>Virtual Caseworker</h1>
        </div>
        <Suspense>
          <Show when="signed-in"><UserButton /></Show>
        </Suspense>
      </header>
      <Suspense>
        <Show when="signed-out"><Welcome /></Show>
        <Show when="signed-in"><Journey /></Show>
      </Suspense>
    </main>
  );
}
