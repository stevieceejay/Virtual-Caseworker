import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import HeadsUpDemo from './heads-up-demo';

export default async function HeadsUpTestPage() {
  await connection();
  if (process.env.VC_UI_TEST_MODE !== '1') notFound();
  return <HeadsUpDemo />;
}
