import { db } from './db.ts';
import { JourneyError } from './error.ts';
import { isGoalPathType, questionFor } from '../data/goal-paths.ts';

export async function saveGoalPath(userId: string, goalId: string, input: unknown) {
  if (!input || typeof input !== 'object') throw new JourneyError('Choose a goal path or question.', 400);
  const body = input as { action?: unknown; path?: unknown; key?: unknown; text?: unknown };
  const goal = await db().goal.findFirst({ where: { id: goalId, state: 'ACTIVE', participant: { clerkUserId: userId } } });
  if (!goal) throw new JourneyError('Active goal not found.', 404);
  const answers: Record<string, string> = goal.pathAnswers && typeof goal.pathAnswers === 'object' && !Array.isArray(goal.pathAnswers)
    ? Object.fromEntries(Object.entries(goal.pathAnswers).filter((entry): entry is [string, string] => typeof entry[1] === 'string')) : {};
  if (body.action === 'choose') {
    if (!isGoalPathType(body.path)) throw new JourneyError('Choose an available goal path.', 400);
    if (goal.pathType && goal.pathType !== body.path && Object.values(answers).some((value) => typeof value === 'string' && value.trim())) {
      throw new JourneyError('This goal has saved answers. Keep this path or start a new goal so its answers stay connected.', 409);
    }
    const changed = await db().goal.updateMany({ where: { id: goal.id, participantId: goal.participantId, state: 'ACTIVE', updatedAt: goal.updatedAt }, data: { pathType: body.path } });
    if (changed.count !== 1) throw new JourneyError('This goal changed. Reload it before choosing a path.', 409);
    return db().goal.findUniqueOrThrow({ where: { id: goal.id } });
  }
  if (body.action === 'answer') {
    if (!isGoalPathType(goal.pathType)) throw new JourneyError('Choose this goal’s path first.', 409);
    if (typeof body.key !== 'string' || !questionFor(goal.pathType, body.key)) throw new JourneyError('Choose a question in this path.', 400);
    if (typeof body.text !== 'string') throw new JourneyError('Write an answer or skip for now.', 400);
    const text = body.text.trim();
    if (text.length > 500) throw new JourneyError('Keep your answer to 500 characters or fewer.', 400);
    if (!text && !(body.key in answers)) throw new JourneyError('Write an answer or skip for now.', 400);
    const changed = await db().goal.updateMany({ where: { id: goal.id, participantId: goal.participantId, state: 'ACTIVE', updatedAt: goal.updatedAt }, data: { pathAnswers: { ...answers, [body.key]: text } } });
    if (changed.count !== 1) throw new JourneyError('This goal changed. Reload it before saving your answer.', 409);
    return db().goal.findUniqueOrThrow({ where: { id: goal.id } });
  }
  throw new JourneyError('Choose a valid goal-path action.', 400);
}
