import { randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { hashPassword, verifyPassword } from "@/lib/auth/session";
import { getAdminCredentials } from "@/lib/config";
import type {
  BulkImportStudentRow,
  CohortRepository,
  CommitBulkImportInput,
  CommitBulkImportResult,
  RegisterStudentInput,
  StudentFilter,
} from "@/lib/data/repository";
import type {
  ApprovalStatus,
  CohortSettings,
  DashboardStats,
  DevEmailMessage,
  ImportBatch,
  RegistrationTrendPoint,
  StudentView,
  TeamLeaderApplicationView,
  TeamLeaderStatus,
  TeamWithStats,
} from "@/types/domain";

function resolveDataDir(): string {
  const preferred = path.join(process.cwd(), ".data");
  try {
    fs.mkdirSync(preferred, { recursive: true });
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const fallback = path.join(os.tmpdir(), "cfi-cohort-3-data");
    fs.mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

let dbInstance: DatabaseSync | null = null;
let initialized = false;

function getDb(): DatabaseSync {
  if (!dbInstance) {
    const dir = resolveDataDir();
    dbInstance = new DatabaseSync(path.join(dir, "cohort.db"));
    dbInstance.exec("PRAGMA foreign_keys = ON;");
    dbInstance.exec("PRAGMA journal_mode = WAL;");
  }
  return dbInstance;
}

function nowIso(): string {
  return new Date().toISOString();
}

function parseJsonArray(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
}

function computeCapacityStatus(
  memberCount: number,
  minCapacity: number,
  maxCapacity: number
): TeamWithStats["capacityStatus"] {
  if (memberCount === 0) return "empty";
  if (memberCount >= maxCapacity) return "full";
  if (memberCount >= minCapacity) return "target_met";
  return "underfilled";
}

function ensureColumn(
  db: DatabaseSync,
  table: string,
  column: string,
  definition: string
) {
  const cols = db
    .prepare(`PRAGMA table_info(${table})`)
    .all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function mapStudentRow(row: Record<string, unknown>): StudentView {
  return {
    id: String(row.id),
    authUserId: row.auth_user_id ? String(row.auth_user_id) : null,
    fullName: String(row.full_name),
    email: String(row.email),
    phone: row.phone ? String(row.phone) : null,
    photoUrl: row.photo_url ? String(row.photo_url) : null,
    cohort: String(row.cohort || "Cohort 3"),
    trackOrDomain: row.track_or_domain ? String(row.track_or_domain) : null,
    collegeOrOrg: row.college_or_org ? String(row.college_or_org) : null,
    city: row.city ? String(row.city) : null,
    state: row.state ? String(row.state) : null,
    skills: parseJsonArray(row.skills_json),
    nonTechnicalSkills: parseJsonArray(row.non_technical_skills_json),
    fintechInterests: parseJsonArray(row.fintech_interests_json),
    preferredRole: row.preferred_role ? String(row.preferred_role) : null,
    experienceLevel: row.experience_level ? String(row.experience_level) : null,
    projectInterests: row.project_interests
      ? String(row.project_interests)
      : null,
    bio: row.bio ? String(row.bio) : null,
    linkedinUrl: row.linkedin_url ? String(row.linkedin_url) : null,
    githubUrl: row.github_url ? String(row.github_url) : null,
    preferredTeamId: row.preferred_team_id
      ? String(row.preferred_team_id)
      : null,
    assignedTeamId: row.assigned_team_id ? String(row.assigned_team_id) : null,
    role: (row.role as "student" | "admin") || "student",
    emailVerified: Boolean(row.email_verified),
    emailVerifiedAt: row.email_verified_at
      ? String(row.email_verified_at)
      : null,
    approvalStatus: row.approval_status as ApprovalStatus,
    rejectionReason: row.rejection_reason
      ? String(row.rejection_reason)
      : null,
    approvedBy: row.approved_by ? String(row.approved_by) : null,
    approvedAt: row.approved_at ? String(row.approved_at) : null,
    source: row.source as StudentView["source"],
    importBatchId: row.import_batch_id ? String(row.import_batch_id) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    preferredTeamCode: row.preferred_team_code
      ? String(row.preferred_team_code)
      : null,
    preferredTeamName: row.preferred_team_name
      ? String(row.preferred_team_name)
      : null,
    assignedTeamCode: row.assigned_team_code
      ? String(row.assigned_team_code)
      : null,
    assignedTeamName: row.assigned_team_name
      ? String(row.assigned_team_name)
      : null,
    isTeamLeader: Boolean(row.is_team_leader),
    leaderApplicationStatus: row.leader_app_status
      ? (String(row.leader_app_status) as TeamLeaderStatus)
      : null,
  };
}

const STUDENT_SELECT_SQL = `
  SELECT
    s.*,
    pt.code AS preferred_team_code,
    pt.name AS preferred_team_name,
    at.code AS assigned_team_code,
    at.name AS assigned_team_name,
    EXISTS(SELECT 1 FROM teams lt WHERE lt.leader_student_id = s.id) AS is_team_leader,
    (
      SELECT tla.status
      FROM team_leader_applications tla
      WHERE tla.student_id = s.id
      ORDER BY tla.created_at DESC
      LIMIT 1
    ) AS leader_app_status
  FROM students s
  LEFT JOIN teams pt ON pt.id = s.preferred_team_id
  LEFT JOIN teams at ON at.id = s.assigned_team_id
`;

export class SqliteCohortRepository implements CohortRepository {
  async ensureInitialized(): Promise<void> {
    if (initialized) return;
    const db = getDb();

    db.exec(`
      CREATE TABLE IF NOT EXISTS cohort_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        target_teams_count INTEGER NOT NULL DEFAULT 40,
        min_team_size INTEGER NOT NULL DEFAULT 8,
        max_team_size INTEGER NOT NULL DEFAULT 10,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS teams (
        id TEXT PRIMARY KEY,
        team_number INTEGER NOT NULL UNIQUE CHECK (team_number >= 1),
        code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        track TEXT NOT NULL DEFAULT 'FinTech & InsurTech',
        project_interest TEXT,
        required_skills_json TEXT NOT NULL DEFAULT '[]',
        description TEXT,
        min_capacity INTEGER NOT NULL DEFAULT 8,
        max_capacity INTEGER NOT NULL DEFAULT 10,
        leader_student_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS import_batches (
        id TEXT PRIMARY KEY,
        file_name TEXT NOT NULL,
        storage_path TEXT,
        pdf_type TEXT NOT NULL,
        total_extracted INTEGER NOT NULL DEFAULT 0,
        duplicates_skipped INTEGER NOT NULL DEFAULT 0,
        imported_count INTEGER NOT NULL DEFAULT 0,
        uploaded_by TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS students (
        id TEXT PRIMARY KEY,
        auth_user_id TEXT,
        full_name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT,
        phone TEXT,
        photo_url TEXT,
        cohort TEXT NOT NULL DEFAULT 'Cohort 3',
        track_or_domain TEXT,
        college_or_org TEXT,
        city TEXT,
        state TEXT,
        skills_json TEXT NOT NULL DEFAULT '[]',
        non_technical_skills_json TEXT NOT NULL DEFAULT '[]',
        fintech_interests_json TEXT NOT NULL DEFAULT '[]',
        preferred_role TEXT,
        experience_level TEXT,
        project_interests TEXT,
        bio TEXT,
        linkedin_url TEXT,
        github_url TEXT,
        preferred_team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
        assigned_team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
        role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
        email_verified INTEGER NOT NULL DEFAULT 0,
        email_verified_at TEXT,
        approval_status TEXT NOT NULL DEFAULT 'pending_verification'
          CHECK (approval_status IN ('pending_verification', 'pending_approval', 'approved', 'rejected')),
        rejection_reason TEXT,
        approved_by TEXT,
        approved_at TEXT,
        source TEXT NOT NULL DEFAULT 'registration'
          CHECK (source IN ('registration', 'pdf_import_structured', 'pdf_import_narrative', 'text_import', 'admin_created')),
        import_batch_id TEXT REFERENCES import_batches(id) ON DELETE SET NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_students_email_lower ON students (lower(email));
      CREATE INDEX IF NOT EXISTS idx_students_approval_status ON students (approval_status);
      CREATE INDEX IF NOT EXISTS idx_students_assigned_team ON students (assigned_team_id);

      CREATE TABLE IF NOT EXISTS team_leader_applications (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        preferred_team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
        assigned_team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
        motivation TEXT NOT NULL,
        experience TEXT,
        availability_hours TEXT,
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'approved', 'rejected', 'withdrawn')),
        admin_notes TEXT,
        reviewed_by TEXT,
        reviewed_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS verification_tokens (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        email TEXT NOT NULL,
        token TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        used_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS dev_email_inbox (
        id TEXT PRIMARY KEY,
        recipient_email TEXT NOT NULL,
        recipient_name TEXT NOT NULL,
        subject TEXT NOT NULL,
        body_text TEXT NOT NULL,
        body_html TEXT NOT NULL,
        verification_url TEXT NOT NULL,
        token TEXT NOT NULL,
        delivery_mode TEXT NOT NULL DEFAULT 'dev_inbox',
        status TEXT NOT NULL DEFAULT 'sent',
        created_at TEXT NOT NULL
      );
    `);

    // Safe forward migrations if DB already existed
    ensureColumn(db, "teams", "project_interest", "TEXT");
    ensureColumn(db, "teams", "required_skills_json", "TEXT NOT NULL DEFAULT '[]'");
    ensureColumn(db, "students", "photo_url", "TEXT");
    ensureColumn(db, "students", "state", "TEXT");
    ensureColumn(db, "students", "non_technical_skills_json", "TEXT NOT NULL DEFAULT '[]'");
    ensureColumn(db, "students", "fintech_interests_json", "TEXT NOT NULL DEFAULT '[]'");
    ensureColumn(db, "students", "preferred_role", "TEXT");
    ensureColumn(db, "students", "experience_level", "TEXT");
    ensureColumn(db, "students", "project_interests", "TEXT");

    const settingsRow = db
      .prepare("SELECT * FROM cohort_settings WHERE id = 1")
      .get() as Record<string, unknown> | undefined;
    if (!settingsRow) {
      db.prepare(
        "INSERT INTO cohort_settings (id, target_teams_count, min_team_size, max_team_size, updated_at) VALUES (1, 40, 8, 10, ?)"
      ).run(nowIso());
    }

    const teamCountRow = db
      .prepare("SELECT COUNT(*) AS cnt FROM teams")
      .get() as { cnt: number };

    if (teamCountRow.cnt === 0) {
      this.syncTeamsCount(40, 8, 10);
    }

    const adminCfg = getAdminCredentials();
    const existingAdmin = db
      .prepare("SELECT id FROM students WHERE lower(email) = lower(?)")
      .get(adminCfg.email) as { id: string } | undefined;

    if (!existingAdmin) {
      const ts = nowIso();
      db.prepare(`
        INSERT INTO students (
          id, full_name, email, password_hash, cohort, role,
          email_verified, email_verified_at, approval_status, approved_by, approved_at,
          source, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'Cohort 3', 'admin', 1, ?, 'approved', 'system', ?, 'admin_created', ?, ?)
      `).run(
        randomUUID(),
        adminCfg.name,
        adminCfg.email,
        hashPassword(adminCfg.password),
        ts,
        ts,
        ts,
        ts
      );
    }

    initialized = true;
  }

  private syncTeamsCount(targetCount: number, minSize: number, maxSize: number) {
    const db = getDb();
    const ts = nowIso();
    const existing = db
      .prepare("SELECT team_number FROM teams ORDER BY team_number ASC")
      .all() as Array<{ team_number: number }>;
    const existingNums = new Set(existing.map((e) => e.team_number));

    const insertTeam = db.prepare(`
      INSERT INTO teams (
        id, team_number, code, name, track, project_interest, required_skills_json,
        description, min_capacity, max_capacity, leader_student_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, NULL, '[]', ?, ?, ?, NULL, ?, ?)
    `);

    db.exec("BEGIN");
    try {
      for (let n = 1; n <= targetCount; n++) {
        if (!existingNums.has(n)) {
          const pad = String(n).padStart(2, "0");
          insertTeam.run(
            randomUUID(),
            n,
            `TEAM-${pad}`,
            `Team ${pad}`,
            "FinTech & InsurTech",
            `CFI Cohort 3 working group ${pad} (target ${minSize}–${maxSize} students).`,
            minSize,
            maxSize,
            ts,
            ts
          );
        }
      }
      db.prepare(
        "UPDATE teams SET min_capacity = ?, max_capacity = ?, updated_at = ?"
      ).run(minSize, maxSize, ts);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }

  async getCohortSettings(): Promise<CohortSettings> {
    await this.ensureInitialized();
    const db = getDb();
    const row = db
      .prepare("SELECT * FROM cohort_settings WHERE id = 1")
      .get() as Record<string, unknown>;
    return {
      targetTeamsCount: Number(row.target_teams_count),
      minTeamSize: Number(row.min_team_size),
      maxTeamSize: Number(row.max_team_size),
      updatedAt: String(row.updated_at),
    };
  }

  async updateCohortSettings(input: {
    targetTeamsCount?: number;
    minTeamSize?: number;
    maxTeamSize?: number;
  }): Promise<CohortSettings> {
    await this.ensureInitialized();
    const db = getDb();
    const current = await this.getCohortSettings();
    const targetTeamsCount = Math.min(
      100,
      Math.max(1, input.targetTeamsCount ?? current.targetTeamsCount)
    );
    const minTeamSize = Math.max(1, input.minTeamSize ?? current.minTeamSize);
    const maxTeamSize = Math.max(
      minTeamSize,
      input.maxTeamSize ?? current.maxTeamSize
    );

    const ts = nowIso();
    db.prepare(`
      UPDATE cohort_settings
      SET target_teams_count = ?, min_team_size = ?, max_team_size = ?, updated_at = ?
      WHERE id = 1
    `).run(targetTeamsCount, minTeamSize, maxTeamSize, ts);

    this.syncTeamsCount(targetTeamsCount, minTeamSize, maxTeamSize);
    return this.getCohortSettings();
  }

  private assertTeamHasCapacity(teamId: string, excludeStudentId?: string): void {
    const db = getDb();
    const team = db
      .prepare("SELECT id, name, max_capacity FROM teams WHERE id = ?")
      .get(teamId) as
      | { id: string; name: string; max_capacity: number }
      | undefined;
    if (!team) {
      throw new Error("Selected team does not exist.");
    }
    const row = db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM students
         WHERE assigned_team_id = ?
           AND role = 'student'
           AND approval_status <> 'rejected'
           AND id <> ?`
      )
      .get(teamId, excludeStudentId || "") as { cnt: number };

    if (row.cnt >= team.max_capacity) {
      throw new Error(
        `${team.name} has already reached its maximum capacity of ${team.max_capacity} students.`
      );
    }
  }

  async getDashboardStats(): Promise<DashboardStats> {
    await this.ensureInitialized();
    const db = getDb();
    const settings = await this.getCohortSettings();

    const studentAgg = db
      .prepare(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN approval_status = 'approved' THEN 1 ELSE 0 END) AS approved,
          SUM(CASE WHEN approval_status = 'pending_approval' THEN 1 ELSE 0 END) AS pending_approval,
          SUM(CASE WHEN approval_status = 'pending_verification' THEN 1 ELSE 0 END) AS pending_verification,
          SUM(CASE WHEN approval_status = 'rejected' THEN 1 ELSE 0 END) AS rejected,
          SUM(CASE WHEN (source LIKE 'pdf_import_%' OR source = 'text_import') AND approval_status <> 'approved' THEN 1 ELSE 0 END) AS imported_pending,
          SUM(CASE WHEN assigned_team_id IS NOT NULL AND approval_status = 'approved' THEN 1 ELSE 0 END) AS assigned
        FROM students
        WHERE role = 'student'
      `)
      .get() as Record<string, number | null>;

    const trendRows = db
      .prepare(`
        SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS cnt
        FROM students
        WHERE role = 'student'
        GROUP BY substr(created_at, 1, 10)
        ORDER BY day ASC
        LIMIT 14
      `)
      .all() as Array<{ day: string; cnt: number }>;

    const registrationTrend: RegistrationTrendPoint[] = trendRows.map((r) => ({
      date: r.day,
      count: Number(r.cnt),
    }));

    const tlAgg = db
      .prepare(`
        SELECT
          SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_tl,
          SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved_tl
        FROM team_leader_applications
      `)
      .get() as Record<string, number | null>;

    const teams = await this.listTeams();
    const inboxCount = (
      db.prepare("SELECT COUNT(*) AS cnt FROM dev_email_inbox").get() as {
        cnt: number;
      }
    ).cnt;
    const batchesCount = (
      db.prepare("SELECT COUNT(*) AS cnt FROM import_batches").get() as {
        cnt: number;
      }
    ).cnt;

    return {
      totalRegisteredStudents: Number(studentAgg.total || 0),
      approvedStudents: Number(studentAgg.approved || 0),
      pendingApprovalStudents: Number(studentAgg.pending_approval || 0),
      pendingVerificationStudents: Number(studentAgg.pending_verification || 0),
      rejectedStudents: Number(studentAgg.rejected || 0),
      importedPendingStudents: Number(studentAgg.imported_pending || 0),
      pendingLeaderApplications: Number(tlAgg.pending_tl || 0),
      approvedLeadersCount: Number(tlAgg.approved_tl || 0),
      targetTeamsCount: settings.targetTeamsCount,
      teamsAtTargetCount: teams.filter((t) => t.capacityStatus === "target_met")
        .length,
      teamsUnderfilledCount: teams.filter(
        (t) => t.capacityStatus === "underfilled"
      ).length,
      teamsEmptyCount: teams.filter((t) => t.capacityStatus === "empty").length,
      teamsFullCount: teams.filter((t) => t.capacityStatus === "full").length,
      assignedStudentsCount: Number(studentAgg.assigned || 0),
      totalCohortCapacityMin: teams.reduce((acc, t) => acc + t.minCapacity, 0),
      totalCohortCapacityMax: teams.reduce((acc, t) => acc + t.maxCapacity, 0),
      devInboxCount: inboxCount,
      importBatchesCount: batchesCount,
      registrationTrend,
    };
  }

  async listTeams(): Promise<TeamWithStats[]> {
    await this.ensureInitialized();
    const db = getDb();
    const settings = await this.getCohortSettings();

    const rows = db
      .prepare(`
        SELECT
          t.*,
          leader.full_name AS leader_name,
          leader.email AS leader_email,
          leader.photo_url AS leader_photo_url,
          (
            SELECT COUNT(*) FROM students s
            WHERE s.assigned_team_id = t.id
              AND s.role = 'student'
              AND s.approval_status <> 'rejected'
          ) AS member_count,
          (
            SELECT COUNT(*) FROM students s
            WHERE s.assigned_team_id = t.id
              AND s.role = 'student'
              AND s.approval_status = 'approved'
          ) AS approved_member_count,
          (
            SELECT COUNT(*) FROM students s
            WHERE s.assigned_team_id = t.id
              AND s.role = 'student'
              AND s.approval_status IN ('pending_verification', 'pending_approval')
          ) AS pending_member_count,
          (
            SELECT COUNT(*) FROM students s
            WHERE s.preferred_team_id = t.id
              AND s.role = 'student'
              AND s.approval_status <> 'rejected'
          ) AS preferred_request_count
        FROM teams t
        LEFT JOIN students leader ON leader.id = t.leader_student_id
        WHERE t.team_number <= ?
        ORDER BY t.team_number ASC
      `)
      .all(settings.targetTeamsCount) as Array<Record<string, unknown>>;

    return rows.map((row) => {
      const memberCount = Number(row.member_count || 0);
      const minCapacity = Number(row.min_capacity || 8);
      const maxCapacity = Number(row.max_capacity || 10);
      return {
        id: String(row.id),
        teamNumber: Number(row.team_number),
        code: String(row.code),
        name: String(row.name),
        track: String(row.track || "FinTech & InsurTech"),
        projectInterest: row.project_interest
          ? String(row.project_interest)
          : null,
        requiredSkills: parseJsonArray(row.required_skills_json),
        description: row.description ? String(row.description) : null,
        minCapacity,
        maxCapacity,
        leaderStudentId: row.leader_student_id
          ? String(row.leader_student_id)
          : null,
        createdAt: String(row.created_at),
        updatedAt: String(row.updated_at),
        memberCount,
        approvedMemberCount: Number(row.approved_member_count || 0),
        pendingMemberCount: Number(row.pending_member_count || 0),
        preferredRequestCount: Number(row.preferred_request_count || 0),
        availableSeats: Math.max(0, maxCapacity - memberCount),
        leaderName: row.leader_name ? String(row.leader_name) : null,
        leaderEmail: row.leader_email ? String(row.leader_email) : null,
        leaderPhotoUrl: row.leader_photo_url
          ? String(row.leader_photo_url)
          : null,
        capacityStatus: computeCapacityStatus(
          memberCount,
          minCapacity,
          maxCapacity
        ),
      };
    });
  }

  async getTeamDetails(teamId: string) {
    await this.ensureInitialized();
    const teams = await this.listTeams();
    const team = teams.find((t) => t.id === teamId);
    if (!team) return null;

    const members = await this.listStudents({
      teamId,
      includeAdmins: false,
    });
    const preferredApplicants = await this.listStudents({
      preferredTeamId: teamId,
      includeAdmins: false,
    });
    const allApps = await this.listTeamLeaderApplications("all");
    const leaderApplications = allApps.filter(
      (a) => a.preferredTeamId === teamId || a.assignedTeamId === teamId
    );

    return { team, members, preferredApplicants, leaderApplications };
  }

  async updateTeam(
    teamId: string,
    input: {
      name?: string;
      track?: string;
      projectInterest?: string | null;
      requiredSkills?: string[];
      description?: string | null;
      leaderStudentId?: string | null;
    }
  ): Promise<TeamWithStats> {
    await this.ensureInitialized();
    const db = getDb();
    const existing = db
      .prepare("SELECT * FROM teams WHERE id = ?")
      .get(teamId) as Record<string, unknown> | undefined;
    if (!existing) throw new Error("Team not found.");

    if (input.leaderStudentId) {
      const leader = await this.getStudentById(input.leaderStudentId);
      if (!leader || leader.role !== "student") {
        throw new Error("Selected Team Leader student record not found.");
      }
      if (leader.approvalStatus !== "approved" || !leader.emailVerified) {
        throw new Error(
          "Only email-verified and admin-approved students can be assigned as Team Leader."
        );
      }
      if (leader.assignedTeamId !== teamId) {
        this.assertTeamHasCapacity(teamId, leader.id);
        db.prepare(
          "UPDATE students SET assigned_team_id = ?, updated_at = ? WHERE id = ?"
        ).run(teamId, nowIso(), leader.id);
      }
    }

    const nextName = input.name?.trim() || String(existing.name);
    const nextTrack = input.track?.trim() || String(existing.track);
    const nextProjectInterest =
      input.projectInterest !== undefined
        ? input.projectInterest
        : existing.project_interest
        ? String(existing.project_interest)
        : null;
    const nextReqSkills =
      input.requiredSkills !== undefined
        ? JSON.stringify(input.requiredSkills)
        : String(existing.required_skills_json || "[]");
    const nextDesc =
      input.description !== undefined
        ? input.description
        : existing.description
        ? String(existing.description)
        : null;
    const nextLeaderId =
      input.leaderStudentId !== undefined
        ? input.leaderStudentId
        : existing.leader_student_id
        ? String(existing.leader_student_id)
        : null;

    db.prepare(`
      UPDATE teams
      SET name = ?, track = ?, project_interest = ?, required_skills_json = ?,
          description = ?, leader_student_id = ?, updated_at = ?
      WHERE id = ?
    `).run(
      nextName,
      nextTrack,
      nextProjectInterest,
      nextReqSkills,
      nextDesc,
      nextLeaderId,
      nowIso(),
      teamId
    );

    const updated = (await this.listTeams()).find((t) => t.id === teamId);
    if (!updated) throw new Error("Team update failed.");
    return updated;
  }

  async assignStudentToTeam(
    studentId: string,
    teamId: string | null
  ): Promise<StudentView> {
    await this.ensureInitialized();
    const db = getDb();
    const student = await this.getStudentById(studentId);
    if (!student) throw new Error("Student not found.");
    if (student.role !== "student") {
      throw new Error("Only student accounts can be assigned to teams.");
    }
    if (student.approvalStatus !== "approved") {
      throw new Error(
        "Student must be email-verified and admin-approved before team assignment."
      );
    }

    if (teamId) {
      this.assertTeamHasCapacity(teamId, studentId);
    }

    const previousTeamId = student.assignedTeamId;
    db.prepare(
      "UPDATE students SET assigned_team_id = ?, updated_at = ? WHERE id = ?"
    ).run(teamId, nowIso(), studentId);

    if (previousTeamId && previousTeamId !== teamId) {
      db.prepare(
        "UPDATE teams SET leader_student_id = NULL, updated_at = ? WHERE id = ? AND leader_student_id = ?"
      ).run(nowIso(), previousTeamId, studentId);
    }

    const refreshed = await this.getStudentById(studentId);
    if (!refreshed) throw new Error("Student disappeared after update.");
    return refreshed;
  }

  async listStudents(filter: StudentFilter = {}): Promise<StudentView[]> {
    await this.ensureInitialized();
    const db = getDb();

    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (!filter.includeAdmins) {
      clauses.push("s.role = 'student'");
    }
    if (filter.onlyDirectoryApproved) {
      clauses.push("s.approval_status = 'approved' AND s.email_verified = 1");
    } else if (filter.approvalStatus && filter.approvalStatus !== "all") {
      clauses.push("s.approval_status = ?");
      params.push(filter.approvalStatus);
    }

    if (filter.emailVerified !== undefined && filter.emailVerified !== "all") {
      clauses.push("s.email_verified = ?");
      params.push(filter.emailVerified ? 1 : 0);
    }

    if (filter.teamId) {
      clauses.push("s.assigned_team_id = ?");
      params.push(filter.teamId);
    }

    if (filter.preferredTeamId) {
      clauses.push("s.preferred_team_id = ?");
      params.push(filter.preferredTeamId);
    }

    if (filter.track && filter.track !== "all") {
      clauses.push("lower(coalesce(s.track_or_domain, '')) = lower(?)");
      params.push(filter.track);
    }

    if (filter.search?.trim()) {
      const q = `%${filter.search.trim().toLowerCase()}%`;
      clauses.push(`(
        lower(s.full_name) LIKE ?
        OR lower(s.email) LIKE ?
        OR lower(coalesce(s.skills_json, '')) LIKE ?
        OR lower(coalesce(s.fintech_interests_json, '')) LIKE ?
        OR lower(coalesce(s.college_or_org, '')) LIKE ?
        OR lower(coalesce(s.city, '')) LIKE ?
        OR lower(coalesce(s.state, '')) LIKE ?
        OR lower(coalesce(s.preferred_role, '')) LIKE ?
      )`);
      params.push(q, q, q, q, q, q, q, q);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = db
      .prepare(`${STUDENT_SELECT_SQL} ${whereSql} ORDER BY s.created_at DESC`)
      .all(...params) as Array<Record<string, unknown>>;

    return rows.map(mapStudentRow);
  }

  async getStudentById(id: string): Promise<StudentView | null> {
    await this.ensureInitialized();
    const db = getDb();
    const row = db
      .prepare(`${STUDENT_SELECT_SQL} WHERE s.id = ?`)
      .get(id) as Record<string, unknown> | undefined;
    return row ? mapStudentRow(row) : null;
  }

  async getStudentByEmail(email: string): Promise<StudentView | null> {
    await this.ensureInitialized();
    const db = getDb();
    const row = db
      .prepare(`${STUDENT_SELECT_SQL} WHERE lower(s.email) = lower(?)`)
      .get(email.trim()) as Record<string, unknown> | undefined;
    return row ? mapStudentRow(row) : null;
  }

  async findExistingEmails(emails: string[]) {
    await this.ensureInitialized();
    const db = getDb();
    const result = new Map<
      string,
      { id: string; fullName: string; approvalStatus: ApprovalStatus }
    >();
    const normalized = Array.from(
      new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))
    );
    if (normalized.length === 0) return result;

    const placeholders = normalized.map(() => "?").join(", ");
    const rows = db
      .prepare(
        `SELECT id, full_name, email, approval_status FROM students WHERE lower(email) IN (${placeholders})`
      )
      .all(...normalized) as Array<{
      id: string;
      full_name: string;
      email: string;
      approval_status: ApprovalStatus;
    }>;

    for (const r of rows) {
      result.set(r.email.toLowerCase(), {
        id: r.id,
        fullName: r.full_name,
        approvalStatus: r.approval_status,
      });
    }
    return result;
  }

  async registerStudent(input: RegisterStudentInput) {
    await this.ensureInitialized();
    const db = getDb();
    const normalizedEmail = input.email.trim().toLowerCase();

    const existing = await this.getStudentByEmail(normalizedEmail);
    if (existing) {
      throw new Error(
        `An account with email "${normalizedEmail}" already exists.`
      );
    }

    if (input.preferredTeamId) {
      const team = db
        .prepare("SELECT id FROM teams WHERE id = ?")
        .get(input.preferredTeamId);
      if (!team) {
        throw new Error("Selected preferred team does not exist.");
      }
    }

    const studentId = randomUUID();
    const token = randomBytes(24).toString("hex");
    const ts = nowIso();
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

    db.exec("BEGIN");
    try {
      db.prepare(`
        INSERT INTO students (
          id, full_name, email, password_hash, phone, photo_url, cohort,
          track_or_domain, college_or_org, city, state,
          skills_json, non_technical_skills_json, fintech_interests_json,
          preferred_role, experience_level, project_interests, bio,
          linkedin_url, github_url, preferred_team_id, assigned_team_id,
          role, email_verified, approval_status, source, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'Cohort 3', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'student', 0, 'pending_verification', 'registration', ?, ?)
      `).run(
        studentId,
        input.fullName.trim(),
        normalizedEmail,
        hashPassword(input.password),
        input.phone?.trim() || null,
        input.photoUrl || null,
        input.trackOrDomain?.trim() ||
          input.fintechInterests?.[0] ||
          "FinTech",
        input.collegeOrOrg?.trim() || null,
        input.city?.trim() || null,
        input.state?.trim() || null,
        JSON.stringify(input.skills || []),
        JSON.stringify(input.nonTechnicalSkills || []),
        JSON.stringify(input.fintechInterests || []),
        input.preferredRole?.trim() || null,
        input.experienceLevel?.trim() || null,
        input.projectInterests?.trim() || null,
        input.bio?.trim() || null,
        input.linkedinUrl?.trim() || null,
        input.githubUrl?.trim() || null,
        input.preferredTeamId || null,
        ts,
        ts
      );

      if (input.applyTeamLeader && input.leaderMotivation?.trim()) {
        db.prepare(`
          INSERT INTO team_leader_applications (
            id, student_id, preferred_team_id, motivation, experience, availability_hours, status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)
        `).run(
          randomUUID(),
          studentId,
          input.preferredTeamId || null,
          input.leaderMotivation.trim(),
          input.leaderExperience?.trim() || null,
          input.leaderAvailability?.trim() || null,
          ts,
          ts
        );
      }

      db.prepare(`
        INSERT INTO verification_tokens (id, student_id, email, token, expires_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(randomUUID(), studentId, normalizedEmail, token, expiresAt, ts);

      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    const student = await this.getStudentById(studentId);
    if (!student) throw new Error("Failed to load registered student.");
    return { student, verificationToken: token };
  }

  async authenticateUser(
    email: string,
    password: string
  ): Promise<StudentView | null> {
    await this.ensureInitialized();
    const db = getDb();
    const row = db
      .prepare("SELECT id, password_hash FROM students WHERE lower(email) = lower(?)")
      .get(email.trim()) as { id: string; password_hash: string | null } | undefined;

    if (!row || !row.password_hash) return null;
    if (!verifyPassword(password, row.password_hash)) return null;
    return this.getStudentById(row.id);
  }

  async verifyEmailToken(token: string) {
    await this.ensureInitialized();
    const db = getDb();
    const tokenRow = db
      .prepare("SELECT * FROM verification_tokens WHERE token = ?")
      .get(token.trim()) as
      | {
          id: string;
          student_id: string;
          email: string;
          expires_at: string;
          used_at: string | null;
        }
      | undefined;

    if (!tokenRow) {
      throw new Error("Invalid or unrecognized verification token.");
    }

    const existingStudent = await this.getStudentById(tokenRow.student_id);
    if (!existingStudent) {
      throw new Error("Associated student account no longer exists.");
    }

    if (tokenRow.used_at || existingStudent.emailVerified) {
      return { student: existingStudent, alreadyVerified: true };
    }

    if (new Date(tokenRow.expires_at).getTime() < Date.now()) {
      throw new Error(
        "This verification link has expired. Request a new verification email."
      );
    }

    const ts = nowIso();
    const nextStatus: ApprovalStatus =
      existingStudent.approvalStatus === "pending_verification"
        ? "pending_approval"
        : existingStudent.approvalStatus;

    db.exec("BEGIN");
    try {
      db.prepare("UPDATE verification_tokens SET used_at = ? WHERE id = ?").run(
        ts,
        tokenRow.id
      );
      db.prepare(`
        UPDATE students
        SET email_verified = 1,
            email_verified_at = ?,
            approval_status = ?,
            updated_at = ?
        WHERE id = ?
      `).run(ts, nextStatus, ts, existingStudent.id);

      db.prepare(
        "UPDATE dev_email_inbox SET status = 'verified' WHERE token = ?"
      ).run(token.trim());
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    const updated = await this.getStudentById(existingStudent.id);
    if (!updated) throw new Error("Failed to reload student after verification.");
    return { student: updated, alreadyVerified: false };
  }

  async createVerificationTokenForStudent(studentId: string) {
    await this.ensureInitialized();
    const db = getDb();
    const student = await this.getStudentById(studentId);
    if (!student) throw new Error("Student not found.");

    const token = randomBytes(24).toString("hex");
    const ts = nowIso();
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

    db.prepare(`
      INSERT INTO verification_tokens (id, student_id, email, token, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(randomUUID(), student.id, student.email, token, expiresAt, ts);

    return { student, verificationToken: token };
  }

  async approveStudent(
    studentId: string,
    adminEmail: string,
    assignedTeamId?: string | null
  ): Promise<StudentView> {
    await this.ensureInitialized();
    const db = getDb();
    const student = await this.getStudentById(studentId);
    if (!student) throw new Error("Student not found.");

    if (!student.emailVerified) {
      throw new Error(
        "Email verification is required before Admin approval. Ask the student to verify their email first."
      );
    }

    let targetTeamId: string | null =
      assignedTeamId !== undefined ? assignedTeamId : student.assignedTeamId;

    if (assignedTeamId === undefined && !targetTeamId && student.preferredTeamId) {
      try {
        this.assertTeamHasCapacity(student.preferredTeamId, studentId);
        targetTeamId = student.preferredTeamId;
      } catch {
        targetTeamId = null;
      }
    } else if (targetTeamId) {
      this.assertTeamHasCapacity(targetTeamId, studentId);
    }

    const ts = nowIso();
    db.prepare(`
      UPDATE students
      SET approval_status = 'approved',
          assigned_team_id = ?,
          rejection_reason = NULL,
          approved_by = ?,
          approved_at = ?,
          updated_at = ?
      WHERE id = ?
    `).run(targetTeamId, adminEmail, ts, ts, studentId);

    const updated = await this.getStudentById(studentId);
    if (!updated) throw new Error("Failed to load approved student.");
    return updated;
  }

  async rejectStudent(
    studentId: string,
    adminEmail: string,
    reason?: string | null
  ): Promise<StudentView> {
    await this.ensureInitialized();
    const db = getDb();
    const student = await this.getStudentById(studentId);
    if (!student) throw new Error("Student not found.");

    const ts = nowIso();
    db.exec("BEGIN");
    try {
      db.prepare(`
        UPDATE students
        SET approval_status = 'rejected',
            assigned_team_id = NULL,
            rejection_reason = ?,
            approved_by = ?,
            approved_at = ?,
            updated_at = ?
        WHERE id = ?
      `).run(reason?.trim() || "Rejected by Admin", adminEmail, ts, ts, studentId);

      db.prepare(
        "UPDATE teams SET leader_student_id = NULL, updated_at = ? WHERE leader_student_id = ?"
      ).run(ts, studentId);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    const updated = await this.getStudentById(studentId);
    if (!updated) throw new Error("Failed to load rejected student.");
    return updated;
  }

  async updateStudentPreferredTeam(
    studentId: string,
    preferredTeamId: string | null
  ): Promise<StudentView> {
    await this.ensureInitialized();
    const db = getDb();
    if (preferredTeamId) {
      const team = db
        .prepare("SELECT id FROM teams WHERE id = ?")
        .get(preferredTeamId);
      if (!team) throw new Error("Selected preferred team does not exist.");
    }
    db.prepare(
      "UPDATE students SET preferred_team_id = ?, updated_at = ? WHERE id = ?"
    ).run(preferredTeamId, nowIso(), studentId);

    const updated = await this.getStudentById(studentId);
    if (!updated) throw new Error("Student not found.");
    return updated;
  }

  async updateStudentPhoto(
    studentId: string,
    photoUrl: string | null
  ): Promise<StudentView> {
    await this.ensureInitialized();
    const db = getDb();
    db.prepare("UPDATE students SET photo_url = ?, updated_at = ? WHERE id = ?").run(
      photoUrl,
      nowIso(),
      studentId
    );
    const updated = await this.getStudentById(studentId);
    if (!updated) throw new Error("Student not found.");
    return updated;
  }

  async listTeamLeaderApplications(
    status: TeamLeaderStatus | "all" = "all"
  ): Promise<TeamLeaderApplicationView[]> {
    await this.ensureInitialized();
    const db = getDb();
    const whereSql = status === "all" ? "" : "WHERE tla.status = ?";
    const params = status === "all" ? [] : [status];

    const rows = db
      .prepare(`
        SELECT
          tla.*,
          s.full_name AS student_name,
          s.email AS student_email,
          s.photo_url AS student_photo_url,
          s.track_or_domain AS student_track,
          s.skills_json AS student_skills_json,
          s.email_verified AS student_email_verified,
          s.approval_status AS student_approval_status,
          pt.code AS preferred_team_code,
          pt.name AS preferred_team_name,
          at.code AS assigned_team_code,
          at.name AS assigned_team_name
        FROM team_leader_applications tla
        JOIN students s ON s.id = tla.student_id
        LEFT JOIN teams pt ON pt.id = tla.preferred_team_id
        LEFT JOIN teams at ON at.id = tla.assigned_team_id
        ${whereSql}
        ORDER BY tla.created_at DESC
      `)
      .all(...params) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      id: String(r.id),
      studentId: String(r.student_id),
      preferredTeamId: r.preferred_team_id
        ? String(r.preferred_team_id)
        : null,
      assignedTeamId: r.assigned_team_id ? String(r.assigned_team_id) : null,
      motivation: String(r.motivation),
      experience: r.experience ? String(r.experience) : null,
      availabilityHours: r.availability_hours
        ? String(r.availability_hours)
        : null,
      status: r.status as TeamLeaderStatus,
      adminNotes: r.admin_notes ? String(r.admin_notes) : null,
      reviewedBy: r.reviewed_by ? String(r.reviewed_by) : null,
      reviewedAt: r.reviewed_at ? String(r.reviewed_at) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
      studentName: String(r.student_name),
      studentEmail: String(r.student_email),
      studentPhotoUrl: r.student_photo_url ? String(r.student_photo_url) : null,
      studentTrack: r.student_track ? String(r.student_track) : null,
      studentSkills: parseJsonArray(r.student_skills_json),
      studentEmailVerified: Boolean(r.student_email_verified),
      studentApprovalStatus: r.student_approval_status as ApprovalStatus,
      preferredTeamCode: r.preferred_team_code
        ? String(r.preferred_team_code)
        : null,
      preferredTeamName: r.preferred_team_name
        ? String(r.preferred_team_name)
        : null,
      assignedTeamCode: r.assigned_team_code
        ? String(r.assigned_team_code)
        : null,
      assignedTeamName: r.assigned_team_name
        ? String(r.assigned_team_name)
        : null,
    }));
  }

  async submitTeamLeaderApplication(input: {
    studentId: string;
    preferredTeamId?: string | null;
    motivation: string;
    experience?: string | null;
    availabilityHours?: string | null;
  }): Promise<TeamLeaderApplicationView> {
    await this.ensureInitialized();
    const db = getDb();
    const student = await this.getStudentById(input.studentId);
    if (!student || student.role !== "student") {
      throw new Error("Student record not found.");
    }

    const preferredTeamId =
      input.preferredTeamId ?? student.preferredTeamId ?? null;

    const existingPending = db
      .prepare(
        "SELECT id FROM team_leader_applications WHERE student_id = ? AND status = 'pending'"
      )
      .get(input.studentId) as { id: string } | undefined;

    const ts = nowIso();
    let appId: string;

    if (existingPending) {
      appId = existingPending.id;
      db.prepare(`
        UPDATE team_leader_applications
        SET preferred_team_id = ?, motivation = ?, experience = ?, availability_hours = ?, updated_at = ?
        WHERE id = ?
      `).run(
        preferredTeamId,
        input.motivation.trim(),
        input.experience?.trim() || null,
        input.availabilityHours?.trim() || null,
        ts,
        appId
      );
    } else {
      appId = randomUUID();
      db.prepare(`
        INSERT INTO team_leader_applications (
          id, student_id, preferred_team_id, motivation, experience, availability_hours, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)
      `).run(
        appId,
        input.studentId,
        preferredTeamId,
        input.motivation.trim(),
        input.experience?.trim() || null,
        input.availabilityHours?.trim() || null,
        ts,
        ts
      );
    }

    const list = await this.listTeamLeaderApplications("all");
    const created = list.find((a) => a.id === appId);
    if (!created) throw new Error("Failed to load submitted application.");
    return created;
  }

  async reviewTeamLeaderApplication(input: {
    applicationId: string;
    decision: "approved" | "rejected";
    adminEmail: string;
    assignedTeamId?: string | null;
    adminNotes?: string | null;
  }): Promise<TeamLeaderApplicationView> {
    await this.ensureInitialized();
    const db = getDb();
    const apps = await this.listTeamLeaderApplications("all");
    const app = apps.find((a) => a.id === input.applicationId);
    if (!app) throw new Error("Team Leader application not found.");

    const student = await this.getStudentById(app.studentId);
    if (!student) throw new Error("Applicant student not found.");

    const ts = nowIso();

    if (input.decision === "approved") {
      if (!student.emailVerified || student.approvalStatus !== "approved") {
        throw new Error(
          "Student must be email-verified and admin-approved before being appointed as a Team Leader."
        );
      }

      const targetTeamId =
        input.assignedTeamId ||
        student.assignedTeamId ||
        app.preferredTeamId ||
        student.preferredTeamId;

      if (!targetTeamId) {
        throw new Error(
          "Please select a target team to assign this Team Leader."
        );
      }

      if (student.assignedTeamId !== targetTeamId) {
        this.assertTeamHasCapacity(targetTeamId, student.id);
      }

      db.exec("BEGIN");
      try {
        db.prepare(
          "UPDATE students SET assigned_team_id = ?, updated_at = ? WHERE id = ?"
        ).run(targetTeamId, ts, student.id);

        db.prepare(
          "UPDATE teams SET leader_student_id = NULL, updated_at = ? WHERE leader_student_id = ? AND id <> ?"
        ).run(ts, student.id, targetTeamId);

        db.prepare(
          "UPDATE teams SET leader_student_id = ?, updated_at = ? WHERE id = ?"
        ).run(student.id, ts, targetTeamId);

        db.prepare(`
          UPDATE team_leader_applications
          SET status = 'approved',
              assigned_team_id = ?,
              admin_notes = ?,
              reviewed_by = ?,
              reviewed_at = ?,
              updated_at = ?
          WHERE id = ?
        `).run(
          targetTeamId,
          input.adminNotes?.trim() || null,
          input.adminEmail,
          ts,
          ts,
          input.applicationId
        );
        db.exec("COMMIT");
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    } else {
      db.prepare(`
        UPDATE team_leader_applications
        SET status = 'rejected',
            admin_notes = ?,
            reviewed_by = ?,
            reviewed_at = ?,
            updated_at = ?
        WHERE id = ?
      `).run(
        input.adminNotes?.trim() || null,
        input.adminEmail,
        ts,
        ts,
        input.applicationId
      );
    }

    const refreshed = (await this.listTeamLeaderApplications("all")).find(
      (a) => a.id === input.applicationId
    );
    if (!refreshed) throw new Error("Failed to load reviewed application.");
    return refreshed;
  }

  async logDevEmail(
    input: Omit<DevEmailMessage, "id" | "createdAt">
  ): Promise<DevEmailMessage> {
    await this.ensureInitialized();
    const db = getDb();
    const id = randomUUID();
    const createdAt = nowIso();
    db.prepare(`
      INSERT INTO dev_email_inbox (
        id, recipient_email, recipient_name, subject, body_text, body_html,
        verification_url, token, delivery_mode, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.recipientEmail.toLowerCase(),
      input.recipientName,
      input.subject,
      input.bodyText,
      input.bodyHtml,
      input.verificationUrl,
      input.token,
      input.deliveryMode,
      input.status,
      createdAt
    );

    return { id, ...input, createdAt };
  }

  async listDevEmails(recipientEmail?: string): Promise<DevEmailMessage[]> {
    await this.ensureInitialized();
    const db = getDb();
    const rows = recipientEmail?.trim()
      ? (db
          .prepare(
            "SELECT * FROM dev_email_inbox WHERE lower(recipient_email) = lower(?) ORDER BY created_at DESC"
          )
          .all(recipientEmail.trim()) as Array<Record<string, unknown>>)
      : (db
          .prepare(
            "SELECT * FROM dev_email_inbox ORDER BY created_at DESC LIMIT 200"
          )
          .all() as Array<Record<string, unknown>>);

    return rows.map((r) => ({
      id: String(r.id),
      recipientEmail: String(r.recipient_email),
      recipientName: String(r.recipient_name),
      subject: String(r.subject),
      bodyText: String(r.body_text),
      bodyHtml: String(r.body_html),
      verificationUrl: String(r.verification_url),
      token: String(r.token),
      deliveryMode: r.delivery_mode as "dev_inbox" | "smtp",
      status: r.status as DevEmailMessage["status"],
      createdAt: String(r.created_at),
    }));
  }

  async markDevEmailStatus(
    id: string,
    status: DevEmailMessage["status"]
  ): Promise<void> {
    await this.ensureInitialized();
    const db = getDb();
    db.prepare("UPDATE dev_email_inbox SET status = ? WHERE id = ?").run(
      status,
      id
    );
  }

  async listImportBatches(): Promise<ImportBatch[]> {
    await this.ensureInitialized();
    const db = getDb();
    const rows = db
      .prepare("SELECT * FROM import_batches ORDER BY created_at DESC LIMIT 50")
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      fileName: String(r.file_name),
      storagePath: r.storage_path ? String(r.storage_path) : null,
      pdfType: r.pdf_type as ImportBatch["pdfType"],
      totalExtracted: Number(r.total_extracted),
      duplicatesSkipped: Number(r.duplicates_skipped),
      importedCount: Number(r.imported_count),
      uploadedBy: r.uploaded_by ? String(r.uploaded_by) : null,
      createdAt: String(r.created_at),
    }));
  }

  async commitBulkImport(
    input: CommitBulkImportInput
  ): Promise<CommitBulkImportResult> {
    await this.ensureInitialized();
    const db = getDb();
    const ts = nowIso();
    const batchId = randomUUID();

    const existingMap = await this.findExistingEmails(
      input.rows.map((r) => r.email)
    );
    const seenInCommit = new Set<string>();

    const toInsert: Array<{
      row: BulkImportStudentRow;
      email: string;
      studentId: string;
      token: string;
    }> = [];
    const skippedDuplicates: CommitBulkImportResult["skippedDuplicates"] = [];

    for (const row of input.rows) {
      const email = row.email.trim().toLowerCase();
      if (!email) {
        skippedDuplicates.push({
          email: "",
          fullName: row.fullName,
          reason: "Missing email address",
        });
        continue;
      }
      if (existingMap.has(email)) {
        skippedDuplicates.push({
          email,
          fullName: row.fullName,
          reason: "Already exists in Cohort 3 database",
        });
        continue;
      }
      if (seenInCommit.has(email)) {
        skippedDuplicates.push({
          email,
          fullName: row.fullName,
          reason: "Duplicate email within import batch",
        });
        continue;
      }
      seenInCommit.add(email);
      toInsert.push({
        row,
        email,
        studentId: randomUUID(),
        token: randomBytes(24).toString("hex"),
      });
    }

    const sourceType =
      input.importMode === "text"
        ? "text_import"
        : input.pdfType === "narrative_intro"
        ? "pdf_import_narrative"
        : "pdf_import_structured";
    const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();

    db.exec("BEGIN");
    try {
      db.prepare(`
        INSERT INTO import_batches (
          id, file_name, storage_path, pdf_type, total_extracted, duplicates_skipped, imported_count, uploaded_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        batchId,
        input.fileName,
        input.storagePath,
        input.pdfType,
        input.totalExtracted,
        skippedDuplicates.length,
        toInsert.length,
        input.uploadedBy,
        ts
      );

      const insertStudentStmt = db.prepare(`
        INSERT INTO students (
          id, full_name, email, password_hash, phone, cohort,
          track_or_domain, college_or_org, city, state,
          skills_json, non_technical_skills_json, fintech_interests_json,
          preferred_role, experience_level, project_interests, bio,
          linkedin_url, github_url, preferred_team_id, assigned_team_id,
          role, email_verified, approval_status, source, import_batch_id,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'Cohort 3', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'student', 0, 'pending_verification', ?, ?, ?, ?)
      `);

      const insertTokenStmt = db.prepare(`
        INSERT INTO verification_tokens (id, student_id, email, token, expires_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      const insertTlStmt = db.prepare(`
        INSERT INTO team_leader_applications (
          id, student_id, preferred_team_id, motivation, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'pending', ?, ?)
      `);

      for (const item of toInsert) {
        const tempPass = randomBytes(12).toString("hex");
        insertStudentStmt.run(
          item.studentId,
          item.row.fullName.trim(),
          item.email,
          hashPassword(tempPass),
          item.row.phone?.trim() || null,
          item.row.trackOrDomain?.trim() || null,
          item.row.collegeOrOrg?.trim() || null,
          item.row.city?.trim() || null,
          item.row.state?.trim() || null,
          JSON.stringify(item.row.skills || []),
          JSON.stringify(item.row.nonTechnicalSkills || []),
          JSON.stringify(item.row.fintechInterests || []),
          item.row.preferredRole?.trim() || null,
          item.row.experienceLevel?.trim() || null,
          item.row.projectInterests?.trim() || null,
          item.row.bio?.trim() || null,
          item.row.linkedinUrl?.trim() || null,
          item.row.githubUrl?.trim() || null,
          item.row.preferredTeamId || null,
          sourceType,
          batchId,
          ts,
          ts
        );

        insertTokenStmt.run(
          randomUUID(),
          item.studentId,
          item.email,
          item.token,
          expiresAt,
          ts
        );

        if (item.row.applyTeamLeader) {
          insertTlStmt.run(
            randomUUID(),
            item.studentId,
            item.row.preferredTeamId || null,
            item.row.leaderMotivation?.trim() ||
              "Expressed Team Leader interest in imported student profile.",
            ts,
            ts
          );
        }
      }

      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    const imported: CommitBulkImportResult["imported"] = [];
    for (const item of toInsert) {
      const student = await this.getStudentById(item.studentId);
      if (student) {
        imported.push({ student, verificationToken: item.token });
      }
    }

    return {
      batch: {
        id: batchId,
        fileName: input.fileName,
        storagePath: input.storagePath,
        pdfType: input.pdfType,
        totalExtracted: input.totalExtracted,
        duplicatesSkipped: skippedDuplicates.length,
        importedCount: imported.length,
        uploadedBy: input.uploadedBy,
        createdAt: ts,
      },
      imported,
      skippedDuplicates,
    };
  }
}
