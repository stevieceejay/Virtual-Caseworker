export type ExplorationInput = { skill: string; question: string };

export function parseExplorationInput(value: unknown): ExplorationInput {
  if (!value || typeof value !== 'object') throw new Error('Choose a skill and ask a question.');
  const input = value as Record<string, unknown>;
  const skill = typeof input.skill === 'string' ? input.skill.trim() : '';
  const question = typeof input.question === 'string' ? input.question.trim() : '';
  if (!skill || skill.length > 100 || !question || question.length > 400) {
    throw new Error('Choose a skill and enter a question of 400 characters or fewer.');
  }
  return { skill, question };
}

export function explorationPrompt({ skill, question }: ExplorationInput): string {
  return `Selected skill: ${JSON.stringify(skill)}\nParticipant question: ${JSON.stringify(question)}\nAnswer only the participant's question about exploring this skill. If they ask for a specific course, provider, price, eligibility, or credential, say those details must be checked on the provider's current site. Do not claim the participant has mastered the skill.`;
}
