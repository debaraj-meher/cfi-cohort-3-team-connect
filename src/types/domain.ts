export type ApprovalStatus =
  | "pending_verification"
  | "pending_approval"
  | "approved"
  | "rejected";

export type StudentSource =
  | "registration"
  | "pdf_import_structured"
  | "pdf_import_narrative"
  | "text_import"
  | "admin_created";

export type UserRole = "student" | "admin";

export type TeamLeaderStatus = "pending" | "approved" | "rejected" | "withdrawn";

export type PdfType = "structured_roster" | "narrative_intro" | "mixed";

export interface CohortSettings {
  targetTeamsCount: number;
  minTeamSize: number;
  maxTeamSize: number;
  updatedAt: string;
}

export interface Team {
  id: string;
  teamNumber: number;
  code: string;
  name: string;
  track: string;
  projectInterest: string | null;
  requiredSkills: string[];
  description: string | null;
  minCapacity: number;
  maxCapacity: number;
  leaderStudentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TeamWithStats extends Team {
  memberCount: number;
  approvedMemberCount: number;
  pendingMemberCount: number;
  preferredRequestCount: number;
  availableSeats: number;
  leaderName: string | null;
  leaderEmail: string | null;
  leaderPhotoUrl: string | null;
  capacityStatus: "empty" | "underfilled" | "target_met" | "full";
}

export interface Student {
  id: string;
  authUserId: string | null;
  fullName: string;
  email: string;
  phone: string | null;
  photoUrl: string | null;
  cohort: string;
  trackOrDomain: string | null;
  collegeOrOrg: string | null;
  city: string | null;
  state: string | null;
  skills: string[];
  nonTechnicalSkills: string[];
  fintechInterests: string[];
  preferredRole: string | null;
  experienceLevel: string | null;
  projectInterests: string | null;
  bio: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  preferredTeamId: string | null;
  assignedTeamId: string | null;
  role: UserRole;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  approvalStatus: ApprovalStatus;
  rejectionReason: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  source: StudentSource;
  importBatchId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudentView extends Student {
  preferredTeamCode: string | null;
  preferredTeamName: string | null;
  assignedTeamCode: string | null;
  assignedTeamName: string | null;
  isTeamLeader: boolean;
  leaderApplicationStatus: TeamLeaderStatus | null;
}

/** Public / Student Directory safe profile (keeps student email & phone private) */
export interface PublicDirectoryStudent {
  id: string;
  fullName: string;
  photoUrl: string | null;
  cohort: string;
  trackOrDomain: string | null;
  collegeOrOrg: string | null;
  city: string | null;
  state: string | null;
  skills: string[];
  nonTechnicalSkills: string[];
  fintechInterests: string[];
  preferredRole: string | null;
  experienceLevel: string | null;
  projectInterests: string | null;
  bio: string | null;
  linkedinUrl: string | null;
  githubUrl: string | null;
  assignedTeamId: string | null;
  assignedTeamCode: string | null;
  assignedTeamName: string | null;
  isTeamLeader: boolean;
}

export interface TeamLeaderApplication {
  id: string;
  studentId: string;
  preferredTeamId: string | null;
  assignedTeamId: string | null;
  motivation: string;
  experience: string | null;
  availabilityHours: string | null;
  status: TeamLeaderStatus;
  adminNotes: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TeamLeaderApplicationView extends TeamLeaderApplication {
  studentName: string;
  studentEmail: string;
  studentPhotoUrl: string | null;
  studentTrack: string | null;
  studentSkills: string[];
  studentEmailVerified: boolean;
  studentApprovalStatus: ApprovalStatus;
  preferredTeamCode: string | null;
  preferredTeamName: string | null;
  assignedTeamCode: string | null;
  assignedTeamName: string | null;
}

export interface DevEmailMessage {
  id: string;
  recipientEmail: string;
  recipientName: string;
  subject: string;
  bodyText: string;
  bodyHtml: string;
  verificationUrl: string;
  token: string;
  deliveryMode: "dev_inbox" | "smtp";
  status: "queued" | "sent" | "opened" | "verified";
  createdAt: string;
}

export interface ImportBatch {
  id: string;
  fileName: string;
  storagePath: string | null;
  pdfType: PdfType;
  totalExtracted: number;
  duplicatesSkipped: number;
  importedCount: number;
  uploadedBy: string | null;
  createdAt: string;
}

export type CandidateDuplicateStatus =
  | "unique"
  | "duplicate_existing"
  | "duplicate_in_file";

export interface ExtractedStudentCandidate {
  tempId: string;
  rowNumber: number;
  sourcePage: number;
  fullName: string;
  email: string;
  phone: string;
  trackOrDomain: string;
  collegeOrOrg: string;
  city: string;
  state: string;
  skills: string[];
  nonTechnicalSkills: string[];
  fintechInterests: string[];
  preferredRole: string;
  experienceLevel: string;
  projectInterests: string;
  bio: string;
  linkedinUrl: string;
  githubUrl: string;
  preferredTeamNumber: number | null;
  preferredTeamId: string | null;
  applyTeamLeader: boolean;
  leaderMotivation: string;
  confidence: "high" | "medium" | "low";
  warnings: string[];
  duplicateStatus: CandidateDuplicateStatus;
  duplicateReason: string | null;
  existingStudentId: string | null;
  includeInImport: boolean;
  rawSnippet: string;
}

export interface PdfParseResult {
  fileName: string;
  storagePath: string | null;
  detectedPdfType: PdfType;
  pageCount: number;
  rawTextPreview: string;
  candidates: ExtractedStudentCandidate[];
  summary: {
    totalDetected: number;
    readyToImport: number;
    needsReview: number;
    duplicatesExisting: number;
    duplicatesInFile: number;
  };
}

export interface RegistrationTrendPoint {
  date: string;
  count: number;
}

export interface DashboardStats {
  totalRegisteredStudents: number;
  approvedStudents: number;
  pendingApprovalStudents: number;
  pendingVerificationStudents: number;
  rejectedStudents: number;
  importedPendingStudents: number;
  pendingLeaderApplications: number;
  approvedLeadersCount: number;
  targetTeamsCount: number;
  teamsAtTargetCount: number;
  teamsUnderfilledCount: number;
  teamsEmptyCount: number;
  teamsFullCount: number;
  assignedStudentsCount: number;
  totalCohortCapacityMin: number;
  totalCohortCapacityMax: number;
  devInboxCount: number;
  importBatchesCount: number;
  registrationTrend: RegistrationTrendPoint[];
}

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  photoUrl: string | null;
  role: UserRole;
  approvalStatus: ApprovalStatus;
  emailVerified: boolean;
}
