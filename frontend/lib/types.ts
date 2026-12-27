export type ExploreState =
  | "idle"
  | "connecting"
  | "loading"
  | "validating_page"
  | "exploring"
  | "understanding"
  | "auth_required"
  | "authenticating"
  | "asking"
  | "discovering"
  | "planning"
  | "ready"
  | "executing"
  | "completed"
  | "mission_selected"
  | "mission_created"
  | "failed"
  | "blocked"
  | "stopping"
  | "cancelled";

export interface Organization {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  updatedAt?: string;
  tier?: string;
}

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  organizationId: string | null;
  organization: Organization | null;
}

export interface PendingIntent {
  url: string;
  instruction?: string;
  projectId?: string;
}

export interface AgentActivityItem {
  id: string;
  status: "pending" | "active" | "completed" | "failed";
  message: string;
  count?: number;
  lastSeenTime?: string;
  detail?: string;
}

export interface QuestionOption {
  id: string;
  label: string;
  description?: string;
  icon?: string;
}

export interface AgentQuestionItem {
  id: string;
  title: string;
  description?: string;
  type: "role" | "account" | "single_choice" | "confirmation";
  options: QuestionOption[];
}

export interface SuggestedMission {
  id: string;
  title: string;
  description: string;
  steps: Array<string | Record<string, unknown>>;
  journey?: string[];
  persona?: string;
  personaEvidence?: string;
  objective?: string;
  category?: string; // auth, feature, content, navigation
  /** Structured verification condition — must stay an object end-to-end. */
  successCondition?: Record<string, unknown> | null;
  recommended?: boolean;
  routeAnalysis?: {
    path: string;
    accessible: boolean;
    status: number;
    elementsCount: number;
  };
  estimatedTimeSeconds?: number;
  expectationSource?: "observed" | "inferred" | "unspecified";
  reviewRequired?: boolean;
  discoveryEvidence?: Array<Record<string, unknown>>;
  flowId?: string;
  promoted?: boolean;
  userGoal?: string;
  expectedOutcome?: string;
  expected_outcome?: string;
  user_goal?: string;
  rankingRationale?: string;
  ranking_rationale?: string;
  classification?: "functional" | "workflow" | "auth" | "navigation" | "basic_check";
  isCore?: boolean;
  is_core?: boolean;
  kind?: "control_exploration" | "navigation_test" | "feature_test" | "end_to_end_journey";
  runnable?: boolean;
  validationStatus?: "eligible" | "blocked_by_prerequisites" | "rejected_by_quality_gate";
  validation_status?: "eligible" | "blocked_by_prerequisites" | "rejected_by_quality_gate";
  provenance?: {
    observed_controls?: string[];
    observed_routes?: string[];
    preconditions?: string[];
    unmet_preconditions?: string[];
    [key: string]: unknown;
  };
  rejectionReasons?: string[];
  rejection_reasons?: string[];
}

export interface CredentialRequest {
  type: "login";
  reason: string;
  emailLabel?: string;
  passwordLabel?: string;
}

export interface ExplorationData {
  url: string;
  intent?: string;
  state: ExploreState;
  activities: AgentActivityItem[];
  discoveries: DiscoveryItem[];
  credentialRequest: CredentialRequest | null;
  question: AgentQuestionItem | null;
  missions: SuggestedMission[];
  error: string | null;
  projectName: string | null;
}

export interface DiscoveryItem {
  label: string;
  description: string;
}

export type ExplorationEvent =
  | { type: "started"; url: string }
  | { type: "progress"; activity: AgentActivityItem }
  | { type: "state_change"; state: ExploreState }
  | { type: "screenshot"; screenshot: string; url?: string; path?: string }
  | { type: "page_loaded"; url: string; title?: string; path?: string; screenshot?: string }
  | { type: "auth_required"; request: CredentialRequest }
  | { type: "question"; question: AgentQuestionItem }
  | { type: "discovery"; discoveries: DiscoveryItem[] }
  | { type: "missions"; missions: SuggestedMission[]; recommendation?: string; ai_synthesis_failed?: boolean }
  | { type: "completed"; projectName: string }
  | { type: "ai_synthesis_failed"; error: string; message?: string; traceback?: string }
  | { type: "error"; message: string };

// ── Project ───────────────────────────────────────────────

