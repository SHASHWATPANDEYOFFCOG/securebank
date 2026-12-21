// Typed mirrors of the Spring Boot DTOs. Kept in one place so a contract change is a single edit.

export type Role = 'CUSTOMER' | 'ADMIN';
export type AccountType = 'SAVINGS' | 'CURRENT';
export type AccountStatus = 'ACTIVE' | 'FROZEN' | 'CLOSED';
export type FreezeReason = 'PANIC' | 'ADMIN' | 'FRAUD_CONFIRMED';
export type TransactionType = 'DEPOSIT' | 'WITHDRAWAL' | 'TRANSFER';
export type TransactionStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'HELD' | 'CANCELLED';
export type Direction = 'CREDIT' | 'DEBIT' | 'INTERNAL';
export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';
export type RiskDecision = 'ALLOWED' | 'PENDING_CONFIRMATION' | 'CONFIRMED_BY_USER' | 'HELD' | 'CANCELLED_BY_USER' | 'BLOCKED' | 'EXPIRED';
export type TransferOutcome = 'COMPLETED' | 'CONFIRMATION_REQUIRED' | 'HELD' | 'BLOCKED' | 'CANCELLED' | 'FAILED';
export type HoldStatus = 'HELD' | 'RELEASED' | 'CANCELLED' | 'REJECTED_BY_ADMIN';
export type ScamCategory = 'FAKE_JOB' | 'INVESTMENT' | 'DIGITAL_ARREST' | 'KYC_UPDATE' | 'OTHER';
export type FlagType = 'COMMUNITY_REPORTED' | 'SUSPECTED_MULE';
export type FlagStatus = 'OPEN' | 'CONFIRMED' | 'DISMISSED';

export interface Page<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export interface ApiError {
  timestamp: string;
  status: number;
  error: string;
  message: string;
  path: string;
  code?: string;
  fieldErrors?: Record<string, string>;
}

export interface MessageResponse { message: string; }

// ---------------------------------------------------------------- auth
export interface User {
  id: number;
  fullName: string;
  email: string;
  role: Role;
  createdAt: string;
  active: boolean;
}
export interface AuthResponse { token: string; tokenType: string; expiresAt: string; user: User; }
export interface LoginRequest { email: string; password: string; }
export interface RegisterRequest { fullName: string; email: string; password: string; }

// ---------------------------------------------------------------- accounts & transactions
export interface Account {
  id: number;
  accountNumber: string;
  maskedAccountNumber: string;
  accountType: AccountType;
  balance: number;
  reservedBalance: number;
  currency: string;
  status: AccountStatus;
  freezeReason?: FreezeReason;
  createdAt: string;
}
export interface OpenAccountRequest { accountType: AccountType; initialDeposit?: number | null; }
export interface MonthlyFlow { month: string; label: string; moneyIn: number; moneyOut: number; }
export interface AccountSummary {
  totalBalance: number;
  totalReserved: number;
  accountCount: number;
  moneyIn30d: number;
  moneyOut30d: number;
  transactionCount30d: number;
  monthlyFlow: MonthlyFlow[];
  recentTransactions: Transaction[];
}
export interface Transaction {
  id: number;
  referenceId: string;
  type: TransactionType;
  status: TransactionStatus;
  direction: Direction;
  amount: number;
  description?: string;
  counterpartyName?: string;
  counterpartyAccount?: string;
  fromAccount?: string;
  toAccount?: string;
  timestamp: string;
  riskLevel?: RiskLevel;
  riskScore?: number;
  failureReason?: string;
}
export interface TransactionQuery {
  page: number;
  size: number;
  sort?: string;
  from?: string;
  to?: string;
  type?: TransactionType | '';
  status?: TransactionStatus | '';
  minAmount?: number | null;
  maxAmount?: number | null;
  search?: string;
}

// ---------------------------------------------------------------- transfers & Scam Shield
export interface TransferRequest { fromAccountNumber: string; toAccountNumber: string; amount: number; description?: string; }
export interface TriggeredRule { code: string; name: string; score: number; reason: string; }
export interface RiskAssessment { score: number; level: RiskLevel; decision: RiskDecision; rules: TriggeredRule[]; createdAt: string; }
export interface TransferResponse {
  outcome: TransferOutcome;
  referenceId: string;
  status: TransactionStatus;
  amount: number;
  fromAccount: string;
  toAccount: string;
  receiverName: string;
  description?: string;
  timestamp: string;
  message?: string;
  risk?: RiskAssessment;
  holdUntil?: string;
  confirmBy?: string;
  coolingOffMinutes?: number;
  safetyTips?: string[];
}
export interface TransferLimits { dailyLimit: number; usedToday: number; remainingToday: number; }
export interface HeldTransfer {
  id: number;
  referenceId: string;
  amount: number;
  fromAccount: string;
  toAccount: string;
  receiverName: string;
  customerName?: string;
  customerEmail?: string;
  description?: string;
  heldAt: string;
  holdUntil: string;
  status: HoldStatus;
  riskScore: number;
  riskLevel: RiskLevel;
  rules: TriggeredRule[];
  resolvedAt?: string;
  resolvedBy?: string;
  resolutionNote?: string;
}
export interface RiskAssessmentSummary {
  referenceId: string;
  amount: number;
  receiverAccount: string;
  receiverName: string;
  score: number;
  level: RiskLevel;
  decision: RiskDecision;
  rules: TriggeredRule[];
  createdAt: string;
}
export interface ScamShieldSummary {
  enabled: boolean;
  totalAssessed: number;
  lowCount: number;
  mediumCount: number;
  highCount: number;
  heldNow: number;
  scamsPrevented: number;
  amountProtected: number;
  flaggedReceiversEncountered: number;
  recentAssessments: RiskAssessmentSummary[];
}
export interface FraudRuleInfo { code: string; name: string; description: string; weight: number; }
export interface RiskPolicy { mediumThreshold: number; highThreshold: number; coolingOffMinutes: number; rules: FraudRuleInfo[]; }

