'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import GoalChooser from './goal-chooser';
import Intake from './intake';

type Goal = { id: string; title: string };
type Document = { id: string; filename: string };
type TrashedDocument = { id: string; filename: string; purgeAfter: string; restorable?: boolean };
type Requirement = { id: string; sourceDocumentId: string; statement: string; status: string };
type Plan = { id: string; version: number; status: string; content: { steps?: string[] }; goalId?: string | null; sourceFilename?: string | null };
type State = { goals: Goal[]; documents: Document[]; trashedDocuments: TrashedDocument[]; requirements: Requirement[]; plans: Plan[] };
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

export default function Journey() {
  const [state, setState] = useState<State>(empty);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalId, setGoalId] = useState('');
  const [documentId, setDocumentId] = useState('');
  const [documentText, setDocumentText] = useState('');
  const [passage, setPassage] = useState('');
  const [requirementId, setRequirementId] = useState('');
  const [correctionId, setCorrectionId] = useState('');
  const [correctionPassage, setCorrectionPassage] = useState('');
  const [draftId, setDraftId] = useState('');
  const [steps, setSteps] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(false);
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
    const currentPlan = next.plans.find((plan) => plan.status === 'DRAFT') || next.plans.find((plan) => plan.status === 'APPROVED');
    const planGoal = next.goals.find((goal) => goal.id === currentPlan?.goalId);
    setGoalId((current) => current || planGoal?.id || next.goals[0]?.id || '');
    setRequirementId((current) => current || next.requirements.find((r) => r.status === 'PARTICIPANT_CONFIRMED')?.id || '');
    const draft = next.plans.find((p) => p.status === 'DRAFT');
    if (draft) { setDraftId(draft.id); setSteps(draft.content.steps || []); }
  }, []);

  async function refresh() {
    const next = await requestJson<State>('/api/state');
    applyState(next);
  }

  useEffect(() => {
    void requestJson<State>('/api/state').then(applyState).catch((caught) => setFeedback({ kind: 'error', text: caught.message }));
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

  const confirmed = state.requirements.filter((r) => r.status === 'PARTICIPANT_CONFIRMED');
  const approved = state.plans.find((p) => p.status === 'APPROVED');
  const trashedDocuments = state.trashedDocuments ?? [];

  return (
    <div className="journey">
      {feedback && <p className={feedback.kind} role={feedback.kind === 'error' ? 'alert' : 'status'}>{feedback.text}</p>}

      <Intake />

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
            const id = pendingId('requirement', JSON.stringify({ sourceId: documentId, passage: passage.trim() }));
            const selected = await requestJson<Requirement>('/api/requirements', { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': id }, body: JSON.stringify({ sourceId: documentId, passage }) });
            pendingRequests.current.delete('requirement');
            if (selected.status === 'PARTICIPANT_CONFIRMED') setRequirementId(selected.id);
            if (!await refreshAfterSave()) return 'Passage saved, but the list could not reload. Please refresh the page.';
          }, 'Passage saved for review.');
        }}>
          <label htmlFor="passage">Selected passage</label>
          <textarea id="passage" value={passage} onChange={(event) => setPassage(event.target.value)} rows={4} required />
          <button disabled={busy || !documentId}>Save passage for review</button>
        </form>
        <div className="saved-list">{state.requirements.map((requirement) => <div className="item" key={requirement.id}><p>{requirement.statement || 'Wording removed'}</p><small>{requirement.status.replaceAll('_', ' ').toLowerCase()}</small>{requirement.status === 'AWAITING_PARTICIPANT_REVIEW' && <button className="secondary" disabled={busy} onClick={() => void run(async () => {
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
        <div className="inline"><label htmlFor="plan-requirement">Confirmed requirement</label><select id="plan-requirement" value={requirementId} onChange={(event) => setRequirementId(event.target.value)}><option value="">Choose one</option>{confirmed.map((requirement) => <option key={requirement.id} value={requirement.id}>{requirement.statement.slice(0, 80)}</option>)}</select><button disabled={busy || !goalId || !requirementId} onClick={() => void run(async () => {
          const id = pendingId('draft', JSON.stringify({ goalId, requirementId }));
          const plan = await requestJson<Plan>('/api/plans/draft', { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': id }, body: JSON.stringify({ goalId, requirementId }) });
          pendingRequests.current.delete('draft');
          setDraftId(plan.id); setSteps(plan.content.steps || []);
          if (!await refreshAfterSave()) return 'Draft saved, but the list could not reload. Please refresh the page.';
        }, 'Draft saved. Review each step before approving.')}>Create draft</button></div>
        {draftId && <div className="plan-steps"><h3>Draft steps</h3>{steps.map((step, index) => <label key={`${draftId}-${index}`}>Step {index + 1}<textarea value={step} onChange={(event) => setSteps((current) => current.map((value, number) => number === index ? event.target.value : value))} rows={3} /></label>)}<button disabled={busy} onClick={() => void run(async () => {
          const id = pendingId('approval', JSON.stringify({ draftId, steps: steps.map((step) => step.trim()) }));
          await requestJson(`/api/plans/${draftId}/approve`, { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': id }, body: JSON.stringify({ steps }) });
          pendingRequests.current.delete('approval');
          setDraftId('');
          if (!await refreshAfterSave()) return 'Plan approved, but the list could not reload. Please refresh the page.';
        }, 'Plan approved and saved.')}>Approve this plan</button></div>}
        {approved && <div className="approved"><h3>Approved plan, version {approved.version}</h3><p><strong>Goal:</strong> {state.goals.find((goal) => goal.id === approved.goalId)?.title || 'Goal no longer active'}</p>{approved.sourceFilename && <p><strong>Requirement source:</strong> {approved.sourceFilename}</p>}<ol>{(approved.content.steps || []).map((step, index) => <li key={index}>{step}</li>)}</ol><p>This is the version you approved.</p></div>}
        {state.plans.filter((plan) => plan.status === 'NEEDS_REVIEW').map((plan) => <div className="notice" key={plan.id}><h3>Plan version {plan.version} needs review</h3><p>This version is history. Review the changed intake answer or document and approve a new draft.</p></div>)}
      </section>
    </div>
  );
}
