export type SkillCategory = 'Education' | 'Digital Literacy' | 'Career Skills' | 'Personal Development';

export type SkillIdea = {
  id: string;
  name: string;
  category: SkillCategory;
  description: string;
  tryIt: string;
  related: string[];
};

export const skillCategories: SkillCategory[] = ['Education', 'Digital Literacy', 'Career Skills', 'Personal Development'];

// Starter exploration ideas, not assessments, credentials, or course recommendations.
export const skillIdeas: SkillIdea[] = [
  { id: 'everyday-math', name: 'Everyday math', category: 'Education', description: 'Use numbers for budgets, measurements, schedules, and daily decisions.', tryIt: 'Choose a familiar expense and estimate its weekly total.', related: ['Budgeting', 'Reading a schedule'] },
  { id: 'reading-writing', name: 'Reading and writing', category: 'Education', description: 'Practice understanding instructions and expressing ideas clearly.', tryIt: 'Write three sentences about something you want to learn.', related: ['Email basics', 'Public speaking'] },
  { id: 'study-habits', name: 'Study habits', category: 'Education', description: 'Find ways to plan, practice, and return to learning.', tryIt: 'Pick one topic and plan a ten-minute practice session.', related: ['Managing time', 'Everyday math'] },
  { id: 'email-basics', name: 'Email basics', category: 'Digital Literacy', description: 'Read, write, organize, and reply to email.', tryIt: 'Draft a short message asking a fictional program for information.', related: ['Online forms', 'Reading and writing'] },
  { id: 'online-forms', name: 'Online forms', category: 'Digital Literacy', description: 'Recognize common form fields, including email fields, and review answers before submitting.', tryIt: 'Practice filling a fictional name and contact form.', related: ['Email basics', 'Online privacy'] },
  { id: 'online-privacy', name: 'Online privacy', category: 'Digital Literacy', description: 'Notice when a site asks for personal details such as an email address and decide what to share.', tryIt: 'List two things you would check before sharing a document online.', related: ['Online forms', 'Email basics'] },
  { id: 'interview-practice', name: 'Interview practice', category: 'Career Skills', description: 'Prepare examples of your experience and questions about a role.', tryIt: 'Describe one task you handled and what you learned from it.', related: ['Communication at work', 'Résumé preparation'] },
  { id: 'resume-preparation', name: 'Résumé preparation', category: 'Career Skills', description: 'Organize experiences and skills you choose to share with an employer.', tryIt: 'List one experience and the tasks you handled.', related: ['Interview practice', 'Communication at work'] },
  { id: 'communication-at-work', name: 'Communication at work', category: 'Career Skills', description: 'Practice asking questions, sharing updates, and listening at work.', tryIt: 'Draft a question you could ask when a task is unclear.', related: ['Interview practice', 'Public speaking'] },
  { id: 'public-speaking', name: 'Public speaking', category: 'Career Skills', description: 'Plan and share an idea with a group in your own style.', tryIt: 'Explain a topic you enjoy in three sentences.', related: ['Communication at work', 'Reading and writing'] },
  { id: 'managing-time', name: 'Managing time', category: 'Personal Development', description: 'Plan time for tasks, appointments, rest, and changes.', tryIt: 'Choose one task and a realistic time to begin it.', related: ['Study habits', 'Goal setting'] },
  { id: 'goal-setting', name: 'Goal setting', category: 'Personal Development', description: 'Turn an interest into a small step you can choose and revise.', tryIt: 'Write one thing you want to explore and one possible next step.', related: ['Managing time', 'Study habits'] },
];

export const learningPlatforms = [
  { name: 'Coursera', url: 'https://www.coursera.org/' },
  { name: 'Khan Academy', url: 'https://www.khanacademy.org/' },
  { name: 'LearnFree', url: 'https://www.learnfree.org/' },
  { name: 'edX', url: 'https://www.edx.org/' },
];

export function findSkills(query: string, category: string): SkillIdea[] {
  const term = query.trim().toLocaleLowerCase();
  return skillIdeas.filter((idea) =>
    (category === 'All' || idea.category === category) &&
    (!term || `${idea.name} ${idea.description}`.toLocaleLowerCase().includes(term))
  );
}
