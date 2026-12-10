const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');

process.env.ALLOW_MEMORY_DB_FALLBACK = 'true';
process.env.MONGO_URI = 'mongodb://127.0.0.1:27999/test_force_memory';
process.env.JWT_SECRET = 'test_secret_key';

const { connectDB, disconnectDB } = require('../src/config/db');
const { createApp } = require('../src/app');
const User = require('../src/models/User');

let server;
let baseUrl;

test.before(async () => {
  await connectDB();
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });

  // Create an admin user for moderation tests
  const passwordHash = await bcrypt.hash('AdminPass123!', 10);
  await User.create({
    name: 'Test Admin',
    email: 'admin@test.edu',
    passwordHash,
    role: 'admin',
    department: 'Academic Affairs',
  });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDB();
});

test('Full Study Resource Sharing Hub API lifecycle', async () => {
  // 1. Health check
  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  const healthJson = await healthRes.json();
  assert.equal(healthJson.status, 'ok');

  // 2. Register student
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Maya Patel',
      email: 'maya@college.edu',
      password: 'Password123!',
      department: 'Computer Science',
      semester: 'Semester 6',
    }),
  });
  assert.equal(regRes.status, 201);
  const regData = await regRes.json();
  assert.ok(regData.token);
  assert.equal(regData.user.role, 'student');
  const studentToken = regData.token;

  // 3. Upload a PDF study note using FormData (Multer)
  const form = new FormData();
  form.append('title', 'Compiler Design LL(1) Parsing Notes');
  form.append('description', 'First & Follow sets, predictive parsing table examples.');
  form.append('subject', 'Compiler Design');
  form.append('resourceType', 'pdf_notes');
  form.append(
    'file',
    new Blob(['%PDF-1.4\n% Sample test PDF content'], { type: 'application/pdf' }),
    'compiler-ll1-notes.pdf'
  );

  const uploadRes = await fetch(`${baseUrl}/api/resources`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${studentToken}` },
    body: form,
  });
  assert.equal(uploadRes.status, 201);
  const uploadData = await uploadRes.json();
  const pdfId = uploadData.resource._id;
  assert.equal(uploadData.resource.subject, 'Compiler Design');
  assert.equal(uploadData.resource.originalFileName, 'compiler-ll1-notes.pdf');

  // 4. Upload an educational link
  const linkForm = new FormData();
  linkForm.append('title', 'Operating Systems Three Easy Pieces');
  linkForm.append('description', 'Free online OS textbook chapters.');
  linkForm.append('subject', 'Operating Systems');
  linkForm.append('resourceType', 'link');
  linkForm.append('externalUrl', 'https://pages.cs.wisc.edu/~remzi/OSTEP/');

  const linkRes = await fetch(`${baseUrl}/api/resources`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${studentToken}` },
    body: linkForm,
  });
  assert.equal(linkRes.status, 201);

  // 5. Search & Subject Filter
  const searchRes = await fetch(
    `${baseUrl}/api/resources?q=LL(1)&subject=${encodeURIComponent('Compiler Design')}`
  );
  assert.equal(searchRes.status, 200);
  const searchData = await searchRes.json();
  assert.equal(searchData.total, 1);
  assert.equal(searchData.resources[0]._id, pdfId);

  // 6. Toggle Upvote on & off
  const up1 = await fetch(`${baseUrl}/api/resources/${pdfId}/upvote`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${studentToken}` },
  });
  assert.equal(up1.status, 200);
  const up1Json = await up1.json();
  assert.equal(up1Json.upvoted, true);
  assert.equal(up1Json.upvotesCount, 1);

  const up2 = await fetch(`${baseUrl}/api/resources/${pdfId}/upvote`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${studentToken}` },
  });
  const up2Json = await up2.json();
  assert.equal(up2Json.upvoted, false);
  assert.equal(up2Json.upvotesCount, 0);

  // 7. Download file and verify counter increments
  const dlRes = await fetch(`${baseUrl}/api/resources/${pdfId}/download`);
  assert.equal(dlRes.status, 200);
  const dlBuffer = await dlRes.text();
  assert.ok(dlBuffer.includes('%PDF-1.4'));

  const detailRes = await fetch(`${baseUrl}/api/resources/${pdfId}`);
  const detailJson = await detailRes.json();
  assert.equal(detailJson.resource.downloadsCount, 1);

  // 8. Flag resource and moderate as Admin
  const flagRes = await fetch(`${baseUrl}/api/resources/${pdfId}/flag`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${studentToken}`,
    },
    body: JSON.stringify({ reason: 'Wrong subject tag for testing' }),
  });
  assert.equal(flagRes.status, 200);

  const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@test.edu', password: 'AdminPass123!' }),
  });
  assert.equal(adminLoginRes.status, 200);
  const adminToken = (await adminLoginRes.json()).token;

  const flaggedQueueRes = await fetch(`${baseUrl}/api/admin/resources?filter=flagged`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const flaggedQueue = await flaggedQueueRes.json();
  assert.equal(flaggedQueue.resources.length, 1);

  const modRes = await fetch(`${baseUrl}/api/admin/resources/${pdfId}/moderate`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ action: 'remove' }),
  });
  assert.equal(modRes.status, 200);
  assert.equal((await modRes.json()).resource.status, 'removed');

  // Removed resource should no longer appear in public search
  const afterRemoveSearch = await fetch(`${baseUrl}/api/resources?q=LL(1)`);
  assert.equal((await afterRemoveSearch.json()).total, 0);

  // 9. Suspend student and verify access blocked
  const suspendRes = await fetch(`${baseUrl}/api/admin/users/${regData.user._id}/suspend`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ isSuspended: true }),
  });
  assert.equal(suspendRes.status, 200);

  const blockedMe = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${studentToken}` },
  });
  assert.equal(blockedMe.status, 403);
});
