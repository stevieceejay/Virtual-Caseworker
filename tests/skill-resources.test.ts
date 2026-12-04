import assert from 'node:assert/strict';
import { test } from 'node:test';
import { categoryResources, skillCategories, skillIdeas, skillResources, youtubeSkillSearch } from '../data/skills.ts';

test('every starter skill and category has a specific external learning resource', () => {
  for (const skill of skillIdeas) {
    const resource = skillResources[skill.id];
    assert.ok(resource, `Missing resource for ${skill.id}`);
    assert.match(resource.url, /^https:\/\//);
    assert.ok(resource.fit.length > 10);
  }
  for (const category of skillCategories) {
    assert.ok(categoryResources[category].length > 0);
    for (const resource of categoryResources[category]) assert.match(resource.url, /^https:\/\//);
  }
});

test('an unlisted skill gets a YouTube search link with encoded words', () => {
  const url = new URL(youtubeSkillSearch('barbering & styling'));
  assert.equal(url.hostname, 'www.youtube.com');
  assert.equal(url.pathname, '/results');
  assert.equal(url.searchParams.get('search_query'), 'barbering & styling beginner lesson');
});
