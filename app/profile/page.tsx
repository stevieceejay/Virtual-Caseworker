'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { formatParticipantRecord } from '../../lib/participant-record';
import { goalPaths, isGoalPathType } from '../../data/goal-paths';

type State = {
  goals: { id: string; title: string; isPriority?: boolean; pathType?: string | null; pathAnswers?: Record<string, string> | null }[];
  trashedGoals: { id: string; title: string; purgeAfter: string; restorable: boolean; linkedProgressCount: number }[];
  documents: { id: string; filename: string }[];
  requirements: { id: string; sourceDocumentId: string; statement: string; status: string; claimKind?: string; goalIds?: string[] }[];
  progress: { id: string; wording: string; value: number; unit: string; activityDate: string; goalIds: string[] }[];
};
type Intake = { answers: { key: string; text: string }[] };

export default function ProfilePage() {
  const [state, setState] = useState<State | null>(null);
  const [intake, setIntake] = useState<Intake | null>(null);
  const [message, setMessage] = useState('');
  const [goalIds, setGoalIds] = useState<string[]>([]);
  const [progressIds, setProgressIds] = useState<string[]>([]);
  const [documentIds, setDocumentIds] = useState<string[]>([]);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const [stateResponse, intakeResponse] = await Promise.all([fetch('/api/state'), fetch('/api/intake')]);
    const stateBody = await stateResponse.json().catch(() => null);
    const intakeBody = await intakeResponse.json().catch(() => null);
    if (!stateResponse.ok || !intakeResponse.ok) throw new Error(stateBody?.error || intakeBody?.error || 'Your profile could not be loaded.');
    setState(stateBody); setIntake(intakeBody); setPreview('');
  }
  useEffect(() => {
    void Promise.all([fetch('/api/state'), fetch('/api/intake')]).then(async ([stateResponse, intakeResponse]) => {
      const [stateBody, intakeBody] = await Promise.all([stateResponse.json(), intakeResponse.json()]);
      if (!stateResponse.ok || !intakeResponse.ok) throw new Error(stateBody?.error || intakeBody?.error || 'Your profile could not be loaded.');
      setState(stateBody); setIntake(intakeBody);
    }).catch((error) => setMessage(error instanceof Error ? error.message : 'Your profile could not be loaded.'));
  }, []);
  const toggle = (ids: string[], id: string) => ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id];
  const answer = (key: string) => intake?.answers.find((item) => item.key === key)?.text || 'Not answered';

  async function restoreGoal(id: string) {
    setBusy(true); setMessage('');
    try {
      const response = await fetch(`/api/goals/${id}/restore`, { method: 'POST' });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || 'The goal could not be restored.');
      await load(); setMessage('Goal restored. Its old plan still needs review.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'The goal could not be restored.'); }
    finally { setBusy(false); }
  }

  async function prepareRecord() {
    if (!goalIds.length && !progressIds.length && !documentIds.length) throw new Error('Choose at least one item for your record.');
    if (documentIds.length > 10) throw new Error('Choose up to 10 documents for one download.');
    const response = await fetch('/api/state');
    const latest: State = await response.json();
    if (!response.ok) throw new Error('Your records could not be checked. Try again.');
    if (goalIds.some((id) => !latest.goals.some((item) => item.id === id)) || progressIds.some((id) => !latest.progress.some((item) => item.id === id)) || documentIds.some((id) => !latest.documents.some((item) => item.id === id))) {
      setState(latest); throw new Error('Your selected records changed. Review your choices and preview again.');
    }
    const documents = await Promise.all(documentIds.map(async (id) => {
      const item = latest.documents.find((document) => document.id === id)!;
      const fileResponse = await fetch(`/api/documents/${id}/text`);
      const body = await fileResponse.json().catch(() => null);
      if (!fileResponse.ok || typeof body?.text !== 'string') throw new Error('A selected document could not be read. Try again.');
      return { id, filename: item.filename, text: body.text as string };
    }));
    if (documents.reduce((total, item) => total + item.text.length, 0) > 5_000_000) throw new Error('Selected documents are too large. Choose fewer documents.');
    return formatParticipantRecord({ date: new Date().toISOString().slice(0, 10), goals: latest.goals.filter((item) => goalIds.includes(item.id)), progress: latest.progress.filter((item) => progressIds.includes(item.id)).map((item) => ({ ...item, evidenceStatus: 'SELF_REPORTED' })), documents, requirements: latest.requirements.filter((item) => documentIds.includes(item.sourceDocumentId)).map((item) => ({ ...item, claimKind: item.claimKind as 'REQUIREMENT' | 'ENROLLMENT' | 'INVITATION' | 'OTHER' | undefined })) });
  }

  async function previewRecord() {
    setBusy(true); setMessage(''); setPreview('');
    try { setPreview(await prepareRecord()); setMessage('Review the exact text before downloading.'); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Your record could not be prepared.'); }
    finally { setBusy(false); }
  }
  async function downloadRecord() {
    setBusy(true); setMessage('');
    try {
      const current = await prepareRecord();
      if (current !== preview) { setPreview(current); throw new Error('Your records changed. Review the new preview before downloading.'); }
      const url = URL.createObjectURL(new Blob([current], { type: 'text/plain;charset=utf-8' }));
      const link = document.createElement('a'); link.href = url;
      link.download = `virtual-caseworker-record-${new Date().toISOString().slice(0, 10)}.txt`;
      document.body.append(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setMessage('Your selected record was prepared for download.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Your record could not be downloaded.'); }
    finally { setBusy(false); }
  }

  return <main className="profile-page">
    <nav className="home-nav"><Link href="/">← Back to goals and plans</Link> · <Link href="/skills">Explore skills</Link></nav>
    <header className="profile-header"><p className="section-kicker">Participant development record</p><h1>Your profile</h1><p>Your starting answers, chosen goals, evidence, and progress in one place. You decide what to include in a download.</p></header>
    {message && <p className={message.includes('could not') || message.includes('changed') ? 'error' : 'success'} role="status">{message}</p>}
    {!state && <p>Loading your profile…</p>}
    {state && <>
      <section className="card" aria-labelledby="profile-situation"><h2 id="profile-situation">Your starting point</h2><p><strong>Supervision:</strong> {answer('supervision_type')} · <strong>System:</strong> {answer('supervision_system')}</p><p><strong>Support requested:</strong> {answer('support')}</p><small>Participant reported. These answers do not verify an agency or a formal condition.</small></section>
      <section className="card" aria-labelledby="profile-goals"><h2 id="profile-goals">Goals and paths you chose</h2>{state.goals.length ? state.goals.map((goal) => <article className="profile-goal" key={goal.id}><h3>{goal.title}{goal.isPriority ? ' · Current priority' : ''}</h3><p>{isGoalPathType(goal.pathType) ? goalPaths[goal.pathType].label : 'Path not chosen yet'}</p>{isGoalPathType(goal.pathType) && goalPaths[goal.pathType].questions.map((question) => <div key={question.key}><strong>{question.prompt}</strong><p>{goal.pathAnswers?.[question.key] || 'Not answered'}</p></div>)}<small>Goal-path answers are participant reported. <Link href="/">Edit this goal’s path</Link></small></article>) : <p>No goals saved yet.</p>}</section>
      <section className="card" aria-labelledby="profile-evidence"><h2 id="profile-evidence">Documents and requirement readings</h2>{state.documents.length ? state.documents.map((document) => <article className="profile-goal" key={document.id}><h3>{document.filename}</h3><small>Uploaded copy; outside authenticity and acceptance are separate.</small>{state.requirements.filter((item) => item.sourceDocumentId === document.id && item.status !== 'CORRECTED').map((item) => <p key={item.id}>{item.statement} · {item.status.replaceAll('_', ' ').toLowerCase()}</p>)}</article>) : <p>No active documents yet. Formal requirements may still be unknown.</p>}</section>
      <section className="card" aria-labelledby="profile-progress"><h2 id="profile-progress">Progress history</h2>{state.progress.length ? state.progress.map((entry) => <p key={entry.id}>{entry.wording} · {entry.value} {entry.unit} · {entry.activityDate} <small>Self-reported</small></p>) : <p>No activity recorded yet.</p>}</section>
      {state.trashedGoals?.length > 0 && <section className="card" aria-labelledby="profile-trash"><h2 id="profile-trash">Goal Trash</h2>{state.trashedGoals.map((goal) => <div className="profile-goal" key={goal.id}><h3>{goal.title}</h3><p>{goal.restorable ? `Restorable until ${new Date(goal.purgeAfter).toLocaleDateString()}` : 'Restore period ended'} · {goal.linkedProgressCount} linked progress entries remain in your profile.</p><button type="button" className="secondary" disabled={busy || !goal.restorable} onClick={() => void restoreGoal(goal.id)}>Restore goal</button></div>)}</section>}
      <section className="card" aria-labelledby="profile-record"><h2 id="profile-record">Download your selected record</h2><p>Choose only what you want to include. Preview before saving a copy. An uploaded copy and participant review do not mean an outside organization verified it.</p><div className="record-options"><fieldset><legend>Goals</legend>{state.goals.map((goal) => <label className="coordination-check" key={goal.id}><input type="checkbox" checked={goalIds.includes(goal.id)} onChange={() => { setGoalIds(toggle(goalIds, goal.id)); setPreview(''); }} />{goal.title}</label>)}</fieldset><fieldset><legend>Self-reported progress</legend>{state.progress.map((entry) => <label className="coordination-check" key={entry.id}><input type="checkbox" checked={progressIds.includes(entry.id)} onChange={() => { setProgressIds(toggle(progressIds, entry.id)); setPreview(''); }} />{entry.wording} · {entry.activityDate}</label>)}</fieldset><fieldset><legend>Uploaded documents</legend>{state.documents.map((document) => <label className="coordination-check" key={document.id}><input type="checkbox" checked={documentIds.includes(document.id)} onChange={() => { setDocumentIds(toggle(documentIds, document.id)); setPreview(''); }} />{document.filename}</label>)}</fieldset></div><div className="record-actions"><button type="button" className="secondary" disabled={busy || !(goalIds.length || progressIds.length || documentIds.length)} onClick={() => void previewRecord()}>Preview selected record</button><button type="button" disabled={busy || !preview} onClick={() => void downloadRecord()}>Download this record</button></div>{preview && <div className="record-preview"><label htmlFor="profile-record-preview">Your selected record preview</label><textarea id="profile-record-preview" value={preview} readOnly rows={14} /><p className="hint">A copy saved to your device is outside this app’s Trash and deletion controls.</p></div>}</section>
    </>}
  </main>;
}
