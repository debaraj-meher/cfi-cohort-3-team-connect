import { randomBytes } from "node:crypto";
import { getAdminCredentials } from "@/lib/config";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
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

let supabaseInitialized = false;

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

function parseSkills(raw: unknown): string[] {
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

export class SupabaseCohortRepository implements CohortRepository {
  private admin = getSupabaseAdminClient();

  async ensureInitialized(): Promise<void> {
    if (supabaseInitialized) return;

    // Ensure 40 teams exist if schema.sql seed hasn't run yet
    const { count, error } = await this.admin
      .from("teams")
      .select("id", { count: "exact", head: true });

    if (error) {
      throw new Error(
        `Supabase schema error: ${error.message}. Please run supabase/schema.sql in your Supabase SQL Editor.`
      );
    }

    if ((count ?? 0) === 0) {
      const rows = Array.from({ length: 40 }, (_, i) => {
        const n = i + 1;
        const pad = String(n).padStart(2, "0");
        return {
          team_number: n,
          code: `TEAM-${pad}`,
          name: `Team ${pad}`,
          track: "General",
          description: `CFI Cohort 3 working group ${pad} (target 8–10 students).`,
          min_capacity: 8,
          max_capacity: 10,
        };
      });
      const { error: seedErr } = await this.admin.from("teams").insert(rows);
      if (seedErr) throw new Error(seedErr.message);
    }

    // Ensure configured admin profile exists
    const adminCfg = getAdminCredentials();
    const { data: existingAdmin } = await this.admin
      .from("students")
      .select("id, auth_user_id")
      .ilike("email", adminCfg.email)
      .maybeSingle();

    if (!existingAdmin) {
      let authUserId: string | null = null;
      const { data: createdAuth, error: authErr } =
        await this.admin.auth.admin.createUser({
          email: adminCfg.email,
          password: adminCfg.password,
          email_confirm: true,
          user_metadata: { full_name: adminCfg.name, role: "admin" },
        });
      if (!authErr && createdAuth.user) {
        authUserId = createdAuth.user.id;
      }

      const ts = new Date().toISOString();
      await this.admin.from("students").insert({
        auth_user_id: authUserId,
        full_name: adminCfg.name,
        email: adminCfg.email,
        cohort: "Cohort 3",
        role: "admin",
        email_verified: true,
        email_verified_at: ts,
        approval_status: "approved",
        approved_by: "system",
        approved_at: ts,
        source: "admin_created",
      });
    }

    supabaseInitialized = true;
  }

  private async hydrateStudents(
    rawRows: Array<Record<string, unknown>>
  ): Promise<StudentView[]> {
    if (rawRows.length === 0) return [];
    const { data: teams } = await this.admin
      .from("teams")
      .select("id, code, name, leader_student_id");
    const teamMap = new Map<
      string,
      { code: string; name: string; leader_student_id: string | null }
    >();
    const leaderSet = new Set<string>();
    for (const t of teams || []) {
      teamMap.set(String(t.id), {
        code: String(t.code),
        name: String(t.name),
        leader_student_id: t.leader_student_id
          ? String(t.leader_student_id)
          : null,
      });
      if (t.leader_student_id) leaderSet.add(String(t.leader_student_id));
    }

    const ids = rawRows.map((r) => String(r.id));
    const { data: apps } = await this.admin
      .from("team_leader_applications")
      .select("student_id, status, created_at")
      .in("student_id", ids)
      .order("created_at", { ascending: false });

    const latestAppMap = new Map<string, TeamLeaderStatus>();
    for (const a of apps || []) {
      const sid = String(a.student_id);
      if (!latestAppMap.has(sid)) {
        latestAppMap.set(sid, a.status as TeamLeaderStatus);
      }
    }

    return rawRows.map((row) => {
      const id = String(row.id);
      const prefId = row.preferred_team_id
        ? String(row.preferred_team_id)
        : null;
      const assgId = row.assigned_team_id ? String(row.assigned_team_id) : null;
      const prefTeam = prefId ? teamMap.get(prefId) : undefined;
      const assgTeam = assgId ? teamMap.get(assgId) : undefined;

      return {
        id,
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
        skills: parseSkills(row.skills),
        nonTechnicalSkills: parseSkills(row.non_technical_skills),
        fintechInterests: parseSkills(row.fintech_interests),
        preferredRole: row.preferred_role ? String(row.preferred_role) : null,
        experienceLevel: row.experience_level
          ? String(row.experience_level)
          : null,
        projectInterests: row.project_interests
          ? String(row.project_interests)
          : null,
        bio: row.bio ? String(row.bio) : null,
        linkedinUrl: row.linkedin_url ? String(row.linkedin_url) : null,
        githubUrl: row.github_url ? String(row.github_url) : null,
        preferredTeamId: prefId,
        assignedTeamId: assgId,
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
        importBatchId: row.import_batch_id
          ? String(row.import_batch_id)
          : null,
        createdAt: String(row.created_at),
        updatedAt: String(row.updated_at),
        preferredTeamCode: prefTeam?.code ?? null,
        preferredTeamName: prefTeam?.name ?? null,
        assignedTeamCode: assgTeam?.code ?? null,
        assignedTeamName: assgTeam?.name ?? null,
        isTeamLeader: leaderSet.has(id),
        leaderApplicationStatus: latestAppMap.get(id) ?? null,
      };
    });
  }

  private async assertTeamHasCapacity(
    teamId: string,
    excludeStudentId?: string
  ): Promise<void> {
    const { data: team, error } = await this.admin
      .from("teams")
      .select("id, name, max_capacity")
      .eq("id", teamId)
      .maybeSingle();

    if (error || !team) {
      throw new Error("Selected team does not exist.");
    }

    let query = this.admin
      .from("students")
      .select("id", { count: "exact", head: true })
      .eq("assigned_team_id", teamId)
      .eq("role", "student")
      .neq("approval_status", "rejected");

    if (excludeStudentId) {
      query = query.neq("id", excludeStudentId);
    }

    const { count } = await query;
    if ((count ?? 0) >= Number(team.max_capacity)) {
      throw new Error(
        `${team.name} has already reached its maximum capacity of ${team.max_capacity} students.`
      );
    }
  }

  async getCohortSettings(): Promise<CohortSettings> {
    await this.ensureInitialized();
    const { data } = await this.admin
      .from("cohort_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();
    if (!data) {
      return {
        targetTeamsCount: 40,
        minTeamSize: 8,
        maxTeamSize: 10,
        updatedAt: new Date().toISOString(),
      };
    }
    return {
      targetTeamsCount: Number(data.target_teams_count || 40),
      minTeamSize: Number(data.min_team_size || 8),
      maxTeamSize: Number(data.max_team_size || 10),
      updatedAt: String(data.updated_at),
    };
  }

  async updateCohortSettings(input: {
    targetTeamsCount?: number;
    minTeamSize?: number;
    maxTeamSize?: number;
  }): Promise<CohortSettings> {
    await this.ensureInitialized();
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
    const ts = new Date().toISOString();

    await this.admin.from("cohort_settings").upsert({
      id: 1,
      target_teams_count: targetTeamsCount,
      min_team_size: minTeamSize,
      max_team_size: maxTeamSize,
      updated_at: ts,
    });

    const { data: existingTeams } = await this.admin
      .from("teams")
      .select("team_number");
    const existingNums = new Set(
      (existingTeams || []).map((t) => Number(t.team_number))
    );
    const toInsert = [];
    for (let n = 1; n <= targetTeamsCount; n++) {
      if (!existingNums.has(n)) {
        const pad = String(n).padStart(2, "0");
        toInsert.push({
          team_number: n,
          code: `TEAM-${pad}`,
          name: `Team ${pad}`,
          track: "FinTech & InsurTech",
          min_capacity: minTeamSize,
          max_capacity: maxTeamSize,
        });
      }
    }
    if (toInsert.length > 0) {
      await this.admin.from("teams").insert(toInsert);
    }
    await this.admin
      .from("teams")
      .update({ min_capacity: minTeamSize, max_capacity: maxTeamSize })
      .gte("team_number", 1);

    return this.getCohortSettings();
  }

  async getDashboardStats(): Promise<DashboardStats> {
    await this.ensureInitialized();
    const students = await this.listStudents({ includeAdmins: false });
    const teams = await this.listTeams();
    const tlApps = await this.listTeamLeaderApplications("all");
    const { count: inboxCount } = await this.admin
      .from("dev_email_inbox")
      .select("id", { count: "exact", head: true });
    const { count: batchesCount } = await this.admin
      .from("import_batches")
      .select("id", { count: "exact", head: true });

    const trendMap = new Map<string, number>();
    for (const s of students) {
      const day = s.createdAt.slice(0, 10);
      trendMap.set(day, (trendMap.get(day) || 0) + 1);
    }
    const registrationTrend: RegistrationTrendPoint[] = Array.from(
      trendMap.entries()
    )
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([date, count]) => ({ date, count }));

    return {
      totalRegisteredStudents: students.length,
      approvedStudents: students.filter((s) => s.approvalStatus === "approved")
        .length,
      pendingApprovalStudents: students.filter(
        (s) => s.approvalStatus === "pending_approval"
      ).length,
      pendingVerificationStudents: students.filter(
        (s) => s.approvalStatus === "pending_verification"
      ).length,
      rejectedStudents: students.filter((s) => s.approvalStatus === "rejected")
        .length,
      importedPendingStudents: students.filter(
        (s) =>
          (s.source.startsWith("pdf_import_") || s.source === "text_import") &&
          s.approvalStatus !== "approved"
      ).length,
      pendingLeaderApplications: tlApps.filter((a) => a.status === "pending")
        .length,
      approvedLeadersCount: tlApps.filter((a) => a.status === "approved")
        .length,
      targetTeamsCount: teams.length,
      teamsAtTargetCount: teams.filter((t) => t.capacityStatus === "target_met")
        .length,
      teamsUnderfilledCount: teams.filter(
        (t) => t.capacityStatus === "underfilled"
      ).length,
      teamsEmptyCount: teams.filter((t) => t.capacityStatus === "empty").length,
      teamsFullCount: teams.filter((t) => t.capacityStatus === "full").length,
      assignedStudentsCount: students.filter(
        (s) => s.assignedTeamId && s.approvalStatus === "approved"
      ).length,
      totalCohortCapacityMin: teams.reduce((acc, t) => acc + t.minCapacity, 0),
      totalCohortCapacityMax: teams.reduce((acc, t) => acc + t.maxCapacity, 0),
      devInboxCount: inboxCount ?? 0,
      importBatchesCount: batchesCount ?? 0,
      registrationTrend,
    };
  }

  async listTeams(): Promise<TeamWithStats[]> {
    await this.ensureInitialized();
    const settings = await this.getCohortSettings();
    const { data: teams, error } = await this.admin
      .from("teams")
      .select("*")
      .lte("team_number", settings.targetTeamsCount)
      .order("team_number", { ascending: true });
    if (error) throw new Error(error.message);

    const { data: students } = await this.admin
      .from("students")
      .select("id, full_name, email, photo_url, assigned_team_id, preferred_team_id, approval_status")
      .eq("role", "student");

    const studentById = new Map<
      string,
      { full_name: string; email: string; photo_url: string | null }
    >();
    for (const s of students || []) {
      studentById.set(String(s.id), {
        full_name: String(s.full_name),
        email: String(s.email),
        photo_url: s.photo_url ? String(s.photo_url) : null,
      });
    }

    return (teams || []).map((t) => {
      const assigned = (students || []).filter(
        (s) =>
          s.assigned_team_id === t.id && s.approval_status !== "rejected"
      );
      const approvedMembers = assigned.filter(
        (s) => s.approval_status === "approved"
      );
      const pendingMembers = assigned.filter(
        (s) =>
          s.approval_status === "pending_verification" ||
          s.approval_status === "pending_approval"
      );
      const prefRequests = (students || []).filter(
        (s) =>
          s.preferred_team_id === t.id && s.approval_status !== "rejected"
      );

      const leader = t.leader_student_id
        ? studentById.get(String(t.leader_student_id))
        : undefined;

      const memberCount = assigned.length;
      const minCapacity = Number(t.min_capacity || 8);
      const maxCapacity = Number(t.max_capacity || 10);

      return {
        id: String(t.id),
        teamNumber: Number(t.team_number),
        code: String(t.code),
        name: String(t.name),
        track: String(t.track || "FinTech & InsurTech"),
        projectInterest: t.project_interest
          ? String(t.project_interest)
          : null,
        requiredSkills: parseSkills(t.required_skills),
        description: t.description ? String(t.description) : null,
        minCapacity,
        maxCapacity,
        leaderStudentId: t.leader_student_id
          ? String(t.leader_student_id)
          : null,
        createdAt: String(t.created_at),
        updatedAt: String(t.updated_at),
        memberCount,
        approvedMemberCount: approvedMembers.length,
        pendingMemberCount: pendingMembers.length,
        preferredRequestCount: prefRequests.length,
        availableSeats: Math.max(0, maxCapacity - memberCount),
        leaderName: leader?.full_name ?? null,
        leaderEmail: leader?.email ?? null,
        leaderPhotoUrl: leader?.photo_url ?? null,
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

    const members = await this.listStudents({ teamId, includeAdmins: false });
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
        await this.assertTeamHasCapacity(teamId, leader.id);
        await this.admin
          .from("students")
          .update({ assigned_team_id: teamId })
          .eq("id", leader.id);
      }
    }

    const patch: Record<string, unknown> = {};
    if (input.name?.trim()) patch.name = input.name.trim();
    if (input.track?.trim()) patch.track = input.track.trim();
    if (input.projectInterest !== undefined)
      patch.project_interest = input.projectInterest;
    if (input.requiredSkills !== undefined)
      patch.required_skills = input.requiredSkills;
    if (input.description !== undefined) patch.description = input.description;
    if (input.leaderStudentId !== undefined)
      patch.leader_student_id = input.leaderStudentId;

    const { error } = await this.admin
      .from("teams")
      .update(patch)
      .eq("id", teamId);
    if (error) throw new Error(error.message);

    const updated = (await this.listTeams()).find((t) => t.id === teamId);
    if (!updated) throw new Error("Team not found after update.");
    return updated;
  }

  async assignStudentToTeam(
    studentId: string,
    teamId: string | null
  ): Promise<StudentView> {
    await this.ensureInitialized();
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
      await this.assertTeamHasCapacity(teamId, studentId);
    }

    const previousTeamId = student.assignedTeamId;
    const { error } = await this.admin
      .from("students")
      .update({ assigned_team_id: teamId })
      .eq("id", studentId);
    if (error) throw new Error(error.message);

    if (previousTeamId && previousTeamId !== teamId) {
      await this.admin
        .from("teams")
        .update({ leader_student_id: null })
        .eq("id", previousTeamId)
        .eq("leader_student_id", studentId);
    }

    const updated = await this.getStudentById(studentId);
    if (!updated) throw new Error("Student not found after assignment.");
    return updated;
  }

  async listStudents(filter: StudentFilter = {}): Promise<StudentView[]> {
    await this.ensureInitialized();
    let query = this.admin
      .from("students")
      .select("*")
      .order("created_at", { ascending: false });

    if (!filter.includeAdmins) {
      query = query.eq("role", "student");
    }
    if (filter.onlyDirectoryApproved) {
      query = query.eq("approval_status", "approved").eq("email_verified", true);
    } else if (filter.approvalStatus && filter.approvalStatus !== "all") {
      query = query.eq("approval_status", filter.approvalStatus);
    }

    if (filter.emailVerified !== undefined && filter.emailVerified !== "all") {
      query = query.eq("email_verified", filter.emailVerified);
    }
    if (filter.teamId) {
      query = query.eq("assigned_team_id", filter.teamId);
    }
    if (filter.preferredTeamId) {
      query = query.eq("preferred_team_id", filter.preferredTeamId);
    }
    if (filter.track && filter.track !== "all") {
      query = query.ilike("track_or_domain", filter.track);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    let students = await this.hydrateStudents(
      (data || []) as Array<Record<string, unknown>>
    );

    if (filter.search?.trim()) {
      const q = filter.search.trim().toLowerCase();
      students = students.filter(
        (s) =>
          s.fullName.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q) ||
          (s.collegeOrOrg || "").toLowerCase().includes(q) ||
          (s.city || "").toLowerCase().includes(q) ||
          (s.trackOrDomain || "").toLowerCase().includes(q) ||
          s.skills.some((sk) => sk.toLowerCase().includes(q))
      );
    }

    return students;
  }

  async getStudentById(id: string): Promise<StudentView | null> {
    await this.ensureInitialized();
    const { data, error } = await this.admin
      .from("students")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error || !data) return null;
    const list = await this.hydrateStudents([data as Record<string, unknown>]);
    return list[0] ?? null;
  }

  async getStudentByEmail(email: string): Promise<StudentView | null> {
    await this.ensureInitialized();
    const { data, error } = await this.admin
      .from("students")
      .select("*")
      .ilike("email", email.trim())
      .maybeSingle();
    if (error || !data) return null;
    const list = await this.hydrateStudents([data as Record<string, unknown>]);
    return list[0] ?? null;
  }

  async findExistingEmails(emails: string[]) {
    await this.ensureInitialized();
    const result = new Map<
      string,
      { id: string; fullName: string; approvalStatus: ApprovalStatus }
    >();
    const normalized = Array.from(
      new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))
    );
    if (normalized.length === 0) return result;

    const { data } = await this.admin
      .from("students")
      .select("id, full_name, email, approval_status")
      .in("email", normalized);

    for (const r of data || []) {
      result.set(String(r.email).toLowerCase(), {
        id: String(r.id),
        fullName: String(r.full_name),
        approvalStatus: r.approval_status as ApprovalStatus,
      });
    }
    return result;
  }

  async registerStudent(input: RegisterStudentInput) {
    await this.ensureInitialized();
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await this.getStudentByEmail(normalizedEmail);
    if (existing) {
      throw new Error(
        `An account with email "${normalizedEmail}" already exists.`
      );
    }

    if (input.preferredTeamId) {
      const { data: team } = await this.admin
        .from("teams")
        .select("id")
        .eq("id", input.preferredTeamId)
        .maybeSingle();
      if (!team) throw new Error("Selected preferred team does not exist.");
    }

    const { data: authCreated, error: authErr } =
      await this.admin.auth.admin.createUser({
        email: normalizedEmail,
        password: input.password,
        email_confirm: false,
        user_metadata: { full_name: input.fullName.trim(), role: "student" },
      });

    if (authErr || !authCreated.user) {
      throw new Error(authErr?.message || "Failed to create Supabase Auth user.");
    }

    const { data: inserted, error: insertErr } = await this.admin
      .from("students")
      .insert({
        auth_user_id: authCreated.user.id,
        full_name: input.fullName.trim(),
        email: normalizedEmail,
        phone: input.phone?.trim() || null,
        photo_url: input.photoUrl || null,
        cohort: "Cohort 3",
        track_or_domain:
          input.trackOrDomain?.trim() ||
          input.fintechInterests?.[0] ||
          "FinTech",
        college_or_org: input.collegeOrOrg?.trim() || null,
        city: input.city?.trim() || null,
        state: input.state?.trim() || null,
        skills: input.skills || [],
        non_technical_skills: input.nonTechnicalSkills || [],
        fintech_interests: input.fintechInterests || [],
        preferred_role: input.preferredRole?.trim() || null,
        experience_level: input.experienceLevel?.trim() || null,
        project_interests: input.projectInterests?.trim() || null,
        bio: input.bio?.trim() || null,
        linkedin_url: input.linkedinUrl?.trim() || null,
        github_url: input.githubUrl?.trim() || null,
        preferred_team_id: input.preferredTeamId || null,
        role: "student",
        email_verified: false,
        approval_status: "pending_verification",
        source: "registration",
      })
      .select("*")
      .single();

    if (insertErr || !inserted) {
      await this.admin.auth.admin.deleteUser(authCreated.user.id);
      throw new Error(insertErr?.message || "Failed to create student record.");
    }

    if (input.applyTeamLeader && input.leaderMotivation?.trim()) {
      await this.admin.from("team_leader_applications").insert({
        student_id: inserted.id,
        preferred_team_id: input.preferredTeamId || null,
        motivation: input.leaderMotivation.trim(),
        experience: input.leaderExperience?.trim() || null,
        availability_hours: input.leaderAvailability?.trim() || null,
        status: "pending",
      });
    }

    const token = randomBytes(24).toString("hex");
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
    await this.admin.from("verification_tokens").insert({
      student_id: inserted.id,
      email: normalizedEmail,
      token,
      expires_at: expiresAt,
    });

    const student = await this.getStudentById(String(inserted.id));
    if (!student) throw new Error("Failed to load registered student.");
    return { student, verificationToken: token };
  }

  async authenticateUser(
    email: string,
    password: string
  ): Promise<StudentView | null> {
    await this.ensureInitialized();
    const { createClient } = await import("@supabase/supabase-js");
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const authClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error } = await authClient.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

    if (error || !data.user) {
      // Allow login before email confirmation via admin check only if password matches?
      // Supabase blocks signInWithPassword until email_confirm is true unless configured otherwise.
      return null;
    }

    return this.getStudentByEmail(email);
  }

  async verifyEmailToken(token: string) {
    await this.ensureInitialized();
    const { data: tokenRow, error } = await this.admin
      .from("verification_tokens")
      .select("*")
      .eq("token", token.trim())
      .maybeSingle();

    if (error || !tokenRow) {
      throw new Error("Invalid or unrecognized verification token.");
    }

    const student = await this.getStudentById(String(tokenRow.student_id));
    if (!student) throw new Error("Associated student account not found.");

    if (tokenRow.used_at || student.emailVerified) {
      return { student, alreadyVerified: true };
    }

    if (new Date(String(tokenRow.expires_at)).getTime() < Date.now()) {
      throw new Error(
        "This verification link has expired. Request a new verification email."
      );
    }

    const ts = new Date().toISOString();
    const nextStatus: ApprovalStatus =
      student.approvalStatus === "pending_verification"
        ? "pending_approval"
        : student.approvalStatus;

    await this.admin
      .from("verification_tokens")
      .update({ used_at: ts })
      .eq("id", tokenRow.id);

    await this.admin
      .from("students")
      .update({
        email_verified: true,
        email_verified_at: ts,
        approval_status: nextStatus,
      })
      .eq("id", student.id);

    if (student.authUserId) {
      await this.admin.auth.admin.updateUserById(student.authUserId, {
        email_confirm: true,
      });
    }

    await this.admin
      .from("dev_email_inbox")
      .update({ status: "verified" })
      .eq("token", token.trim());

    const updated = await this.getStudentById(student.id);
    if (!updated) throw new Error("Failed to reload student.");
    return { student: updated, alreadyVerified: false };
  }

  async createVerificationTokenForStudent(studentId: string) {
    await this.ensureInitialized();
    const student = await this.getStudentById(studentId);
    if (!student) throw new Error("Student not found.");

    const token = randomBytes(24).toString("hex");
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
    await this.admin.from("verification_tokens").insert({
      student_id: student.id,
      email: student.email,
      token,
      expires_at: expiresAt,
    });
    return { student, verificationToken: token };
  }

  async approveStudent(
    studentId: string,
    adminEmail: string,
    assignedTeamId?: string | null
  ): Promise<StudentView> {
    await this.ensureInitialized();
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
        await this.assertTeamHasCapacity(student.preferredTeamId, studentId);
        targetTeamId = student.preferredTeamId;
      } catch {
        targetTeamId = null;
      }
    } else if (targetTeamId) {
      await this.assertTeamHasCapacity(targetTeamId, studentId);
    }

    const ts = new Date().toISOString();
    const { error } = await this.admin
      .from("students")
      .update({
        approval_status: "approved",
        assigned_team_id: targetTeamId,
        rejection_reason: null,
        approved_by: adminEmail,
        approved_at: ts,
      })
      .eq("id", studentId);

    if (error) throw new Error(error.message);
    const updated = await this.getStudentById(studentId);
    if (!updated) throw new Error("Student not found after approval.");
    return updated;
  }

  async rejectStudent(
    studentId: string,
    adminEmail: string,
    reason?: string | null
  ): Promise<StudentView> {
    await this.ensureInitialized();
    const ts = new Date().toISOString();
    const { error } = await this.admin
      .from("students")
      .update({
        approval_status: "rejected",
        assigned_team_id: null,
        rejection_reason: reason?.trim() || "Rejected by Admin",
        approved_by: adminEmail,
        approved_at: ts,
      })
      .eq("id", studentId);

    if (error) throw new Error(error.message);
    await this.admin
      .from("teams")
      .update({ leader_student_id: null })
      .eq("leader_student_id", studentId);

    const updated = await this.getStudentById(studentId);
    if (!updated) throw new Error("Student not found.");
    return updated;
  }

  async updateStudentPreferredTeam(
    studentId: string,
    preferredTeamId: string | null
  ): Promise<StudentView> {
    await this.ensureInitialized();
    const { error } = await this.admin
      .from("students")
      .update({ preferred_team_id: preferredTeamId })
      .eq("id", studentId);
    if (error) throw new Error(error.message);
    const updated = await this.getStudentById(studentId);
    if (!updated) throw new Error("Student not found.");
    return updated;
  }

  async updateStudentPhoto(
    studentId: string,
    photoUrl: string | null
  ): Promise<StudentView> {
    await this.ensureInitialized();
    const { error } = await this.admin
      .from("students")
      .update({ photo_url: photoUrl })
      .eq("id", studentId);
    if (error) throw new Error(error.message);
    const updated = await this.getStudentById(studentId);
    if (!updated) throw new Error("Student not found.");
    return updated;
  }

  async listTeamLeaderApplications(
    status: TeamLeaderStatus | "all" = "all"
  ): Promise<TeamLeaderApplicationView[]> {
    await this.ensureInitialized();
    let query = this.admin
      .from("team_leader_applications")
      .select("*")
      .order("created_at", { ascending: false });
    if (status !== "all") {
      query = query.eq("status", status);
    }
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    const apps = data || [];
    if (apps.length === 0) return [];

    const studentIds = Array.from(new Set(apps.map((a) => String(a.student_id))));
    const { data: students } = await this.admin
      .from("students")
      .select("id, full_name, email, track_or_domain, skills, email_verified, approval_status")
      .in("id", studentIds);
    const { data: teams } = await this.admin
      .from("teams")
      .select("id, code, name");

    const studentMap = new Map<string, Record<string, unknown>>();
    for (const s of students || []) studentMap.set(String(s.id), s);

    const teamMap = new Map<string, { code: string; name: string }>();
    for (const t of teams || [])
      teamMap.set(String(t.id), { code: String(t.code), name: String(t.name) });

    return apps.map((r) => {
      const s = studentMap.get(String(r.student_id));
      const prefT = r.preferred_team_id
        ? teamMap.get(String(r.preferred_team_id))
        : undefined;
      const assgT = r.assigned_team_id
        ? teamMap.get(String(r.assigned_team_id))
        : undefined;
      return {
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
        studentName: s ? String(s.full_name) : "Unknown Student",
        studentEmail: s ? String(s.email) : "",
        studentPhotoUrl: s?.photo_url ? String(s.photo_url) : null,
        studentTrack: s?.track_or_domain ? String(s.track_or_domain) : null,
        studentSkills: parseSkills(s?.skills),
        studentEmailVerified: Boolean(s?.email_verified),
        studentApprovalStatus:
          (s?.approval_status as ApprovalStatus) || "pending_verification",
        preferredTeamCode: prefT?.code ?? null,
        preferredTeamName: prefT?.name ?? null,
        assignedTeamCode: assgT?.code ?? null,
        assignedTeamName: assgT?.name ?? null,
      };
    });
  }

  async submitTeamLeaderApplication(input: {
    studentId: string;
    preferredTeamId?: string | null;
    motivation: string;
    experience?: string | null;
    availabilityHours?: string | null;
  }): Promise<TeamLeaderApplicationView> {
    await this.ensureInitialized();
    const student = await this.getStudentById(input.studentId);
    if (!student || student.role !== "student") {
      throw new Error("Student record not found.");
    }

    const preferredTeamId =
      input.preferredTeamId ?? student.preferredTeamId ?? null;

    const { data: existing } = await this.admin
      .from("team_leader_applications")
      .select("id")
      .eq("student_id", input.studentId)
      .eq("status", "pending")
      .maybeSingle();

    let appId: string;
    if (existing) {
      appId = String(existing.id);
      await this.admin
        .from("team_leader_applications")
        .update({
          preferred_team_id: preferredTeamId,
          motivation: input.motivation.trim(),
          experience: input.experience?.trim() || null,
          availability_hours: input.availabilityHours?.trim() || null,
        })
        .eq("id", appId);
    } else {
      const { data: created, error } = await this.admin
        .from("team_leader_applications")
        .insert({
          student_id: input.studentId,
          preferred_team_id: preferredTeamId,
          motivation: input.motivation.trim(),
          experience: input.experience?.trim() || null,
          availability_hours: input.availabilityHours?.trim() || null,
          status: "pending",
        })
        .select("id")
        .single();
      if (error || !created) {
        throw new Error(error?.message || "Failed to submit application.");
      }
      appId = String(created.id);
    }

    const apps = await this.listTeamLeaderApplications("all");
    const found = apps.find((a) => a.id === appId);
    if (!found) throw new Error("Application not found after save.");
    return found;
  }

  async reviewTeamLeaderApplication(input: {
    applicationId: string;
    decision: "approved" | "rejected";
    adminEmail: string;
    assignedTeamId?: string | null;
    adminNotes?: string | null;
  }): Promise<TeamLeaderApplicationView> {
    await this.ensureInitialized();
    const apps = await this.listTeamLeaderApplications("all");
    const app = apps.find((a) => a.id === input.applicationId);
    if (!app) throw new Error("Team Leader application not found.");

    const student = await this.getStudentById(app.studentId);
    if (!student) throw new Error("Applicant student not found.");
    const ts = new Date().toISOString();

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
          "Please select a target team (Team 01–Team 40) to assign this Team Leader."
        );
      }
      if (student.assignedTeamId !== targetTeamId) {
        await this.assertTeamHasCapacity(targetTeamId, student.id);
      }

      await this.admin
        .from("students")
        .update({ assigned_team_id: targetTeamId })
        .eq("id", student.id);

      await this.admin
        .from("teams")
        .update({ leader_student_id: null })
        .eq("leader_student_id", student.id)
        .neq("id", targetTeamId);

      await this.admin
        .from("teams")
        .update({ leader_student_id: student.id })
        .eq("id", targetTeamId);

      await this.admin
        .from("team_leader_applications")
        .update({
          status: "approved",
          assigned_team_id: targetTeamId,
          admin_notes: input.adminNotes?.trim() || null,
          reviewed_by: input.adminEmail,
          reviewed_at: ts,
        })
        .eq("id", input.applicationId);
    } else {
      await this.admin
        .from("team_leader_applications")
        .update({
          status: "rejected",
          admin_notes: input.adminNotes?.trim() || null,
          reviewed_by: input.adminEmail,
          reviewed_at: ts,
        })
        .eq("id", input.applicationId);
    }

    const updated = (await this.listTeamLeaderApplications("all")).find(
      (a) => a.id === input.applicationId
    );
    if (!updated) throw new Error("Application not found after review.");
    return updated;
  }

  async logDevEmail(
    input: Omit<DevEmailMessage, "id" | "createdAt">
  ): Promise<DevEmailMessage> {
    await this.ensureInitialized();
    const { data, error } = await this.admin
      .from("dev_email_inbox")
      .insert({
        recipient_email: input.recipientEmail.toLowerCase(),
        recipient_name: input.recipientName,
        subject: input.subject,
        body_text: input.bodyText,
        body_html: input.bodyHtml,
        verification_url: input.verificationUrl,
        token: input.token,
        delivery_mode: input.deliveryMode,
        status: input.status,
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(error?.message || "Failed to log verification email.");
    }
    return {
      id: String(data.id),
      recipientEmail: String(data.recipient_email),
      recipientName: String(data.recipient_name),
      subject: String(data.subject),
      bodyText: String(data.body_text),
      bodyHtml: String(data.body_html),
      verificationUrl: String(data.verification_url),
      token: String(data.token),
      deliveryMode: data.delivery_mode as "dev_inbox" | "smtp",
      status: data.status as DevEmailMessage["status"],
      createdAt: String(data.created_at),
    };
  }

  async listDevEmails(recipientEmail?: string): Promise<DevEmailMessage[]> {
    await this.ensureInitialized();
    let query = this.admin
      .from("dev_email_inbox")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (recipientEmail?.trim()) {
      query = query.ilike("recipient_email", recipientEmail.trim());
    }
    const { data, error } = await query;
    if (error) throw new Error(error.message);

    return (data || []).map((r) => ({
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
    await this.admin.from("dev_email_inbox").update({ status }).eq("id", id);
  }

  async listImportBatches(): Promise<ImportBatch[]> {
    await this.ensureInitialized();
    const { data, error } = await this.admin
      .from("import_batches")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);

    return (data || []).map((r) => ({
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
    const existingMap = await this.findExistingEmails(
      input.rows.map((r) => r.email)
    );
    const seen = new Set<string>();
    const toInsert: Array<{ row: BulkImportStudentRow; email: string }> = [];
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
      if (seen.has(email)) {
        skippedDuplicates.push({
          email,
          fullName: row.fullName,
          reason: "Duplicate email within import batch",
        });
        continue;
      }
      seen.add(email);
      toInsert.push({ row, email });
    }

    const { data: batchRow, error: batchErr } = await this.admin
      .from("import_batches")
      .insert({
        file_name: input.fileName,
        storage_path: input.storagePath,
        pdf_type: input.pdfType,
        total_extracted: input.totalExtracted,
        duplicates_skipped: skippedDuplicates.length,
        imported_count: toInsert.length,
        uploaded_by: input.uploadedBy,
      })
      .select("*")
      .single();

    if (batchErr || !batchRow) {
      throw new Error(batchErr?.message || "Failed to create import batch.");
    }

    const sourceType =
      input.pdfType === "narrative_intro"
        ? "pdf_import_narrative"
        : "pdf_import_structured";
    const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();
    const imported: CommitBulkImportResult["imported"] = [];

    for (const item of toInsert) {
      const tempPass = randomBytes(12).toString("hex");
      const { data: authCreated } = await this.admin.auth.admin.createUser({
        email: item.email,
        password: tempPass,
        email_confirm: false,
        user_metadata: {
          full_name: item.row.fullName.trim(),
          role: "student",
        },
      });

      const { data: insertedStudent, error: insErr } = await this.admin
        .from("students")
        .insert({
          auth_user_id: authCreated.user?.id ?? null,
          full_name: item.row.fullName.trim(),
          email: item.email,
          phone: item.row.phone?.trim() || null,
          cohort: "Cohort 3",
          track_or_domain: item.row.trackOrDomain?.trim() || null,
          college_or_org: item.row.collegeOrOrg?.trim() || null,
          city: item.row.city?.trim() || null,
          skills: item.row.skills || [],
          bio: item.row.bio?.trim() || null,
          linkedin_url: item.row.linkedinUrl?.trim() || null,
          github_url: item.row.githubUrl?.trim() || null,
          preferred_team_id: item.row.preferredTeamId || null,
          assigned_team_id: null,
          role: "student",
          email_verified: false,
          approval_status: "pending_verification",
          source: sourceType,
          import_batch_id: batchRow.id,
        })
        .select("*")
        .single();

      if (insErr || !insertedStudent) continue;

      const token = randomBytes(24).toString("hex");
      await this.admin.from("verification_tokens").insert({
        student_id: insertedStudent.id,
        email: item.email,
        token,
        expires_at: expiresAt,
      });

      if (item.row.applyTeamLeader) {
        await this.admin.from("team_leader_applications").insert({
          student_id: insertedStudent.id,
          preferred_team_id: item.row.preferredTeamId || null,
          motivation:
            item.row.leaderMotivation?.trim() ||
            "Expressed Team Leader interest in imported student profile.",
          status: "pending",
        });
      }

      const hydrated = await this.getStudentById(String(insertedStudent.id));
      if (hydrated) {
        imported.push({ student: hydrated, verificationToken: token });
      }
    }

    return {
      batch: {
        id: String(batchRow.id),
        fileName: String(batchRow.file_name),
        storagePath: batchRow.storage_path
          ? String(batchRow.storage_path)
          : null,
        pdfType: batchRow.pdf_type as ImportBatch["pdfType"],
        totalExtracted: Number(batchRow.total_extracted),
        duplicatesSkipped: skippedDuplicates.length,
        importedCount: imported.length,
        uploadedBy: batchRow.uploaded_by ? String(batchRow.uploaded_by) : null,
        createdAt: String(batchRow.created_at),
      },
      imported,
      skippedDuplicates,
    };
  }
}
