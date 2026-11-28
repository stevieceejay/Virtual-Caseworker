export type RecordGoal = { id: string; title: string; isPriority?: boolean };
export type RecordProgress = {
  id: string; wording: string; value: number; unit: string; activityDate: string;
  evidenceStatus: string; goalIds: string[];
};
export type RecordDocument = { id: string; filename: string; text: string };
export type RecordRequirement = {
  sourceDocumentId: string; statement: string; status: string; claimKind?: string;
};

export function formatParticipantRecord(input: {
  date: string;
  goals: RecordGoal[];
  progress: RecordProgress[];
  documents: RecordDocument[];
  requirements: RecordRequirement[];
}): string {
  const lines = [
    'VIRTUAL CASEWORKER — PARTICIPANT-SELECTED RECORD',
    `Prepared: ${input.date}`,
    'This is a participant-held copy. An uploaded file or participant-confirmed passage is not outside verification or official acceptance.',
    '', 'GOALS',
  ];
  if (!input.goals.length) lines.push('None selected.');
  input.goals.forEach((goal, index) => lines.push(`${index + 1}. ${goal.title} — Participant-chosen goal${goal.isPriority ? '; current priority' : ''}.`));
  lines.push('', 'PROGRESS');
  if (!input.progress.length) lines.push('None selected.');
  input.progress.forEach((entry, index) => {
    const linked = input.goals.filter((goal) => entry.goalIds.includes(goal.id)).map((goal) => goal.title);
    lines.push(`${index + 1}. ${entry.activityDate}: ${entry.wording} — ${entry.value} ${entry.unit}.`);
    lines.push(`   Evidence status: ${entry.evidenceStatus === 'SELF_REPORTED' ? 'Self-reported by participant; completion not verified' : 'Status requires review'}.`);
    if (linked.length) lines.push(`   Selected goal links: ${linked.join('; ')}.`);
  });
  lines.push('', 'UPLOADED SOURCE DOCUMENTS');
  if (!input.documents.length) lines.push('None selected.');
  input.documents.forEach((document, index) => {
    lines.push(`${index + 1}. ${document.filename}`);
    lines.push('   Evidence status: Participant-uploaded source; issuer and contents have not been independently verified by this app.');
    input.requirements.filter((entry) => entry.sourceDocumentId === document.id &&
      !['CORRECTED', 'SOURCE_REMOVED'].includes(entry.status)).forEach((entry) => {
      const label = entry.status === 'PARTICIPANT_CONFIRMED' ? 'Participant-confirmed extraction' :
        entry.status === 'EXTERNALLY_VERIFIED' ? 'Externally verified status recorded' :
        entry.status === 'NEEDS_CLARIFICATION' ? 'Needs clarification' : 'Awaiting participant review';
      lines.push(`   Selected passage (${entry.claimKind?.toLowerCase() ?? 'source statement'}; ${label}): ${entry.statement}`);
    });
    lines.push('   Original uploaded text begins:', document.text, '   Original uploaded text ends.');
  });
  lines.push('', 'End of participant-selected record.');
  return lines.join('\n');
}
