'use client';

import { useState } from 'react';

type Source = 'calendar' | 'email';
type FictionalHeadsUp = {
  id: string;
  source: Source;
  title: string;
  basis: string;
  checkedAt: string;
  nextStep: string;
};

const examples: FictionalHeadsUp[] = [
  {
    id: 'provider-change',
    source: 'calendar',
    title: 'A service appointment may have moved',
    basis: 'Fictional calendar event: Community center appointment, now Thursday at 2:00 PM. The earlier saved date was Wednesday at 2:00 PM.',
    checkedAt: 'Fictional check · December 1, 2026, 9:00 AM',
    nextStep: 'Confirm the new time with the provider before traveling. Keep the formal requirement unchanged until a usable document is uploaded and reviewed.',
  },
  {
    id: 'school-message',
    source: 'email',
    title: 'A school sent a possible enrollment update',
    basis: 'Fictional email: “Orientation information” from Example Learning Center. No enrollment decision or verified certificate is shown.',
    checkedAt: 'Fictional check · December 1, 2026, 9:00 AM',
    nextStep: 'Open the message yourself. If it contains a requirement you want tracked, upload the notice for review.',
  },
  {
    id: 'support-event',
    source: 'calendar',
    title: 'A chosen support session is coming up',
    basis: 'Fictional calendar event: Community support group, Friday at 5:30 PM.',
    checkedAt: 'Fictional check · December 1, 2026, 9:00 AM',
    nextStep: 'Decide whether you want a reminder or help planning the trip. This event is not a documented supervision condition.',
  },
];

export default function HeadsUpDemo() {
  const [filter, setFilter] = useState<'all' | Source>('all');
  const [reviewed, setReviewed] = useState<string[]>([]);
  const visible = examples.filter((item) => filter === 'all' || item.source === filter);

  return <main className="heads-up-demo">
    <header className="heads-up-demo-header">
      <p className="section-kicker">Fictional concept preview</p>
      <h1>Your caseworker heads-up</h1>
      <p>This shows how participant-approved calendar and email information could help you notice a change and choose a next step.</p>
      <p className="heads-up-demo-boundary"><strong>Demo only:</strong> No account is connected, no mailbox or calendar is being read, and no AI model is running.</p>
    </header>
    <section className="card heads-up-demo-controls" aria-labelledby="heads-up-permission-title">
      <h2 id="heads-up-permission-title">You control each connection</h2>
      <p>When connections are available, you will choose which app to connect and be able to pause or disconnect it. Reading an app will not give the caseworker permission to send messages or change your records.</p>
      <div className="heads-up-demo-sources" aria-label="Connection status">
        <span>Calendar · Not connected</span><span>Email · Not connected</span>
      </div>
    </section>
    <section className="card" aria-labelledby="heads-up-list-title">
      <h2 id="heads-up-list-title">Example heads-up messages</h2>
      <p>Each example shows its source, the last check, and a suggested next step. You decide what to do with it.</p>
      <div className="heads-up-demo-filters" role="group" aria-label="Filter examples">
        {(['all', 'calendar', 'email'] as const).map((choice) => <button type="button" key={choice} className={filter === choice ? 'is-selected' : ''} aria-pressed={filter === choice} onClick={() => setFilter(choice)}>{choice === 'all' ? 'All' : choice === 'calendar' ? 'Calendar' : 'Email'}</button>)}
      </div>
      <div className="heads-up-demo-list">
        {visible.map((item) => <article className="heads-up-demo-item" key={item.id}>
          <p className="heads-up-demo-source">{item.source === 'calendar' ? 'Calendar' : 'Email'} · Unconfirmed heads-up</p>
          <h3>{item.title}</h3>
          <p className="heads-up-demo-checked">{item.checkedAt}</p>
          <details><summary>Why am I seeing this?</summary><p>{item.basis}</p><p><strong>Suggested next step:</strong> {item.nextStep}</p></details>
          <button type="button" className="secondary" aria-pressed={reviewed.includes(item.id)} onClick={() => setReviewed((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id])}>{reviewed.includes(item.id) ? 'Reviewed · Undo' : 'Mark as reviewed'}</button>
        </article>)}
      </div>
      <p className="heads-up-demo-boundary">A heads-up is not a verified document, a formal requirement, or an approved change to your plan.</p>
    </section>
  </main>;
}
