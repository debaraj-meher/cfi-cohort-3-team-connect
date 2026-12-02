import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PDFDocument, StandardFonts } from "pdf-lib";

const PORT = 3099;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = path.join(process.cwd(), ".data");

function cleanDataDir() {
  if (fs.existsSync(DATA_DIR)) {
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
  }
}

async function waitForServer(timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("Server did not become ready in time.");
}

async function buildStructuredRosterPdfBuffer() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([842, 595]); // A4 landscape

  page.drawText("CFI Cohort 3 Structured Student Roster", {
    x: 40,
    y: 550,
    size: 14,
    font: bold,
  });

  const cols = [40, 175, 345, 455, 575, 665, 735];
  const headers = ["Full Name", "Email", "Phone", "Track", "Preferred Team", "Team Leader", "Skills"];
  headers.forEach((h, i) => {
    page.drawText(h, { x: cols[i], y: 510, size: 10, font: bold });
  });

  const rows = [
    ["Rohan Verma", "rohan.verma@example.org", "9876543210", "Full-Stack", "Team 03", "Yes", "React, Node.js"],
    ["Priya Nair", "priya.nair@example.org", "9811122233", "AI & ML", "Team 05", "Yes", "Python, PyTorch"],
    ["Kabir Patel", "kabir.patel@example.org", "9822233344", "Product", "Team 08", "No", "Figma, SQL"],
    ["Kabir Duplicate", "kabir.patel@example.org", "9822233344", "Product", "Team 08", "No", "Figma"],
  ];

  rows.forEach((row, rIdx) => {
    const y = 485 - rIdx * 24;
    row.forEach((cell, cIdx) => {
      page.drawText(cell, { x: cols[cIdx], y, size: 9, font });
    });
  });

  const bytes = await doc.save();
  return Buffer.from(bytes);
}

async function buildNarrativeIntroPdfBuffer() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595, 842]);

  page.drawText("CFI Cohort 3 — Student Narrative Introductions", {
    x: 50,
    y: 790,
    size: 14,
    font: bold,
  });

  const lines = [
    "Student #1",
    "Name: Meera Krishnan",
    "Email: meera.krishnan@example.org",
    "Phone: +91 98450 11223",
    "Hi, I'm Meera Krishnan, studying at NIT Trichy and based in Chennai.",
    "Track: Data Science",
    "Skills: Python, Pandas, SQL, Machine Learning",
    "Preferred Team: Team 12",
    "I am interested in becoming a team leader to help coordinate weekly sprints.",
    "---",
    "Student #2",
    "Name: Arjun Rao",
    "Email: arjun.rao@example.org",
    "Hello! My name is Arjun Rao from Pune.",
    "Track: Cloud & DevOps",
    "Skills: Docker, Kubernetes, TypeScript, Next.js",
    "Preferred Team: Team 14",
    "Team Leader: No",
  ];

  lines.forEach((line, idx) => {
    page.drawText(line, { x: 50, y: 745 - idx * 24, size: 10, font });
  });

  const bytes = await doc.save();
  return Buffer.from(bytes);
}

