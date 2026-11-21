import { NextResponse } from 'next/server';
import { confirmIntake, intakeFor, saveIntakeAnswer, skipIntakeQuestion } from '../../../lib/transitions';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../lib/route';

export async function GET() {
  try {
    return NextResponse.json(await intakeFor(await signedInUserId()));
  } catch (error) {
    return responseForError(error, 'Intake could not be loaded. Please try again.');
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const userId = await signedInUserId();
    const body = await request.json();
    if (body.action === 'answer') await saveIntakeAnswer(userId, body.questionKey, body.text);
    else if (body.action === 'skip') await skipIntakeQuestion(userId, body.questionKey);
    else if (body.action === 'confirm') await confirmIntake(userId);
    else return NextResponse.json({ error: 'Choose a valid intake action.' }, { status: 400 });
    return NextResponse.json(await intakeFor(userId));
  } catch (error) {
    return responseForError(error);
  }
}
