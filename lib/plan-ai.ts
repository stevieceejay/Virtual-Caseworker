export type PlanAnswers = { action: string; progress: string; date: string; strength: string; support: string; barrier: string; response: string };

const limits: Record<keyof PlanAnswers, number> = { action: 150, progress: 80, date: 10, strength: 60, support: 60, barrier: 60, response: 60 };

export function parsePlanAnswers(value: unknown): PlanAnswers {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Enter one step you want to take.');
  const input = value as Record<string, unknown>;
  const answers = {} as PlanAnswers;
  for (const key of Object.keys(limits) as (keyof PlanAnswers)[]) {
    const raw = input[key];
    if (typeof raw !== 'string' || raw.length > limits[key]) throw new Error('Please shorten your planning answers.');
    answers[key] = raw.trim();
  }
  if (!answers.action) throw new Error('Enter one step you want to take.');
  if (answers.date && !/^\d{4}-\d{2}-\d{2}$/.test(answers.date)) throw new Error('Enter a valid personal target date.');
  return answers;
}

export function planPrompt(answers: PlanAnswers): string {
  return `These are participant-written planning notes, not verified facts or formal requirements: ${JSON.stringify(answers)}. Write one practical, first-person draft step of at most 450 characters. Use the desired action, a progress sign, optional personal target date, strength, support or opportunity, barrier, and response where supplied. Do not add facts, dates, services, requirements, promises, diagnoses, or claims of completion. Do not change the participant's goal. Return only the suggested step.`;
}
