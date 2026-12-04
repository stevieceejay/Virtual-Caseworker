import { NextResponse } from 'next/server';
import { confirmIntake, intakeFor, saveIntakeAnswer, skipIntakeQuestion } from '../../../lib/transitions';
import { requireSameOrigin, responseForError, signedInUserId } from '../../../lib/route';

export async function GET() {
  let stage = 'authentication';
  try {
    const userId = await signedInUserId();
    stage = 'intake_load';
    return NextResponse.json(await intakeFor(userId));
  } catch (error) {
    return responseForError(error, 'Intake could not be loaded. Please try again.', { route: '/api/intake', stage });
  }
}

export async function POST(request: Request) {
  let stage = 'origin';
  try {
    requireSameOrigin(request);
    stage = 'authentication';
    const userId = await signedInUserId();
    stage = 'request_parse';
    const body = await request.json();
    stage = 'intake_save';
    if (body.action === 'answer') await saveIntakeAnswer(userId, body.questionKey, body.text);
    else if (body.action === 'skip') await skipIntakeQuestion(userId, body.questionKey);
    else if (body.action === 'confirm') await confirmIntake(userId);
    else return NextResponse.json({ error: 'Choose a valid intake action.' }, { status: 400 });
    return NextResponse.json(await intakeFor(userId));
  } catch (error) {
    return responseForError(error, undefined, { route: '/api/intake', stage });
  }
}
