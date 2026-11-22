'use client';

import { useEffect, useState } from 'react';

type Answer = { key: string; prompt: string; text: string; skipCount: number; confirmed: boolean };
type IntakeState = { answers: Answer[]; confirmed: boolean; nextQuestionKey: string | null; skipReasonCollectionAvailable: boolean };

export default function Intake() {
  const [state, setState] = useState<IntakeState | null>(null);
  const [questionKey, setQuestionKey] = useState('');
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void fetch('/api/intake').then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Intake could not be loaded.');
      setState(body);
      const next = body.nextQuestionKey || body.answers[0]?.key || '';
      setQuestionKey(next);
      setText(body.answers.find((answer: Answer) => answer.key === next)?.text || '');
    }).catch((error) => setMessage(error instanceof Error ? error.message : 'Intake could not be loaded.'));
  }, []);

  async function act(action: 'answer' | 'skip' | 'confirm') {
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/intake', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, questionKey, text }),
      });
      const next = await response.json();
      if (!response.ok) throw new Error(next.error || 'Intake could not be saved.');
      setState(next);
      const nextKey = action === 'confirm' ? questionKey : next.nextQuestionKey || questionKey;
      setQuestionKey(nextKey);
      setText(next.answers.find((answer: Answer) => answer.key === nextKey)?.text || '');
      setMessage(action === 'answer' ? 'Answer saved.' : action === 'skip' ? 'Question skipped. You can return to it.' : 'Intake reviewed. You can still edit your answers.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Intake could not be saved.');
    } finally { setBusy(false); }
  }

  const selected = state?.answers.find((answer) => answer.key === questionKey);
  const currentIndex = state?.answers.findIndex((answer) => answer.key === questionKey) ?? -1;
  const answeredCount = state?.answers.filter((answer) => answer.text).length ?? 0;
  return <section className="card intake-card" aria-labelledby="intake-title">
    <div className="intake-masthead">
      <div className="intake-monogram" aria-hidden="true">VC</div>
      <div className="intake-identity">
        <span>Virtual Caseworker</span>
        <small>Participant development record</small>
      </div>
      <span className="intake-form-number">Intake · Form 01</span>
    </div>

    <header className="intake-intro">
      <div>
        <p className="intake-overline">Your story, in your words</p>
        <h2 id="intake-title">Tell us what would help</h2>
        <p>Begin with what matters to you. These questions help shape your goals and next steps, and every answer is optional.</p>
      </div>
      <div className="intake-progress">
        <span>Intake progress</span>
        <strong>{state ? `${answeredCount} / ${state.answers.length}` : '—'}</strong>
        <small>questions answered</small>
      </div>
    </header>

    <div className="intake-document">
      <div className="intake-sheet">
        <div className="intake-sheet-heading">
          <span>Personal reflection</span>
          <span>{state && currentIndex >= 0 ? `Question ${String(currentIndex + 1).padStart(2, '0')}` : 'Draft'}</span>
        </div>
        {message && <p className="intake-feedback" role="status">{message}</p>}
        {!state && !message && <p className="intake-loading">Preparing your questions…</p>}
        {state && <>
          <div className="intake-field">
            <label htmlFor="intake-question">Question</label>
            <select id="intake-question" value={questionKey} onChange={(event) => {
              setQuestionKey(event.target.value);
              setText(state.answers.find((answer) => answer.key === event.target.value)?.text || '');
            }}>
              {state.answers.map((answer) => <option key={answer.key} value={answer.key}>{answer.prompt}</option>)}
            </select>
            {selected && <p className="intake-selected-prompt">{selected.prompt}</p>}
          </div>
          <div className="intake-field">
            <div className="intake-label-row">
              <label htmlFor="intake-answer">Your answer</label>
              <span>Optional</span>
            </div>
            <textarea id="intake-answer" value={text} onChange={(event) => setText(event.target.value)} maxLength={500} rows={5} placeholder="Write as much or as little as feels useful." />
            <small className="intake-character-count">{500 - text.length} characters remaining</small>
          </div>
          <div className="intake-actions">
            <button type="button" disabled={busy || text.trim().length < 2} onClick={() => void act('answer')}>Save answer</button>
            <button type="button" className="secondary" disabled={busy} onClick={() => void act('skip')}>Skip for now</button>
          </div>
          {selected && selected.skipCount >= 3 && !selected.text && <p className="notice">You have skipped this question three times. You may have a personal reason or another reason. The separate research store is not ready, so we are not collecting an explanation yet. You can continue without answering.</p>}
          {state.confirmed && <p className="success">Intake reviewed. If an edit changes a plan that used your answer, that plan will need review.</p>}
          <div className="intake-review">
            <p>Ready to review what you have shared? You may change an answer later.</p>
            <button type="button" className="secondary" disabled={busy || !state.answers.some((answer) => answer.text)} onClick={() => void act('confirm')}>Review and confirm intake</button>
          </div>
        </>}
      </div>
      <aside className="intake-guidance" aria-label="About this intake">
        <span className="intake-guidance-rule" aria-hidden="true" />
        <p className="intake-overline">A note for you</p>
        <h3>There is no perfect answer.</h3>
        <p>Your goals can change. This form gives us a place to start, and you stay in control of what you share.</p>
        <div className="intake-guidance-divider" />
        <p><strong>Save at your pace.</strong> An answer is saved only when you choose <em>Save answer</em>. You can return and edit it later.</p>
      </aside>
    </div>
  </section>;
}
