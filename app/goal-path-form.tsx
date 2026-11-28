'use client';

import { useState } from 'react';
import Link from 'next/link';
import { goalPaths, isGoalPathType, type GoalPathType } from '../data/goal-paths';

type Goal = { id: string; title: string; pathType?: string | null; pathAnswers?: Record<string, string> | null };
type Answer = { key: string; text: string };
type Requirement = { id: string; statement: string; status: string; sourceDocumentId: string; goalIds?: string[] };
const educationHistoryChoices = ['In school now', 'Some high school', 'High school diploma', 'GED or equivalent', 'Some college', 'College degree', 'Career or trade training', 'Learning outside school', 'I am not sure', 'Something else'];

export default function GoalPathForm({ goal, intakeAnswers, documents, requirements, onSaved }: {
  goal: Goal;
  intakeAnswers: Answer[];
  documents: { id: string; filename: string }[];
  requirements: Requirement[];
  onSaved: (saved: Goal) => void;
}) {
  const [step, setStep] = useState(0);
  const [text, setText] = useState('');
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [answerMode, setAnswerMode] = useState<'choose' | 'write' | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const path = isGoalPathType(goal.pathType) ? goal.pathType : null;
  const answers = goal.pathAnswers ?? {};
  const questions = path ? goalPaths[path].questions : [];
  const current = questions[step];

  function goTo(index: number) { setStep(index); setText(answers[questions[index].key] ?? ''); setAnswerMode(null); setChosen([]); setReview(false); }

  async function save(payload: { action: 'choose'; path: GoalPathType } | { action: 'answer'; key: string; text: string }) {
    setBusy(true); setMessage('');
    try {
      const response = await fetch(`/api/goals/${goal.id}/path`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
      const body = await response.json().catch(() => null) as (Goal & { error?: string }) | null;
      if (!response.ok) throw new Error(body?.error || 'Your answer could not be saved. Try again.');
      if (!body || body.id !== goal.id) throw new Error('Could not confirm the saved answer. Refresh to check it.');
      onSaved(body);
      setMessage(payload.action === 'choose' ? 'Path selected.' : 'Answer saved as participant reported.');
      if (payload.action === 'answer') {
        if (step < questions.length - 1) goTo(step + 1);
        else setReview(true);
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Your answer could not be saved.'); }
    finally { setBusy(false); }
  }

  const intake = (key: string) => intakeAnswers.find((answer) => answer.key === key)?.text || 'Not answered';
  const linked = requirements.filter((item) => item.goalIds?.includes(goal.id));
  const educationHistory = path === 'education' && current?.key === 'past';
  const answerText = educationHistory && answerMode === 'choose' ? chosen.join('; ') : text;
  return <section className="card goal-path-form" aria-labelledby="goal-path-title">
    <p className="section-kicker">A path for this goal</p>
    <h2 id="goal-path-title">Shape your path: {goal.title}</h2>
    <p>Choose the area that fits this goal. Your answers help build your participant profile. They are your report, not proof of a credential or an official requirement. You may skip and return.</p>
    <label htmlFor="goal-path-type">This goal is about</label>
    <select id="goal-path-type" value={path ?? ''} disabled={busy || Boolean(path && Object.values(answers).some(Boolean))} onChange={(event) => { if (isGoalPathType(event.target.value)) void save({ action: 'choose', path: event.target.value }); }}>
      <option value="">Choose a path</option>
      {Object.entries(goalPaths).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
    </select>
    {path && <>
      {path === 'supervision' && <div className="goal-path-source"><h3>Start with supervision and its written conditions</h3><p><strong>Type:</strong> {intake('supervision_type')} · <strong>System:</strong> {intake('supervision_system')}</p><p>These details came from your intake. They do not verify an agency or determine when supervision is complete.</p><p><strong>Uploaded documents:</strong> {documents.length ? documents.map((document) => document.filename).join('; ') : 'None yet. Add a copy of your written conditions in the document section below.'}</p>{linked.length ? <ul>{linked.map((item) => <li key={item.id}>{item.statement} · {item.status.replaceAll('_', ' ').toLowerCase()} · Uploaded source: {documents.find((document) => document.id === item.sourceDocumentId)?.filename ?? 'Source unavailable'}</li>)}</ul> : <p>No reviewed condition is linked to this goal yet. Formal requirements remain unknown here.</p>}<a href="#document-title">Add or review a written source</a></div>}
      {!review && current && <div className="goal-path-question">
        <p className="intake-overline">Question {step + 1} of {questions.length}</p>
        <h3>{current.prompt}</h3><p>{current.hint}</p>
        {educationHistory && <div className="guided-actions" role="group" aria-label="How to answer education history"><button type="button" className={answerMode === 'choose' ? 'choice selected' : 'secondary'} onClick={() => setAnswerMode('choose')}>Choose from a list</button><button type="button" className={answerMode === 'write' ? 'choice selected' : 'secondary'} onClick={() => setAnswerMode('write')}>Tell it in my own words</button></div>}
        {educationHistory && answerMode === 'choose' && <div className="goal-path-choices" role="group" aria-label="Education so far">{educationHistoryChoices.map((choice) => <button key={choice} type="button" className={chosen.includes(choice) ? 'choice selected' : 'secondary'} aria-pressed={chosen.includes(choice)} onClick={() => setChosen((values) => values.includes(choice) ? values.filter((value) => value !== choice) : [...values, choice])}>{choice}</button>)}</div>}
        {!educationHistory && 'choices' in current && <div className="goal-path-choices" role="group" aria-label="Starting answers">{current.choices.map((choice) => <button key={choice} type="button" className={text === choice ? 'choice selected' : 'secondary'} aria-pressed={text === choice} onClick={() => setText(choice)}>{choice}</button>)}</div>}
        {(!educationHistory || answerMode === 'write') && <><label htmlFor="goal-path-answer">Your answer, in your own words</label><textarea id="goal-path-answer" value={text} onChange={(event) => setText(event.target.value)} maxLength={500} rows={4} placeholder="Write what you want to share, or skip for now." /></>}
        <div className="guided-actions"><button type="button" disabled={busy || !answerText.trim()} onClick={() => void save({ action: 'answer', key: current.key, text: answerText })}>Save and continue</button>{answers[current.key] && <button type="button" className="secondary" disabled={busy} onClick={() => void save({ action: 'answer', key: current.key, text: '' })}>Remove saved answer</button>}<button type="button" className="secondary" disabled={busy} onClick={() => { setMessage('Skipped for now. No answer was saved.'); if (step < questions.length - 1) goTo(step + 1); else setReview(true); }}>Skip for now</button></div>
        <div className="guided-actions">{step > 0 && <button type="button" className="secondary" onClick={() => goTo(step - 1)}>Back</button>}<button type="button" className="secondary" onClick={() => setReview(true)}>Review all answers</button></div>
      </div>}
      {review && <div className="goal-path-review"><h3>Review this goal’s starting picture</h3>{questions.map((question, index) => <div key={question.key}><strong>{question.prompt}</strong><p>{answers[question.key] || 'Not answered'}</p><small>Participant reported · <button type="button" className="link-button" onClick={() => goTo(index)}>Edit</button></small></div>)}<p>Only reviewed uploaded passages can establish formal requirements in this app. These answers do not approve a plan.</p><Link href="/profile">View my overall profile</Link></div>}
    </>}
    {message && <p className={message.includes('could not') ? 'error' : 'success'} role={message.includes('could not') ? 'alert' : 'status'}>{message}</p>}
  </section>;
}
