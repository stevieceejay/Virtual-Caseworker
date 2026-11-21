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
  return <section className="card" aria-labelledby="intake-title">
    <p className="section-kicker">Start at your pace</p>
    <h2 id="intake-title">Tell us what would help</h2>
    <p>These questions are optional. Save an answer and return later. You can edit it after reviewing your intake.</p>
    {message && <p role="status">{message}</p>}
    {state && <>
      <label htmlFor="intake-question">Question</label>
      <select id="intake-question" value={questionKey} onChange={(event) => {
        setQuestionKey(event.target.value);
        setText(state.answers.find((answer) => answer.key === event.target.value)?.text || '');
      }}>
        {state.answers.map((answer) => <option key={answer.key} value={answer.key}>{answer.prompt}</option>)}
      </select>
      <label htmlFor="intake-answer">Your answer</label>
      <textarea id="intake-answer" value={text} onChange={(event) => setText(event.target.value)} maxLength={500} rows={3} />
      <div className="inline">
        <button type="button" disabled={busy || text.trim().length < 2} onClick={() => void act('answer')}>Save answer</button>
        <button type="button" className="secondary" disabled={busy} onClick={() => void act('skip')}>Skip for now</button>
        <button type="button" className="secondary" disabled={busy || !state.answers.some((answer) => answer.text)} onClick={() => void act('confirm')}>Review and confirm intake</button>
      </div>
      {selected && selected.skipCount >= 3 && !selected.text && <p className="notice">You have skipped this question three times. You may have a personal reason or another reason. The separate research store is not ready, so we are not collecting an explanation yet. You can continue without answering.</p>}
      {state.confirmed && <p className="success">Intake reviewed. If an edit changes a plan that used your answer, that plan will need review.</p>}
    </>}
  </section>;
}
