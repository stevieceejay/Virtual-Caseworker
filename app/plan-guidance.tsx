'use client';

import { useState } from 'react';

type Answers = { action: string; progress: string; date: string; strength: string; support: string; barrier: string; response: string };
const empty: Answers = { action: '', progress: '', date: '', strength: '', support: '', barrier: '', response: '' };

export default function PlanGuidance({ onAdd, canAdd }: { onAdd: (step: string) => void; canAdd: boolean }) {
  const [answers, setAnswers] = useState<Answers>(empty);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'ai' | 'self'>('ai');
  const [suggestion, setSuggestion] = useState('');
  const [asking, setAsking] = useState(false);
  function field(key: keyof Answers, label: string, maxLength: number) {
    return <label key={key}>{label}<input type={key === 'date' ? 'date' : 'text'} maxLength={maxLength} value={answers[key]} onChange={(event) => { setAnswers((current) => ({ ...current, [key]: event.target.value })); setSuggestion(''); setError(''); }} /></label>;
  }
  async function askAi() {
    if (!answers.action.trim()) { setError('Describe one step you want to take first.'); return; }
    setAsking(true); setError(''); setSuggestion('');
    try {
      const response = await fetch('/api/plans/guidance', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(answers) });
      const data = await response.json().catch(() => null) as { suggestion?: string; error?: string } | null;
      if (!response.ok || !data?.suggestion || data.suggestion.length > 500) throw new Error(data?.error || 'AI guidance could not answer right now. You can guide your own plan.');
      setSuggestion(data.suggestion);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'AI guidance could not answer right now. You can guide your own plan.'); }
    finally { setAsking(false); }
  }
  function add() {
    const a = Object.fromEntries(Object.entries(answers).map(([key, value]) => [key, value.trim()])) as Answers;
    if (!a.action) { setError('Describe one step you want to take first.'); return; }
    const parts = [`My chosen step: ${a.action}.`];
    if (a.progress) parts.push(`I will know I made progress when: ${a.progress}.`);
    if (a.date) parts.push(`My personal target date: ${a.date}.`);
    if (a.strength) parts.push(`A strength I can use: ${a.strength}.`);
    if (a.support) parts.push(`Support or opportunity: ${a.support}.`);
    if (a.barrier) parts.push(`Possible barrier: ${a.barrier}.`);
    if (a.response) parts.push(`If I get stuck, I could: ${a.response}.`);
    const step = parts.join(' ');
    if (step.length > 500) { setError('Please shorten your answers so this step fits in the plan.'); return; }
    onAdd(step);
    setAnswers(empty);
    setError('');
  }
  return <div className="plan-guidance">
    <h4>Make one step your own (optional)</h4>
    <p>Choose how to plan. Your answers are your own notes, not documented requirements or proof of completion. You can switch at any time without losing what you typed.</p>
    <div className="plan-mode-choice" role="group" aria-label="Planning approach">
      <button type="button" className={mode === 'ai' ? '' : 'secondary'} aria-pressed={mode === 'ai'} onClick={() => setMode('ai')}>Guide me with AI</button>
      <button type="button" className={mode === 'self' ? '' : 'secondary'} aria-pressed={mode === 'self'} onClick={() => setMode('self')}>Guide my own plan</button>
    </div>
    <p>{mode === 'ai' ? 'Answer in your own words. When you ask, only these answers go to the AI service. It will suggest one editable step; nothing is added or approved automatically.' : 'Use these questions to make a step you can act on. You can skip any question except the step itself.'}</p>
    <div className="plan-guidance-fields">
      {field('action', 'What is one manageable step you want to take?', 150)}
      {field('progress', 'How will you know you made progress?', 80)}
      {field('date', 'When would you like to try? (your personal target, not a formal deadline)', 10)}
      {field('strength', 'What strength could help you?', 60)}
      {field('support', 'Who or what could support you, or open an opportunity?', 60)}
      {field('barrier', 'What might get in the way?', 60)}
      {field('response', 'What could you try if that happens?', 60)}
    </div>
    {error && <p role="alert" className="error">{error}</p>}
    {mode === 'ai' && <div className="plan-ai-suggestion">
      <button type="button" className="secondary" disabled={!canAdd || asking} onClick={() => void askAi()}>{asking ? 'Preparing a suggestion…' : 'Ask AI to suggest a step'}</button>
      {suggestion && <><label htmlFor="plan-ai-step">AI suggestion — review and edit before adding</label><textarea id="plan-ai-step" rows={4} maxLength={500} value={suggestion} onChange={(event) => setSuggestion(event.target.value)} /><button type="button" disabled={!canAdd || !suggestion.trim()} onClick={() => { onAdd(suggestion.trim()); setSuggestion(''); setAnswers(empty); setError(''); }}>Add reviewed suggestion to this draft</button></>}
    </div>}
    <button type="button" className="secondary" disabled={!canAdd} onClick={add}>Add my step to this draft</button>
    {!canAdd && <p className="hint">This draft already has the maximum of 10 steps. You can edit the steps above.</p>}
  </div>;
}
