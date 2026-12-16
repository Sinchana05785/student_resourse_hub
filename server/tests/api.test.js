const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');

process.env.ALLOW_MEMORY_DB_FALLBACK = 'true';
process.env.MONGO_URI = 'mongodb://127.0.0.1:27999/test_force_memory';
process.env.JWT_SECRET = 'test_secret_key';

const { connectDB, disconnectDB } = require('../src/config/db');
const { createApp } = require('../src/app');
const User = require('../src/models/User');
const { removeStoredFile } = require('../src/middleware/upload');

let server;
let baseUrl;
const createdFilePaths = [];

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

  const passwordHash = await bcrypt.hash('AdminPass123!', 10);
  await User.create({
    name: 'Test Admin',
    email: 'admin@test.edu',
    passwordHash,
    role: 'admin',
    department: 'General',
    semester: 'Semester 8',
  });
});

test.after(async () => {
  for (const fp of createdFilePaths) {
    removeStoredFile(fp);
  }
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await disconnectDB();
});

test('Full Study Resource Sharing Hub & 20 Enhanced Features API lifecycle', async () => {
  // 1. Health check
  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  assert.equal((await healthRes.json()).status, 'ok');

  // 2. Register two students & update profile
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Maya Patel',
      email: 'maya@college.edu',
      password: 'Password123!',
      department: 'CSE',
      semester: 'Semester 6',
    }),
  });
  assert.equal(regRes.status, 201);
  const regData = await regRes.json();
  const studentToken = regData.token;

  const reg2Res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Dev Rao',
      email: 'dev@college.edu',
      password: 'Password123!',
      department: 'CSE',
      semester: 'Semester 6',
    }),
  });
  assert.equal(reg2Res.status, 201);
  const student2Token = (await reg2Res.json()).token;

  const profRes = await fetch(`${baseUrl}/api/auth/profile`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${studentToken}`,
    },
    body: JSON.stringify({
      bio: 'Compiler & OS enthusiast',
      preferredSubjects: ['Compiler Design', 'Operating Systems'],
    }),
  });
  assert.equal(profRes.status, 200);
  assert.equal((await profRes.json()).user.bio, 'Compiler & OS enthusiast');

  // 3. Upload PDF -> starts as pending under Admin Approval System
  const pdfPayload = '%PDF-1.4\n% Sample compiler parsing PDF content';
  const form = new FormData();
  form.append('title', 'Compiler Design LL(1) Parsing Notes');
  form.append('description', 'First & Follow sets, predictive parsing table examples.');
  form.append('subject', 'Compiler Design');
  form.append('department', 'CSE');
  form.append('semester', 'Semester 6');
  form.append('unit', 'Unit 2');
  form.append('isImportantExamMaterial', 'true');
  form.append('resourceType', 'pdf_notes');
  form.append('file', new Blob([pdfPayload], { type: 'application/pdf' }), 'compiler-ll1-notes.pdf');

  const uploadRes = await fetch(`${baseUrl}/api/resources`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${studentToken}` },
    body: form,
  });
  assert.equal(uploadRes.status, 201);
  const uploadData = await uploadRes.json();
  const pdfId = uploadData.resource._id;
  if (uploadData.resource.filePath) {
    createdFilePaths.push(uploadData.resource.filePath);
  }
  assert.equal(uploadData.requiresApproval, true);
  assert.equal(uploadData.resource.status, 'pending');

  // Pending upload is NOT public yet
  const pendingPublicSearch = await fetch(`${baseUrl}/api/resources?q=LL(1)`);
  assert.equal((await pendingPublicSearch.json()).total, 0);

  // 4. Duplicate detection (same file hash -> 409)
  const dupForm = new FormData();
  dupForm.append('title', 'Another Title For Same File');
  dupForm.append('description', 'Duplicate file check');
  dupForm.append('subject', 'Compiler Design');
  dupForm.append('resourceType', 'pdf_notes');
  dupForm.append('file', new Blob([pdfPayload], { type: 'application/pdf' }), 'duplicate.pdf');
  const dupRes = await fetch(`${baseUrl}/api/resources`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${studentToken}` },
    body: dupForm,
  });
  assert.equal(dupRes.status, 409);

  // 5. Enforce single Admin (admin registration blocked -> 403), Faculty registration requires Admin approval
  const blockedAdminReg = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Fake Admin',
      email: 'fake.admin@test.edu',
      password: 'Password123!',
      role: 'admin',
    }),
  });
  assert.equal(blockedAdminReg.status, 403);

  const facultyRegRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Prof. Kavita Rao',
      email: 'kavita.faculty@test.edu',
      password: 'FacultyPass123!',
      role: 'faculty',
      department: 'CSE',
    }),
  });
  assert.equal(facultyRegRes.status, 201);
  const facultyRegData = await facultyRegRes.json();
  assert.equal(facultyRegData.pendingApproval, true);
  assert.equal(facultyRegData.user.role, 'faculty');
  assert.equal(facultyRegData.user.accountStatus, 'pending');

  // Pending faculty cannot sign in before Admin approval
  const pendingFacultyLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'kavita.faculty@test.edu', password: 'FacultyPass123!' }),
  });
  assert.equal(pendingFacultyLogin.status, 403);

  // Single Admin signs in, approves Faculty, and approves student upload request
  const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@test.edu', password: 'AdminPass123!' }),
  });
  assert.equal(adminLoginRes.status, 200);
  const adminToken = (await adminLoginRes.json()).token;

  const approveFacultyRes = await fetch(
    `${baseUrl}/api/admin/users/${facultyRegData.user._id}/approve-faculty`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ action: 'approve' }),
    }
  );
  assert.equal(approveFacultyRes.status, 200);
  assert.equal((await approveFacultyRes.json()).user.accountStatus, 'approved');

  // Approved faculty can log in, but does NOT have Admin approval authorization
  const approvedFacultyLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'kavita.faculty@test.edu', password: 'FacultyPass123!' }),
  });
  assert.equal(approvedFacultyLogin.status, 200);
  const facultyToken = (await approvedFacultyLogin.json()).token;
  const facultyAdminCheck = await fetch(`${baseUrl}/api/admin/stats`, {
    headers: { Authorization: `Bearer ${facultyToken}` },
  });
  assert.equal(facultyAdminCheck.status, 403);

  // Approved faculty uploads publish immediately without waiting for Admin resource approval
  const facultyUploadForm = new FormData();
  facultyUploadForm.append('title', 'Faculty Lecture Notes on Virtual Memory');
  facultyUploadForm.append('description', 'Official lecture link for OS module 3');
  facultyUploadForm.append('subject', 'Operating Systems');
  facultyUploadForm.append('department', 'CSE');
  facultyUploadForm.append('semester', 'Semester 5');
  facultyUploadForm.append('resourceType', 'link');
  facultyUploadForm.append('externalUrl', 'https://example.edu/os-virtual-memory');
  const facultyUploadRes = await fetch(`${baseUrl}/api/resources`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${facultyToken}` },
    body: facultyUploadForm,
  });
  assert.equal(facultyUploadRes.status, 201);
  const facultyUploadData = await facultyUploadRes.json();
  assert.equal(facultyUploadData.requiresApproval, false);
  assert.equal(facultyUploadData.resource.status, 'approved');

  const pendingQueueRes = await fetch(`${baseUrl}/api/admin/resources?filter=pending`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(pendingQueueRes.status, 200);
  const pendingQueue = await pendingQueueRes.json();
  assert.equal(pendingQueue.resources.length, 1);

  const approveRes = await fetch(`${baseUrl}/api/admin/resources/${pdfId}/moderate`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ action: 'approve' }),
  });
  assert.equal(approveRes.status, 200);
  assert.equal((await approveRes.json()).resource.status, 'approved');

  // Verify student got approval notification
  const notifRes = await fetch(`${baseUrl}/api/notifications`, {
    headers: { Authorization: `Bearer ${studentToken}` },
  });
  const notifJson = await notifRes.json();
  assert.ok(notifJson.unreadCount >= 1);

  // 6. Search + Department + Semester + Exam Prep filtering
  const searchRes = await fetch(
    `${baseUrl}/api/resources?q=LL(1)&department=CSE&semester=${encodeURIComponent('Semester 6')}&examPrep=true`
  );
  assert.equal(searchRes.status, 200);
  const searchData = await searchRes.json();
  assert.equal(searchData.total, 1);

  // 7. Inline PDF Preview (Content-Disposition: inline)
  const previewRes = await fetch(
    `${baseUrl}/api/resources/${pdfId}/preview?token=${encodeURIComponent(student2Token)}`
  );
  assert.equal(previewRes.status, 200);
  assert.ok((previewRes.headers.get('content-disposition') || '').startsWith('inline'));

  // 8. Bookmark toggle + list
  const bmRes = await fetch(`${baseUrl}/api/resources/${pdfId}/bookmark`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${student2Token}` },
  });
  assert.equal((await bmRes.json()).bookmarked, true);

  const bmListRes = await fetch(`${baseUrl}/api/resources/bookmarks`, {
    headers: { Authorization: `Bearer ${student2Token}` },
  });
  assert.equal((await bmListRes.json()).resources.length, 1);

  // 9. Upvote + Rating & Review + Comments & Replies
  const upRes = await fetch(`${baseUrl}/api/resources/${pdfId}/upvote`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${student2Token}` },
  });
  assert.equal((await upRes.json()).upvotesCount, 1);

  const reviewRes = await fetch(`${baseUrl}/api/resources/${pdfId}/reviews`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${student2Token}`,
    },
    body: JSON.stringify({ rating: 5, comment: 'Super helpful parsing table notes!' }),
  });
  assert.equal(reviewRes.status, 201);
  const reviewJson = await reviewRes.json();
  assert.equal(reviewJson.averageRating, 5);
  assert.equal(reviewJson.ratingsCount, 1);

  const commentRes = await fetch(`${baseUrl}/api/resources/${pdfId}/comments`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${student2Token}`,
    },
    body: JSON.stringify({ content: 'Are left-recursion elimination steps included?' }),
  });
  assert.equal(commentRes.status, 201);
  const parentCommentId = (await commentRes.json()).comment._id;

  const replyRes = await fetch(`${baseUrl}/api/resources/${pdfId}/comments`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${studentToken}`,
    },
    body: JSON.stringify({
      content: 'Yes, page 2 covers left factoring and left recursion!',
      parentComment: parentCommentId,
    }),
  });
  assert.equal(replyRes.status, 201);

  // 10. Download & verify Download History + Recently Viewed
  const dlRes = await fetch(
    `${baseUrl}/api/resources/${pdfId}/download?token=${encodeURIComponent(student2Token)}`
  );
  assert.equal(dlRes.status, 200);
  assert.ok((await dlRes.text()).includes('%PDF-1.4'));

  const [dlHistRes, recentHistRes] = await Promise.all([
    fetch(`${baseUrl}/api/resources/history/downloads`, {
      headers: { Authorization: `Bearer ${student2Token}` },
    }),
    fetch(`${baseUrl}/api/resources/history/recent`, {
      headers: { Authorization: `Bearer ${student2Token}` },
    }),
  ]);
  assert.equal((await dlHistRes.json()).resources.length, 1);
  assert.equal((await recentHistRes.json()).resources.length, 1);

  // 11. Trending, AI Recommendations, Leaderboard & Badges, Profile Summary
  const [trendRes, recRes, lbRes, profSummaryRes] = await Promise.all([
    fetch(`${baseUrl}/api/resources/trending`),
    fetch(`${baseUrl}/api/resources/recommendations`, {
      headers: { Authorization: `Bearer ${student2Token}` },
    }),
    fetch(`${baseUrl}/api/resources/leaderboard`),
    fetch(`${baseUrl}/api/auth/profile/summary`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    }),
  ]);
  assert.equal(trendRes.status, 200);
  assert.equal((await trendRes.json()).resources.length, 2);
  assert.equal((await recRes.json()).resources.length, 2);

  const lbJson = await lbRes.json();
  assert.equal(lbJson.contributors.length, 2);
  assert.ok(lbJson.contributors[0].badges.some((b) => b.name === 'Beginner Contributor'));

  const profSummary = await profSummaryRes.json();
  assert.equal(profSummary.metrics.approvedUploads, 1);

  // 12. Flag, Admin Analytics, Remove Resource, and Suspend Student
  const flagRes = await fetch(`${baseUrl}/api/resources/${pdfId}/flag`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${student2Token}`,
    },
    body: JSON.stringify({ reason: 'Testing moderation flow' }),
  });
  assert.equal(flagRes.status, 200);

  const statsRes = await fetch(`${baseUrl}/api/admin/stats`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const statsJson = await statsRes.json();
  assert.equal(statsJson.stats.flaggedResources, 1);
  assert.ok(statsJson.stats.byDepartment.length >= 1);

  const removeRes = await fetch(`${baseUrl}/api/admin/resources/${pdfId}/moderate`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ action: 'remove' }),
  });
  assert.equal((await removeRes.json()).resource.status, 'removed');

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
