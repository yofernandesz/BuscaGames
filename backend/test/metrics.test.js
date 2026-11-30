import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { openCatalog } from '../src/catalog/catalog.js';
import { createApp } from '../src/server.js';

test('Prometheus counts API responses without counting health checks or scrapes', async (t) => {
  const db = openCatalog(':memory:');
  const app = createApp(db);
  app.listen(0, '127.0.0.1');
  t.after(async () => {
    await new Promise((resolve) => app.close(resolve));
    db.close();
  });
  await once(app, 'listening');
  const base = `http://127.0.0.1:${app.address().port}`;

  for (const [path, status] of [['/metrics', 200], ['/api/health', 200], ['/api/games', 200], ['/api/games?limit=0', 400]]) {
    const response = await fetch(base + path);
    assert.equal(response.status, status);
    await response.text();
  }

  const response = await fetch(base + '/metrics');
  assert.match(response.headers.get('content-type'), /^text\/plain; version=0\.0\.4/);
  const metrics = await response.text();
  assert.match(metrics, /^buscagames_http_requests_total\{status_class="2xx"\} 1$/m);
  assert.match(metrics, /^buscagames_http_requests_total\{status_class="4xx"\} 1$/m);
  assert.match(metrics, /^buscagames_http_request_duration_seconds_bucket\{le="\+Inf"\} 2$/m);
  assert.match(metrics, /^buscagames_http_request_duration_seconds_count 2$/m);
  assert.equal((await fetch(base + '/metrics', { method: 'HEAD' })).status, 200);
  assert.equal((await fetch(base + '/metrics', { method: 'POST' })).status, 405);
});
