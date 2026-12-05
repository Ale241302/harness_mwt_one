/**
 * Public types of the autonomy service: the unit and its level, the outcome
 * read port, the promotion and suspension records, the sample reviews, and the
 * audit events (§7.2, §7.3, D-13).
 * @module @deepseek-ai/dsh-faberloom-autonomy/src/types
 */

import type { Branded } from '@deepseek-ai/dsh-brand'

/**
 * Autonomy level of one unit (§7.1): `SHADOW` produces but holds no authority,
 * `SUPERVISADO` needs a human decision per item, and `DELEGADO` executes alone
 * with its reversal window.
 */
export type AutonomyLevel = 'SHADOW' | 'SUPERVISADO' | 'DELEGADO'

/**
 * Unit identity of §7.2: one tenant, one space, one agent, and one action type.
 * `spaceId` is the workspace of the specification.
 */
export interface AutonomyUnitRef {
  /** Tenant that owns the unit. */
  readonly tenantId: string
  /** Workspace the unit acts in. */
  readonly spaceId: string
  /** Catalog agent the unit delegates to. */
  readonly agentId: string
  /** Action type the unit runs, e.g. `mail.send`. */
  readonly actionType: string
  /** Routine whose results this unit measures, or absent for an action-only unit. */
  readonly routineId?: string | null | undefined
  /** Exact routine version; a new version is a new unit and starts at zero. */
  readonly routineVersion?: number | null | undefined
}

/** Storage key of one unit, built from its four identity fields. */
export type FaberLoomAutonomyUnitId = Branded<'FaberLoomAutonomyUnitId'>

/**
 * Identity governing autonomy. Its `companyId` is the tenant and its `role` is
 * the console role the deployment resolved; this package maps neither from
 * another package's actor.
 */
export interface AutonomyActor {
  /** Authenticated identity. */
  readonly id: string
  /** Tenant the identity acts in. Autonomy belongs to one tenant, so a unit read requires it. */
  readonly companyId?: string | undefined
  /** Console role (`owner`, `admin`, `client_b2b`, ...), when the deployment carries one. */
  readonly role?: string | undefined
}

/** Window one evaluation covers. */
export interface AutonomyPeriod {
  /** Label the panel and the audit share, e.g. `2026-10`; the sample keys on it. */
  readonly label?: string | undefined
  /** Inclusive ISO-8601 lower bound. */
  readonly from: string
  /** Exclusive ISO-8601 upper bound. */
  readonly until: string
}

/** Numbers a promotion recorded (§7.2). */
export interface AutonomyThresholdNumbers {
  /** Items closed by human decision in the period, technical failures excluded. */
  readonly realRuns: number
  /** Real runs approved with no edit, iteration, or answered doubt. */
  readonly approvedWithoutIntervention: number
  /** Approved-without-intervention share of the real runs. */
  readonly approvalShare: number
  /** Technical failures the evaluation excluded and counted separately. */
  readonly technicalFailures: number
  /** Real runs the deployment requires; 10 as documented (§7.2). */
  readonly minimumRealRuns: number
  /** Share the deployment requires; 0.70 as documented (§7.2). */
  readonly minimumApprovalShare: number
  /** Statistical minimum in force, or `null` while it is unsigned. */
  readonly statisticalMinimum: number | null
  /** Label of the evaluated period, or `null` when no period is configured. */
  readonly period: string | null
}

/** Numbers a delegation-rate suspension recorded (§7.3, D-13). */
export interface AutonomyDelegationSuspensionNumbers {
  /** Delegations the window considered. */
  readonly delegations: number
  /** Reversals inside the window. */
  readonly reversed: number
  /** Failures inside the window. */
  readonly failed: number
  /** Technical failures excluded from the window and counted separately. */
  readonly technicalFailures: number
  /** Reversed-or-failed share of the window. */
  readonly rate: number
  /** Configured rate the unit exceeded. */
  readonly suspensionRate: number
  /** Label of the evaluated period, or `null`. */
  readonly period: string | null
}

/** Numbers a sample-rejection suspension recorded (D-13). */
export interface AutonomySampleSuspensionNumbers {
  /** Period key of the reviewed sample. */
  readonly period: string
  /** Items the sample of that period holds. */
  readonly sampleSize: number
  /** Rejected items of that sample. */
  readonly rejectedSampleItems: number
  /** Rejections the deployment tolerates; one as documented. */
  readonly sampleRejectionsToSuspend: number
}

