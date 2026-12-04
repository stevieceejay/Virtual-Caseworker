'use client';

import { SignInButton, SignUpButton } from '@clerk/nextjs';
import { useSearchParams } from 'next/navigation';
import GoalChooser from './goal-chooser';
import EntryWelcome from './entry-welcome';

export default function Welcome() {
  const searchParams = useSearchParams();
  if (searchParams.get('start') !== '1') return <EntryWelcome />;

  return (
    <section className="welcome" aria-labelledby="welcome-title">
      <div className="welcome-copy">
        <p className="section-kicker">A place to begin</p>
        <h2 id="welcome-title">What do you want to accomplish?</h2>
        <p>There may be a lot on your mind. Choose one area that matters to you today. You can change direction and add more goals later.</p>
      </div>
      <GoalChooser />
      <div className="welcome-next">
        <div>
          <strong>Your next step is yours to choose.</strong>
          <p>Save a goal, review information from your documents, and approve a plan in your own words.</p>
        </div>
        <div className="actions"><SignUpButton><button type="button">Get started <span aria-hidden="true">→</span></button></SignUpButton><SignInButton><button type="button" className="secondary">I already have an account</button></SignInButton></div>
      </div>
    </section>
  );
}
