'use client';

import Link from 'next/link';
import { useState } from 'react';
import { goalPaths, isGoalPathType } from '../../data/goal-paths';

export type ProfileAreaState = {
  goals: { id: string; title: string; isPriority?: boolean; pathType?: string | null; pathAnswers?: Record<string, string> | null }[];
  documents: { id: string; filename: string }[];
  requirements: { id: string; sourceDocumentId: string; statement: string; status: string; goalIds?: string[] }[];
  progress: { id: string; wording: string; value: number; unit: string; activityDate: string; goalIds: string[] }[];
  plans?: { id: string; version: number; status: string; content?: { steps?: string[] }; goalId?: string; goalIds?: string[] }[];
};

const areas = [
  { key: 'supervision', label: 'Supervision', icon: '📋', color: 'supervision' },
  { key: 'work', label: 'Work', icon: '💼', color: 'work' },
  { key: 'education', label: 'Education', icon: '🎓', color: 'education' },
  { key: 'mental_health', label: 'Mental health', icon: '♡', color: 'wellbeing' },
  { key: 'substance_healing', label: 'Substance healing', icon: '🌿', color: 'healing' },
  { key: 'driving', label: 'Driver’s license', icon: '🚗', color: 'other' },
  { key: 'family', label: 'Family and relationships', icon: '👪', color: 'other' },
  { key: 'other', label: 'Other goals', icon: '✦', color: 'other' },
] as const;

function areaForGoal(pathType: string | null | undefined) {
  return isGoalPathType(pathType) ? pathType : 'other';
}