/** One automatic return to `SUPERVISADO`, with its cause and numbers. */
export type AutonomySuspension =
  | { readonly at: string; readonly cause: 'delegation-rate'; readonly numbers: AutonomyDelegationSuspensionNumbers }
  | { readonly at: string; readonly cause: 'sample-rejected'; readonly numbers: AutonomySampleSuspensionNumbers }
  | { readonly at: string; readonly cause: 'incident'; readonly numbers: AutonomyIncidentSuspensionNumbers }

/** Numbers a grave-incident suspension records. */
export interface AutonomyIncidentSuspensionNumbers {
  /** Stable incident key; a repeated key never suspends twice. */
  readonly incidentKey: string
  /** What kind of incident it was, e.g. `external-reverted`. */
  readonly kind: string
  /** Item the incident touched, when it names one. */
  readonly itemId: string | null
  /** One line the panel can show without opening the case. */
  readonly reason: string
}

/** One explicit promotion to `DELEGADO`. */
export interface AutonomyPromotion {
  /** Identity that promoted the unit. */
  readonly by: string
  /** Instant of the promotion. */
  readonly at: string
  /** Numbers the promotion was decided on. */
  readonly numbers: AutonomyThresholdNumbers
}

/** One unit as the panel and the board adapter read it. */
export interface AutonomyUnit {
  /** Storage key of the unit. */
  readonly id: FaberLoomAutonomyUnitId
  /** Tenant that owns the unit. */
  readonly tenantId: string
  /** Workspace the unit acts in. */
  readonly spaceId: string
  /** Catalog agent the unit delegates to. */
  readonly agentId: string
  /** Action type the unit runs. */
  readonly actionType: string
  /** Routine whose results this unit measures, or null. */
  readonly routineId: string | null
  /** Exact routine version, or null. */
  readonly routineVersion: number | null
  /** Current level. */
  readonly level: AutonomyLevel
  /** Instant the unit was registered. */
  readonly createdAt: string
  /** Instant of the last level change. */
  readonly updatedAt: string
  /** Promotion in force, or `null`. */
  readonly promotion: AutonomyPromotion | null
  /** Last automatic suspension, or `null`; a promotion clears it and the audit keeps it. */
  readonly suspension: AutonomySuspension | null
}

/** Filter the panel applies to its unit list. */
export interface AutonomyUnitFilter {
  /** Workspace to keep. */
  readonly spaceId?: string
  /** Agent to keep. */
  readonly agentId?: string
  /** Action type to keep. */
  readonly actionType?: string
  /** Level to keep. */
  readonly level?: AutonomyLevel
}

/**
 * What one closed item of the unit reports. `approved` is an approval with no
 * edit, iteration, or answered doubt; `technical-failure` is excluded from every
 * denominator and counted on its own (§7.2, W-80).
 */
export type AutonomyOutcomeKind =
  | 'approved'
  | 'approved-with-intervention'
  | 'discarded'
  | 'delegated-confirmed'
  | 'delegated-reversed'
  | 'delegated-failed'
  | 'delegated-claimed'
  | 'technical-failure'

/** One closed item, as the outcome port reports it. */
export interface AutonomyOutcome {
  /** Item the outcome closes; the same item never counts twice. */
  readonly itemId: string
  /** ISO-8601 instant of the closure. */
  readonly at: string
  /** What the closure was. */
  readonly kind: AutonomyOutcomeKind
  /** Why the item is a technical failure; required for that kind and ignored otherwise. */
  readonly reason?: string | undefined
  /** Routine that produced the item, when the source knows it. */
  readonly routineId?: string | null | undefined
  /** Exact routine version that produced the item, when the source knows it. */
  readonly routineVersion?: number | null | undefined
  /** Where the outcome was read, e.g. `board:item`; never a model self-score. */
  readonly source?: string | undefined
}

/** Query the outcome port answers. `until` is exclusive. */
export interface AutonomyOutcomeQuery {
  /** Tenant of the unit; a port never answers across tenants. */
  readonly tenantId: string
  /** Workspace of the unit. */
  readonly spaceId: string
  /** Agent of the unit. */
  readonly agentId: string
  /** Action type of the unit. */
  readonly actionType: string
  /** Routine to keep, when the read is scoped to one. */
  readonly routineId?: string | null | undefined
  /** Routine version to keep, when the read is scoped to one. */
  readonly routineVersion?: number | null | undefined
  /** One item to read, when the caller asks for a single case. */
  readonly itemId?: string | undefined
  /** Inclusive ISO-8601 lower bound, when a period applies. */
  readonly from?: string | undefined
  /** Exclusive ISO-8601 upper bound, when a period applies. */
  readonly until?: string | undefined
}

