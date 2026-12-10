const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Resource = require('../models/Resource');
const Vote = require('../models/Vote');
const { UPLOAD_DIR } = require('../middleware/upload');

function createSampleFile(filename, content) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const target = path.join(UPLOAD_DIR, filename);
  if (!fs.existsSync(target)) {
    fs.writeFileSync(target, content, 'utf8');
  }
  const stats = fs.statSync(target);
  return {
    filePath: `uploads/${filename}`,
    fileSize: stats.size,
  };
}

function createMinimalPdfBuffer(titleText) {
  const escaped = titleText.replace(/[()\\]/g, '');
  const streamContent = `BT /F1 18 Tf 50 740 Td (${escaped}) Tj 0 -30 Td /F1 12 Tf (Shared via Study Resource Sharing Hub) Tj ET`;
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

async function seedAllSampleData() {
  const [adminHash, studentHash] = await Promise.all([
    bcrypt.hash('Admin@123', 10),
    bcrypt.hash('Student@123', 10),
  ]);

  const userSpecs = [
    {
      name: 'Campus Admin',
      email: 'admin@studyhub.edu',
      passwordHash: adminHash,
      role: 'admin',
      department: 'Academic Affairs',
      semester: 'Faculty / Admin',
    },
    {
      name: 'Aarav Sharma',
      email: 'aarav@studyhub.edu',
      passwordHash: studentHash,
      role: 'student',
      department: 'Computer Science',
      semester: 'Semester 5',
    },
    {
      name: 'Priya Nair',
      email: 'priya@studyhub.edu',
      passwordHash: studentHash,
      role: 'student',
      department: 'Information Technology',
      semester: 'Semester 4',
    },
    {
      name: 'Rohan Kulkarni',
      email: 'rohan@studyhub.edu',
      passwordHash: studentHash,
      role: 'student',
      department: 'Computer Science',
      semester: 'Semester 6',
    },
    {
      name: 'Sneha Iyer',
      email: 'sneha@studyhub.edu',
      passwordHash: studentHash,
      role: 'student',
      department: 'Electronics & Communication',
      semester: 'Semester 3',
    },
    {
      name: 'Kabir Mehta',
      email: 'kabir@studyhub.edu',
      passwordHash: studentHash,
      role: 'student',
      department: 'AI & Data Science',
      semester: 'Semester 7',
    },
    {
      name: 'Ananya Verma',
      email: 'ananya@studyhub.edu',
      passwordHash: studentHash,
      role: 'student',
      department: 'Computer Science',
      semester: 'Semester 2',
    },
  ];

  const usersByEmail = new Map();
  let usersCreated = 0;

  for (const spec of userSpecs) {
    let user = await User.findOne({ email: spec.email });
    if (!user) {
      user = await User.create(spec);
      usersCreated += 1;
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
  };

  const resourceSpecs = [
    {
      title: 'DSA Unit 3 & 4 Complete Notes — Trees, AVL & Graph Algorithms',
      description:
        'Structured semester notes covering Binary Search Trees, AVL rotations, Dijkstra, Prim/Kruskal MST, and time complexity proofs with dry-run examples.',
      subject: 'Data Structures & Algorithms',
      resourceType: 'pdf_notes',
      filePath: files.dsaPdf.filePath,
      originalFileName: 'DSA_Trees_and_Graphs_Notes.pdf',
      mimeType: 'application/pdf',
      fileSize: files.dsaPdf.fileSize,
      uploadedBy: aarav._id,
      downloadsCount: 48,
      voters: [admin, priya, rohan, kabir, sneha],
    },
    {
      title: 'DBMS Normalization (1NF to BCNF) & Indexing Revision Sheet',
      description:
        'Concise handwritten-style revision sheet summarizing functional dependencies, canonical cover, lossless join decomposition, and B+ tree indexing.',
      subject: 'Database Management Systems',
      resourceType: 'handwritten_notes',
      filePath: files.dbmsNotes.filePath,
      originalFileName: 'DBMS_Normalization_CheatSheet.txt',
      mimeType: 'text/plain',
      fileSize: files.dbmsNotes.fileSize,
      uploadedBy: priya._id,
      downloadsCount: 31,
      voters: [aarav, rohan, ananya],
    },
    {
      title: 'Operating Systems End-Semester Previous Year Question Paper (2024)',
      description:
        'Solved university end-semester PYQ covering CPU scheduling, Banker’s algorithm deadlocks, virtual memory page replacement, and disk scheduling.',
      subject: 'Operating Systems',
      resourceType: 'pyq',
      filePath: files.osPyq.filePath,
      originalFileName: 'OS_EndSem_PYQ_2024.pdf',
      mimeType: 'application/pdf',
      fileSize: files.osPyq.fileSize,
      uploadedBy: aarav._id,
      downloadsCount: 64,
      voters: [priya, rohan, kabir, ananya],
    },
    {
      title: 'Computer Networks: OSI vs TCP/IP & Congestion Control Deck',
      description:
        'Classroom presentation slides breaking down sliding window protocols, TCP slow start, congestion avoidance, subnetting, and OSPF/BGP.',
      subject: 'Computer Networks',
      resourceType: 'ppt',
      filePath: files.cnSlides.filePath,
      originalFileName: 'CN_TCPIP_Congestion_Slides.pdf',
      mimeType: 'application/pdf',
      fileSize: files.cnSlides.fileSize,
      uploadedBy: priya._id,
      downloadsCount: 19,
      voters: [aarav, sneha],
    },
    {
      title: 'Visualizing Graph Algorithms & Pathfinding (Interactive Tool)',
      description:
        'Helpful interactive web visualizer for BFS, DFS, Dijkstra, and A* search on weighted grids. Great for exam prep and intuition building.',
      subject: 'Data Structures & Algorithms',
      resourceType: 'link',
      externalUrl: 'https://visualgo.net/en/dfsbfs',
      uploadedBy: aarav._id,
      downloadsCount: 27,
      voters: [priya, kabir, ananya],
    },
    {
      title: 'MIT OpenCourseWare: Linear Algebra & Matrix Calculus Lectures',
      description:
        'Curated lecture series covering eigenvalues, SVD, and vector spaces useful for Machine Learning and Engineering Mathematics.',
      subject: 'Machine Learning',
      resourceType: 'link',
      externalUrl: 'https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/',
      uploadedBy: priya._id,
      downloadsCount: 15,
      voters: [kabir, rohan],
    },
    {
      title: 'Software Engineering: Agile, Scrum & Black-Box Testing Slides',
      description:
        'Complete lecture presentation covering SDLC models, sprint ceremonies, COCOMO estimation, equivalence partitioning, and boundary value analysis.',
      subject: 'Software Engineering',
      resourceType: 'ppt',
      filePath: files.seSlides.filePath,
      originalFileName: 'SE_Agile_Scrum_Testing_Deck.pdf',
      mimeType: 'application/pdf',
      fileSize: files.seSlides.fileSize,
      uploadedBy: rohan._id,
      downloadsCount: 23,
      voters: [aarav, priya],
    },
    {
      title: 'Discrete Mathematics Handwritten Formulas — Graph Theory & Master Theorem',
      description:
        'Quick last-night exam formula notes covering Eulerian/Hamiltonian graphs, chromatic numbers, recurrence relations, and pigeonhole principle.',
      subject: 'Discrete Mathematics',
      resourceType: 'handwritten_notes',
      filePath: files.dmHandwritten.filePath,
      originalFileName: 'Discrete_Math_Graph_Theory_Notes.txt',
      mimeType: 'text/plain',
      fileSize: files.dmHandwritten.fileSize,
      uploadedBy: ananya._id,
      downloadsCount: 42,
      voters: [aarav, priya, sneha, kabir],
    },
    {
      title: 'Machine Learning Unit 2 — Gradient Descent, SVM & Bias-Variance Tradeoff',
      description:
        'Detailed PDF notes with derivations for logistic regression, L1/L2 regularization, kernel trick in SVMs, and ROC-AUC evaluation metrics.',
      subject: 'Machine Learning',
      resourceType: 'pdf_notes',
      filePath: files.mlNotes.filePath,
      originalFileName: 'ML_Gradient_Descent_SVM_Notes.pdf',
      mimeType: 'application/pdf',
      fileSize: files.mlNotes.fileSize,
      uploadedBy: kabir._id,
      downloadsCount: 55,
      voters: [aarav, priya, rohan, admin],
    },
    {
      title: 'Full-Stack Web Development Cheat Sheet (React Hooks, REST & JWT)',
      description:
        'Practical lab reference sheet covering React state management, Express middleware patterns, Multer multipart uploads, and HTTP status codes.',
      subject: 'Web Development',
      resourceType: 'handwritten_notes',
      filePath: files.webNotes.filePath,
      originalFileName: 'WebDev_MERN_CheatSheet.txt',
      mimeType: 'text/plain',
      fileSize: files.webNotes.fileSize,
      uploadedBy: rohan._id,
      downloadsCount: 38,
      voters: [priya, ananya, kabir],
    },
    {
      title: 'Digital Logic & Microprocessors End-Sem Question Paper (2023)',
      description:
        'Previous-year university paper featuring K-map minimization, JK/D flip-flop state machines, multiplexer design, and 8086 addressing modes.',
      subject: 'Electronics & Digital Logic',
      resourceType: 'pyq',
      filePath: files.ecePyq.filePath,
      originalFileName: 'Digital_Logic_PYQ_2023.pdf',
      mimeType: 'application/pdf',
      fileSize: files.ecePyq.fileSize,
      uploadedBy: sneha._id,
      downloadsCount: 29,
      voters: [ananya, aarav],
    },
    {
      title: 'DBMS Mid-Semester Question Paper with SQL Query Solutions (2024)',
      description:
        'Solved mid-sem exam paper including ER-to-relational schema mapping, nested SQL queries, relational algebra, and transaction schedules.',
      subject: 'Database Management Systems',
      resourceType: 'pyq',
      filePath: files.dbmsPyq.filePath,
      originalFileName: 'DBMS_MidSem_PYQ_2024.pdf',
      mimeType: 'application/pdf',
      fileSize: files.dbmsPyq.fileSize,
      uploadedBy: priya._id,
      downloadsCount: 44,
      voters: [aarav, rohan, kabir],
    },
    {
      title: 'Dynamic Programming Patterns: 0/1 Knapsack, LCS & DP on Trees',
      description:
        'Comprehensive PDF guide breaking down memoization vs tabulation with recurrence transitions and space optimization tricks.',
      subject: 'Data Structures & Algorithms',
      resourceType: 'pdf_notes',
      filePath: files.dsaDpNotes.filePath,
      originalFileName: 'DSA_Dynamic_Programming_Patterns.pdf',
      mimeType: 'application/pdf',
      fileSize: files.dsaDpNotes.fileSize,
      uploadedBy: kabir._id,
      downloadsCount: 73,
      voters: [aarav, priya, rohan, sneha, ananya, admin],
    },
    {
      title: 'MDN Web Docs: Complete JavaScript & HTTP Reference',
      description:
        'Official documentation and tutorials for modern JavaScript (ES6+), Fetch API, Promises, CSS Grid/Flexbox, and web security.',
      subject: 'Web Development',
      resourceType: 'link',
      externalUrl: 'https://developer.mozilla.org/en-US/docs/Web',
      uploadedBy: rohan._id,
      downloadsCount: 21,
      voters: [ananya],
    },
    {
      title: 'Campus Placement & Technical Interview Preparation Checklist',
      description:
        'Curated roadmap for final-year students preparing for core CS fundamentals, system design basics, and coding interviews.',
      subject: 'Other',
      resourceType: 'handwritten_notes',
      filePath: files.resumeGuide.filePath,
      originalFileName: 'Placement_Interview_Checklist.txt',
      mimeType: 'text/plain',
      fileSize: files.resumeGuide.fileSize,
      uploadedBy: rohan._id,
      downloadsCount: 36,
      voters: [aarav, kabir, priya],
    },
    {
      title: 'Unverified External Mirror Link for Textbook PDFs',
      description:
        'Shared external link to check if textbook chapters are accessible. Flagged for admin verification of link authenticity.',
      subject: 'Operating Systems',
      resourceType: 'link',
      externalUrl: 'https://pages.cs.wisc.edu/~remzi/OSTEP/',
      uploadedBy: sneha._id,
      downloadsCount: 8,
      isFlagged: true,
      flagReason: 'Please verify whether this external link belongs in Operating Systems notes.',
      flaggedBy: rohan._id,
      voters: [ananya],
    },
  ];

  let resourcesCreated = 0;
  let votesCreated = 0;

  for (const spec of resourceSpecs) {
    const { voters = [], ...resourceData } = spec;
    let resource = await Resource.findOne({ title: resourceData.title });

    if (!resource) {
      resource = await Resource.create({
        ...resourceData,
        upvotesCount: 0,
      });
      resourcesCreated += 1;

      for (const voter of voters) {
        try {
          await Vote.create({ user: voter._id, resource: resource._id });
          votesCreated += 1;
        } catch (err) {
          if (err.code !== 11000) throw err;
        }
      }

      const voteCount = await Vote.countDocuments({ resource: resource._id });
      resource.upvotesCount = voteCount;
      await resource.save();
    }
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
