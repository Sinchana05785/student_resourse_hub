const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Resource = require('../models/Resource');
const Vote = require('../models/Vote');
const Bookmark = require('../models/Bookmark');
const Review = require('../models/Review');
const Comment = require('../models/Comment');
const ActivityLog = require('../models/ActivityLog');
const Notification = require('../models/Notification');
const SystemSetting = require('../models/SystemSetting');
const { UPLOAD_DIR } = require('../middleware/upload');

function createSampleFile(filename, content) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const target = path.join(UPLOAD_DIR, filename);
  if (!fs.existsSync(target)) {
    fs.writeFileSync(target, content, 'utf8');
  }
  const buffer = fs.readFileSync(target);
  const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');
  return {
    filePath: `uploads/${filename}`,
    fileSize: buffer.length,
    fileHash,
  };
}

function createMinimalPdfBuffer(titleText) {
  const escaped = titleText.replace(/[()\\]/g, '');
  const streamContent = `BT /F1 18 Tf 50 740 Td (${escaped}) Tj 0 -30 Td /F1 12 Tf (Shared via Study Resource Sharing Hub - Preview & Download Ready) Tj ET`;
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${Buffer.byteLength(streamContent, 'utf8')} >> stream\n${streamContent}\nendstream endobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return pdf;
}

const DEPT_UPGRADE_MAP = {
  'Computer Science': 'CSE',
  'Information Technology': 'ISE',
  'Electronics & Communication': 'ECE',
  'AI & Data Science': 'AIML',
};