/**
 * Narrow read port over the work table. The board adapter implements it and the
 * composition provides it as `faberloomAutonomyOutcomes`; this package imports
 * nothing from the board.
 */
export interface AutonomyOutcomePort {
  /**
   * Read the closed items of one unit.
   * @param query - unit identity and the optional period window.
   * @returns one entry per closed item, in any order.
   */
  readOutcomes(query: AutonomyOutcomeQuery): Promise<readonly AutonomyOutcome[]>
}

/** Reversal and failure rate over the most recent delegations (§7.3). */
export interface AutonomyDelegationWindow {
  /** Delegations considered, at most the configured window. */
  readonly window: number
  /** Delegations that stood. */
  readonly confirmed: number
  /** Delegations reversed inside their window. */
  readonly reversed: number
  /** Delegations that failed or were claimed back. */
  readonly failed: number
  /** Reversed-or-failed share, or `undefined` when the window is empty or not evaluated. */
  readonly rate: number | undefined
  /** Whether the policy evaluated the rate; false below the window when B is in force. */
  readonly evaluated: boolean
  /** Policy that decided whether the rate is evaluated. */
  readonly policy: AutonomyRateWindowPolicy
}

/** How the delegation window decides whether it may evaluate a rate. */
export type AutonomyRateWindowPolicy = 'available' | 'from-window'

/** One routine and version inside a unit report. */
export interface AutonomyRoutineResult {
  /** Routine the group measures, or null for the unit total. */
  readonly routineId: string | null
  /** Exact routine version, or null. */
  readonly routineVersion: number | null
  /** Real runs of this routine and version. */
  readonly realRuns: number
  /** Approved without intervention. */
  readonly approvedWithoutIntervention: number
  /** Approved after an intervention. */
  readonly approvedWithIntervention: number
  /** Discarded. */
  readonly discarded: number
  /** Approved-without-intervention share, or undefined with no real runs. */
  readonly approvalShare: number | undefined
  /** Technical failures, excluded from the denominator. */
  readonly technicalFailures: number
}

/** What one report actually read from its source. */
export interface AutonomyOutcomeCoverage {
  /** Source the outcomes were read from. */
  readonly source: string
  /** Outcomes the source returned. */
  readonly read: number
  /** Outcomes discarded because the same item was already counted. */
  readonly duplicates: number
  /** Window the read covered, or null when it was unbounded. */
  readonly window: { readonly from: string; readonly until: string } | null
  /** True when the source answered for the whole window without a declared gap. */
  readonly complete: boolean
}

/** Review state of one sample of one period. */
export interface AutonomySampleSummary {
  /** Period key of the sample. */
  readonly period: string
  /** Items the sample holds. */
  readonly planned: number
  /** Items already reviewed. */
  readonly reviewed: number
  /** Rejected items. */
  readonly rejected: number
  /** Items still waiting for review. */
  readonly pending: number
}

/** A value of §7.2 or §7.3 that has no business signature in this build. */
export type AutonomyUnsignedValue = 'period' | 'statistical-minimum'

/** Whether one unit may be promoted, and what stops it. */
export interface AutonomyEligibility {
  /** Real runs the deployment requires. */
  readonly minimumRealRuns: number
  /** Share the deployment requires. */
  readonly minimumApprovalShare: number
  /** Statistical minimum in force, or `null` while it is unsigned. */
  readonly statisticalMinimum: number | null
  /** Whether the real-run requirement is met. */
  readonly realRunsMet: boolean
  /** Whether the approval-share requirement is met. */
  readonly approvalShareMet: boolean
  /** Whether the statistical minimum is met, or `null` when none is signed. */
  readonly statisticalMinimumMet: boolean | null
  /** Whether every signed requirement is met. */
  readonly meetsThreshold: boolean
  /** Automatic promotion never runs in this build (W-53). */
  readonly automaticPromotion: 'DISABLED'
  /** Values a business signature is still missing. */
  readonly unsignedValues: readonly AutonomyUnsignedValue[]
}

