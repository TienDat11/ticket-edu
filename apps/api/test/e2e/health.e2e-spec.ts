import { describe, expect, it } from 'vitest';
import { api } from './helpers';

describe('health', () => {
  it('reports ok when the database is reachable', async () => {
    const res = await api('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('answers unknown routes with 404', async () => {
    const res = await api('/does-not-exist');
    expect(res.status).toBe(404);
  });
});
