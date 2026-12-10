# Study Resource Sharing Hub

A centralized MERN web platform for college students to share, search, download, upvote, and moderate academic study materials (PDF notes, PPT slides, handwritten notes, previous-year question papers, and educational links).

## Tech Stack

- **Frontend:** React.js (Vite), React Router, HTML5, CSS3, JavaScript
- **Backend:** Node.js, Express.js, Multer (file uploads), Helmet, CORS
- **Database & Auth:** MongoDB (Mongoose), JWT (`jsonwebtoken`), `bcryptjs`
- **Local Zero-Config Fallback:** Automatically uses `mongodb-memory-server` in development if no external MongoDB daemon is running on `MONGO_URI` (configurable via `ALLOW_MEMORY_DB_FALLBACK` in `server/.env`).

## Core Features

- **Student Authentication:** Register and sign in securely with `bcryptjs` password hashing and JWT bearer tokens.
- **Upload Study Materials:** Upload PDFs, PPT/PPTX, DOC/DOCX, TXT/MD, scanned handwritten note images (via Multer), or share curated educational URLs with title, description, subject category, and resource type.
- **Search & Subject Filtering:** Full-text keyword search, subject-wise category pills with resource counts, resource type filters, and sorting by upvotes, downloads, or recency.
- **Upvoting & Downloads:** Toggle upvotes per user (stored in the `Vote` collection with a unique `(user, resource)` index) and download files with download count tracking.
- **Student Dashboard:** View personal upload metrics (uploads, upvotes received, downloads) and edit or delete personal resources.
- **Admin Panel:** Monitor platform stats, review flagged content (`Approve` / `Remove` / `Delete`), and manage registered users (`Suspend` / `Reactivate` / `Delete`).

## Getting Started

1. Install dependencies for root, server, and client:
   ```bash
   npm run install:all
   ```

2. Review `server/.env` (created from `server/.env.example`):
   - Set `MONGO_URI` to your MongoDB Atlas or local MongoDB connection string.
   - If no local MongoDB server is running and `ALLOW_MEMORY_DB_FALLBACK=true`, the server starts an in-memory MongoDB instance and seeds sample accounts and study resources automatically.

3. Start both backend API (`http://localhost:5000`) and React frontend (`http://localhost:5173`):
   ```bash
   npm run dev
   ```

4. Run backend API integration tests:
   ```bash
   npm run test:server
   ```

5. Build the React production bundle:
   ```bash
   npm run build:client
   ```

## Demo Accounts (Auto-Seeded on Empty DB)

- **Student:** `aarav@studyhub.edu` / `Student@123`
- **Student:** `priya@studyhub.edu` / `Student@123`
- **Admin:** `admin@studyhub.edu` / `Admin@123`
