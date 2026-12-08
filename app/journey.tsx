'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import GoalChooser from './goal-chooser';
import Intake from './intake';
import SupervisionIntake, { type IntakeState as GuidedIntakeState } from './supervision-intake';
import { formatParticipantRecord } from '../lib/participant-record';
import GoalPathForm from './goal-path-form';
import PlanGuidance from './plan-guidance';
import Link from 'next/link';

type Goal = { id: string; title: string; isPriority?: boolean; pathType?: string | null; pathAnswers?: Record<string, string> | null; requirementIds?: string[]; progressIds?: string[] };
type TrashedGoal = { id: string; title: string; purgeAfter: string; restorable: boolean; linkedProgressCount: number };
type Document = { id: string; filename: string };
type TrashedDocument = { id: string; filename: string; purgeAfter: string; restorable?: boolean };
type Requirement = { id: string; sourceDocumentId: string; statement: string; status: string; claimKind?: 'REQUIREMENT' | 'ENROLLMENT' | 'INVITATION' | 'OTHER'; goalIds?: string[] };
type Progress = { id: string; wording: string; value: number; unit: string; activityDate: string; evidenceStatus: string; goalIds: string[] };
type Plan = { id: string; version: number; status: string; content: { steps?: string[] }; goalId?: string | null; goalIds?: string[]; requirementId?: string | null; sourceFilename?: string | null; requirements?: { id: string; sourceFilename: string; status: string }[] };
type State = { goals: Goal[]; trashedGoals?: TrashedGoal[]; documents: Document[]; trashedDocuments: TrashedDocument[]; requirements: Requirement[]; plans: Plan[]; progress?: Progress[] };
type Feedback = { kind: 'success' | 'warning' | 'error'; text: string };

const empty: State = { goals: [], documents: [], trashedDocuments: [], requirements: [], plans: [] };

async function requestJson<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try { response = await fetch(path, options); }
  catch { throw new Error(options?.method === 'POST' ? 'Could not confirm whether this saved. Retry the same entry or refresh to check.' : 'Saved records could not be loaded. Please try again.'); }
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error || 'The request did not finish. Please try again.');
  if (body === null) throw new Error('Could not confirm the result. Refresh to check before starting a new entry.');
  return body as T;
}

