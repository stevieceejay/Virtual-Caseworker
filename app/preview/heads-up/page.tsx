import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import HeadsUpDemo from '../../test-harness/heads-up/heads-up-demo';

export const metadata = { robots: { index: false, follow: false } };

export default async function PreviewHeadsUpPage() {
  await connection();
  if (process.env.VERCEL_ENV === 'production' ||
      (process.env.VERCEL_ENV !== 'preview' && process.env.VC_UI_TEST_MODE !== '1')) notFound();
  return <HeadsUpDemo />;
}
