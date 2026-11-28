import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatParticipantRecord } from '../lib/participant-record.ts';

test('participant record preserves source and self-reported labels without upgrading claims', () => {
  const output = formatParticipantRecord({
    date: '2026-11-22',
    goals: [{ id: 'g1', title: 'Find work', isPriority: true }],
    progress: [{ id: 'p1', wording: 'Practiced an interview', value: 2, unit: 'hours', activityDate: '2026-11-20', evidenceStatus: 'SELF_REPORTED', goalIds: ['g1'] }],
    documents: [{ id: 'd1', filename: 'fictional-invitation.eml', text: 'Interview invitation only.' }],
    requirements: [{ sourceDocumentId: 'd1', statement: 'Invited to an interview.', claimKind: 'INVITATION', status: 'PARTICIPANT_CONFIRMED' }],
  });
  assert.match(output, /Participant-chosen goal; current priority/);
  assert.match(output, /Self-reported by participant; completion not verified/);
  assert.match(output, /Participant-uploaded source; issuer and contents have not been independently verified/);
  assert.match(output, /Participant-confirmed extraction/);
  assert.match(output, /Interview invitation only\./);
  assert.doesNotMatch(output, /Verified course completion/);
});

test('unselected or removed content is absent from the record input', () => {
  const output = formatParticipantRecord({
    date: '2026-11-22', goals: [], progress: [], documents: [],
    requirements: [{ sourceDocumentId: 'trashed', statement: 'Hidden source', status: 'SOURCE_REMOVED' }],
  });
  assert.match(output, /None selected/);
  assert.doesNotMatch(output, /Hidden source/);
});
