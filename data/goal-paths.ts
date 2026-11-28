export const goalPaths = {
  supervision: { label: 'Completing supervision', questions: [
    { key: 'next', prompt: 'What would you like help with as you work toward completing supervision?', hint: 'First review your supervision type and written conditions below. Your answer is your own goal, not an official completion decision.', choices: ['Understand my conditions', 'Track a date', 'Prepare a question for my supervising office', 'Something else'] },
    { key: 'change', prompt: 'Has someone told you a date or condition may have changed?', hint: 'A change reported by phone stays unconfirmed until a new written source is reviewed.', choices: ['Yes, I need to confirm it', 'No change I know of', 'I am not sure'] },
  ] },
  education: { label: 'Education', questions: [
    { key: 'past', prompt: 'What schooling or training have you completed or started?', hint: 'You may describe it in your own words. A stated credential remains participant reported until supported by a record.' },
    { key: 'next', prompt: 'What would you like to learn or complete next?', hint: 'A diploma, career training, college, a subject, exploring options, or something else are all valid.', choices: ['Diploma or equivalent', 'Career training or certificate', 'College', 'Strengthen a subject', 'Explore options', 'Something else'] },
    { key: 'program', prompt: 'Is there a school, training program, or course you already have in mind?', hint: 'You can name one, say “Not yet,” or ask for help exploring. A named program is an interest, not enrollment.', choices: ['Yes, I have one in mind', 'Not yet', 'Help me explore'] },
  ] },
  work: { label: 'Work', questions: [
    { key: 'next', prompt: 'What kind of work would you like to do next?', hint: 'You can name a role, a field, a business idea, or say you are exploring.', choices: ['A job or career field I know', 'Explore possibilities', 'Train toward work', 'Start a business', 'I am not sure yet'] },
    { key: 'experience', prompt: 'What experience would you like us to know about?', hint: 'Paid work, volunteering, caregiving, projects, and training all count as experience you may choose to share. You do not have to say where it happened.' },
    { key: 'skills', prompt: 'What skills did you use or build through those experiences?', hint: 'Name skills and examples in your own words. This is a self-reported outline, not a verified achievement.' },
    { key: 'direction', prompt: 'Do you have an employer, field, training program, or business idea in mind?', hint: 'A named option remains your interest; it is not a job offer or enrollment.', choices: ['Yes, I have an idea', 'Not yet', 'Help me explore'] },
    { key: 'support', prompt: 'What support would help you get started?', hint: 'Share only what would be useful to you.' },
  ] },
  mental_health: { label: 'Mental health', questions: [
    { key: 'soon', prompt: 'Is there a mental health appointment or requirement you need to address soon?', hint: 'A reported appointment is unconfirmed. A formal requirement needs a reviewed uploaded source.', choices: ['Yes', 'No', 'Unsure'] },
    { key: 'history', prompt: 'Have you received mental health services or support before, during, or after incarceration?', hint: 'Optional. No diagnosis, provider name, trauma history, or explanation is required.' },
    { key: 'goal', prompt: 'Is there a mental health or well-being goal you would like to work toward now?', hint: 'Your choice. The app does not assign treatment or provide clinical advice.', choices: ['Yes, in my own words', 'Not now', 'Unsure', 'Help me explore'] },
  ] },
  substance_healing: { label: 'Substance healing', questions: [
    { key: 'soon', prompt: 'Is there a substance-use-related appointment or condition you need to address soon?', hint: 'A reported condition is unconfirmed. A formal requirement needs a reviewed uploaded source.', choices: ['Yes', 'No', 'Unsure'] },
    { key: 'history', prompt: 'Have you received support for substance use or recovery before, during, or after incarceration?', hint: 'Optional. No diagnosis, substance detail, provider name, or explanation is required.' },
    { key: 'goal', prompt: 'Is there a recovery or well-being goal you would like to work toward now?', hint: 'Your choice. The app does not assign treatment or provide clinical advice.', choices: ['Yes, in my own words', 'Not now', 'Unsure', 'Help me explore'] },
  ] },
  driving: { label: 'Driver’s license', questions: [
    { key: 'next', prompt: 'What would you like to do about driving or getting a license?', hint: 'You can describe your aim without claiming eligibility.' },
    { key: 'source', prompt: 'Do you have a letter, notice, or other document about the steps you need to take?', hint: 'Formal restrictions and deadlines need an uploaded source.' },
    { key: 'support', prompt: 'What would help you move forward?', hint: 'You may leave this for later.' },
  ] },
  family: { label: 'Family and relationships', questions: [
    { key: 'next', prompt: 'What relationship or family goal would you like to work toward?', hint: 'You do not need to name anyone or describe private history.' },
    { key: 'support', prompt: 'What support or information would help with a next step you choose?', hint: 'Any formal order needs an uploaded source.' },
  ] },
  other: { label: 'Another goal', questions: [
    { key: 'next', prompt: 'What would you like to work toward, in your own words?', hint: 'This goal belongs to you.' },
    { key: 'known', prompt: 'What do you already know, and what is still unclear?', hint: 'A reported requirement remains unconfirmed until a source is reviewed.' },
    { key: 'step', prompt: 'What first step would you like to choose?', hint: 'You can change this later.' },
  ] },
} as const;

export type GoalPathType = keyof typeof goalPaths;
export function isGoalPathType(value: unknown): value is GoalPathType {
  return typeof value === 'string' && Object.hasOwn(goalPaths, value);
}
export function questionFor(path: GoalPathType, key: string) {
  return goalPaths[path].questions.find((question) => question.key === key);
}
