import type {
  ApprovalStatus,
  CohortSettings,
  DashboardStats,
  DevEmailMessage,
  ImportBatch,
  PdfType,
  StudentSource,
  StudentView,
  TeamLeaderApplicationView,
  TeamLeaderStatus,
  TeamWithStats,
} from "@/types/domain";

export interface RegisterStudentInput {
  fullName: string;
  email: string;
  password: string;
  phone?: string | null;
  photoUrl?: string | null;
  trackOrDomain?: string | null;
  collegeOrOrg?: string | null;
  city?: string | null;
  state?: string | null;
  skills?: string[];
  nonTechnicalSkills?: string[];
  fintechInterests?: string[];
  preferredRole?: string | null;
  experienceLevel?: string | null;
  projectInterests?: string | null;
  bio?: string | null;
  linkedinUrl?: string | null;
  githubUrl?: string | null;
  preferredTeamId?: string | null;
  applyTeamLeader?: boolean;
  leaderMotivation?: string | null;
  leaderExperience?: string | null;
  leaderAvailability?: string | null;
}

export interface StudentFilter {
  approvalStatus?: ApprovalStatus | "all";
  emailVerified?: boolean | "all";
  teamId?: string;
  preferredTeamId?: string;
  track?: string;
  search?: string;
  onlyDirectoryApproved?: boolean;
  includeAdmins?: boolean;
}

export interface BulkImportStudentRow {
  fullName: string;
  email: string;
  phone?: string | null;
  trackOrDomain?: string | null;
  collegeOrOrg?: string | null;
  city?: string | null;
  state?: string | null;
  skills?: string[];
  nonTechnicalSkills?: string[];
  fintechInterests?: string[];
  preferredRole?: string | null;
  experienceLevel?: string | null;
  projectInterests?: string | null;
  bio?: string | null;
  linkedinUrl?: string | null;
  githubUrl?: string | null;
  preferredTeamId?: string | null;
  applyTeamLeader?: boolean;
  leaderMotivation?: string | null;
}

export interface CommitBulkImportInput {
  fileName: string;
  storagePath: string | null;
  pdfType: PdfType;
  importMode?: "pdf" | "text";
  totalExtracted: number;
  uploadedBy: string;
  rows: BulkImportStudentRow[];
}

export interface CommitBulkImportResult {
  batch: ImportBatch;
  imported: Array<{
    student: StudentView;
    verificationToken: string;
  }>;
  skippedDuplicates: Array<{
    email: string;
    fullName: string;
    reason: string;
  }>;
}

export interface CohortRepository {
  ensureInitialized(): Promise<void>;
  getCohortSettings(): Promise<CohortSettings>;
  updateCohortSettings(input: {
    targetTeamsCount?: number;
    minTeamSize?: number;
    maxTeamSize?: number;
  }): Promise<CohortSettings>;

  getDashboardStats(): Promise<DashboardStats>;
  listTeams(): Promise<TeamWithStats[]>;
  getTeamDetails(teamId: string): Promise<{
    team: TeamWithStats;
    members: StudentView[];
    preferredApplicants: StudentView[];
    leaderApplications: TeamLeaderApplicationView[];
  } | null>;
  updateTeam(
    teamId: string,
    input: {
      name?: string;
      track?: string;
      projectInterest?: string | null;
      requiredSkills?: string[];
      description?: string | null;
      leaderStudentId?: string | null;
    }
  ): Promise<TeamWithStats>;
  assignStudentToTeam(
    studentId: string,
    teamId: string | null
  ): Promise<StudentView>;

  listStudents(filter?: StudentFilter): Promise<StudentView[]>;
  getStudentById(id: string): Promise<StudentView | null>;
  getStudentByEmail(email: string): Promise<StudentView | null>;
  findExistingEmails(
    emails: string[]
  ): Promise<
    Map<string, { id: string; fullName: string; approvalStatus: ApprovalStatus }>
  >;

  registerStudent(input: RegisterStudentInput): Promise<{
    student: StudentView;
    verificationToken: string;
  }>;
  authenticateUser(email: string, password: string): Promise<StudentView | null>;
  verifyEmailToken(token: string): Promise<{
    student: StudentView;
    alreadyVerified: boolean;
  }>;
  createVerificationTokenForStudent(studentId: string): Promise<{
    student: StudentView;
    verificationToken: string;
  }>;

  approveStudent(
    studentId: string,
    adminEmail: string,
    assignedTeamId?: string | null
  ): Promise<StudentView>;
  rejectStudent(
    studentId: string,
    adminEmail: string,
    reason?: string | null
  ): Promise<StudentView>;
  updateStudentPreferredTeam(
    studentId: string,
    preferredTeamId: string | null
  ): Promise<StudentView>;
  updateStudentPhoto(studentId: string, photoUrl: string | null): Promise<StudentView>;

  listTeamLeaderApplications(
    status?: TeamLeaderStatus | "all"
  ): Promise<TeamLeaderApplicationView[]>;
  submitTeamLeaderApplication(input: {
    studentId: string;
    preferredTeamId?: string | null;
    motivation: string;
    experience?: string | null;
    availabilityHours?: string | null;
  }): Promise<TeamLeaderApplicationView>;
  reviewTeamLeaderApplication(input: {
    applicationId: string;
    decision: "approved" | "rejected";
    adminEmail: string;
    assignedTeamId?: string | null;
    adminNotes?: string | null;
  }): Promise<TeamLeaderApplicationView>;

  logDevEmail(
    input: Omit<DevEmailMessage, "id" | "createdAt">
  ): Promise<DevEmailMessage>;
  listDevEmails(recipientEmail?: string): Promise<DevEmailMessage[]>;
  markDevEmailStatus(
    id: string,
    status: DevEmailMessage["status"]
  ): Promise<void>;

  listImportBatches(): Promise<ImportBatch[]>;
  commitBulkImport(input: CommitBulkImportInput): Promise<CommitBulkImportResult>;

  getSourceLabel?(source: StudentSource): string;
}