export interface EnvironmentConfig {
  target: "development" | "staging" | "production";
  baseUrlOverride?: string | null;
  allowedHosts?: string[] | null;
  blockedHosts?: string[] | null;
  logoUrl?: string | null;
  faviconUrl?: string | null;
}

export interface ExecutionLimits {
  maxDurationSeconds: number;
  maxAgentTurns: number;
  maxRetries: number;
  maxConcurrentExecutions: number;
  maxEvidenceStorageMb: number;
}

export interface SafetyRestrictions {
  productionAccessAllowed: boolean;
  paymentActionsAllowed: boolean;
  accountDeletionAllowed: boolean;
  testAccountsAllowed: boolean;
  destructiveActionAllowlist: string[];
  forbiddenRoutes: string[];
  forbiddenSelectors: string[];
}

export interface BrowserSettings {
  viewportWidth: number;
  viewportHeight: number;
  locale: string;
  timezone: string;
  userAgentOverride?: string | null;
  blockImages: boolean;
}

export interface Project {
  id: string;
  userId: string;
  organizationId?: string;
  name: string;
  description: string | null;
  baseUrl: string;
  createdAt: string;
  updatedAt: string;
  productGoal?: string | null;
  envConfig?: EnvironmentConfig;
  executionLimits?: ExecutionLimits;
  safetyRestrictions?: SafetyRestrictions;
  browserSettings?: BrowserSettings;
  testCredentialsRef?: string | null;
  logoUrl?: string | null;
}

export interface ProjectSummary extends Project {
  missionCount?: number;
  executionCount?: number;
}

export interface ProjectActivity {
  id: string;
  type: "mission_completed" | "mission_failed" | "mission_created" | "execution_completed" | "execution_failed";
  title: string;
  description?: string;
  createdAt: string;
  executionId?: string;
  missionId?: string;
}

// ── Execution ──────────────────────────────────────────────

export type ExecutionStatus =
  | "created"
  | "queued"
  | "initializing"
  | "browser_ready"
  | "running"
  | "waiting"
  | "paused"
  | "human_controlled"
  | "resuming"
  | "completed"
  | "failed"
  | "error"
  | "cancelled"
  | "timeout"
  | "blocked"
  | "unverified";

export const terminalStatuses: ExecutionStatus[] = [
  "completed",
  "failed",
  "error",
  "cancelled",
  "timeout",
  "blocked",
  "unverified",
];

export type ValidationMode =
  | "functional"
  | "workflow"
  | "regression"
  | "exploratory"
  | "visual";

export interface ExecutionDetail {
  id: string;
  missionId: string;
  missionName: string;
  projectName: string;
  projectUrl: string;
  status: ExecutionStatus;
  mode?: ValidationMode | string;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  error: string | null;
  flowVersion?: number;
}