// ---------------------------------------------------------------- payees
export interface Payee {
  id: number;
  accountNumber: string;
  maskedAccountNumber: string;
  nickname: string;
  maskedName: string;
  addedAt: string;
  firstTransferAt?: string;
  newPayee: boolean;
  flagged: boolean;
}
export interface PayeeLookup {
  accountNumber: string;
  maskedAccountNumber: string;
  maskedName: string;
  accountType: AccountType;
  ownAccount: boolean;
  alreadySaved: boolean;
  flagged: boolean;
  warning?: string;
}

// ---------------------------------------------------------------- scam reports & flags
export interface ScamReportRequest { accountNumber: string; category: ScamCategory; description: string; }
export interface ScamReport {
  id: number;
  reference: string;
  reportedAccount: string;
  category: ScamCategory;
  description: string;
  createdAt: string;
  reporterName?: string;
  reporterEmail?: string;
}
export interface ScamReportResult { report: ScamReport; accountFlagged: boolean; message: string; }
export interface AccountFlag {
  id: number;
  maskedAccountNumber: string;
  accountId?: number;
  maskedHolderName?: string;
  flagType: FlagType;
  reportCount: number;
  reason: string;
  flaggedAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  status: FlagStatus;
}

// ---------------------------------------------------------------- security center
export interface SecurityEvent { id: number; action: string; details?: string; ipAddress?: string; timestamp: string; }
export interface SecurityStatus {
  scamShieldEnabled: boolean;
  panicFrozen: boolean;
  panicFrozenAt?: string;
  totalAccounts: number;
  activeAccounts: number;
  frozenAccounts: number;
  accounts: Account[];
  passwordChangedAt?: string;
  activeHolds: number;
  pendingConfirmations: number;
  recentLogins: SecurityEvent[];
  warnings: string[];
}
export interface PanicFreezeResponse {
  frozenAccounts: number;
  cancelledHolds: number;
  cancelledPending: number;
  activatedAt: string;
  helpline: string;
  reportingUrl: string;
  message: string;
}
export interface UnfreezeResponse { unfrozenAccounts: number; stillFrozenByBank: number; message: string; }

// ---------------------------------------------------------------- admin
export interface AdminOverview {
  totalUsers: number;
  totalCustomers: number;
  totalAccounts: number;
  activeAccounts: number;
  frozenAccounts: number;
  totalDeposits: number;
  transactionsToday: number;
  openFlags: number;
  heldNow: number;
}
export interface AdminUser {
  id: number; fullName: string; email: string; role: Role; active: boolean; createdAt: string; accountCount: number; panicFrozenAt?: string;
}
export interface AdminAccount {
  id: number; accountNumber: string; accountType: AccountType; balance: number; reservedBalance: number; status: AccountStatus;
  freezeReason?: FreezeReason; ownerName: string; ownerEmail: string; createdAt: string;
}
export interface AdminTransaction {
  id: number; referenceId: string; type: TransactionType; status: TransactionStatus; amount: number;
  fromAccount?: string; fromOwner?: string; toAccount?: string; toOwner?: string; description?: string;
  timestamp: string; riskLevel?: RiskLevel; riskScore?: number;
}
export interface AuditLog {
  id: number; userEmail: string; action: string; entityType?: string; entityId?: string; details?: string; ipAddress?: string; timestamp: string;
}
export interface RuleCount { code: string; name: string; count: number; }
export interface DailyHoldCount { date: string; label: string; held: number; cancelled: number; released: number; }
export interface CategoryCount { category: ScamCategory; count: number; }
export interface FraudStats {
  heldToday: number;
  heldNow: number;
  scamsPrevented: number;
  scamsPreventedToday: number;
  amountProtected: number;
  openFlags: number;
  suspectedMules: number;
  communityFlags: number;
  assessedLast30Days: number;
  riskDistribution: Record<RiskLevel, number>;
  topRules: RuleCount[];
  holdTrend: DailyHoldCount[];
  reportsByCategory: CategoryCount[];
}
export interface MuleDetectionResult { candidatesChecked: number; newFlags: number; ranAt: string; }
