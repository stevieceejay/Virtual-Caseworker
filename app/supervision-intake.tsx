'use client';

import { useEffect, useRef, useState } from 'react';

type Answer = { key: string; text: string; skipCount: number; confirmed: boolean };
export type IntakeState = { answers: Answer[]; confirmed: boolean; nextQuestionKey: string | null };
type Goal = { id: string; title: string };
type Document = { id: string; filename: string; clarificationRequestedAt?: string | null; clarificationNote?: string | null;
  readingReviewStatus?: string; readingRouteReason?: string | null; readingReviewConsentAt?: string | null;
  directoryCheckResult?: string | null; directoryId?: string | null; directoryCheckedAt?: string | null };
type Requirement = { id: string; sourceDocumentId: string; statement: string; status: string; claimKind?: string };
type RecordState = { goals: Goal[]; documents: Document[]; requirements: Requirement[] };
type Stage = 'welcome' | 'supervision' | 'system' | 'document' | 'upload' | 'source' | 'goals' | 'support' | 'review';

const supervisionChoices = ['Parole', 'Probation', 'Both', 'Another type', 'I’m not sure', 'No', 'Prefer not to say'];
const systemChoices = ['Juvenile system', 'Adult system', 'Both', 'I’m not sure', 'Prefer not to say'];
const documentChoices = ['Upload a copy', 'I’ll add it later', 'I need help finding it', 'I’m not sure which document to use'];
const goalChoices = ['Work toward completing supervision', 'Education', 'Work', 'Driver’s license', 'Well-being or recovery', 'Family', 'Something else', 'I’m still deciding'];
const supportChoices = ['Reminders', 'Transportation', 'Understanding a document', 'Education or work', 'Well-being or recovery', 'Something else', 'I’m not sure yet', 'No help needed right now'];
const blankRecords: RecordState = { goals: [], documents: [], requirements: [] };
const possibleTimelineLines = (text: string) => text.split(/\r?\n/).map((line) => line.trim()).filter((line) => /\b(start|end|term|until|through|months?|years?)\b/i.test(line)).slice(0, 4);

async function requestJson<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try { response = await fetch(path, options); }
  catch { throw new Error(options?.method === 'POST' ? 'Could not confirm whether this saved. Retry or refresh to check.' : 'Your information could not be loaded. Please try again.'); }
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error || 'This could not be saved. Please try again.');
  if (!body) throw new Error('Could not confirm the result. Refresh before creating another entry.');
  return body as T;
}

const answerFor = (state: IntakeState, key: string) => state.answers.find((answer) => answer.key === key)?.text ?? '';
const supervisionReported = (value: string) => !['No', 'Prefer not to say'].includes(value);

function resumeStage(intake: IntakeState, records: RecordState): Stage {
  const supervision = answerFor(intake, 'supervision_type');
  if (!supervision) return 'welcome';
  if (supervisionReported(supervision) && supervision !== 'I’m not sure' && !answerFor(intake, 'supervision_system')) return 'system';
  if (supervisionReported(supervision) && !answerFor(intake, 'supervision_document')) return 'document';
  if (answerFor(intake, 'supervision_document') === 'Upload a copy' && !records.requirements.some((item) => item.status === 'PARTICIPANT_CONFIRMED')) return 'upload';
  if (!records.goals.length && !answerFor(intake, 'support')) return 'goals';
  if (!answerFor(intake, 'support')) return 'support';
  return 'review';
}