/** Everything the panel and the board adapter read about one unit. */
export interface AutonomyUnitReport {
  /** The unit and its current level. */
  readonly unit: AutonomyUnit
  /** Period the numbers cover, or `null` when none is configured. */
  readonly period: AutonomyPeriod | null
  /** Items closed by human decision, technical failures excluded. */
  readonly realRuns: number
  /** Real runs approved with no intervention. */
  readonly approvedWithoutIntervention: number
  /** Real runs approved after an edit, an iteration, or an answered doubt. */
  readonly approvedWithIntervention: number
  /** Real runs discarded. */
  readonly discarded: number
  /** Approved-without-intervention share, or `undefined` with no real runs. */
  readonly approvalShare: number | undefined
  /** Technical failures excluded from every denominator. */
  readonly technicalFailures: number
  /** One entry per routine and version the unit measured. */
  readonly routines: readonly AutonomyRoutineResult[]
  /** What the source actually answered. */
  readonly coverage: AutonomyOutcomeCoverage
  /** Reversal and failure rate over the recent delegations. */
  readonly delegations: AutonomyDelegationWindow
  /** One entry per sample period that holds items. */
  readonly samples: readonly AutonomySampleSummary[]
  /** Promotion eligibility. */
  readonly eligibility: AutonomyEligibility
  /** Last automatic suspension, or `null`. */
  readonly suspension: AutonomySuspension | null
}

/** Options of a report or an assessment. */
export interface AutonomyReportOptions {
  /** Period to evaluate instead of the configured one. */
  readonly period?: AutonomyPeriod | undefined
  /** One case to read, so a later result can be attached to the same item. */
  readonly caseId?: string | undefined
}

/** One item selected for later human review. */
export interface AutonomySampleReview {
  /** Unit the item was delegated by. */
  readonly unitId: FaberLoomAutonomyUnitId
  /** Period key of the sample. */
  readonly period: string
  /** Delegated item. */
  readonly itemId: string
  /** Instant the item was delegated. */
  readonly delegatedAt: string
  /** Instant the item entered the sample. */
  readonly selectedAt: string
  /** Review state. */
  readonly verdict: 'pending' | 'accepted' | 'rejected'
  /** Identity that reviewed it, or `null`. */
  readonly reviewedBy: string | null
  /** Instant of the review, or `null`. */
  readonly reviewedAt: string | null
  /** Reviewer note, or `null`. */
  readonly note: string | null
}

/** The sample of one period and what planning selected. */
export interface AutonomySamplePlan {
  /** Period the sample covers. */
  readonly period: AutonomyPeriod
  /** Items the sample must hold: the configured share of the delegations, at least the minimum. */
  readonly target: number
  /** Items this call added. */
  readonly selected: readonly AutonomySampleReview[]
  /** Every item of the sample that still waits for review. */
  readonly pending: readonly AutonomySampleReview[]
}

/** Verdict a reviewer records on one sampled item. */
export interface AutonomySampleVerdictInput {
  /** Period key of the sample. */
  readonly period: string
  /** Sampled item. */
  readonly itemId: string
  /** Verdict; a rejection suspends a delegated unit. */
  readonly verdict: 'accepted' | 'rejected'
  /** Reviewer note. */
  readonly note?: string | undefined
}

/** Result of recording one sample verdict. */
export interface AutonomySampleVerdict {
  /** The reviewed item. */
  readonly review: AutonomySampleReview
  /** Suspension the verdict caused, or `null`. */
  readonly suspension: AutonomySuspension | null
}

/** What one audit entry records. */
export type AutonomyAuditEventKind =
  | 'promoted'
  | 'supervised'
  | 'suspended'
  | 'sample-planned'
  | 'sample-reviewed'
  | 'usage-recorded'
  | 'budget-checked'

/** Whether a cost figure is fully measured, partly measured, or absent. */
export type AutonomyUsageAvailability = 'measured' | 'partial' | 'unavailable'

/** One measured unit of work, with its real cost when the source reported one. */
export interface AutonomyUsageEntry {
  /** Tenant the work belongs to. */
  readonly tenantId: string
  /** Workspace the work ran in. */
  readonly spaceId: string
  /** Routine that ran. */
  readonly routineId: string
  /** Exact routine version. */
  readonly routineVersion: number
  /** Execution that ran it. */
  readonly executionId: string
  /** Step inside the execution. */
  readonly stepId: string
  /** Agent that produced the work. */
  readonly agentId: string
  /** Action type of the step. */
  readonly actionType: string
  /** Channel that started the work: dispatcher, inbound, manual, or shadow. */
  readonly source: AutonomyUsageSource
  /** ISO-8601 instant the work settled. */
  readonly at: string
  /** Real cost, or null when the source did not report one. Never zero as a stand-in. */
  readonly cost: number | null
  /** Currency of `cost`, or null. */
  readonly currency: string | null
  /** Tokens or other counted units, when the source reports them. */
  readonly units: number | null
  /** Unit of `units`, e.g. `tokens`. */
  readonly unit: string | null
}

/** Channel that started a measured unit of work. */
export type AutonomyUsageSource = 'dispatcher' | 'inbound' | 'manual' | 'shadow'

