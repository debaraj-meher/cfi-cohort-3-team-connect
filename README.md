# CFI Cohort 3 — Team Connect Portal

A full-stack Next.js (TypeScript + Tailwind CSS) operations and onboarding portal for **CFI Cohort 3**, built to manage **40 working teams (8–10 students each)**, student registration & email verification, Admin approval workflows, Team Leader applications, and bulk student import from both **structured roster PDFs** and **narrative introduction PDFs**.

---

## Key Capabilities & Governance Rules

- **Target 40 Teams (`Team 01` – `Team 40`)**: Pre-initialized on startup with `min_capacity = 8` and `max_capacity = 10` (strictly enforced at both API and PostgreSQL trigger levels).
- **Zero Fake Student Records**: No mock or placeholder students are seeded. Teams start empty until real students register or are imported and approved.
- **Single Preferred Team**: Each student can select only one preferred team.
- **Email Verification → Admin Approval**:
  1. New registrations enter `pending_verification`.
  2. Email verification moves the student to `pending_approval`.
  3. Admins cannot approve a student before email verification.
  4. Only verified + Admin-approved students appear in the public **Student Directory**.
- **Team Leader Applications**: Any student can apply during registration or later from `/student`. Admins appoint one Team Leader per team in `/admin/leaders` or `/admin/teams`.
- **Bulk PDF Import (`/admin/import`)**:
  - Supports **structured roster PDFs** (table column coordinate extraction) and **narrative introduction PDFs** (profile block splitting and field extraction).
  - Interactive **PDF Extraction Preview** with inline editing, raw snippet inspection, duplicate detection (against existing DB + within the uploaded PDF), and **CSV export**.
  - All imported students remain **Pending Email Verification & Pending Admin Approval** (`email_verified = false`, `approval_status = 'pending_verification'`).

---

## Local Testing (Zero External Services Required)

When Supabase keys are blank in `.env.local`, the portal runs against a persistent local SQLite store (`.data/cohort.db` via Node's built-in `node:sqlite`) and routes verification emails into the built-in **Dev Email Inbox** (`/dev-inbox`).

1. Copy `.env.example` to `.env.local`:
   ```powershell
   Copy-Item .env.example .env.local
   ```
2. Start the development server:
   ```powershell
   npm run dev
   ```
3. Open:
   - Public Portal: `http://localhost:3000`
   - Student Registration: `http://localhost:3000/register`
   - Dev Verification Inbox: `http://localhost:3000/dev-inbox`
   - Admin Console: `http://localhost:3000/admin` (default dev admin in `.env.example`: `admin@cfi-cohort3.org` / `ChangeMeAdmin123!`)
4. Run the automated end-to-end smoke test suite (tests registration, dev inbox, verification, approval guard, directory, Team Leader appointment, structured & narrative PDF extraction + duplicate detection, and CSV export):
   ```powershell
   npm run build
   npm run test:smoke
   ```

---

## Configuring Supabase (PostgreSQL + Auth + Storage)

1. **Create a Supabase Project** at [supabase.com](https://supabase.com).
2. **Apply the Database Schema**:
   - Open **SQL Editor → New Query** in your Supabase Dashboard.
   - Paste the contents of [`supabase/schema.sql`](./supabase/schema.sql) and run it.
   - This creates `teams` (with `Team 01`–`Team 40`), `students`, `team_leader_applications`, `verification_tokens`, `dev_email_inbox`, `import_batches`, Row-Level Security (RLS) policies, capacity-enforcement triggers, and the private `cohort-pdfs` Storage bucket.
3. **Configure Environment Variables** in `.env.local`:
   ```env
   NEXT_PUBLIC_APP_URL=https://your-domain.com
   DATA_DRIVER=supabase
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   SUPABASE_STORAGE_BUCKET=cohort-pdfs

   ADMIN_EMAIL=admin@cfi-cohort3.org
   ADMIN_PASSWORD=use-a-strong-production-password
   ADMIN_NAME=Cohort 3 Coordinator
   SESSION_SECRET=generate-a-long-random-64-char-secret
   ```
4. **Switching to Real SMTP Email Verification**:
   Set `EMAIL_DRIVER=smtp` and fill in `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM`.

---

## Deploying to Production (Vercel)

1. Push this repository to GitHub/GitLab.
2. Import the project in **Vercel** (`Framework Preset: Next.js`).
3. Add all production environment variables from `.env.example` (with `DATA_DRIVER=supabase`, `EMAIL_DRIVER=smtp`, your Supabase keys, and `NEXT_PUBLIC_APP_URL` set to your Vercel domain).
4. Keep `Build Command` as `npm run build` (`next build --webpack`, which bundles `pdfjs-dist` and `nodemailer` cleanly).
5. Deploy and sign in at `/admin/login` using your `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