export default function SupervisionIntake({ initial, onComplete }: { initial: IntakeState; onComplete: () => void }) {
  const [intake, setIntake] = useState(initial);
  const [records, setRecords] = useState<RecordState>(blankRecords);
  const [stage, setStage] = useState<Stage>('welcome');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [selectedGoals, setSelectedGoals] = useState<string[]>([]);
  const [customGoal, setCustomGoal] = useState('');
  const [selectedSupport, setSelectedSupport] = useState<string[]>([]);
  const [supportTarget, setSupportTarget] = useState('');
  const [supportWords, setSupportWords] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [sourceId, setSourceId] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [sourceUnclear, setSourceUnclear] = useState(false);
  const [reviewTimelines, setReviewTimelines] = useState<{ filename: string; lines: string[] }[]>([]);
  const [passage, setPassage] = useState('');
  const [correctionId, setCorrectionId] = useState('');
  const [correctionPassage, setCorrectionPassage] = useState('');
  const [sourceIssue, setSourceIssue] = useState(false);
  const [sourceIssueNote, setSourceIssueNote] = useState('');
  const sourceRef = useRef<HTMLTextAreaElement>(null);
  const requestIds = useRef(new Map<string, string>());

  useEffect(() => {
    void requestJson<RecordState>('/api/state').then((next) => {
      setRecords(next);
      setStage(resumeStage(initial, next));
      const support = answerFor(initial, 'support');
      setSelectedSupport(supportChoices.filter((choice) => support.split('\n')[0]?.split('; ').includes(choice)));
      setSupportTarget(support.split('\n').find((line) => line.startsWith('For: '))?.slice(5) || '');
      setSupportWords(support.split('\nYour words: ')[1] || '');
      setReady(true);
    }).catch((error) => { setFeedback(error.message); setReady(true); });
  }, [initial]);

  useEffect(() => {
    if (stage !== 'review' || !records.documents.length) return;
    let active = true;
    void Promise.all(records.documents.map(async (item) => {
      const result = item.id === sourceId && sourceText
        ? { text: sourceText }
        : await requestJson<{ text: string }>(`/api/documents/${item.id}/text`);
      return { filename: item.filename, lines: possibleTimelineLines(result.text) };
    })).then((items) => { if (active) setReviewTimelines(items); })
      .catch(() => { if (active) setReviewTimelines([]); });
    return () => { active = false; };
  }, [stage, records.documents, sourceId, sourceText]);

  async function act(action: () => Promise<void>) {
    setBusy(true); setFeedback('');
    try { await action(); }
    catch (error) { setFeedback(error instanceof Error ? error.message : 'Something went wrong. Please try again.'); }
    finally { setBusy(false); }
  }

  async function saveAnswer(key: string, value: string) {
    const next = await requestJson<IntakeState>('/api/intake', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'answer', questionKey: key, text: value }),
    });
    setIntake(next);
  }

  async function refreshRecords() {
    const next = await requestJson<RecordState>('/api/state');
    setRecords(next);
    return next;
  }

  const supervision = answerFor(intake, 'supervision_type');
  const system = answerFor(intake, 'supervision_system');
  const documentChoice = answerFor(intake, 'supervision_document');
  const source = records.documents.find((item) => item.id === sourceId) || records.documents[0];
  const conditions = records.requirements.filter((item) => records.documents.some((document) => document.id === item.sourceDocumentId) && item.status !== 'CORRECTED');
  const sourceConditions = conditions.filter((item) => item.sourceDocumentId === source?.id);
  const supportTargets = [
    ...records.goals.map((item) => `Goal: ${item.title}`),
    ...conditions.map((item) => `Document passage: ${item.statement.slice(0, 90)}`),
  ];
  const timelineLines = possibleTimelineLines(sourceText);
  const visibleReviewTimelines = reviewTimelines.length ? reviewTimelines : source && sourceText
    ? [{ filename: source.filename, lines: timelineLines }]
    : [];
  const toggle = (list: string[], value: string) => list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

  async function openSource(id: string) {
    const result = await requestJson<{ text: string; needsClarification: boolean }>(`/api/documents/${id}/text`);
    setSourceId(id); setSourceText(result.text); setSourceUnclear(result.needsClarification);
    setCorrectionId(''); setCorrectionPassage(''); setSourceIssue(false); setSourceIssueNote('');
    setStage('source');
  }

  return <section className="card intake-card guided-intake" aria-labelledby="guided-title">
    <div className="intake-masthead"><div className="intake-monogram" aria-hidden="true">VC</div><div className="intake-identity"><span>Virtual Caseworker</span><small>Participant development record</small></div><span className="intake-form-number">Intake · Form 01</span></div>
    {!ready ? <p className="intake-loading">Preparing your intake…</p> : <div className="guided-sheet">
      {feedback && <p role="alert" className="error">{feedback}</p>}
      {stage === 'welcome' && <>
        <p className="intake-overline">For people returning to their communities after incarceration</p>
        <h2 id="guided-title">Welcome. Let’s build your path forward.</h2>
        <p>Virtual Caseworker helps you understand what is expected, keep the records that matter, and take steps toward goals you choose. You stay in control of what you share and approve your plan.</p>
        <p>We’ll start with a few questions, then help you review any documents you add.</p>
        <button type="button" onClick={() => setStage('supervision')}>Begin my intake</button>
      </>}
      {stage === 'supervision' && <>
        <p className="intake-overline">Your starting point · Question 01</p>
        <h2 id="guided-title">Are you currently on parole, probation, or another type of supervision?</h2>
        <p>This helps us know which documents to ask about. You can change your answer later.</p>
        <div className="guided-choices">{supervisionChoices.map((choice) => <button key={choice} type="button" className={supervision === choice ? 'choice selected' : 'choice'} disabled={busy} onClick={() => void act(async () => { await saveAnswer('supervision_type', choice); setStage(choice === 'No' || choice === 'Prefer not to say' ? 'goals' : choice === 'I’m not sure' ? 'document' : 'system'); })}>{choice}</button>)}</div>
        <button type="button" className="secondary" onClick={() => setStage('welcome')}>Back</button>
      </>}
      {stage === 'system' && <>
        <p className="intake-overline">Your starting point · Question 02</p>
        <h2 id="guided-title">Is your current supervision through the juvenile system, the adult system, or both?</h2>
        <p>If you have more than one set of conditions, we’ll keep their documents separate. You can choose “I’m not sure.”</p>
        <div className="guided-choices">{systemChoices.map((choice) => <button key={choice} type="button" className={system === choice ? 'choice selected' : 'choice'} disabled={busy} onClick={() => void act(async () => { await saveAnswer('supervision_system', choice); setStage('document'); })}>{choice}</button>)}</div>
        <button type="button" className="secondary" onClick={() => setStage('supervision')}>Back</button>
      </>}
      {stage === 'document' && <>
        <p className="intake-overline">Your documents · Question 03</p>
        <h2 id="guided-title">Do you have a copy of your supervision conditions?</h2>
        <p>You can add a photo, saved email, PDF, or document. We’ll show you what we can read and ask you to review it. If you don’t have a copy yet, you can still work on your goals.</p>
        <div className="guided-choices">{documentChoices.map((choice) => <button key={choice} type="button" className={documentChoice === choice ? 'choice selected' : 'choice'} disabled={busy} onClick={() => void act(async () => { await saveAnswer('supervision_document', choice); setStage(choice === 'Upload a copy' ? 'upload' : 'goals'); })}>{choice}</button>)}</div>
        <button type="button" className="secondary" onClick={() => setStage(supervision === 'I’m not sure' ? 'supervision' : 'system')}>Back</button>
      </>}
      {stage === 'upload' && <>
        <p className="intake-overline">Your documents · Upload</p>
        <h2 id="guided-title">Add your supervision document</h2>
        <p>Upload a saved email, PDF, Word document, PNG, or JPEG. The file stays private to your account. An uploaded copy is not outside verification.</p>
        <label htmlFor="guided-file">Choose a file</label><input id="guided-file" type="file" accept=".eml,.pdf,.docx,.png,.jpg,.jpeg" onChange={(event) => { setFile(event.target.files?.[0] || null); requestIds.current.delete('upload'); }} />
        <div className="guided-actions"><button type="button" disabled={busy || !file} onClick={() => void act(async () => {
          const chosen = file!;
          const id = requestIds.current.get('upload') || crypto.randomUUID(); requestIds.current.set('upload', id);
          const form = new FormData(); form.set('file', chosen);
          const saved = await requestJson<Document>('/api/documents', { method: 'POST', headers: { 'idempotency-key': id }, body: form });
          requestIds.current.delete('upload');
          await refreshRecords();
          try { await openSource(saved.id); } catch { setSourceId(saved.id); setSourceText(''); setSourceUnclear(true); setFeedback('The file was saved, but we could not read it clearly. Try a clearer copy or continue to goals.'); setStage('source'); }
        })}>Upload and review</button><button type="button" className="secondary" onClick={() => setStage('goals')}>I’ll add it later</button></div>
        {records.documents.length > 0 && <div className="guided-saved"><h3>Documents already saved</h3>{records.documents.map((item) => <button type="button" className="secondary" key={item.id} onClick={() => void act(() => openSource(item.id))}>{item.filename}</button>)}</div>}
      </>}
      {stage === 'source' && <>
        <p className="intake-overline">Your documents · Source review</p>
        <h2 id="guided-title">Let’s review what your document says.</h2>
        <p><strong>Uploaded copy:</strong> {source?.filename || 'Document saved'} · Participant review is not outside verification.</p>
        {source?.readingReviewStatus === 'HUMAN_REVIEW_PENDING' && <p className="notice">A human needs to check this document reading. {source.readingRouteReason || ''} Its requirements cannot support an approved plan while review is pending.</p>}
        {source?.readingReviewStatus === 'HUMAN_REVIEW_PENDING' && <div className="notice">
          <p>Only you can choose whether the owner and individually named PTK reviewers may open this copy to check its reading and compare its claimed source with an official public directory. A directory match does not verify the document. This does not share it with other service providers.</p>
          {source.readingReviewConsentAt ? <button type="button" className="secondary" disabled={busy} onClick={() => void act(async () => {
            await requestJson(`/api/documents/${source.id}/review-access`, { method: 'DELETE' }); await refreshRecords();
          })}>Remove reviewer access while pending</button> : <button type="button" className="secondary" disabled={busy} onClick={() => void act(async () => {
            await requestJson(`/api/documents/${source.id}/review-access`, { method: 'POST' }); await refreshRecords();
          })}>Allow named reviewers to check this copy</button>}
        </div>}
        {source?.readingReviewStatus === 'HUMAN_REVIEW_REJECTED' && <p className="notice">A reviewer requested a clearer copy. The document remains available, but its requirements need clarification.</p>}
        {source?.readingReviewStatus === 'HUMAN_REVIEWED' && <p className="notice">A human checked the words read from this copy. Please review each passage yourself. This does not verify the document&apos;s issuer or an outside requirement.</p>}
        {source?.directoryCheckResult && <p className="notice">Official directory check: {source.directoryCheckResult === 'MATCH' ? 'a claimed source matched the directory' : source.directoryCheckResult === 'MISMATCH' ? 'a claimed source differed from the directory' : 'this claim could not be checked in a public directory'}. This does not verify who issued your document or whether its conditions are current.</p>}
        {source?.clarificationRequestedAt && <p className="notice">You reported that this file was read incorrectly. Its passages need clarification and cannot support a plan. Add a clearer copy when you have one.{source.clarificationNote ? ` Your note: ${source.clarificationNote}` : ''}</p>}
        {source && <p><a href={`/api/documents/${source.id}/file`} download>Open the original file to compare wording</a></p>}
        <div className="guided-review-grid"><div><h3>Possible timeline wording</h3>{timelineLines.length ? <ul>{timelineLines.map((line, index) => <li key={index}>{line}</li>)}</ul> : <p>We couldn’t find a clear date in this document.</p>}<small>Compare these lines with the original file. They are not confirmed dates.</small></div><div><h3>Conditions from this document</h3>{sourceConditions.length ? <ul>{sourceConditions.map((item) => <li key={item.id}>{item.statement} <small>{item.status.replaceAll('_', ' ').toLowerCase()}</small>{item.status === 'AWAITING_PARTICIPANT_REVIEW' && <button type="button" className="secondary" disabled={busy} onClick={() => void act(async () => { await requestJson(`/api/requirements/${item.id}/confirm`, { method: 'POST' }); await refreshRecords(); })}>This matches the document</button>}<button type="button" className="secondary" disabled={busy} onClick={() => { setCorrectionId(item.id); setCorrectionPassage(item.statement); setSourceIssue(false); }}>Correct or remove this passage</button>{correctionId === item.id && <div className="guided-correction"><label htmlFor={`guided-correction-${item.id}`}>Replacement words from this same document</label><textarea id={`guided-correction-${item.id}`} value={correctionPassage} onChange={(event) => setCorrectionPassage(event.target.value)} rows={3} /><p className="hint">Compare with the original file. A replacement must appear in the uploaded text and will need your review again. Removing this passage does not cancel an outside obligation.</p><div className="guided-actions"><button type="button" disabled={busy || correctionPassage.trim().length < 12} onClick={() => void act(async () => { await requestJson(`/api/requirements/${item.id}/correct`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ passage: correctionPassage }) }); await refreshRecords(); setCorrectionId(''); setCorrectionPassage(''); })}>Save correction</button><button type="button" className="secondary" disabled={busy} onClick={() => void act(async () => { await requestJson(`/api/requirements/${item.id}/correct`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ passage: null }) }); await refreshRecords(); setCorrectionId(''); setCorrectionPassage(''); })}>Remove this extraction</button><button type="button" className="secondary" disabled={busy} onClick={() => setCorrectionId('')}>Cancel</button></div></div>}</li>)}</ul> : <p>No conditions selected yet. Formal conditions remain unknown until you review a source passage.</p>}</div></div>
        {sourceText && <><label htmlFor="guided-source">Exact words read from your uploaded file</label><textarea id="guided-source" ref={sourceRef} value={sourceText} readOnly rows={9} />
          {sourceUnclear && <p className="notice">Some words may be unclear. A clearer copy is needed before this text can support a plan.</p>}
          <button type="button" className="secondary" onClick={() => { const field = sourceRef.current; if (field) setPassage(field.value.slice(field.selectionStart, field.selectionEnd).trim()); }}>Use highlighted passage</button>
          <label htmlFor="guided-passage">Passage to review</label><textarea id="guided-passage" value={passage} onChange={(event) => setPassage(event.target.value)} rows={3} />
          <button type="button" disabled={busy || Boolean(source?.clarificationRequestedAt) || passage.trim().length < 12} onClick={() => void act(async () => { const id = requestIds.current.get('passage') || crypto.randomUUID(); requestIds.current.set('passage', id); await requestJson('/api/requirements', { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': id }, body: JSON.stringify({ sourceId: source!.id, passage, claimKind: 'REQUIREMENT' }) }); requestIds.current.delete('passage'); setPassage(''); await refreshRecords(); })}>Save passage for review</button>
        </>}
        {sourceIssue && !source?.clarificationRequestedAt && <div className="notice"><p>Do not save a guessed condition. If a saved passage is wrong, use its correction action above. If the file text itself is wrong or unreadable, flag this source. Its passages will need clarification, and any plan relying on them will need review. You can continue with goals while the requirement stays unknown.</p><label htmlFor="guided-reading-note">What looks wrong? (optional)</label><textarea id="guided-reading-note" value={sourceIssueNote} maxLength={500} onChange={(event) => setSourceIssueNote(event.target.value)} rows={3} /><button type="button" disabled={busy || !source} onClick={() => void act(async () => { await requestJson(`/api/documents/${source!.id}/clarification`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ note: sourceIssueNote }) }); await refreshRecords(); setSourceIssue(false); setSourceUnclear(true); })}>Mark this file as needing clarification</button></div>}
        <div className="guided-actions"><button type="button" className="secondary" disabled={Boolean(source?.clarificationRequestedAt)} onClick={() => setSourceIssue(true)}>Something was read incorrectly</button><button type="button" className="secondary" onClick={() => setStage('upload')}>I need a clearer copy</button><button type="button" onClick={() => setStage('goals')}>Continue to goals</button></div>
      </>}
      {stage === 'goals' && <>
        <p className="intake-overline">Your path · Goals</p>
        <h2 id="guided-title">What would you like to work toward?</h2>
        <p>Your documented supervision conditions are shown separately. Choose goals that matter to you; you can choose more than one or write your own.</p>
        <div className="guided-choices">{goalChoices.filter((choice) => supervisionReported(supervision) || choice !== 'Work toward completing supervision').map((choice) => <button type="button" key={choice} className={selectedGoals.includes(choice) ? 'choice selected' : 'choice'} aria-pressed={selectedGoals.includes(choice)} onClick={() => setSelectedGoals((list) => toggle(list, choice))}>{choice}</button>)}</div>
        <label htmlFor="guided-goal">Your goal, in your own words</label><input id="guided-goal" value={customGoal} maxLength={160} onChange={(event) => setCustomGoal(event.target.value)} placeholder="Add another goal or describe your own" />
        <div className="guided-actions"><button type="button" disabled={busy || (!selectedGoals.length && customGoal.trim().length < 3)} onClick={() => void act(async () => {
          const titles = [...selectedGoals.filter((choice) => !['Something else', 'I’m still deciding'].includes(choice)), ...(customGoal.trim() ? [customGoal.trim()] : [])];
          if (!titles.length && !selectedGoals.includes('I’m still deciding')) throw new Error('Choose a goal, write your own, or select “I’m still deciding.”');
          for (const title of titles) {
            if (records.goals.some((goal) => goal.title === title)) continue;
            const id = requestIds.current.get(`goal:${title}`) || crypto.randomUUID(); requestIds.current.set(`goal:${title}`, id);
            await requestJson('/api/goals', { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': id }, body: JSON.stringify({ title }) });
            requestIds.current.delete(`goal:${title}`);
          }
          await refreshRecords(); setStage('support');
        })}>Save goals and continue</button><button type="button" className="secondary" onClick={() => setStage('support')}>I’m still deciding</button></div>
      </>}
      {stage === 'support' && <>
        <p className="intake-overline">Your path · Support</p>
        <h2 id="guided-title">Where would support make the biggest difference?</h2>
        <p>Choose a goal or a condition shown in your document, then tell us what help you would like. You can write your own answer or say “I’m not sure yet.”</p>
        {supportTargets.length > 0 && <><label htmlFor="guided-support-target">What is this support for? (optional)</label><select id="guided-support-target" value={supportTarget} onChange={(event) => setSupportTarget(event.target.value)}><option value="">General support</option>{supportTargets.map((target) => <option key={target} value={target}>{target}</option>)}</select></>}
        <div className="guided-choices">{supportChoices.map((choice) => <button type="button" key={choice} className={selectedSupport.includes(choice) ? 'choice selected' : 'choice'} aria-pressed={selectedSupport.includes(choice)} onClick={() => setSelectedSupport((list) => toggle(list, choice))}>{choice}</button>)}</div>
        <label htmlFor="guided-support">In your own words</label><textarea id="guided-support" value={supportWords} maxLength={350} onChange={(event) => setSupportWords(event.target.value)} placeholder="Describe what would help, or leave this blank." rows={4} />
        <div className="guided-actions"><button type="button" disabled={busy || (!selectedSupport.length && supportWords.trim().length < 2)} onClick={() => void act(async () => { const text = `${selectedSupport.join('; ')}${supportTarget ? `\nFor: ${supportTarget}` : ''}${supportWords.trim() ? `\nYour words: ${supportWords.trim()}` : ''}`; await saveAnswer('support', text); setStage('review'); })}>Save support and continue</button><button type="button" className="secondary" onClick={() => setStage('review')}>Skip for now</button></div>
      </>}
      {stage === 'review' && <>
        <p className="intake-overline">Your starting profile · Review</p>
        <h2 id="guided-title">Review your starting point</h2>
        <p>Look over what you told us and what your documents show. You can edit any section. Confirming this page lets us prepare a plan for your review. A plan based on a formal requirement still needs a document passage that you have confirmed.</p>
        <div className="guided-summary">
          <section><div><h3>Your situation</h3><button type="button" className="secondary" onClick={() => setStage('supervision')}>Edit</button></div><p>{supervision || 'Not answered'}{system ? ` · ${system}` : ''}</p><small>Participant reported; not outside verification.</small></section>
          <section><div><h3>Your documents</h3><button type="button" className="secondary" onClick={() => setStage('document')}>Edit</button></div>{records.documents.length ? <ul>{records.documents.map((item) => <li key={item.id}>{item.filename} · Uploaded copy{item.clarificationRequestedAt ? ' · Needs clarification' : ''}</li>)}</ul> : <p>Conditions not yet documented.</p>}{visibleReviewTimelines.flatMap((item) => item.lines.map((line) => <p key={`${item.filename}:${line}`}>Possible timeline wording in {item.filename}: {line} · Compare with original file.</p>))}{conditions.map((item) => <p key={item.id}>{item.statement} · {item.status.replaceAll('_', ' ').toLowerCase()}</p>)}</section>
          <section><div><h3>Your goals</h3><button type="button" className="secondary" onClick={() => setStage('goals')}>Edit</button></div>{records.goals.length ? <ul>{records.goals.map((item) => <li key={item.id}>{item.title}</li>)}</ul> : <p>Still deciding.</p>}</section>
          <section><div><h3>Support you requested</h3><button type="button" className="secondary" onClick={() => setStage('support')}>Edit</button></div><p>{answerFor(intake, 'support') || 'No answer saved yet.'}</p></section>
        </div>
        <button type="button" disabled={busy} onClick={() => void act(async () => { await requestJson('/api/intake', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'confirm' }) }); onComplete(); })}>Confirm my starting profile</button>
      </>}
    </div>}
  </section>;
}
