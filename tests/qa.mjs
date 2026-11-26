import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'qalafix-qa-'));
const dbPath = path.join(testRoot, 'test.db');
const uploadPath = path.join(testRoot, 'uploads');
const port = 31000 + crypto.randomInt(1000, 7000);
const base = `http://127.0.0.1:${port}`;
const passcode = crypto.randomBytes(20).toString('hex');
const userPassword = 'TestPass-2026!';
const env = { ...process.env, PORT: String(port), NODE_ENV: 'production', ADMIN_PASSCODE: passcode,
  GEMINI_API_KEY: '', SESSION_SECRET: '', QALAFIX_DATABASE_PATH: dbPath, QALAFIX_UPLOADS_PATH: uploadPath };
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZmwAAAAASUVORK5CYII=', 'base64');
let child;
function start() {
  child = spawn(process.execPath, ['server.bundle.mjs'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', () => {});
  child.stderr.on('data', (chunk) => process.stderr.write(chunk));
  return new Promise(async (resolve, reject) => {
    for (let i = 0; i < 80; i++) {
      if (child.exitCode !== null) return reject(new Error(`Server exited with ${child.exitCode}`));
      try { const response = await fetch(base + '/api/health'); if (response.ok) return resolve(); } catch { /* waiting */ }
      await new Promise((next) => setTimeout(next, 100));
    }
    reject(new Error('Server did not start'));
  });
}
async function stop() {
  if (!child || child.exitCode !== null) return;
  const done = new Promise((resolve) => child.once('exit', resolve));
  child.kill();
  await done;
}
async function request(url, { method = 'GET', token, body, form, raw } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined || raw !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(base + url, { method, headers, body: form ?? raw ?? (body === undefined ? undefined : JSON.stringify(body)) });
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: response.status, data, headers: response.headers };
}
async function expect(status, url, options) {
  const result = await request(url, options);
  assert.equal(result.status, status, `${options?.method || 'GET'} ${url}: ${JSON.stringify(result.data)}`);
  return result.data;
}
function imageForm(fields = {}, bytes = png) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, String(value));
  form.append('photo', new Blob([bytes], { type: 'image/png' }), 'photo.png');
  return form;
}
async function register(name) {
  const email = `${name}-${crypto.randomUUID()}@example.test`;
  return { ...await expect(201, '/api/auth/register', { method: 'POST', body: { name: `QA ${name}`, email, password: userPassword, role: 'admin' } }), email };
}
async function login(email) {
  return expect(200, '/api/auth/login', { method: 'POST', body: { email, password: userPassword } });
}
async function run() {
  await start();
  try {
    const health = await expect(200, '/api/health');
    assert.equal(health.ok, true);
    assert.equal(health.aiConfigured, false);
    const page = await fetch(base + '/');
    assert.equal(page.status, 200);
    assert.match(await page.text(), /QalaFix/);
    const adminStatus = await expect(200, '/api/auth/admin-status');
    assert.equal(adminStatus.claimEnabled, false);
    await expect(403, '/api/auth/admin-claim', { method: 'POST', body: { passcode: 'unsafe-claim', email: 'admin@example.test' } });
    const admin = await expect(200, '/api/auth/admin-login', { method: 'POST', body: { email: 'admin@qalafix.kz', passcode } });
    const resident = await register('resident');
    const owner = await register('owner');
    const manager = await register('manager');
    const worker = await register('worker');
    const outsider = await register('outsider');
    assert.equal(owner.user.role, 'citizen');
    await expect(401, '/api/business/companies/mine');
    await expect(401, '/api/auth/me', { token: admin.token + 'tampered' });
    await expect(400, '/api/auth/login', { method: 'POST', raw: '{bad-json' });
    const invalid = imageForm({ title: 'Test issue', description: 'This is a valid issue description.', category: 'lighting', address: 'Abay 10', latitude: 43.24, longitude: 76.93 }, Buffer.from('not a PNG'));
    await expect(400, '/api/issues', { method: 'POST', token: resident.token, form: invalid });
    await expect(400, '/api/ai/analyze-photo', { method: 'POST', form: imageForm({}, Buffer.from('not a PNG')) });
    await expect(413, '/api/ai/analyze-photo', { method: 'POST', form: imageForm({}, Buffer.alloc(8 * 1024 * 1024 + 1)) });
    await expect(503, '/api/ai/analyze-photo', { method: 'POST', form: imageForm() });
    await expect(503, '/api/ai/analytics-summary', { method: 'POST', body: { lang: 'ru' } });
    await expect(503, '/api/ai/assistant', { method: 'POST', body: { question: 'Где сломан фонарь?' } });
    const issue = (await expect(201, '/api/issues', { method: 'POST', token: resident.token,
      form: imageForm({ title: 'Сломан фонарь в парке', description: 'Фонарь у входа в парк не работает вечером.', category: 'lighting', priority: 'high', district: 'Алмалинский', address: 'Проспект Абая 70', latitude: 43.24, longitude: 76.93, source_type: 'citizen_photo' }) })).issue;
    assert.equal(issue.status, 'detected');
    assert.ok((await expect(200, '/api/issues')).issues.some((item) => item.id === issue.id));
    await expect(403, `/api/admin/issues/${issue.id}`, { method: 'PATCH', token: owner.token, body: { status: 'accepted' } });
    await expect(200, `/api/admin/issues/${issue.id}`, { method: 'PATCH', token: admin.token, body: { status: 'accepted' } });
    const companyInput = (name, categories = ['lighting']) => ({ name, description: 'QA company', work_categories: categories, service_districts: ['Алмалинский'] });
    const company = (await expect(201, '/api/business/companies', { method: 'POST', token: owner.token, body: companyInput('QA Lighting') })).company;
    const otherCompany = (await expect(201, '/api/business/companies', { method: 'POST', token: outsider.token, body: companyInput('QA Roads', ['roads']) })).company;
    assert.equal(company.verification_status, 'pending');
    await expect(403, `/api/business/admin/companies/${company.id}/review`, { method: 'PATCH', token: owner.token, body: { status: 'verified' } });
    await expect(200, `/api/business/admin/companies/${company.id}/review`, { method: 'PATCH', token: admin.token, body: { status: 'verified' } });
    await expect(200, `/api/business/admin/companies/${otherCompany.id}/review`, { method: 'PATCH', token: admin.token, body: { status: 'verified' } });
    const companySuggestions = await expect(200, `/api/business/admin/issues/${issue.id}/company-recommendations`, { token: admin.token });
    assert.equal(companySuggestions.method, 'rule_based');
    assert.deepEqual(companySuggestions.recommendations.map((item) => item.company_id), [company.id]);
    await expect(201, `/api/business/admin/companies/${company.id}/issues/${issue.id}/access`, { method: 'POST', token: admin.token });
    for (const [person, role] of [[manager, 'manager'], [worker, 'employee']]) {
      const invite = (await expect(201, `/api/business/companies/${company.id}/invitations`, { method: 'POST', token: owner.token, body: { email: person.email, role } })).invitation;
      await expect(409, `/api/business/invitations/${invite.token}/accept`, { method: 'POST', token: outsider.token });
      await expect(200, `/api/business/invitations/${invite.token}/accept`, { method: 'POST', token: person.token });
      await expect(409, `/api/business/invitations/${invite.token}/accept`, { method: 'POST', token: person.token });
    }
    const workerMember = (await expect(200, `/api/business/companies/${company.id}/members`, { token: owner.token })).members.find((item) => item.user_id === worker.user.id);
    await expect(403, `/api/business/companies/${company.id}/members/${workerMember.id}/role`, { method: 'PATCH', token: worker.token, body: { role: 'manager' } });
    const expiredInvite = (await expect(201, `/api/business/companies/${company.id}/invitations`, { method: 'POST', token: owner.token, body: { email: outsider.email, role: 'employee' } })).invitation;
    {
      const Database = (await import('better-sqlite3')).default;
      const temporaryDb = new Database(dbPath);
      const hash = crypto.createHash('sha256').update(expiredInvite.token).digest('hex');
      temporaryDb.prepare("UPDATE company_invitations SET expires_at = datetime('now', '-1 day') WHERE token_hash = ?").run(hash);
      temporaryDb.close();
    }
    await expect(409, `/api/business/invitations/${expiredInvite.token}/accept`, { method: 'POST', token: outsider.token });
    const workerSuggestions = await expect(200, `/api/business/companies/${company.id}/issues/${issue.id}/worker-recommendations`, { token: manager.token });
    assert.equal(workerSuggestions.method, 'rule_based');
    assert.ok(workerSuggestions.recommendations.some((item) => item.user_id === worker.user.id && item.availability === 'not_recorded'));
    await expect(403, `/api/business/companies/${company.id}/issues/${issue.id}/worker-recommendations`, { token: worker.token });
    await expect(404, `/api/business/companies/${company.id}/analytics`, { token: outsider.token });
    await expect(403, `/api/business/companies/${company.id}/analytics`, { token: worker.token });
    await expect(503, `/api/business/companies/${company.id}/issues/${issue.id}/worker-recommendations/explain`, { method: 'POST', token: manager.token });
    const deadline = new Date(Date.now() + 86400000).toISOString();
    const task = (await expect(201, `/api/business/companies/${company.id}/tasks`, { method: 'POST', token: manager.token,
      body: { issue_id: issue.id, assigned_user_id: worker.user.id, description: 'Restore the light and photograph it.', due_at: deadline } })).task;
    await expect(409, `/api/business/companies/${company.id}/tasks`, { method: 'POST', token: manager.token,
      body: { issue_id: issue.id, assigned_user_id: worker.user.id, description: 'Duplicate task.', due_at: deadline } });
    const unmatched = (await expect(201, '/api/issues', { method: 'POST', token: resident.token,
      form: imageForm({ title: 'Открытый колодец у школы', description: 'Повреждена крышка колодца на тротуаре.', category: 'safety', priority: 'high', district: 'Алмалинский', address: 'Улица Толе би 30', latitude: 43.245, longitude: 76.94 }) })).issue;
    await expect(200, `/api/admin/issues/${unmatched.id}`, { method: 'PATCH', token: admin.token, body: { status: 'accepted' } });
    assert.equal((await expect(200, `/api/business/admin/issues/${unmatched.id}/company-recommendations`, { token: admin.token })).recommendations.length, 0);
    const concurrentIssue = (await expect(201, '/api/issues', { method: 'POST', token: resident.token,
      form: imageForm({ title: 'Погас фонарь у дома', description: 'Во дворе не горит фонарь уже несколько дней.', category: 'lighting', priority: 'medium', district: 'Алмалинский', address: 'Улица Толе би 50', latitude: 43.246, longitude: 76.942 }) })).issue;
    await expect(200, `/api/admin/issues/${concurrentIssue.id}`, { method: 'PATCH', token: admin.token, body: { status: 'accepted' } });
    await expect(201, `/api/business/admin/companies/${company.id}/issues/${concurrentIssue.id}/access`, { method: 'POST', token: admin.token });
    const parallelBody = { issue_id: concurrentIssue.id, assigned_user_id: worker.user.id, description: 'Repair second light.', due_at: deadline };
    const parallelResults = await Promise.all([request(`/api/business/companies/${company.id}/tasks`, { method: 'POST', token: manager.token, body: parallelBody }), request(`/api/business/companies/${company.id}/tasks`, { method: 'POST', token: manager.token, body: parallelBody })]);
    assert.deepEqual(parallelResults.map((item) => item.status).sort(), [201, 409]);
    await expect(404, `/api/business/tasks/${task.id}`, { token: outsider.token });
    await expect(403, `/api/business/companies/${company.id}/tasks/${task.id}/schedule`, { method: 'PATCH', token: worker.token, body: { due_at: deadline } });
    await expect(200, `/api/business/tasks/${task.id}/accept`, { method: 'POST', token: worker.token });
    await expect(200, `/api/business/tasks/${task.id}/start`, { method: 'POST', token: worker.token });
    assert.equal((await expect(200, `/api/issues/${issue.id}`)).issue.status, 'in_progress');
    await expect(409, `/api/business/tasks/${task.id}/submit`, { method: 'POST', token: worker.token });
    await expect(400, `/api/business/tasks/${task.id}/photos/after`, { method: 'POST', token: worker.token, form: imageForm({}, Buffer.from('bad')) });
    await expect(201, `/api/business/tasks/${task.id}/photos/after`, { method: 'POST', token: worker.token, form: imageForm() });
    await expect(201, `/api/business/tasks/${task.id}/comments`, { method: 'POST', token: worker.token, body: { content: 'The light is working.' } });
    await expect(200, `/api/business/tasks/${task.id}/submit`, { method: 'POST', token: worker.token });
    await expect(403, `/api/business/tasks/${task.id}/review`, { method: 'POST', token: worker.token, body: { decision: 'completed' } });
    await expect(200, `/api/business/tasks/${task.id}/review`, { method: 'POST', token: manager.token, body: { decision: 'rework', comment: 'Please check the fixture again.' } });
    await expect(200, `/api/business/tasks/${task.id}/start`, { method: 'POST', token: worker.token });
    await expect(200, `/api/business/tasks/${task.id}/submit`, { method: 'POST', token: worker.token });
    await expect(200, `/api/business/tasks/${task.id}/review`, { method: 'POST', token: owner.token, body: { decision: 'completed' } });
    assert.equal((await expect(200, `/api/issues/${issue.id}`)).issue.status, 'resolved');
    const details = await expect(200, `/api/business/tasks/${task.id}`, { token: worker.token });
    assert.ok(details.history.some((event) => event.event_type === 'rework_requested'));
    assert.ok(details.photos.some((photo) => photo.phase === 'after'));
    assert.ok((await expect(200, '/api/my/notifications', { token: resident.token })).notifications.some((notice) => notice.issue_id === issue.id && notice.text.includes('resolved')));
    const analytics = await expect(200, `/api/business/companies/${company.id}/analytics`, { token: manager.token });
    assert.equal(analytics.total, 2);
    assert.equal(analytics.completed, 1);
    assert.equal(analytics.category_counts.lighting, 2);
    assert.equal(Object.values(analytics.daily_completion).reduce((a, b) => a + b, 0), 1);
    const empty = await expect(200, `/api/business/companies/${otherCompany.id}/analytics`, { token: outsider.token });
    assert.equal(empty.total, 0);
    assert.equal(empty.average_completion_hours, null);
    const forum = (await expect(201, '/api/forum', { method: 'POST', token: resident.token,
      body: { title: 'Обсуждение фонаря', content: 'Ждём подтверждения результата ремонта фонаря.', topic_type: 'discussion', district: 'Алмалинский', related_issue_id: issue.id } })).post;
    await expect(201, `/api/forum/${forum.id}/replies`, { method: 'POST', token: worker.token, body: { content: 'Ремонт завершён.' } });
    await expect(200, `/api/forum/${forum.id}/like`, { method: 'POST', token: owner.token });
    await expect(403, `/api/forum/${forum.id}`, { method: 'DELETE', token: owner.token });
    assert.ok((await expect(200, `/api/forum?related_issue_id=${issue.id}&search=фонаря`)).posts.some((post) => post.id === forum.id));
    const malicious = await expect(200, '/api/forum?search=%27%20OR%201%3D1');
    assert.ok(Array.isArray(malicious.posts));
    const sessionBefore = await expect(200, '/api/auth/me', { token: resident.token });
    assert.equal(sessionBefore.user.id, resident.user.id);
    await stop();
    await start();
    assert.equal((await expect(200, '/api/auth/me', { token: resident.token })).user.id, resident.user.id);
    assert.equal((await expect(200, `/api/issues/${issue.id}`)).issue.status, 'resolved');
    assert.equal((await expect(200, `/api/business/tasks/${task.id}`, { token: owner.token })).task.status, 'completed');
    assert.equal((await expect(200, `/api/forum/${forum.id}`)).post.related_issue_id, issue.id);
    await expect(200, `/api/forum/${forum.id}`, { method: 'DELETE', token: resident.token });
    await expect(404, `/api/forum/${forum.id}`);
    const persisted = await expect(200, `/api/business/tasks/${task.id}`, { token: owner.token });
    for (const photo of persisted.photos) assert.equal((await fetch(base + photo.image_url)).status, 200);
    const Database = (await import('better-sqlite3')).default;
    const db = new Database(dbPath, { readonly: true });
    assert.equal(db.pragma('integrity_check', { simple: true }), 'ok');
    assert.equal(db.pragma('foreign_key_check').length, 0);
    db.close();
    const timings = await Promise.all(Array.from({ length: 20 }, async () => {
      const started = performance.now();
      const response = await fetch(base + '/api/issues');
      assert.equal(response.status, 200);
      await response.arrayBuffer();
      return Math.round(performance.now() - started);
    }));
    timings.sort((a, b) => a - b);
    const bundleName = fs.readdirSync(path.join(root, 'dist', 'assets')).find((name) => /^index-.*\.js$/.test(name));
    const bundleBytes = bundleName ? fs.statSync(path.join(root, 'dist', 'assets', bundleName)).size : null;
    console.log(JSON.stringify({ result: 'PASS', tempDatabase: dbPath, issueId: issue.id, taskId: task.id, forumId: forum.id,
      completed: analytics.completed, photos: persisted.photos.length, analyticsEmpty: empty.total === 0, aiConfigured: health.aiConfigured,
      apiIssuesParallel20P95Ms: timings[18], frontendBundleBytes: bundleBytes }));
  } finally { await stop(); }
}
await run();
