'use client';

import { useState } from 'react';
import { findSkills, learningPlatforms, skillCategories, type SkillIdea } from '../../data/skills';

const questions = [
  'What does this skill involve?',
  'Where could I use this skill?',
  'What is one small way to practice?',
];

export default function SkillExplorer() {
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<SkillIdea | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [waiting, setWaiting] = useState(false);
  const results = findSkills(query, category);

  function openSkill(idea: SkillIdea) {
    setSelected(idea);
    setQuestion('');
    setAnswer('');
    setError('');
  }

  function customSkill() {
    const name = query.trim();
    if (!name || name.length > 100) return;
    openSkill({ id: 'custom', name, category: 'Career Skills', description: 'This is an interest you named. Ask the guide what it involves, where it may be useful, or how to begin exploring it.', tryIt: 'Ask one question about this skill or look for a beginner lesson.', related: [] });
  }

  async function askGuide(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !question.trim()) return;
    setWaiting(true);
    setAnswer('');
    setError('');
    try {
      const response = await fetch('/api/skills/explore', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ skill: selected.name, question }) });
      const result: { answer?: string; error?: string } = await response.json();
      if (!response.ok || !result.answer) throw new Error(result.error || 'The guide could not answer right now. Please try again.');
      setAnswer(result.answer);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The guide could not answer right now. Please try again.');
    } finally { setWaiting(false); }
  }

  return (
    <div className="skills-shell">
      <div className="skills-heading">
        <p className="section-kicker">Development Guide · Explore skills</p>
        <h1>What skill would you like to build?</h1>
        <p>Browse ideas or search for something that interests you. Looking here does not save a skill, change your goals, or enroll you in a course.</p>
      </div>

      {!selected ? <section className="skills-browse" aria-label="Browse skills">
        <div className="skills-search"><label htmlFor="skill-search">Find a skill or name your own</label><input id="skill-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Try writing, barbering, nursing, or another interest" maxLength={100} /></div>
        <div className="skills-filters" role="group" aria-label="Skill categories">
          {['All', ...skillCategories].map((option) => <button key={option} type="button" className={category === option ? 'selected' : ''} aria-pressed={category === option} onClick={() => setCategory(option)}>{option}</button>)}
        </div>
        <p className="skills-count" role="status">{results.length} starter {results.length === 1 ? 'idea' : 'ideas'}{query.trim() ? ' match your search' : ' to explore'}</p>
        <div className="skills-grid">
          {results.map((idea) => <article className="skill-tile" key={idea.id}><span>{idea.category}</span><h2>{idea.name}</h2><p>{idea.description}</p><button type="button" onClick={() => openSkill(idea)}>Explore {idea.name}</button></article>)}
        </div>
        {query.trim() && <div className="skills-custom"><p>Is your interest missing or different from these ideas?</p><button type="button" className="secondary" onClick={customSkill}>Explore “{query.trim()}” in my own words</button></div>}
      </section> : <section className="skills-detail" aria-labelledby="selected-skill">
        <button type="button" className="secondary" onClick={() => { setSelected(null); setAnswer(''); setError(''); }}>← Browse more skills</button>
        <div className="skills-detail-grid">
          <div className="skills-detail-main">
            <p className="section-kicker">A skill to explore · {selected.id === 'custom' ? 'Your own idea' : selected.category}</p>
            <h2 id="selected-skill">{selected.name}</h2>
            <p>{selected.description}</p>
            {selected.related.length > 0 && <p><strong>Related ideas:</strong> {selected.related.join(' · ')}</p>}
            <div className="skills-practice"><h3>A small way to explore</h3><p>{selected.tryIt}</p><small>Suggestion only. Trying this does not create a skill assessment or completion record.</small></div>
          </div>
          <aside className="skills-links"><h3>Explore learning platforms</h3><p>These are general external sites. Check current lessons, costs, and certificates on each site.</p><ul>{learningPlatforms.map((platform) => <li key={platform.name}><a href={platform.url} target="_blank" rel="noopener noreferrer">{platform.name} ↗</a></li>)}</ul><p>Opening a link does not enroll you or save progress here.</p></aside>
        </div>
        <div className="skills-ai"><p className="section-kicker">Ask the caseworker</p><h3>Explore this skill together</h3><p>Choose a question or ask your own. Your selected skill and question are sent to an AI service when you press Ask. Leave out private details. Answers are AI suggestions, not proof of your skill level or a promise about a course.</p>
          <div className="skills-question-ideas">{questions.map((item) => <button className="secondary" type="button" key={item} onClick={() => { setQuestion(item); setAnswer(''); setError(''); }}>{item}</button>)}</div>
          <form onSubmit={askGuide}><label htmlFor="skill-question">Your question about {selected.name}</label><textarea id="skill-question" value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={400} rows={3} placeholder="What would you like to know?" /><button type="submit" disabled={waiting || !question.trim()}>{waiting ? 'Thinking…' : 'Ask about this skill'}</button></form>
          {error && <p className="error" role="alert">{error}</p>}
          {answer && <div className="skills-answer" role="status"><strong>Caseworker suggestion</strong><p>{answer}</p></div>}
        </div>
      </section>}
    </div>
  );
}