async function seedAllSampleData() {
  await SystemSetting.updateOne(
    { key: 'requireAdminApproval' },
    { $setOnInsert: { key: 'requireAdminApproval', value: true } },
    { upsert: true }
  );

  const [adminHash, studentHash, facultyHash] = await Promise.all([
    bcrypt.hash('Admin@123', 10),
    bcrypt.hash('Student@123', 10),
    bcrypt.hash('Faculty@123', 10),
  ]);

  const userSpecs = [
    {
      name: 'Campus Admin',
      email: 'admin@studyhub.edu',
      passwordHash: adminHash,
      role: 'admin',
      accountStatus: 'approved',
      department: 'General',
      semester: 'Faculty / Admin',
      bio: 'Single platform administrator reviewing faculty requests, student uploads, and moderation.',
      preferredSubjects: [],
    },
    {
      name: 'Dr. Meera Krishnan',
      email: 'faculty@studyhub.edu',
      passwordHash: facultyHash,
      role: 'faculty',
      accountStatus: 'approved',
      department: 'CSE',
      semester: 'Faculty',
      bio: 'Associate Professor sharing verified lecture slides and exam question banks.',
      preferredSubjects: ['Operating Systems', 'Data Structures & Algorithms'],
    },
    {
      name: 'Prof. Arvind Joshi',
      email: 'arvind.faculty@studyhub.edu',
      passwordHash: facultyHash,
      role: 'faculty',
      accountStatus: 'pending',
      department: 'AIML',
      semester: 'Faculty',
      bio: 'Assistant Professor awaiting Admin approval to publish AI/ML study materials.',
      preferredSubjects: ['Machine Learning'],
    },
    {
      name: 'Aarav Sharma',
      email: 'aarav@studyhub.edu',
      passwordHash: studentHash,
      role: 'student',
      department: 'CSE',
      semester: 'Semester 5',
      bio: 'CSE junior sharing algorithm notes, OS PYQs, and visual guides.',
      preferredSubjects: ['Data Structures & Algorithms', 'Operating Systems'],
    },
    {
      name: 'Priya Nair',
      email: 'priya@studyhub.edu',
      passwordHash: studentHash,
      role: 'student',
      department: 'ISE',
      semester: 'Semester 4',
      bio: 'ISE student passionate about databases, computer networks, and concise cheat sheets.',
      preferredSubjects: ['Database Management Systems', 'Computer Networks'],
    },
    {
      name: 'Rohan Kulkarni',
      email: 'rohan@studyhub.edu',
      passwordHash: studentHash,
      role: 'student',
      department: 'CSE',
      semester: 'Semester 6',
      bio: 'Full-stack developer sharing React, Express, and Software Engineering notes.',
      preferredSubjects: ['Web Development', 'Software Engineering'],
    },
    {
      name: 'Sneha Iyer',
      email: 'sneha@studyhub.edu',
      passwordHash: studentHash,
      role: 'student',
      department: 'ECE',
      semester: 'Semester 3',
      bio: 'ECE undergrad organizing digital logic PYQs and circuit lab notes.',
      preferredSubjects: ['Electronics & Digital Logic'],
    },
    {
      name: 'Kabir Mehta',
      email: 'kabir@studyhub.edu',
      passwordHash: studentHash,
      role: 'student',
      department: 'AIML',
      semester: 'Semester 7',
      bio: 'AIML senior curating ML derivations, DP patterns, and placement prep guides.',
      preferredSubjects: ['Machine Learning', 'Data Structures & Algorithms'],
    },
    {
      name: 'Ananya Verma',
      email: 'ananya@studyhub.edu',
      passwordHash: studentHash,
      role: 'student',
      department: 'CSE',
      semester: 'Semester 2',
      bio: 'First-year/second-year CSE student sharing discrete math revision formulas.',
      preferredSubjects: ['Discrete Mathematics'],
    },
  ];

  const usersByEmail = new Map();
  let usersCreated = 0;

  for (const spec of userSpecs) {
    let user = await User.findOne({ email: spec.email });
    if (!user && spec.role === 'admin') {
      // Enforce strictly one admin in the database
      user = await User.findOne({ role: 'admin' });
    }
    if (!user) {
      user = await User.create(spec);
      usersCreated += 1;
    } else {
      let dirty = false;
      if (DEPT_UPGRADE_MAP[user.department]) {
        user.department = DEPT_UPGRADE_MAP[user.department];
        dirty = true;
      }
      if (!user.accountStatus) {
        user.accountStatus = spec.accountStatus || 'approved';
        dirty = true;
      }
      if (!user.bio && spec.bio) {
        user.bio = spec.bio;
        dirty = true;
      }
      if ((!user.preferredSubjects || user.preferredSubjects.length === 0) && spec.preferredSubjects.length) {
        user.preferredSubjects = spec.preferredSubjects;
        dirty = true;
      }
      if (dirty) await user.save();
    }
    usersByEmail.set(spec.email, user);
  }

  const admin = usersByEmail.get('admin@studyhub.edu');
  const aarav = usersByEmail.get('aarav@studyhub.edu');
  const priya = usersByEmail.get('priya@studyhub.edu');
  const rohan = usersByEmail.get('rohan@studyhub.edu');
  const sneha = usersByEmail.get('sneha@studyhub.edu');
  const kabir = usersByEmail.get('kabir@studyhub.edu');
  const ananya = usersByEmail.get('ananya@studyhub.edu');

  const files = {
    dsaPdf: createSampleFile(
      'sample-dsa-trees-graphs.pdf',
      createMinimalPdfBuffer('DSA Complete Unit 3 Notes - Trees, Heaps & Graphs')
    ),
    osPyq: createSampleFile(
      'sample-os-pyq-2024.pdf',
      createMinimalPdfBuffer('Operating Systems End-Semester Question Paper 2024')
    ),
    dbmsNotes: createSampleFile(
      'sample-dbms-normalization-cheat-sheet.txt',
      [
        'DBMS Normalization & SQL Joins Quick Revision',
        '==============================================',
        '1NF: Atomic column values, no repeating groups.',
        '2NF: 1NF + no partial dependency on a composite primary key.',
        '3NF: 2NF + no transitive dependency (non-key -> non-key).',
        'BCNF: Every determinant is a candidate key.',
        '',
        'ACID Properties: Atomicity, Consistency, Isolation, Durability.',
      ].join('\n')
    ),
    cnSlides: createSampleFile(
      'sample-cn-tcp-ip-summary.pdf',
      createMinimalPdfBuffer('Computer Networks TCP/IP & Routing Lecture Slides')
    ),
    seSlides: createSampleFile(
      'sample-se-agile-sdlc-slides.pdf',
      createMinimalPdfBuffer('Software Engineering Agile, Scrum & Testing Slides')
    ),
    dmHandwritten: createSampleFile(
      'sample-discrete-math-graph-theory.txt',
      [
        'Discrete Mathematics - Graph Theory & Recurrence Relations',
        '=========================================================',
        '- Handshaking Lemma: Sum of degrees = 2 * |E|',
        '- Eulerian Circuit: Connected graph where every vertex has even degree',
        '- Planar Graphs (Euler Formula): V - E + F = 2',
        '- Master Theorem: T(n) = aT(n/b) + f(n)',
      ].join('\n')
    ),
    mlNotes: createSampleFile(
      'sample-ml-gradient-descent-svm.pdf',
      createMinimalPdfBuffer('Machine Learning Regression, SVM & Regularization Notes')
    ),
    webNotes: createSampleFile(
      'sample-web-react-hooks-rest.txt',
      [
        'Full-Stack Web Dev Cheat Sheet (React + Express + MongoDB)',
        '==========================================================',
        '- React Hooks: useState, useEffect, useCallback, useMemo, useContext',
        '- REST Status Codes: 200 OK, 201 Created, 400 Bad Request, 401 Unauthorized, 403 Forbidden, 404 Not Found',
        '- JWT Auth Flow: Login -> Sign JWT -> Send Authorization: Bearer <token>',
      ].join('\n')
    ),
    ecePyq: createSampleFile(
      'sample-digital-logic-pyq-2023.pdf',
      createMinimalPdfBuffer('Digital Logic & Microprocessors Previous Year Paper 2023')
    ),
    dbmsPyq: createSampleFile(
      'sample-dbms-midsem-pyq-2024.pdf',
      createMinimalPdfBuffer('DBMS Mid-Semester Question Paper & Solutions 2024')
    ),
    dsaDpNotes: createSampleFile(
      'sample-dsa-dynamic-programming.pdf',
      createMinimalPdfBuffer('Dynamic Programming Patterns - Knapsack, LCS & Matrix Chain')
    ),
    resumeGuide: createSampleFile(
      'sample-placement-interview-checklist.txt',
      [
        'Campus Placement & Technical Interview Prep Checklist',
        '=====================================================',
        '1. Core CS: OS, DBMS, Computer Networks, OOPs',
        '2. Coding: Arrays, Trees, Graphs, Dynamic Programming',
        '3. Projects: Architecture diagram, trade-offs, live demo',
      ].join('\n')
    ),
    pendingOsNotes: createSampleFile(
      'sample-pending-os-deadlocks.pdf',
      createMinimalPdfBuffer('Operating Systems Unit 4 Deadlocks & Bankers Algorithm')
    ),
    pendingAimPyq: createSampleFile(
      'sample-pending-ml-pyq-2025.pdf',
      createMinimalPdfBuffer('Machine Learning Model Question Paper 2025')
    ),
  };

  const resourceSpecs = [
    {
      title: 'DSA Unit 3 & 4 Complete Notes — Trees, AVL & Graph Algorithms',
      description:
        'Structured semester notes covering Binary Search Trees, AVL rotations, Dijkstra, Prim/Kruskal MST, and time complexity proofs with dry-run examples.',
      subject: 'Data Structures & Algorithms',
      department: 'CSE',
      semester: 'Semester 3',
      unit: 'Unit 3',
      isImportantExamMaterial: true,
      resourceType: 'pdf_notes',
      ...files.dsaPdf,
      originalFileName: 'DSA_Trees_and_Graphs_Notes.pdf',
      mimeType: 'application/pdf',
      uploadedBy: aarav._id,
      downloadsCount: 48,
      status: 'approved',
      voters: [admin, priya, rohan, kabir, sneha],
      reviews: [
        { user: priya, rating: 5, comment: 'AVL rotation diagrams saved me right before finals!' },
        { user: rohan, rating: 5, comment: 'Clear dry runs for Dijkstra and Kruskal.' },
      ],
    },
    {
      title: 'DBMS Normalization (1NF to BCNF) & Indexing Revision Sheet',
      description:
        'Concise handwritten-style revision sheet summarizing functional dependencies, canonical cover, lossless join decomposition, and B+ tree indexing.',
      subject: 'Database Management Systems',
      department: 'ISE',
      semester: 'Semester 4',
      unit: 'Revision Notes',
      isImportantExamMaterial: true,
      resourceType: 'handwritten_notes',
      ...files.dbmsNotes,
      originalFileName: 'DBMS_Normalization_CheatSheet.txt',
      mimeType: 'text/plain',
      uploadedBy: priya._id,
      downloadsCount: 31,
      status: 'approved',
      voters: [aarav, rohan, ananya],
      reviews: [{ user: aarav, rating: 5, comment: 'Crisp and easy to revise in 15 minutes.' }],
    },
    {
      title: 'Operating Systems End-Semester Previous Year Question Paper (2024)',
      description:
        'Solved university end-semester PYQ covering CPU scheduling, Banker’s algorithm deadlocks, virtual memory page replacement, and disk scheduling.',
      subject: 'Operating Systems',
      department: 'CSE',
      semester: 'Semester 5',
      unit: 'Full Syllabus',
      isImportantExamMaterial: true,
      examYear: '2024',
      examType: 'End-Sem',
      resourceType: 'pyq',
      ...files.osPyq,
      originalFileName: 'OS_EndSem_PYQ_2024.pdf',
      mimeType: 'application/pdf',
      uploadedBy: aarav._id,
      downloadsCount: 64,
      status: 'approved',
      voters: [priya, rohan, kabir, ananya],
      reviews: [
        { user: kabir, rating: 5, comment: 'Accurate marking scheme and numerical solutions.' },
      ],
    },
    {
      title: 'Computer Networks: OSI vs TCP/IP & Congestion Control Deck',
      description:
        'Classroom presentation slides breaking down sliding window protocols, TCP slow start, congestion avoidance, subnetting, and OSPF/BGP.',
      subject: 'Computer Networks',
      department: 'ISE',
      semester: 'Semester 5',
      unit: 'Unit 2',
      isImportantExamMaterial: false,
      resourceType: 'ppt',
      ...files.cnSlides,
      originalFileName: 'CN_TCPIP_Congestion_Slides.pdf',
      mimeType: 'application/pdf',
      uploadedBy: priya._id,
      downloadsCount: 19,
      status: 'approved',
      voters: [aarav, sneha],
      reviews: [{ user: sneha, rating: 4, comment: 'Good summary of TCP congestion window.' }],
    },
    {
      title: 'Visualizing Graph Algorithms & Pathfinding (Interactive Tool)',
      description:
        'Helpful interactive web visualizer for BFS, DFS, Dijkstra, and A* search on weighted grids. Great for exam prep and intuition building.',
      subject: 'Data Structures & Algorithms',
      department: 'CSE',
      semester: 'Semester 3',
      unit: 'Unit 4',
      isImportantExamMaterial: false,
      resourceType: 'link',
      externalUrl: 'https://visualgo.net/en/dfsbfs',
      uploadedBy: aarav._id,
      downloadsCount: 27,
      status: 'approved',
      voters: [priya, kabir, ananya],
      reviews: [{ user: ananya, rating: 5, comment: 'Makes BFS/DFS recursion super intuitive.' }],
    },
    {
      title: 'MIT OpenCourseWare: Linear Algebra & Matrix Calculus Lectures',
      description:
        'Curated lecture series covering eigenvalues, SVD, and vector spaces useful for Machine Learning and Engineering Mathematics.',
      subject: 'Machine Learning',
      department: 'AIML',
      semester: 'Semester 5',
      unit: 'Unit 1',
      isImportantExamMaterial: false,
      resourceType: 'link',
      externalUrl: 'https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/',
      uploadedBy: priya._id,
      downloadsCount: 15,
      status: 'approved',
      voters: [kabir, rohan],
      reviews: [],
    },
    {
      title: 'Software Engineering: Agile, Scrum & Black-Box Testing Slides',
      description:
        'Complete lecture presentation covering SDLC models, sprint ceremonies, COCOMO estimation, equivalence partitioning, and boundary value analysis.',
      subject: 'Software Engineering',
      department: 'CSE',
      semester: 'Semester 6',
      unit: 'Unit 3',
      isImportantExamMaterial: true,
      resourceType: 'ppt',
      ...files.seSlides,
      originalFileName: 'SE_Agile_Scrum_Testing_Deck.pdf',
      mimeType: 'application/pdf',
      uploadedBy: rohan._id,
      downloadsCount: 23,
      status: 'approved',
      voters: [aarav, priya],
      reviews: [],
    },
    {
      title: 'Discrete Mathematics Handwritten Formulas — Graph Theory & Master Theorem',
      description:
        'Quick last-night exam formula notes covering Eulerian/Hamiltonian graphs, chromatic numbers, recurrence relations, and pigeonhole principle.',
      subject: 'Discrete Mathematics',
      department: 'CSE',
      semester: 'Semester 2',
      unit: 'Important Questions',
      isImportantExamMaterial: true,
      resourceType: 'handwritten_notes',
      ...files.dmHandwritten,
      originalFileName: 'Discrete_Math_Graph_Theory_Notes.txt',
      mimeType: 'text/plain',
      uploadedBy: ananya._id,
      downloadsCount: 42,
      status: 'approved',
      voters: [aarav, priya, sneha, kabir],
      reviews: [{ user: aarav, rating: 4, comment: 'Handy cheat sheet for Master Theorem cases.' }],
    },
    {
      title: 'Machine Learning Unit 2 — Gradient Descent, SVM & Bias-Variance Tradeoff',
      description:
        'Detailed PDF notes with derivations for logistic regression, L1/L2 regularization, kernel trick in SVMs, and ROC-AUC evaluation metrics.',
      subject: 'Machine Learning',
      department: 'AIML',
      semester: 'Semester 6',
      unit: 'Unit 2',
      isImportantExamMaterial: true,
      resourceType: 'pdf_notes',
      ...files.mlNotes,
      originalFileName: 'ML_Gradient_Descent_SVM_Notes.pdf',
      mimeType: 'application/pdf',
      uploadedBy: kabir._id,
      downloadsCount: 55,
      status: 'approved',
      voters: [aarav, priya, rohan, admin],
      reviews: [
        { user: rohan, rating: 5, comment: 'Best explanation of dual formulation & kernels!' },
      ],
    },
    {
      title: 'Full-Stack Web Development Cheat Sheet (React Hooks, REST & JWT)',
      description:
        'Practical lab reference sheet covering React state management, Express middleware patterns, Multer multipart uploads, and HTTP status codes.',
      subject: 'Web Development',
      department: 'CSE',
      semester: 'Semester 6',
      unit: 'Revision Notes',
      isImportantExamMaterial: true,
      resourceType: 'handwritten_notes',
      ...files.webNotes,
      originalFileName: 'WebDev_MERN_CheatSheet.txt',
      mimeType: 'text/plain',
      uploadedBy: rohan._id,
      downloadsCount: 38,
      status: 'approved',
      voters: [priya, ananya, kabir],
      reviews: [],
    },
    {
      title: 'Digital Logic & Microprocessors End-Sem Question Paper (2023)',
      description:
        'Previous-year university paper featuring K-map minimization, JK/D flip-flop state machines, multiplexer design, and 8086 addressing modes.',
      subject: 'Electronics & Digital Logic',
      department: 'ECE',
      semester: 'Semester 3',
      unit: 'Full Syllabus',
      isImportantExamMaterial: true,
      examYear: '2023',
      examType: 'End-Sem',
      resourceType: 'pyq',
      ...files.ecePyq,
      originalFileName: 'Digital_Logic_PYQ_2023.pdf',
      mimeType: 'application/pdf',
      uploadedBy: sneha._id,
      downloadsCount: 29,
      status: 'approved',
      voters: [ananya, aarav],
      reviews: [],
    },
    {
      title: 'DBMS Mid-Semester Question Paper with SQL Query Solutions (2024)',
      description:
        'Solved mid-sem exam paper including ER-to-relational schema mapping, nested SQL queries, relational algebra, and transaction schedules.',
      subject: 'Database Management Systems',
      department: 'ISE',
      semester: 'Semester 4',
      unit: 'Important Questions',
      isImportantExamMaterial: true,
      examYear: '2024',
      examType: 'Mid-Sem',
      resourceType: 'pyq',
      ...files.dbmsPyq,
      originalFileName: 'DBMS_MidSem_PYQ_2024.pdf',
      mimeType: 'application/pdf',
      uploadedBy: priya._id,
      downloadsCount: 44,
      status: 'approved',
      voters: [aarav, rohan, kabir],
      reviews: [{ user: aarav, rating: 5, comment: 'Every nested SQL query matches our syllabus.' }],
    },
    {
      title: 'Dynamic Programming Patterns: 0/1 Knapsack, LCS & DP on Trees',
      description:
        'Comprehensive PDF guide breaking down memoization vs tabulation with recurrence transitions and space optimization tricks.',
      subject: 'Data Structures & Algorithms',
      department: 'AIML',
      semester: 'Semester 5',
      unit: 'Unit 5',
      isImportantExamMaterial: true,
      resourceType: 'pdf_notes',
      ...files.dsaDpNotes,
      originalFileName: 'DSA_Dynamic_Programming_Patterns.pdf',
      mimeType: 'application/pdf',
      uploadedBy: kabir._id,
      downloadsCount: 73,
      status: 'approved',
      voters: [aarav, priya, rohan, sneha, ananya, admin],
      reviews: [
        { user: aarav, rating: 5, comment: 'Goldmine for both semester exams and coding rounds.' },
        { user: priya, rating: 5, comment: 'Clear state transition tables.' },
      ],
    },
    {
      title: 'MDN Web Docs: Complete JavaScript & HTTP Reference',
      description:
        'Official documentation and tutorials for modern JavaScript (ES6+), Fetch API, Promises, CSS Grid/Flexbox, and web security.',
      subject: 'Web Development',
      department: 'CSE',
      semester: 'Semester 4',
      unit: 'Unit 1',
      isImportantExamMaterial: false,
      resourceType: 'link',
      externalUrl: 'https://developer.mozilla.org/en-US/docs/Web',
      uploadedBy: rohan._id,
      downloadsCount: 21,
      status: 'approved',
      voters: [ananya],
      reviews: [],
    },
    {
      title: 'Campus Placement & Technical Interview Preparation Checklist',
      description:
        'Curated roadmap for final-year students preparing for core CS fundamentals, system design basics, and coding interviews.',
      subject: 'Other',
      department: 'General',
      semester: 'Semester 7',
      unit: 'Revision Notes',
      isImportantExamMaterial: true,
      resourceType: 'handwritten_notes',
      ...files.resumeGuide,
      originalFileName: 'Placement_Interview_Checklist.txt',
      mimeType: 'text/plain',
      uploadedBy: rohan._id,
      downloadsCount: 36,
      status: 'approved',
      voters: [aarav, kabir, priya],
      reviews: [],
    },
    {
      title: 'Unverified External Mirror Link for Textbook PDFs',
      description:
        'Shared external link to check if textbook chapters are accessible. Flagged for admin verification of link authenticity.',
      subject: 'Operating Systems',
      department: 'CSE',
      semester: 'Semester 5',
      unit: 'Unit 1',
      isImportantExamMaterial: false,
      resourceType: 'link',
      externalUrl: 'https://pages.cs.wisc.edu/~remzi/OSTEP/',
      uploadedBy: sneha._id,
      downloadsCount: 8,
      status: 'approved',
      isFlagged: true,
      flagReason: 'Please verify whether this external link belongs in Operating Systems notes.',
      flaggedBy: rohan._id,
      voters: [ananya],
      reviews: [],
    },
    {
      title: 'Operating Systems Unit 4: Deadlocks & Banker’s Algorithm Solved Examples',
      description:
        'Step-by-step solved numericals on resource allocation graphs, safe sequence detection, and deadlock recovery.',
      subject: 'Operating Systems',
      department: 'CSE',
      semester: 'Semester 5',
      unit: 'Unit 4',
      isImportantExamMaterial: true,
      resourceType: 'pdf_notes',
      ...files.pendingOsNotes,
      originalFileName: 'OS_Unit4_Deadlocks_Solved.pdf',
      mimeType: 'application/pdf',
      uploadedBy: aarav._id,
      downloadsCount: 0,
      status: 'pending',
      voters: [],
      reviews: [],
    },
    {
      title: 'Machine Learning Model Question Paper (2025 Pattern)',
      description:
        'Model exam paper for Semester 7 AIML covering ensemble learning, PCA, clustering, and neural network backpropagation.',
      subject: 'Machine Learning',
      department: 'AIML',
      semester: 'Semester 7',
      unit: 'Full Syllabus',
      isImportantExamMaterial: true,
      examYear: '2025',
      examType: 'Model Paper',
      resourceType: 'pyq',
      ...files.pendingAimPyq,
      originalFileName: 'ML_Model_Paper_2025.pdf',
      mimeType: 'application/pdf',
      uploadedBy: kabir._id,
      downloadsCount: 0,
      status: 'pending',
      voters: [],
      reviews: [],
    },
  ];

  let resourcesCreated = 0;
  let votesCreated = 0;
  const createdOrExistingResources = [];

  for (const spec of resourceSpecs) {
    const { voters = [], reviews = [], ...resourceData } = spec;
    let resource = await Resource.findOne({ title: resourceData.title });

    if (!resource) {
      resource = await Resource.create({
        ...resourceData,
        upvotesCount: 0,
      });
      resourcesCreated += 1;
    } else {
      // Backfill new metadata fields on existing seeded records if missing
      let dirty = false;
      for (const field of ['department', 'semester', 'unit', 'examYear', 'examType', 'fileHash']) {
        if (!resource[field] && resourceData[field]) {
          resource[field] = resourceData[field];
          dirty = true;
        }
      }
      if (resourceData.isImportantExamMaterial && !resource.isImportantExamMaterial) {
        resource.isImportantExamMaterial = true;
        dirty = true;
      }
      if (dirty) await resource.save();
    }

    for (const voter of voters) {
      try {
        await Vote.create({ user: voter._id, resource: resource._id });
        votesCreated += 1;
      } catch (err) {
        if (err.code !== 11000) throw err;
      }
    }

    for (const rev of reviews) {
      try {
        await Review.create({
          user: rev.user._id,
          resource: resource._id,
          rating: rev.rating,
          comment: rev.comment,
        });
      } catch (err) {
        if (err.code !== 11000) throw err;
      }
    }

    const [voteCount, reviewStats] = await Promise.all([
      Vote.countDocuments({ resource: resource._id }),
      Review.aggregate([
        { $match: { resource: resource._id } },
        { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
      ]),
    ]);

    resource.upvotesCount = voteCount;
    if (reviewStats[0]) {
      resource.averageRating = Math.round(reviewStats[0].avg * 10) / 10;
      resource.ratingsCount = reviewStats[0].count;
    }
    await resource.save();
    createdOrExistingResources.push(resource);
  }

  // Seed initial comments, bookmarks, activity logs, and notifications if empty
  const existingComments = await Comment.countDocuments();
  if (existingComments === 0 && createdOrExistingResources.length >= 3) {
    const first = createdOrExistingResources[0];
    const third = createdOrExistingResources[2];
    const parentComment = await Comment.create({
      user: priya._id,
      resource: first._id,
      content: 'Does this cover Red-Black tree deletions or only AVL rotations?',
    });
    await Comment.create({
      user: aarav._id,
      resource: first._id,
      parentComment: parentComment._id,
      content: 'It covers AVL rotations in detail plus BST deletion and Dijkstra proofs!',
    });
    await Comment.create({
      user: rohan._id,
      resource: third._id,
      content: 'Question 4b on Banker’s algorithm appeared almost verbatim in our internal test.',
    });

    first.commentsCount = 2;
    third.commentsCount = 1;
    await Promise.all([first.save(), third.save()]);
  }

  if ((await Bookmark.countDocuments()) === 0 && createdOrExistingResources.length >= 4) {
    await Bookmark.insertMany([
      { user: aarav._id, resource: createdOrExistingResources[1]._id },
      { user: aarav._id, resource: createdOrExistingResources[8]._id },
      { user: priya._id, resource: createdOrExistingResources[0]._id },
    ]);
  }

  if ((await ActivityLog.countDocuments()) === 0 && createdOrExistingResources.length >= 4) {
    await ActivityLog.insertMany([
      { user: aarav._id, resource: createdOrExistingResources[1]._id, action: 'download', accessCount: 1 },
      { user: aarav._id, resource: createdOrExistingResources[3]._id, action: 'view', accessCount: 2 },
      { user: aarav._id, resource: createdOrExistingResources[8]._id, action: 'view', accessCount: 1 },
      { user: priya._id, resource: createdOrExistingResources[0]._id, action: 'download', accessCount: 1 },
    ]);
  }

  if ((await Notification.countDocuments()) === 0 && createdOrExistingResources.length >= 2) {
    await Notification.insertMany([
      {
        recipient: aarav._id,
        actor: priya._id,
        type: 'comment',
        title: 'New comment on your resource',
        message: 'Priya Nair asked a question on "DSA Unit 3 & 4 Complete Notes — Trees, AVL & Graph Algorithms".',
        resource: createdOrExistingResources[0]._id,
      },
      {
        recipient: aarav._id,
        actor: admin._id,
        type: 'approval',
        title: 'Resource approved',
        message: 'Your Operating Systems PYQ (2024) is now live for all students.',
        resource: createdOrExistingResources[2]._id,
      },
    ]);
  }

  return {
    usersCreated,
    resourcesCreated,
    votesCreated,
    totalUsers: await User.countDocuments(),
    totalResources: await Resource.countDocuments(),
    totalVotes: await Vote.countDocuments(),
  };
}

async function ensureSeedData() {
  const existingUsers = await User.countDocuments();
  if (existingUsers > 0) {
    return;
  }
  await seedAllSampleData();
}

if (require.main === module) {
  require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '.env') });
  const { connectDB, disconnectDB } = require('../config/db');
  connectDB()
    .then(async (info) => {
      console.log(`Connected to MongoDB (${info.mode})`);
      const summary = await seedAllSampleData();
      console.log('Seed summary:', JSON.stringify(summary));
      await disconnectDB();
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { ensureSeedData, seedAllSampleData };