async function fileSignature(file: File): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return `${file.name}:${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

export default function Journey({ showLegacyProfile = false }: { showLegacyProfile?: boolean }) {
  const [guidedIntake, setGuidedIntake] = useState<GuidedIntakeState | null>(null);
  const [guidedIntakeLoaded, setGuidedIntakeLoaded] = useState(false);
  const [guidedDone, setGuidedDone] = useState(false);
  const [state, setState] = useState<State>(empty);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalId, setGoalId] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [documentText, setDocumentText] = useState('');
  const [passage, setPassage] = useState('');
  const [claimKind, setClaimKind] = useState<'REQUIREMENT' | 'ENROLLMENT' | 'INVITATION' | 'OTHER'>('REQUIREMENT');
  const [requirementId, setRequirementId] = useState('');
  const [correctionId, setCorrectionId] = useState('');
  const [correctionPassage, setCorrectionPassage] = useState('');
  const [draftId, setDraftId] = useState('');
  const [steps, setSteps] = useState<string[]>([]);
  const [progressWording, setProgressWording] = useState('');
  const [progressValue, setProgressValue] = useState('');
  const [progressUnit, setProgressUnit] = useState('');
  const [progressDate, setProgressDate] = useState('');
  const [progressGoalIds, setProgressGoalIds] = useState<string[]>([]);
  const [linkGoalId, setLinkGoalId] = useState('');
  const [linkRequirementId, setLinkRequirementId] = useState('');
  const [planGoalIds, setPlanGoalIds] = useState<string[]>([]);
  const [planRequirementIds, setPlanRequirementIds] = useState<string[]>([]);
  const [deletingGoalId, setDeletingGoalId] = useState('');
  const [replacementPriorityId, setReplacementPriorityId] = useState('');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(false);
  const [recordGoalIds, setRecordGoalIds] = useState<string[]>([]);
  const [recordProgressIds, setRecordProgressIds] = useState<string[]>([]);
  const [recordDocumentIds, setRecordDocumentIds] = useState<string[]>([]);
  const [recordPreview, setRecordPreview] = useState('');
  const sourceRef = useRef<HTMLTextAreaElement>(null);
  const pendingRequests = useRef(new Map<string, { signature: string; id: string }>());

  function pendingId(action: string, signature: string) {
    const existing = pendingRequests.current.get(action);
    if (existing?.signature === signature) return existing.id;
    const id = crypto.randomUUID();
    pendingRequests.current.set(action, { signature, id });
    return id;
  }

  const applyState = useCallback((next: State) => {
    setState(next);
    setRecordPreview('');
    setRecordGoalIds((ids) => ids.filter((id) => next.goals.some((goal) => goal.id === id)));
    setRecordProgressIds((ids) => ids.filter((id) => next.progress?.some((entry) => entry.id === id)));
    setRecordDocumentIds((ids) => ids.filter((id) => next.documents.some((document) => document.id === id)));
    const currentPlan = next.plans.find((plan) => plan.status === 'DRAFT') || next.plans.find((plan) => plan.status === 'APPROVED');
    const planGoal = next.goals.find((goal) => goal.id === currentPlan?.goalId);
    setGoalId((current) => next.goals.some((goal) => goal.id === current) ? current : planGoal?.id || next.goals[0]?.id || '');
    setProgressGoalIds((current) => current.filter((id) => next.goals.some((goal) => goal.id === id)));
    setPlanGoalIds((current) => current.filter((id) => next.goals.some((goal) => goal.id === id)));
    setLinkGoalId((current) => next.goals.some((goal) => goal.id === current) ? current : '');
    setRequirementId((current) => current || next.requirements.find((r) => r.status === 'PARTICIPANT_CONFIRMED')?.id || '');
    const draft = next.plans.find((p) => p.status === 'DRAFT');
    if (draft) { setDraftId(draft.id); setSteps(draft.content.steps || []); }
  }, []);

  async function refresh() {
    const next = await requestJson<State>('/api/state');
    applyState(next);
    return next;
  }

  useEffect(() => {
    void requestJson<State>('/api/state').then(applyState).catch((caught) => setFeedback({ kind: 'error', text: caught.message }));
    void requestJson<GuidedIntakeState>('/api/intake').then(setGuidedIntake).catch((caught) => setFeedback({ kind: 'error', text: caught.message })).finally(() => setGuidedIntakeLoaded(true));
  }, [applyState]);

  async function refreshAfterSave(): Promise<boolean> {
    try { await refresh(); return true; }
    catch { return false; }
  }

  async function run(action: () => Promise<string | void>, success: string) {
    setBusy(true);
    setFeedback(null);
    try {
      const warning = await action();
      setFeedback({ kind: warning ? 'warning' : 'success', text: warning || success });
    }
    catch (caught) { setFeedback({ kind: 'error', text: caught instanceof Error ? caught.message : 'Something went wrong. Please try again.' }); }
    finally { setBusy(false); }
  }

  async function openDocument(id: string) {
    setDocumentId(id);
    setDocumentText('');
    const result = await requestJson<{ text: string }>(`/api/documents/${id}/text`);
    setDocumentText(result.text);
  }

  async function prepareRecord(): Promise<string> {
    if (!recordGoalIds.length && !recordProgressIds.length && !recordDocumentIds.length) {
      throw new Error('Choose at least one item for your record.');
    }
    if (recordDocumentIds.length > 10) throw new Error('Choose up to 10 documents for one download.');
    const latest = await requestJson<State>('/api/state');
    if (recordGoalIds.some((id) => !latest.goals.some((goal) => goal.id === id)) ||
        recordProgressIds.some((id) => !latest.progress?.some((entry) => entry.id === id)) ||
        recordDocumentIds.some((id) => !latest.documents.some((document) => document.id === id))) {
      applyState(latest);
      throw new Error('Your selected records changed. Review your choices and preview again.');
    }
    const documents = await Promise.all(recordDocumentIds.map(async (id) => {
      const item = latest.documents.find((document) => document.id === id)!;
      const result = await requestJson<{ text: string }>(`/api/documents/${id}/text`);
      return { id, filename: item.filename, text: result.text };
    }));
    if (documents.reduce((total, document) => total + document.text.length, 0) > 5_000_000) {
      throw new Error('Selected documents are too large for one record. Choose fewer documents.');
    }
    return formatParticipantRecord({
      date: new Date().toISOString().slice(0, 10),
      goals: latest.goals.filter((goal) => recordGoalIds.includes(goal.id)),
      progress: (latest.progress ?? []).filter((entry) => recordProgressIds.includes(entry.id)),
      documents,
      requirements: latest.requirements.filter((entry) => recordDocumentIds.includes(entry.sourceDocumentId)),
    });
  }

  const confirmed = state.requirements.filter((r) => r.status === 'PARTICIPANT_CONFIRMED');
  const approved = state.plans.find((p) => p.status === 'APPROVED');
  const trashedDocuments = state.trashedDocuments ?? [];
  const toggleId = (current: string[], id: string) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id];

  const hasGuidedQuestions = Boolean(guidedIntake?.answers.some((answer) => answer.key === 'supervision_type'));
  const hasGuidedAnswer = Boolean(guidedIntake?.answers.find((answer) => answer.key === 'supervision_type')?.text);
  if (!guidedIntakeLoaded) return <p className="intake-loading">Preparing your workspace…</p>;
  if (hasGuidedQuestions && !guidedDone && !(guidedIntake?.confirmed && hasGuidedAnswer)) {
    return <div className="journey"><SupervisionIntake initial={guidedIntake!} onComplete={() => { setGuidedDone(true); void refresh(); }} /></div>;
  }

  return (
    <div className="journey">
      {feedback && <p className={feedback.kind} role={feedback.kind === 'error' ? 'alert' : 'status'}>{feedback.text}</p>}

      {!hasGuidedQuestions && <Intake />}

      <section className="card goal-start" aria-labelledby="goal-title">
        <p className="section-kicker">Step 1 · Start where you are</p>
        <h2 id="goal-title">What do you want to accomplish?</h2>
        <p>Pick an area for ideas, or write your own goal. You can have more than one.</p>
        <GoalChooser onChoose={setGoalTitle} />
        <form onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            const id = pendingId('goal', goalTitle.trim());
            const goal = await requestJson<Goal>('/api/goals', { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': id }, body: JSON.stringify({ title: goalTitle }) });
            pendingRequests.current.delete('goal');
            setGoalId(goal.id);
            setGoalTitle('');
            if (!await refreshAfterSave()) return 'Goal saved, but the list could not reload. Please refresh the page.';
          }, 'Goal saved.');
        }}>
          <label htmlFor="goal">Your goal, in your own words</label>
          <div className="inline"><input id="goal" value={goalTitle} onChange={(event) => setGoalTitle(event.target.value)} placeholder="For example, explore classes that interest me" maxLength={160} required /><button disabled={busy}>Save my goal</button></div>
        </form>
        {state.goals.length > 0 && <div className="saved-list"><label htmlFor="saved-goal">Goal for this plan</label><select id="saved-goal" value={goalId} onChange={(event) => setGoalId(event.target.value)}>{state.goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}</select></div>}
      </section>

      {state.goals.some((goal) => goal.id === goalId) && <GoalPathForm key={`${goalId}:${state.goals.find((goal) => goal.id === goalId)?.pathType ?? ''}`} goal={state.goals.find((goal) => goal.id === goalId)!} intakeAnswers={guidedIntake?.answers ?? []} documents={state.documents} requirements={state.requirements} onSaved={(saved) => setState((current) => ({ ...current, goals: current.goals.map((item) => item.id === saved.id ? { ...item, pathType: saved.pathType, pathAnswers: saved.pathAnswers } : item) }))} />}

      {state.goals.length > 0 && <section className="card coordination" aria-labelledby="coordination-title">
        <p className="section-kicker">Your connected path</p>
        <h2 id="coordination-title">See every goal together</h2>
        <p>Choose a priority without losing other goals. Link a document passage to the goals it concerns, and record one activity under more than one goal. A self-reported activity is never proof of an official outcome.</p>
        <div className="goal-map">
          {state.goals.map((goal) => {
            const linked = state.requirements.filter((requirement) => requirement.goalIds?.includes(goal.id) && requirement.status !== 'CORRECTED');
            const progress = (state.progress ?? []).filter((entry) => entry.goalIds.includes(goal.id));
            const plans = state.plans.filter((plan) => (plan.goalIds ?? (plan.goalId ? [plan.goalId] : [])).includes(goal.id));
            return <article className="goal-map-card" key={goal.id}>
              <div className="goal-map-heading"><h3>{goal.title}</h3><span>{goal.isPriority ? 'Current priority' : 'Active goal'}</span></div>
              {!goal.isPriority && <button type="button" className="secondary" disabled={busy} onClick={() => void run(async () => {
                await requestJson(`/api/goals/${goal.id}/priority`, { method: 'POST' });
                if (!await refreshAfterSave()) return 'Priority saved, but the goal list could not reload. Please refresh.';
              }, 'Priority changed. Your other goals and progress remain.')}>Make my priority</button>}
              <h4>Documented passages</h4>
              {linked.length ? <ul>{linked.map((requirement) => <li key={requirement.id}>{requirement.statement} <small>{state.documents.find((document) => document.id === requirement.sourceDocumentId)?.filename ?? 'Source removed'} · {(requirement.claimKind ?? 'REQUIREMENT').replaceAll('_', ' ').toLowerCase()} · {requirement.status.replaceAll('_', ' ').toLowerCase()} · Participant review is not outside verification</small></li>)}</ul> : <p className="hint">No document passage linked yet. Formal requirements for this goal may still be unknown.</p>}
              <h4>Progress you recorded</h4>
              {progress.length ? <ul>{progress.map((entry) => <li key={entry.id}>{entry.wording} · {entry.value} {entry.unit} <small>{entry.activityDate} · Self-reported; also linked to {entry.goalIds.length} goal{entry.goalIds.length === 1 ? '' : 's'}</small></li>)}</ul> : <p className="hint">No progress recorded for this goal yet.</p>}
              <h4>Plan and next action</h4>
              {plans.length ? <p>Version {plans[0].version}: {plans[0].status.replaceAll('_', ' ').toLowerCase()}. Review this goal’s actions in the plan below.</p> : <p className="hint">Choose a next step. No plan has been approved for this goal.</p>}
              {deletingGoalId !== goal.id ? <button type="button" className="goal-trash-open" disabled={busy} onClick={() => { setDeletingGoalId(goal.id); setReplacementPriorityId(''); }}>Move goal to Trash</button> : <div className="goal-trash-confirm">
                <h4>Review before moving this goal</h4>
                <p><strong>{goal.title}</strong> will leave your active goals for 30 days. You can restore it during that time.</p>
                <p>{progress.length} linked progress {progress.length === 1 ? 'entry stays' : 'entries stay'} in your overall profile. {plans.length ? `${plans.length} related plan version${plans.length === 1 ? '' : 's'} will need review and will no longer be active.` : 'No plan uses this goal.'} Source documents and their passages stay in your record.</p>
                {goal.isPriority && <><label htmlFor={`replacement-${goal.id}`}>New priority, if you want one</label><select id={`replacement-${goal.id}`} value={replacementPriorityId} onChange={(event) => setReplacementPriorityId(event.target.value)}><option value="">Leave priority unset</option>{state.goals.filter((item) => item.id !== goal.id).map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></>}
                <div className="goal-trash-actions"><button type="button" disabled={busy} onClick={() => void run(async () => {
                  await requestJson(`/api/goals/${goal.id}/trash`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ replacementPriorityId: goal.isPriority && replacementPriorityId ? replacementPriorityId : null }) });
                  setDeletingGoalId(''); setReplacementPriorityId('');
                  if (!await refreshAfterSave()) return 'Goal moved to Trash, but the view could not reload. Please refresh before trying again.';
                }, 'Goal moved to Trash. Linked progress remains in your profile; affected plans need review.')}>Confirm moving goal to Trash</button><button type="button" className="secondary" disabled={busy} onClick={() => { setDeletingGoalId(''); setReplacementPriorityId(''); }}>Cancel</button></div>
              </div>}
            </article>;
          })}
        </div>
        {state.requirements.length > 0 && <div className="coordination-form">
          <h3>Connect a passage to a goal</h3>
          <p>Linking keeps the original source and review status. It does not confirm that an outside organization accepted the passage.</p>
          <div className="coordination-fields"><div><label htmlFor="link-goal">Goal</label><select id="link-goal" value={linkGoalId} onChange={(event) => setLinkGoalId(event.target.value)}><option value="">Choose a goal</option>{state.goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.title}</option>)}</select></div><div><label htmlFor="link-requirement">Document passage</label><select id="link-requirement" value={linkRequirementId} onChange={(event) => setLinkRequirementId(event.target.value)}><option value="">Choose a passage</option>{state.requirements.filter((entry) => !['CORRECTED', 'SOURCE_REMOVED'].includes(entry.status)).map((entry, index) => <option key={entry.id} value={entry.id}>Passage {index + 1} · {state.documents.find((document) => document.id === entry.sourceDocumentId)?.filename ?? 'Source unavailable'}</option>)}</select></div></div>
          <button type="button" disabled={busy || !linkGoalId || !linkRequirementId} onClick={() => void run(async () => {
            await requestJson(`/api/goals/${linkGoalId}/requirements`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ requirementId: linkRequirementId }) });
            if (!await refreshAfterSave()) return 'Link saved, but the goal view could not reload. Please refresh.';
          }, 'Passage linked to the selected goal.')}>Link selected passage to selected goal</button>
        </div>}
        <form className="coordination-form" onSubmit={(event) => { event.preventDefault(); void run(async () => {
          const payload = { wording: progressWording, value: Number(progressValue), unit: progressUnit, activityDate: progressDate, goalIds: progressGoalIds };
          const id = pendingId('progress', JSON.stringify(payload));
          await requestJson('/api/profile/progress', { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': id }, body: JSON.stringify(payload) });
          pendingRequests.current.delete('progress');
          setProgressWording(''); setProgressValue(''); setProgressUnit(''); setProgressDate(''); setProgressGoalIds([]);
          if (!await refreshAfterSave()) return 'Activity saved, but the profile could not reload. Please refresh.';
        }, 'Self-reported activity saved under the selected goals.'); }}>
          <h3>Record an activity</h3>
          <p>This stays clearly labeled self-reported, even when it supports two goals.</p>
          <label htmlFor="progress-wording">What did you do?</label><input id="progress-wording" value={progressWording} onChange={(event) => setProgressWording(event.target.value)} maxLength={300} required />
          <div className="coordination-fields"><div><label htmlFor="progress-value">Amount</label><input id="progress-value" type="number" min="0" max="999999" step="any" value={progressValue} onChange={(event) => setProgressValue(event.target.value)} required /></div><div><label htmlFor="progress-unit">Unit, such as hours</label><input id="progress-unit" value={progressUnit} onChange={(event) => setProgressUnit(event.target.value)} maxLength={40} required /></div><div><label htmlFor="progress-date">Activity date</label><input id="progress-date" type="date" max={new Date().toISOString().slice(0, 10)} value={progressDate} onChange={(event) => setProgressDate(event.target.value)} required /></div></div>
          <fieldset><legend>Goals this activity supports</legend>{state.goals.map((goal) => <label className="coordination-check" key={goal.id}><input type="checkbox" checked={progressGoalIds.includes(goal.id)} onChange={() => setProgressGoalIds((ids) => toggleId(ids, goal.id))} />{goal.title}</label>)}</fieldset>
          <button disabled={busy || progressGoalIds.length === 0}>Save self-reported activity</button>
        </form>
      </section>}

      {!showLegacyProfile && <section className="card" aria-labelledby="profile-link-title"><p className="section-kicker">Your record, in one place</p><h2 id="profile-link-title">Your participant profile</h2><p>See your goals, starting answers, uploaded sources, and progress together on your private profile page.</p><Link href="/profile">Open my profile</Link></section>}
      {showLegacyProfile && ((state.trashedGoals?.length ?? 0) > 0 || (state.progress?.length ?? 0) > 0) && <section className="card" aria-labelledby="profile-history-title">
        <h2 id="profile-history-title">Your overall development record</h2>
        <p>Recorded activities remain here when a linked goal moves to Trash. They keep their original self-reported label.</p>
        {(state.progress ?? []).length > 0 && <div className="saved-list"><h3>Progress history</h3>{(state.progress ?? []).map((entry) => <div className="item" key={entry.id}><p>{entry.wording} · {entry.value} {entry.unit}</p><small>{entry.activityDate} · Self-reported · Linked to {entry.goalIds.filter((id) => state.goals.some((goal) => goal.id === id)).length} active goal{entry.goalIds.filter((id) => state.goals.some((goal) => goal.id === id)).length === 1 ? '' : 's'}</small></div>)}</div>}
        {(state.trashedGoals ?? []).length > 0 && <div className="saved-list"><h3>Goal Trash</h3>{(state.trashedGoals ?? []).map((goal) => <div className="item" key={goal.id}><p>{goal.title}</p><small>{goal.restorable ? `Restorable until ${new Date(goal.purgeAfter).toLocaleDateString()}` : 'Restore period ended; awaiting removal'} · {goal.linkedProgressCount} linked progress {goal.linkedProgressCount === 1 ? 'entry' : 'entries'} retained in your profile</small><button type="button" className="secondary" disabled={busy || !goal.restorable} onClick={() => void run(async () => {
          await requestJson(`/api/goals/${goal.id}/restore`, { method: 'POST' });
          if (!await refreshAfterSave()) return 'Goal restored, but the view could not reload. Please refresh.';
        }, 'Goal restored. Choose a priority if desired; old plans still need review.')}>Restore goal</button></div>)}</div>}
      </section>}

      <section className="card" aria-labelledby="document-title">
        <h2 id="document-title"><span className="number">2</span> Upload a source document</h2>
        <p className="notice">Use fictional test files only. This demo supports email files. You will select the exact passage to review. Confirming it here does not verify an outside organization or prove compliance.</p>
        <form onSubmit={(event) => {
          event.preventDefault();
          const input = event.currentTarget.elements.namedItem('file') as HTMLInputElement;
          const file = input.files?.[0];
          if (!file) return;
          void run(async () => {
            const id = pendingId('document', await fileSignature(file));
            const form = new FormData(); form.set('file', file);
            const saved = await requestJson<Document>('/api/documents', { method: 'POST', headers: { 'idempotency-key': id }, body: form });
            pendingRequests.current.delete('document');
            const reloaded = await refreshAfterSave();
            let opened = true;
            try { await openDocument(saved.id); }
            catch { opened = false; }
            input.value = '';
            if (!reloaded && !opened) return 'Document saved, but the list could not reload and the document could not open. Please refresh the page.';
            if (!reloaded) return 'Document saved, but the list could not reload. Please refresh the page.';
            if (!opened) return 'Document saved, but it could not open. Please select it again.';
          }, 'Private document saved.');
        }}>
          <label htmlFor="file">Email file (.eml, up to 2 MB)</label>
          <div className="inline"><input id="file" name="file" type="file" accept=".eml,message/rfc822" required /><button disabled={busy}>Upload</button></div>
        </form>
        {state.documents.length > 0 && <div className="saved-list"><label htmlFor="saved-document">Review a saved document</label><select id="saved-document" value={documentId} onChange={(event) => { if (event.target.value) void run(() => openDocument(event.target.value), 'Document opened.'); }}><option value="">Choose a document</option>{state.documents.map((document) => <option key={document.id} value={document.id}>{document.filename}</option>)}</select></div>}
        {documentId && state.documents.some((document) => document.id === documentId) && <button type="button" className="secondary" disabled={busy} onClick={() => {
          if (!window.confirm('Move this document to Trash for 30 days? Removing the app copy does not cancel any outside obligation. Plans using it will need review.')) return;
          void run(async () => {
            await requestJson(`/api/documents/${documentId}/trash`, { method: 'POST' });
            setDocumentId(''); setDocumentText(''); setPassage(''); setRequirementId(''); setDraftId('');
            if (!await refreshAfterSave()) return 'Document moved to Trash, but the list could not reload. Please refresh the page.';
          }, 'Document moved to Trash. The outside obligation still exists.');
        }}>Move document to Trash</button>}
        {trashedDocuments.length > 0 && <div className="saved-list"><h3>Document Trash</h3>{trashedDocuments.map((document) => <div className="item" key={document.id}><p>{document.filename}</p><small>{document.restorable === false ? 'Restore period ended; awaiting removal' : `Restorable until ${new Date(document.purgeAfter).toLocaleDateString()}`}</small><button type="button" className="secondary" disabled={busy || document.restorable === false} onClick={() => void run(async () => {
          await requestJson(`/api/documents/${document.id}/restore`, { method: 'POST' });
          if (!await refreshAfterSave()) return 'Document restored, but the list could not reload. Please refresh the page.';
        }, 'Document restored. Review its requirements again before planning.')}>Restore document</button></div>)}</div>}
        {documentText && <div className="source-box"><label htmlFor="source-text">Highlight the exact requirement passage</label><textarea id="source-text" ref={sourceRef} value={documentText} readOnly rows={9} /><button type="button" className="secondary" onClick={() => {
          const field = sourceRef.current;
          if (field) setPassage(field.value.slice(field.selectionStart, field.selectionEnd).trim());
        }}>Use highlighted passage</button></div>}
      </section>

      <section className="card" aria-labelledby="requirement-title">
        <h2 id="requirement-title"><span className="number">3</span> Review the requirement</h2>
        <p>Choose wording from the uploaded document. Unreadable words need a clearer source.</p>
        <form onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            const id = pendingId('requirement', JSON.stringify({ sourceId: documentId, passage: passage.trim(), claimKind }));
            const selected = await requestJson<Requirement>('/api/requirements', { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': id }, body: JSON.stringify({ sourceId: documentId, passage, claimKind }) });
            pendingRequests.current.delete('requirement');
            if (selected.status === 'PARTICIPANT_CONFIRMED') setRequirementId(selected.id);
            if (!await refreshAfterSave()) return 'Passage saved, but the list could not reload. Please refresh the page.';
          }, 'Passage saved for review.');
        }}>
          <label htmlFor="passage">Selected passage</label>
          <textarea id="passage" value={passage} onChange={(event) => setPassage(event.target.value)} rows={4} required />
          <label htmlFor="claim-kind">What does this passage show?</label><select id="claim-kind" value={claimKind} onChange={(event) => setClaimKind(event.target.value as typeof claimKind)}><option value="REQUIREMENT">A stated requirement</option><option value="ENROLLMENT">Enrollment, not completion</option><option value="INVITATION">An invitation, not employment</option><option value="OTHER">Another source statement</option></select>
          <button disabled={busy || !documentId}>Save passage for review</button>
        </form>
        <div className="saved-list">{state.requirements.map((requirement) => <div className="item" key={requirement.id}><p>{requirement.statement || 'Wording removed'}</p><small>{(requirement.claimKind ?? 'REQUIREMENT').replaceAll('_', ' ').toLowerCase()} · {requirement.status.replaceAll('_', ' ').toLowerCase()}</small>{requirement.status === 'AWAITING_PARTICIPANT_REVIEW' && <button className="secondary" disabled={busy} onClick={() => void run(async () => {
          await requestJson(`/api/requirements/${requirement.id}/confirm`, { method: 'POST' });
          setRequirementId(requirement.id);
          if (!await refreshAfterSave()) return 'Requirement confirmed, but the list could not reload. Please refresh the page.';
        }, 'Requirement confirmed by you. This is not outside verification.')}>Confirm this passage</button>}{requirement.status === 'NEEDS_CLARIFICATION' && <p className="hint">Please upload a clearer source or seek clarification. This cannot go into an approved plan yet.</p>}{requirement.status === 'SOURCE_REMOVED' && <p className="hint">Source removed—needs a new document. The outside obligation may still apply.</p>}{!['CORRECTED', 'SOURCE_REMOVED'].includes(requirement.status) && <button type="button" className="secondary" disabled={busy} onClick={() => { setCorrectionId(requirement.id); setCorrectionPassage(requirement.statement); }}>Correct or remove extraction</button>}{correctionId === requirement.id && <div><label htmlFor={`correction-${requirement.id}`}>Replacement wording from the same source</label><textarea id={`correction-${requirement.id}`} value={correctionPassage} onChange={(event) => setCorrectionPassage(event.target.value)} rows={3} /><div className="inline"><button type="button" disabled={busy} onClick={() => void run(async () => {
          await requestJson(`/api/requirements/${requirement.id}/correct`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ passage: correctionPassage }) });
          setCorrectionId(''); setRequirementId(''); setDraftId('');
          if (!await refreshAfterSave()) return 'Extraction corrected, but the list could not reload. Please refresh the page.';
        }, 'Extraction corrected. Review the replacement before planning.')}>Save correction</button><button type="button" className="secondary" disabled={busy} onClick={() => {
          if (!window.confirm('Remove this extracted requirement? Plans using it will need review. The uploaded document will remain.')) return;
          void run(async () => {
            await requestJson(`/api/requirements/${requirement.id}/correct`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ passage: null }) });
            setCorrectionId(''); setRequirementId(''); setDraftId('');
            if (!await refreshAfterSave()) return 'Extraction removed, but the list could not reload. Please refresh the page.';
          }, 'Extraction removed. The document remains.');
        }}>Remove extraction</button></div></div>}</div>)}</div>
      </section>

      <section className="card" aria-labelledby="plan-title">
        <h2 id="plan-title"><span className="number">4</span> Review and approve a plan</h2>
        {state.goals.length > 1 && <div className="coordination-form"><p>For a coordinated plan, select all goals and confirmed source passages it should cover. Link each passage to a selected goal above first. A goal without a document can still have a chosen next step; its formal requirements stay unknown.</p><div className="coordination-fields"><fieldset><legend>Goals in this plan</legend>{state.goals.map((goal) => <label className="coordination-check" key={goal.id}><input type="checkbox" checked={planGoalIds.includes(goal.id)} onChange={() => setPlanGoalIds((ids) => toggleId(ids, goal.id))} />{goal.title}</label>)}</fieldset><fieldset><legend>Confirmed passages in this plan</legend>{confirmed.map((requirement) => <label className="coordination-check" key={requirement.id}><input type="checkbox" checked={planRequirementIds.includes(requirement.id)} onChange={() => setPlanRequirementIds((ids) => toggleId(ids, requirement.id))} />{requirement.statement}</label>)}</fieldset></div></div>}
        <div className="inline"><label htmlFor="plan-requirement">Confirmed requirement</label><select id="plan-requirement" value={requirementId} onChange={(event) => setRequirementId(event.target.value)}><option value="">Choose one</option>{confirmed.map((requirement) => <option key={requirement.id} value={requirement.id}>{requirement.statement.slice(0, 80)}</option>)}</select><button disabled={busy || (planGoalIds.length ? planRequirementIds.length === 0 : !goalId || !requirementId)} onClick={() => void run(async () => {
          const payload = planGoalIds.length ? { goalIds: planGoalIds, requirementIds: planRequirementIds } : { goalId, requirementId };
          const id = pendingId('draft', JSON.stringify(payload));
          const plan = await requestJson<Plan>('/api/plans/draft', { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': id }, body: JSON.stringify(payload) });
          pendingRequests.current.delete('draft');
          setDraftId(plan.id); setSteps(plan.content.steps || []);
          if (!await refreshAfterSave()) return 'Draft saved, but the list could not reload. Please refresh the page.';
        }, 'Draft saved. Review each step before approving.')}>Create draft</button></div>
        {draftId && <div className="plan-steps"><h3>Draft steps</h3>{steps.map((step, index) => <label key={`${draftId}-${index}`}>Step {index + 1}<textarea value={step} onChange={(event) => setSteps((current) => current.map((value, number) => number === index ? event.target.value : value))} rows={3} /></label>)}<PlanGuidance key={draftId} canAdd={!busy && steps.length < 10} onAdd={(step) => setSteps((current) => [...current, step])} /><button disabled={busy} onClick={() => void run(async () => {
          const id = pendingId('approval', JSON.stringify({ draftId, steps: steps.map((step) => step.trim()) }));
          await requestJson(`/api/plans/${draftId}/approve`, { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': id }, body: JSON.stringify({ steps }) });
          pendingRequests.current.delete('approval');
          setDraftId('');
          if (!await refreshAfterSave()) return 'Plan approved, but the list could not reload. Please refresh the page.';
        }, 'Plan approved and saved.')}>Approve this plan</button></div>}
        {approved && <div className="approved"><h3>Approved plan, version {approved.version}</h3><p><strong>Goals:</strong> {(approved.goalIds ?? (approved.goalId ? [approved.goalId] : [])).map((id) => state.goals.find((goal) => goal.id === id)?.title ?? 'Goal no longer active').join('; ')}</p><p><strong>Requirement sources:</strong> {approved.requirements?.map((entry) => entry.sourceFilename).filter(Boolean).join('; ') || approved.sourceFilename || 'None shown'}</p><ol>{(approved.content.steps || []).map((step, index) => <li key={index}>{step}</li>)}</ol><p>This is the version you approved. An uploaded document and participant confirmation are not outside verification.</p></div>}
        {state.plans.filter((plan) => plan.status === 'NEEDS_REVIEW').map((plan) => <div className="notice" key={plan.id}><h3>Plan version {plan.version} needs review</h3><p>This version is history. Review the changed intake answer or document and approve a new draft.</p></div>)}
      </section>
      {showLegacyProfile && <section className="card" aria-labelledby="record-title">
        <p className="section-kicker">Take your history with you</p>
        <h2 id="record-title">Download your selected record</h2>
        <p>Choose only what you want to include. Preview the exact text before saving it to your device. Uploaded documents and self-reported progress keep their separate evidence labels. This download is a personal copy, not outside verification.</p>
        <div className="record-options">
          <fieldset><legend>Goals</legend>{state.goals.length ? state.goals.map((goal) => <label className="coordination-check" key={goal.id}><input type="checkbox" checked={recordGoalIds.includes(goal.id)} onChange={() => { setRecordPreview(''); setRecordGoalIds((ids) => toggleId(ids, goal.id)); }} />{goal.title}</label>) : <p>No active goals yet.</p>}</fieldset>
          <fieldset><legend>Self-reported progress</legend>{state.progress?.length ? state.progress.map((entry) => <label className="coordination-check" key={entry.id}><input type="checkbox" checked={recordProgressIds.includes(entry.id)} onChange={() => { setRecordPreview(''); setRecordProgressIds((ids) => toggleId(ids, entry.id)); }} />{entry.wording} · {entry.activityDate}</label>) : <p>No progress entries yet.</p>}</fieldset>
          <fieldset><legend>Uploaded documents</legend>{state.documents.length ? state.documents.map((document) => <label className="coordination-check" key={document.id}><input type="checkbox" checked={recordDocumentIds.includes(document.id)} onChange={() => { setRecordPreview(''); setRecordDocumentIds((ids) => toggleId(ids, document.id)); }} />{document.filename}</label>) : <p>No active documents yet.</p>}</fieldset>
        </div>
        <div className="record-actions"><button type="button" className="secondary" disabled={busy || !(recordGoalIds.length || recordProgressIds.length || recordDocumentIds.length)} onClick={() => void run(async () => {
          setRecordPreview('');
          setRecordPreview(await prepareRecord());
        }, 'Record preview is ready. Check it before downloading.')}>Preview selected record</button>
        <button type="button" disabled={busy || !recordPreview} onClick={() => void run(async () => {
          const current = await prepareRecord();
          if (current !== recordPreview) {
            setRecordPreview(current);
            return 'Your records changed. Review the new preview before downloading.';
          }
          const url = URL.createObjectURL(new Blob([current], { type: 'text/plain;charset=utf-8' }));
          const link = document.createElement('a');
          link.href = url;
          link.download = `virtual-caseworker-record-${new Date().toISOString().slice(0, 10)}.txt`;
          document.body.append(link);
          link.click();
          link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        }, 'Your selected record was prepared for download.')}>Download this record</button></div>
        {recordPreview && <div className="record-preview"><label htmlFor="record-preview-text">Your selected record preview</label><textarea id="record-preview-text" value={recordPreview} readOnly rows={14} /><p className="hint">A copy saved to your device is outside this app’s Trash and deletion controls.</p></div>}
      </section>}
    </div>
  );
}