/** One usage record a producer writes. */
export interface AutonomyUsageInput {
  /** Tenant supplying the work. */
  readonly tenantId: string
  /** Workspace the work ran in. */
  readonly spaceId: string
  /** Routine that ran. */
  readonly routineId: string
  /** Exact routine version. */
  readonly routineVersion: number
  /** Execution that ran it. */
  readonly executionId: string
  /** Step inside the execution. */
  readonly stepId: string
  /** Agent that produced the work. */
  readonly agentId: string
  /** Action type of the step. */
  readonly actionType: string
  /** Channel that started the work. */
  readonly source: AutonomyUsageSource
  /** ISO-8601 instant the work settled; absent uses the current instant. */
  readonly at?: string | undefined
  /** Real cost, or null/absent when the source did not report one. */
  readonly cost?: number | null | undefined
  /** Currency of `cost`, or null. */
  readonly currency?: string | null | undefined
  /** Tokens or other counted units. */
  readonly units?: number | null | undefined
  /** Unit of `units`. */
  readonly unit?: string | null | undefined
}

/** Query one usage report answers. */
export interface AutonomyUsageQuery {
  /** Tenant of the work; a report never crosses tenants. */
  readonly tenantId: string
  /** Workspace to keep. */
  readonly spaceId?: string | undefined
  /** Routine to keep. */
  readonly routineId?: string | undefined
  /** Exact routine version to keep. */
  readonly routineVersion?: number | undefined
  /** Inclusive lower bound. */
  readonly from?: string | undefined
  /** Exclusive upper bound. */
  readonly until?: string | undefined
}

/** One spend group of a usage report. */
export interface AutonomyUsageGroup {
  /** Routine and version key, e.g. `routine@3`. */
  readonly key: string
  /** Known cost of the group, or null when no entry carried one. */
  readonly cost: number | null
  /** Entries in the group. */
  readonly entries: number
  /** True when at least one entry carried no cost. */
  readonly partial: boolean
}

/** What one usage report states. */
export interface AutonomyUsageSummary {
  /** Whether the cost is fully measured, partly measured, or absent. */
  readonly availability: AutonomyUsageAvailability
  /** Entries considered. */
  readonly entries: number
  /** Entries that carried a real cost. */
  readonly measured: number
  /** Entries that carried no cost. */
  readonly missing: number
  /** Known cost, or null when none was measured. Never zero as a stand-in. */
  readonly cost: number | null
  /** Currency of `cost`, or null when mixed or unknown. */
  readonly currency: string | null
  /** Configured limit, or null when no limit is configured. Never zero. */
  readonly limit: AutonomyBudget | null
  /** Workspace the report covers. */
  readonly spaceId: string | null
  /** Routine the report covers. */
  readonly routineId: string | null
  /** Version the report covers. */
  readonly routineVersion: number | null
  /** Window the report covers, or null. */
  readonly window: { readonly from: string; readonly until: string } | null
  /** Groups by routine and version. */
  readonly groups: readonly AutonomyUsageGroup[]
}

/** A configured monetary limit. */
export interface AutonomyBudget {
  /** Amount allowed. */
  readonly amount: number
  /** Currency of the amount. */
  readonly currency: string
}

/** One budget decision for a channel, preserving what was pending. */
export interface AutonomyBudgetDecision {
  /** Whether the work may proceed. */
  readonly allowed: boolean
  /** Configured limit, or null when none is configured. */
  readonly limit: AutonomyBudget | null
  /** Known spend at the decision, or null when no cost was measured. */
  readonly spent: number | null
  /** Remaining amount, or null when no limit or no measured cost exists. */
  readonly remaining: number | null
  /** Stable reason. */
  readonly reason: 'NO_LIMIT' | 'WITHIN_LIMIT' | 'LIMIT_EXCEEDED' | 'COST_UNAVAILABLE' | 'CURRENCY_MISMATCH'
  /** Pending work the caller passed; preserved whether allowed or not. */
  readonly pending: number
}

/** One append-only autonomy audit entry. */
export interface AutonomyAuditEvent {
  /** Entry id. */
  readonly id: string
  /** Unit the entry belongs to. */
  readonly unitId: string
  /** Tenant of the unit. */
  readonly tenantId: string
  /** Instant of the entry. */
  readonly at: string
  /** What happened. */
  readonly event: AutonomyAuditEventKind
  /** Identity that acted, or `automatic` when the service decided. */
  readonly actor: string
  /** Cause the operation recorded, or `null`. */
  readonly cause: string | null
  /** Item or period the operation names, or `null`. */
  readonly detail: string | null
  /** Numbers the operation was decided on. */
  readonly numbers: Readonly<Record<string, number>>
}
