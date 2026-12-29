import { describe, expect, it } from 'vitest';
import { ensureAnonymousSession, supabase } from './backend';

describe('backend demo fallback', () => {
  it('stays in local demo mode when Supabase env vars are not set', async () => {
    expect(supabase).toBeNull();
    await expect(ensureAnonymousSession()).resolves.toBeNull();
  });
});