function countLabel(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function readingLabel(status: string) {
  if (status === 'SOURCE_REMOVED') return 'Source removed — needs a new document';
  return status.replaceAll('_', ' ').toLowerCase();
}

export default function ProfileAreas({ state }: { state: ProfileAreaState }) {
  const priority = state.goals.find((goal) => goal.isPriority);
  const [selectedArea, setSelectedArea] = useState<string>(areaForGoal(priority?.pathType ?? state.goals[0]?.pathType));
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null);
  const visibleAreas = areas.filter((area) => ['supervision', 'work', 'education', 'mental_health', 'substance_healing'].includes(area.key) || state.goals.some((goal) => areaForGoal(goal.pathType) === area.key));
  const current = visibleAreas.find((area) => area.key === selectedArea) ?? visibleAreas[0];
  const goals = state.goals.filter((goal) => areaForGoal(goal.pathType) === current.key);
  const goal = goals.find((item) => item.id === selectedGoalId) ?? goals.find((item) => item.isPriority) ?? goals[0];
  const requirements = state.requirements.filter((item) => goal && item.status !== 'CORRECTED' && item.goalIds?.includes(goal.id));
  const progress = state.progress.filter((item) => goal && item.goalIds?.includes(goal.id));
  const plans = (state.plans ?? []).filter((item) => goal && (item.goalIds?.includes(goal.id) || item.goalId === goal.id));
  const approved = [...plans].filter((item) => item.status === 'APPROVED').sort((a, b) => b.version - a.version)[0];
  const needsReview = !approved && plans.some((item) => item.status === 'NEEDS_REVIEW');
  const nextStep = approved?.content?.steps?.find((step) => step.trim());
  const questions = goal && isGoalPathType(goal.pathType) ? goalPaths[goal.pathType].questions : [];
  const answeredCount = questions.filter((question) => goal?.pathAnswers?.[question.key]).length;

  return <section className="card profile-areas" aria-labelledby="profile-goals">
    <p className="section-kicker">Your path at a glance</p>
    <h2 id="profile-goals">Your goals and plans</h2>
    <p>Choose an area, then open a goal to see its next step, document readings, and the progress you recorded.</p>
    <div className="profile-at-a-glance" aria-label="Profile summary">
      <div><strong>{state.goals.length}</strong>{' '}<span>{state.goals.length === 1 ? 'saved goal' : 'saved goals'}</span></div>
      <div><strong>{state.documents.length}</strong>{' '}<span>{state.documents.length === 1 ? 'uploaded document' : 'uploaded documents'}</span></div>
      <div><strong>{state.progress.length}</strong>{' '}<span>{state.progress.length === 1 ? 'recorded activity' : 'recorded activities'}</span></div>
    </div>
    {priority && <p className="profile-current-focus"><strong>Your current focus:</strong> <span className="participant-words">{priority.title}</span></p>}
    <div className="profile-area-grid" aria-label="Profile areas">
      {visibleAreas.map((area) => {
        const areaGoals = state.goals.filter((item) => areaForGoal(item.pathType) === area.key);
        return <button key={area.key} type="button" className={`profile-area-tile profile-area-${area.color}${current.key === area.key ? ' is-selected' : ''}`} aria-pressed={current.key === area.key} aria-controls="profile-area-details" onClick={() => { setSelectedArea(area.key); setSelectedGoalId(null); }}>
          <span className="profile-area-icon" aria-hidden="true">{area.icon}</span>
          <span className="profile-area-label">{area.label}</span>
          <span className="profile-area-count">{areaGoals.length ? countLabel(areaGoals.length, 'saved goal', 'saved goals') : 'No goal saved yet'}</span>
          {areaGoals.some((item) => item.isPriority) && <span className="profile-area-priority">Current focus</span>}
        </button>;
      })}
    </div>
    <div id="profile-area-details" className="profile-area-details">
      <h3>{current.label}</h3>
      {!goal && <div className="profile-empty-area"><p>No goal saved in this area yet.</p><Link href="/#goal-title">Add or organize a goal</Link></div>}
      {goals.length > 1 && <div className="profile-goal-chooser" role="group" aria-label={`Goals in ${current.label}`}>
        <p>Choose a goal in this area</p>
        {goals.map((item) => <button key={item.id} type="button" aria-pressed={goal?.id === item.id} aria-controls="profile-selected-goal" className={goal?.id === item.id ? 'is-selected' : ''} onClick={() => setSelectedGoalId(item.id)}>{item.title}{item.isPriority ? ' · Current focus' : ''}</button>)}
      </div>}
      {goal && <article className="profile-goal" id="profile-selected-goal" key={goal.id}>
        <p className="section-kicker">{goal.isPriority ? 'Current focus' : 'Saved goal'}</p>
        <h4 className="participant-words">{goal.title}</h4>
        <p className="profile-goal-status">{isGoalPathType(goal.pathType) ? goalPaths[goal.pathType].label : 'Path not chosen yet'} · Participant chosen</p>
        <div className="profile-goal-counts" aria-label="Goal records"><span>{countLabel(requirements.length, 'document reading', 'document readings')}</span><span>{countLabel(progress.length, 'recorded activity', 'recorded activities')}</span></div>
        <div className={`profile-next-step${needsReview ? ' needs-review' : ''}`}>
          <h5>{needsReview ? 'Plan needs review' : approved ? 'Your next step' : 'No approved plan yet'}</h5>
          {nextStep && <p className="participant-words">{nextStep}</p>}
          {approved && <small>From your approved plan, version {approved.version}. You can review or change a draft before approving a new version.</small>}
          {needsReview && <p>A change affected this goal’s former plan. Review the source and approve a new version before using its steps as your active plan.</p>}
          {!approved && !needsReview && <p>Review your goal and any source-backed requirements, then choose your own next steps.</p>}
        </div>
        <div className="profile-goal-actions" aria-label="Actions for this goal"><Link href="/#plan-title">Review plan</Link><Link href="/#document-title">Add or review a document</Link><Link href="/#coordination-title">Record an activity</Link></div>
        <div className="profile-goal-sections">
          <details key={`${goal.id}-answers`}><summary>Your answers <span>{questions.length ? `${answeredCount} of ${questions.length} answered` : 'Choose a path to begin'}</span></summary>
            {questions.length ? questions.map((question) => <div className="profile-answer" key={question.key}><strong>{question.prompt}</strong><p className="participant-words">{goal.pathAnswers?.[question.key] || 'Not answered'}</p></div>) : <p>This goal does not have a path yet.</p>}
            <p className="profile-evidence-note">These answers are participant reported. <Link href="/#goal-title">Edit this goal’s path</Link>.</p>
          </details>
          <details key={`${goal.id}-documents`}><summary>Document readings <span>{requirements.length}</span></summary>
            {requirements.length ? requirements.map((item) => <div className="profile-linked-item" key={item.id}><p className="participant-words">{item.statement}</p><small>{readingLabel(item.status)} · {state.documents.find((document) => document.id === item.sourceDocumentId)?.filename ?? 'Source unavailable'}</small></div>) : <p>No document reading linked to this goal yet. Formal requirements may still be unknown.</p>}
            <p className="profile-evidence-note">An uploaded copy or your review does not verify its issuer or prove outside acceptance.</p>
          </details>
          <details key={`${goal.id}-activity`}><summary>Activities you recorded <span>{progress.length}</span></summary>
            {progress.length ? progress.map((item) => <div className="profile-linked-item" key={item.id}><p className="participant-words">{item.wording}</p><small>{item.value} {item.unit} · {item.activityDate} · Self-reported</small></div>) : <p>No activity recorded for this goal yet.</p>}
          </details>
          <details key={`${goal.id}-history`}><summary>Plan history <span>{plans.length} {plans.length === 1 ? 'version' : 'versions'}</span></summary>
            {plans.length ? [...plans].sort((a, b) => b.version - a.version).map((plan) => <div className="profile-linked-item" key={plan.id}><strong>Version {plan.version} · {plan.status.replaceAll('_', ' ').toLowerCase()}</strong>{(plan.goalIds?.length ?? 0) > 1 && <small>Shared with {plan.goalIds?.length} goals</small>}{Array.isArray(plan.content?.steps) && <ol>{plan.content.steps.map((step, index) => <li className="participant-words" key={`${plan.id}-${index}`}>{step}</li>)}</ol>}</div>) : <p>No plan version saved for this goal yet.</p>}
          </details>
        </div>
      </article>}
    </div>
  </section>;
}
