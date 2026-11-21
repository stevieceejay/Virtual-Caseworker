'use client';

import { useState } from 'react';

const areas = [
  {
    name: 'Education',
    detail: 'Learn something new or return to school.',
    ideas: ['Explore classes that interest me', 'Work toward a diploma or certificate'],
    tone: 'education',
  },
  {
    name: 'Work',
    detail: 'Build skills, prepare to apply, or find a job.',
    ideas: ['Get ready to apply for work', 'Practice a skill for a job I want'],
    tone: 'work',
  },
  {
    name: 'Mental health',
    detail: 'Make room for support and well-being.',
    ideas: ['Find support that feels right for me', 'Create a routine that supports my well-being'],
    tone: 'wellbeing',
  },
  {
    name: 'Substance healing',
    detail: 'Choose a step that supports your recovery.',
    ideas: ['Explore recovery support options', 'Keep track of a recovery goal I choose'],
    tone: 'healing',
  },
] as const;

export default function GoalChooser({ onChoose }: { onChoose?: (idea: string) => void }) {
  const [selected, setSelected] = useState<number | null>(null);
  const area = selected === null ? null : areas[selected];

  return (
    <div className="goal-chooser">
      <div className="area-grid" aria-label="Areas you might want to focus on">
        {areas.map((item, index) => (
          <button
            className={`area-card area-${item.tone}${selected === index ? ' is-selected' : ''}`}
            type="button"
            key={item.name}
            aria-pressed={selected === index}
            onClick={() => setSelected(index)}
          >
            <span className="area-mark" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            <strong>{item.name}</strong>
            <span>{item.detail}</span>
            <span className="area-arrow" aria-hidden="true">→</span>
          </button>
        ))}
      </div>
      {area && (
        <div className="idea-panel" aria-live="polite">
          <p className="idea-kicker">A place to begin</p>
          <h3>{area.name} can start with one small step.</h3>
          <p>These are examples. You can choose your own words.</p>
          {onChoose && <div className="idea-list">
            {area.ideas.map((idea) => <button className="idea-button" type="button" key={idea} onClick={() => onChoose(idea)}>{idea} <span aria-hidden="true">↗</span></button>)}
          </div>}
        </div>
      )}
    </div>
  );
}
