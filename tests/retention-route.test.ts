import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { GET } from '../app/api/cron/retention/route.ts';

const previousSecret = process.env.CRON_SECRET;
const previousEnabled = process.env.VC_CLEANUP_ENABLED;
before(() => { process.env.CRON_SECRET = 'fictional-retention-secret'; });
after(() => {
  if (previousSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = previousSecret;
  if (previousEnabled === undefined) delete process.env.VC_CLEANUP_ENABLED;
  else process.env.VC_CLEANUP_ENABLED = previousEnabled;
});

test('retention stays disabled until explicitly enabled', async () => {
  delete process.env.VC_CLEANUP_ENABLED;
  const response = await GET(new Request('https://example.test/api/cron/retention', {
    headers: { authorization: 'Bearer fictional-retention-secret' },
  }));
  assert.equal(response.status, 503);
});

test('enabled retention rejects missing or incorrect authorization before storage access', async () => {
  process.env.VC_CLEANUP_ENABLED = 'true';
  for (const authorization of ['', 'Bearer wrong']) {
    const response = await GET(new Request('https://example.test/api/cron/retention', {
      headers: { authorization },
    }));
    assert.equal(response.status, 401);
  }
});