export interface ExecutionEvent {
  id: string;
  executionId: string;
  eventType: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface ActivityItem {
  id: string;
  label: string;
  status: "pending" | "active" | "completed" | "failed";
  timestamp?: string;
  icon?: string;
  count?: number;
  lastSeenTime?: string;
}

export interface ExecutionListParams {
  projectId?: string;
  missionId?: string;
  status?: ExecutionStatus;
  search?: string;
}

// ── Mission ────────────────────────────────────────────────

export interface Mission {
  id: string;
  projectId: string;
  projectName: string;
  projectUrl: string;
  name: string;
  description: string | null;
  persona: string | null;
  objective: string;
  mode?: ValidationMode | string;
  steps: Array<{ step_id?: string; action: string; selector?: string | null; value?: string | null; credential_id?: string | null; description?: string | null; postcondition?: Record<string, unknown> | null }>;
  /** Machine-verifiable success condition. Must stay structured — never stringified. */
  successCondition: Record<string, unknown> | null;
  preconditions?: Record<string, unknown> | null;
  dependencies?: Array<{ kind: "flow" | "capability"; value: string }>;
  providesCapabilities?: string[];
  repeatability?: "repeatable" | "non_repeatable";
  resetStrategy?: string | null;
  active?: boolean;
  status?: string;
  stale_reason?: string | null;
  requires_review?: boolean;
  createdAt: string;
  updatedAt: string;
  version?: number;
}


export interface MissionExecution {
  id: string;
  missionId: string;
  status: ExecutionStatus;
  createdAt: string;
  flowVersion?: number;
}

export interface CreateMissionInput {
  projectId: string;
  projectName: string;
  projectUrl: string;
  name: string;
  description?: string;
  persona?: string;
  objective: string;
  steps?: Array<string | Record<string, unknown>>;
  /** Structured verification condition — passed through verbatim to the backend. */
  successCondition?: Record<string, unknown>;
  preconditions?: Record<string, unknown>;
  dependencies?: Array<{ kind: "flow" | "capability"; value: string }>;
  providesCapabilities?: string[];
  repeatability?: "repeatable" | "non_repeatable";
  resetStrategy?: string;
}

export interface UpdateMissionInput {
  name?: string;
  description?: string;
  persona?: string;
  personaEvidence?: string;
  objective?: string;
  steps?: Array<string | Record<string, unknown>>;
  /** Structured verification condition — passed through verbatim to the backend. */
  successCondition?: Record<string, unknown>;
  preconditions?: Record<string, unknown>;
  dependencies?: Array<{ kind: "flow" | "capability"; value: string }>;
  providesCapabilities?: string[];
  repeatability?: "repeatable" | "non_repeatable";
  resetStrategy?: string;
  active?: boolean;
}

// ── Credentials ──────────────────────────────────────────

export interface Credential {
  id: string;
  organizationId: string;
  projectId?: string | null;
  projectName?: string | null;
  name: string;
  email: string;
  role?: string | null;
  createdAt: string;
  updatedAt: string;
  lastUsedAt?: string | null;
}

export interface CreateCredentialInput {
  name: string;
  email: string;
  password: string;
  role?: string;
  projectId?: string;
}

export interface UpdateCredentialInput {
  name?: string;
  email?: string;
  password?: string;
  role?: string;
  projectId?: string;
}

export const credentialRoleOptions = [
  "Student",
  "Teacher",
  "Admin",
  "Manager",
  "User",
  "Other",
] as const;

export type CredentialRole = (typeof credentialRoleOptions)[number];

// ── Organization / Team ───────────────────────────────────

export type MemberRole = "owner" | "member";

export const memberRoleLabels: Record<MemberRole, string> = {
  owner: "Owner",
  member: "Member",
};

export interface OrganizationMember {
  id: string;
  organizationId: string;
  userId: string;
  name: string;
  email: string;
  role: MemberRole;
  isCurrentUser: boolean;
  createdAt: string;
}

export interface OrganizationInvitation {
  id: string;
  email: string;
  role: MemberRole;
  status: "pending" | "accepted" | "expired";
  createdAt: string;
  expiresAt: string | null;
}

export interface UpdateOrganizationInput {
  name?: string;
}

export interface InviteMemberInput {
  email: string;
  role: MemberRole;
}

export interface UpdateMemberRoleInput {
  memberId: string;
  role: MemberRole;
}

export interface ProductModel {
  id: string;
  projectId: string;
  version: number;
  name: string;
  purpose?: string | null;
  capabilities: Array<{
    name: string;
    description?: string;
    routes?: string[];
    roles?: string[];
    is_inferred?: boolean;
    confidence?: number;
    provenance?: "observed" | "expected" | "inferred" | "user_provided";
  }>;
  routes: Array<{ path: string; purpose?: string }>;
  roles: Array<{ role: string; description?: string }>;
  entities: Array<Record<string, unknown>>;
  createdAt: string;
  updatedAt: string;
}

export interface ValidationRun {
  id: string;
  projectId: string;
  commitSha: string | null;
  branch: string | null;
  prNumber: number | null;
  baseUrl: string | null;
  scope: "targeted" | "expanded" | "full";
  status: string;
  exitCode: number | null;
  selectedFlowIds: string[];
  executionIds: string[];
  impactReport: {
    changedFiles?: string[];
    affectedCapabilities?: string[];
    affectedRoutes?: string[];
    selectionReasons?: Record<string, string>;
    confidence?: number;
    uncertainty?: string[];
    recommendedScope?: string;
  };
  baselineRunId: string | null;
  baselineDiff: {
    newlyFailing?: string[];
    recovered?: string[];
    unchangedPassing?: string[];
    blocked?: string[];
    unverified?: string[];
    statusChanged?: Array<{ flow_id: string; previous: string; current: string }>;
  };
  summary: {
    totalFlows?: number;
    passed?: number;
    failed?: number;
    blocked?: number;
    unverified?: number;
    error?: number;
  };
  createdAt: string;
  completedAt: string | null;
}