async function run() {
  cleanDataDir();

  const nextBin = path.join(
    process.cwd(),
    "node_modules",
    "next",
    "dist",
    "bin",
    "next"
  );
  const server = spawn(process.execPath, [nextBin, "start", "-p", String(PORT)], {
    env: {
      ...process.env,
      NODE_ENV: "production",
      DATA_DRIVER: "local",
      EMAIL_DRIVER: "dev_inbox",
      ADMIN_EMAIL: "admin@cfi-cohort3.org",
      ADMIN_PASSWORD: "ChangeMeAdmin123!",
      NEXT_PUBLIC_APP_URL: BASE,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let serverLogs = "";
  server.stdout.on("data", (d) => (serverLogs += d.toString()));
  server.stderr.on("data", (d) => (serverLogs += d.toString()));

  try {
    await waitForServer();

    // 1. Health & initial zero-fake-students check
    const healthRes = await fetch(`${BASE}/api/health`);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.stats.targetTeamsCount, 40, "Must have 40 teams");
    assert.equal(health.stats.totalRegisteredStudents, 0, "Must have 0 fake students");

    const teamsRes = await fetch(`${BASE}/api/teams`);
    const teamsData = await teamsRes.json();
    assert.equal(teamsData.teams.length, 40);
    const team03 = teamsData.teams.find((t) => t.teamNumber === 3);
    assert.ok(team03, "Team 03 must exist");

    // 2. Register student with single preferred team & Team Leader application
    const regRes = await fetch(`${BASE}/api/students/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Rohan Verma",
        email: "rohan.verma@example.org",
        password: "Password123!",
        phone: "9876543210",
        trackOrDomain: "Full-Stack Engineering",
        skills: ["React", "TypeScript"],
        preferredTeamId: team03.id,
        applyTeamLeader: true,
        leaderMotivation: "I have coordinated college engineering teams and sprint demos.",
      }),
    });
    assert.equal(regRes.status, 201);
    const regData = await regRes.json();
    assert.equal(regData.student.approvalStatus, "pending_verification");
    assert.equal(regData.student.emailVerified, false);

    // 3. Verify Dev Email Inbox captured verification link
    const inboxRes = await fetch(`${BASE}/api/dev-inbox?email=rohan.verma@example.org`);
    const inboxData = await inboxRes.json();
    assert.equal(inboxData.messages.length, 1);
    const verifyToken = inboxData.messages[0].token;

    // 4. Sign in as Admin & verify Admin CANNOT approve before email verification
    const adminLoginRes = await fetch(`${BASE}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "admin@cfi-cohort3.org",
        password: "ChangeMeAdmin123!",
      }),
    });
    assert.equal(adminLoginRes.status, 200);
    const adminCookie = adminLoginRes.headers.get("set-cookie");
    assert.ok(adminCookie, "Admin cookie must be set");

    const earlyApproveRes = await fetch(
      `${BASE}/api/admin/students/${regData.student.id}/approve`,
      {
        method: "POST",
        headers: { Cookie: adminCookie, "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }
    );
    assert.equal(earlyApproveRes.status, 400, "Must block approval before email verification");

    // 5. Verify student email -> moves to pending_approval (still not in directory)
    const verifyRes = await fetch(`${BASE}/api/students/verify?token=${verifyToken}`);
    const verifyData = await verifyRes.json();
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyData.student.emailVerified, true);
    assert.equal(verifyData.student.approvalStatus, "pending_approval");

    const dirBefore = await (await fetch(`${BASE}/api/students/directory`)).json();
    assert.equal(dirBefore.students.length, 0, "Unapproved student must not be in directory");

    // 6. Admin approves student -> appears in directory & assigned to Team 03
    const approveRes = await fetch(
      `${BASE}/api/admin/students/${regData.student.id}/approve`,
      {
        method: "POST",
        headers: { Cookie: adminCookie, "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }
    );
    assert.equal(approveRes.status, 200);
    const approvedData = await approveRes.json();
    assert.equal(approvedData.student.approvalStatus, "approved");
    assert.equal(approvedData.student.assignedTeamId, team03.id);

    const dirAfter = await (await fetch(`${BASE}/api/students/directory`)).json();
    assert.equal(dirAfter.students.length, 1);

    // 7. Approve Team Leader application -> Team 03 gets leader
    const tlAppsRes = await fetch(`${BASE}/api/team-leader-applications`, {
      headers: { Cookie: adminCookie },
    });
    const tlApps = await tlAppsRes.json();
    assert.equal(tlApps.applications.length, 1);

    const tlReviewRes = await fetch(
      `${BASE}/api/admin/team-leader-applications/${tlApps.applications[0].id}/review`,
      {
        method: "POST",
        headers: { Cookie: adminCookie, "Content-Type": "application/json" },
        body: JSON.stringify({ decision: "approved", assignedTeamId: team03.id }),
      }
    );
    assert.equal(tlReviewRes.status, 200);

    // 8. Test Bulk Structured Roster PDF Parse (with DB duplicate + in-file duplicate)
    const structPdf = await buildStructuredRosterPdfBuffer();
    const structForm = new FormData();
    structForm.append(
      "file",
      new Blob([structPdf], { type: "application/pdf" }),
      "cohort3-roster.pdf"
    );
    structForm.append("mode", "auto");

    const structParseRes = await fetch(`${BASE}/api/admin/import/parse`, {
      method: "POST",
      headers: { Cookie: adminCookie },
      body: structForm,
    });
    assert.equal(structParseRes.status, 200);
    const structParseData = await structParseRes.json();
    assert.equal(structParseData.result.detectedPdfType, "structured_roster");
    assert.equal(structParseData.result.summary.duplicatesExisting, 1);
    assert.equal(structParseData.result.summary.duplicatesInFile, 1);
    assert.equal(structParseData.result.summary.readyToImport, 2);

    // Commit structured import -> imported students must stay pending verification & approval
    const structReady = structParseData.result.candidates.filter((c) => c.includeInImport);
    const structCommitRes = await fetch(`${BASE}/api/admin/import/commit`, {
      method: "POST",
      headers: { Cookie: adminCookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: structParseData.result.fileName,
        storagePath: structParseData.result.storagePath,
        pdfType: structParseData.result.detectedPdfType,
        totalExtracted: structParseData.result.candidates.length,
        sendVerificationEmails: true,
        rows: structReady,
      }),
    });
    assert.equal(structCommitRes.status, 201);
    const structCommitData = await structCommitRes.json();
    assert.equal(structCommitData.importedCount, 2);

    // 9. Test Bulk Narrative Intro PDF Parse & Commit
    const narrPdf = await buildNarrativeIntroPdfBuffer();
    const narrForm = new FormData();
    narrForm.append(
      "file",
      new Blob([narrPdf], { type: "application/pdf" }),
      "cohort3-intros.pdf"
    );
    narrForm.append("mode", "auto");

    const narrParseRes = await fetch(`${BASE}/api/admin/import/parse`, {
      method: "POST",
      headers: { Cookie: adminCookie },
      body: narrForm,
    });
    assert.equal(narrParseRes.status, 200);
    const narrParseData = await narrParseRes.json();
    assert.equal(narrParseData.result.detectedPdfType, "narrative_intro");
    assert.equal(narrParseData.result.candidates.length, 2);
    assert.equal(narrParseData.result.candidates[0].applyTeamLeader, true);
    assert.equal(narrParseData.result.candidates[0].preferredTeamNumber, 12);

    const narrCommitRes = await fetch(`${BASE}/api/admin/import/commit`, {
      method: "POST",
      headers: { Cookie: adminCookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: narrParseData.result.fileName,
        storagePath: narrParseData.result.storagePath,
        pdfType: narrParseData.result.detectedPdfType,
        totalExtracted: narrParseData.result.candidates.length,
        sendVerificationEmails: true,
        rows: narrParseData.result.candidates,
      }),
    });
    assert.equal(narrCommitRes.status, 201);

    // Verify all 4 imported students remain pending_verification and unapproved
    const allAdminStudents = await (
      await fetch(`${BASE}/api/admin/students`, { headers: { Cookie: adminCookie } })
    ).json();
    const importedStudents = allAdminStudents.students.filter((s) =>
      s.source.startsWith("pdf_import_")
    );
    assert.equal(importedStudents.length, 4);
    for (const s of importedStudents) {
      assert.equal(s.emailVerified, false, "Imported student must remain unverified");
      assert.equal(
        s.approvalStatus,
        "pending_verification",
        "Imported student must remain pending_verification"
      );
    }

    // 10. Test CSV exports
    const csvDirRes = await fetch(`${BASE}/api/students/directory?format=csv`);
    assert.equal(csvDirRes.status, 200);
    const csvDirText = await csvDirRes.text();
    assert.ok(csvDirText.includes("Rohan Verma"));

    const csvTeamsRes = await fetch(`${BASE}/api/teams?format=csv`);
    assert.equal(csvTeamsRes.status, 200);
    const csvTeamsText = await csvTeamsRes.text();
    assert.ok(csvTeamsText.includes("TEAM-40"));

    console.log("ALL END-TO-END SMOKE TESTS PASSED!");
  } catch (err) {
    console.error("Test failed:", err);
    console.error("Server logs:\n", serverLogs);
    process.exitCode = 1;
  } finally {
    server.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 500));
    // Clean up test DB so zero fake/test records remain in workspace
    cleanDataDir();
  }
}

run();
