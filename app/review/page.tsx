'use client';

import { useEffect, useState } from 'react';
import { officialDirectories } from '../../data/official-directories';

type QueueItem = { id: string; filename: string | null; readingRouteReason: string | null; clarificationNote: string | null };
type Reading = QueueItem & { extractedText: string; needsClarification: boolean;
  sourceClaimSuggestions?: Array<{ field: 'claimedIssuer' | 'claimedOfficial' | 'documentDate'; value: string; passage: string }>;
  directoryId?: string | null; directoryClaimedIssuer?: string | null; directoryClaimedOfficial?: string | null;
  directoryDocumentDate?: string | null; directoryCheckResult?: string | null; directoryCheckNote?: string | null;
  directoryCheckedAt?: string | null };

async function json<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, options);
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error || 'The review could not be completed.');
  return body as T;
}

export default function ReadingReviewDesk() {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [selected, setSelected] = useState<Reading | null>(null);
  const [text, setText] = useState('');
  const [reason, setReason] = useState('');
  const [directoryId, setDirectoryId] = useState<string>(officialDirectories[0].id);
  const [claimedIssuer, setClaimedIssuer] = useState('');
  const [claimedOfficial, setClaimedOfficial] = useState('');
  const [documentDate, setDocumentDate] = useState('');
  const [checkResult, setCheckResult] = useState('');
  const [checkNote, setCheckNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function reload() {
    const result = await json<{ documents: QueueItem[] }>('/api/review/documents');
    setQueue(result.documents);
  }
  useEffect(() => {
    void json<{ documents: QueueItem[] }>('/api/review/documents')
      .then((result) => setQueue(result.documents))
      .catch((error) => setMessage(error.message));
  }, []);
  async function open(id: string) {
    setMessage('');
    try {
      const result = await json<Reading>(`/api/review/documents/${id}`);
      setSelected(result); setText(result.extractedText); setReason('');
      setDirectoryId(result.directoryId || officialDirectories[0].id);
      setClaimedIssuer(result.directoryClaimedIssuer || ''); setClaimedOfficial(result.directoryClaimedOfficial || '');
      setDocumentDate(result.directoryDocumentDate || ''); setCheckResult(result.directoryCheckResult || '');
      setCheckNote(result.directoryCheckNote || '');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'The reading could not be opened.'); }
  }
  async function saveSourceCheck() {
    if (!selected || busy) return;
    setBusy(true); setMessage('');
    try {
      const saved = await json<Reading>(`/api/review/documents/${selected.id}/directory-check`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ directoryId, claimedIssuer, claimedOfficial, documentDate, result: checkResult, note: checkNote }),
      });
      setSelected({ ...selected, ...saved });
      setMessage('Directory worksheet saved. This does not confirm the document issuer or any condition.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'The directory check could not be saved.'); }
    finally { setBusy(false); }
  }
  async function decide(decision: 'CONFIRM_READING' | 'REQUEST_CLEARER_COPY') {
    if (!selected || busy) return;
    setBusy(true); setMessage('');
    try {
      await json(`/api/review/documents/${selected.id}`, { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ decision, text: decision === 'CONFIRM_READING' ? text : '', reason }) });
      setSelected(null); setText(''); setReason('');
      await reload();
      setMessage(decision === 'CONFIRM_READING' ? 'Reading review saved. The participant must review the passage again.' :
        'A clearer copy was requested. The requirement remains unclear.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'The review could not be saved.'); }
    finally { setBusy(false); }
  }
  return <main className="review-desk">
    <header className="review-header"><strong>Virtual Caseworker</strong><span>Fictional document reading review</span></header>
    <h1>Review a document reading</h1>
    <p>Compare the original file with the extracted words. This confirms a reading only; it does not verify the sender or decide whether an outside requirement is met.</p>
    {message && <p role="status" className="notice">{message}</p>}
    <div className="review-layout">
      <section aria-label="Documents waiting for review">
        <h2>Waiting for review</h2>
        {queue.length === 0 ? <p>No documents are shown in the review queue.</p> :
          <ul>{queue.map((item) => <li key={item.id}><button type="button" onClick={() => void open(item.id)}>{item.filename || 'Uploaded file'}</button>
            <p>{item.readingRouteReason || 'Reading needs review.'}</p></li>)}</ul>}
      </section>
      <section aria-label="Selected document reading">
        <h2>{selected?.filename || 'Select a document'}</h2>
        {selected && <>
          <p><a href={`/api/review/documents/${selected.id}/file`} download>Open the unchanged original file</a></p>
          <p>{selected.readingRouteReason || 'Reading needs review.'}{selected.clarificationNote ? ` Participant note: ${selected.clarificationNote}` : ''}</p>
          <label htmlFor="reviewed-reading">Words shown to the participant after review</label>
          <textarea id="reviewed-reading" value={text} onChange={(event) => setText(event.target.value)} rows={12} maxLength={100000} />
          <p className="hint">Correct only words you can read in the original. Leave uncertain details out and request a clearer copy if needed.</p>
          <fieldset className="directory-worksheet">
            <legend>Official directory worksheet</legend>
            <p>Compare only the source claimed on the document with a live official directory. A match is a clue, not proof this record was issued or its conditions are current.</p>
            <h3>Possible source details from this copy</h3>
            <p className="hint">These are exact labeled lines read from the upload, not verified facts. Compare each with the original before choosing it. You can also enter a different value or leave an unknown field blank.</p>
            {selected.sourceClaimSuggestions?.length ? <ul className="source-suggestions">{selected.sourceClaimSuggestions.map((item, index) =>
              <li key={`${item.field}-${index}`}><span>{item.passage}</span><button type="button" className="secondary" onClick={() => {
                if (item.field === 'claimedIssuer') setClaimedIssuer(item.value);
                if (item.field === 'claimedOfficial') setClaimedOfficial(item.value);
                if (item.field === 'documentDate') setDocumentDate(item.value);
              }}>Use {item.field === 'claimedIssuer' ? 'issuer' : item.field === 'claimedOfficial' ? 'official' : 'date'} suggestion</button></li>)}</ul> :
              <p className="hint">No clearly labeled source details were found. Read the original and enter only what it shows.</p>}
            <label htmlFor="claimed-issuer">Source claimed on this document</label>
            <input id="claimed-issuer" value={claimedIssuer} onChange={(event) => setClaimedIssuer(event.target.value)} maxLength={160} />
            <label htmlFor="claimed-official">Named official, if shown</label>
            <input id="claimed-official" value={claimedOfficial} onChange={(event) => setClaimedOfficial(event.target.value)} maxLength={160} />
            <label htmlFor="document-date">Date on document, if readable</label>
            <input id="document-date" type="date" value={documentDate} onChange={(event) => setDocumentDate(event.target.value)} />
            <label htmlFor="official-directory">Official directory checked</label>
            <select id="official-directory" value={directoryId} onChange={(event) => setDirectoryId(event.target.value)}>
              {officialDirectories.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
            <p><a href={officialDirectories.find((item) => item.id === directoryId)?.url} target="_blank" rel="noopener noreferrer">Open the live official directory</a></p>
            <label htmlFor="directory-result">What the public directory showed</label>
            <select id="directory-result" value={checkResult} onChange={(event) => setCheckResult(event.target.value)}>
              <option value="">Choose a result</option><option value="MATCH">Claimed source matched</option>
              <option value="MISMATCH">Claimed source differed</option>
              <option value="NOT_PUBLICLY_CHECKABLE">Not publicly checkable</option>
            </select>
            <label htmlFor="directory-note">What you compared, and what remains unknown</label>
            <textarea id="directory-note" value={checkNote} onChange={(event) => setCheckNote(event.target.value)} rows={3} maxLength={500} />
            <p className="hint">Do not enter a case number, birth date, or other personal details in this note. A juvenile case is not a public lookup.</p>
            <button type="button" className="secondary" disabled={busy || claimedIssuer.trim().length < 3 || !checkResult || checkNote.trim().length < 10} onClick={() => void saveSourceCheck()}>Save directory check</button>
            {selected.directoryCheckResult && <p className="hint">Saved: {selected.directoryCheckResult.replaceAll('_', ' ').toLowerCase()} · {selected.directoryCheckedAt ? new Date(selected.directoryCheckedAt).toLocaleString() : 'time unavailable'}. Issuer unconfirmed.</p>}
          </fieldset>
          <label htmlFor="review-reason">Reason for this decision</label>
          <textarea id="review-reason" value={reason} onChange={(event) => setReason(event.target.value)} rows={3} maxLength={500} />
          <div className="guided-actions">
            <button type="button" disabled={busy || reason.trim().length < 5 || text.trim().length < 12} onClick={() => void decide('CONFIRM_READING')}>Confirm reading for participant review</button>
            <button type="button" className="secondary" disabled={busy || reason.trim().length < 5} onClick={() => void decide('REQUEST_CLEARER_COPY')}>Request a clearer copy</button>
          </div>
        </>}
      </section>
    </div>
  </main>;
}
