import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import Journey from '../../journey';

export default async function JourneyTestPage() {
  await connection();
  if (process.env.VC_UI_TEST_MODE !== '1') notFound();
  return <Journey showLegacyProfile />;
}
