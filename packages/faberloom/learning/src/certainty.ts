/**
 * Proposal certainty (F2.3 / A19): a deterministic, versioned estimate the
 * system computes from the size of the edit, the coverage of the case types it
 * touches, and the agreement with decisions already taken. It never asks the
 * model to score itself, never grants permission, and never promotes anything.
 *
 * Fewer than ten historical decisions in the cohort keep the needle grey with
 * its calculation and reasons visible; the human adjustment is stored apart and
 * calibrates a later proposal of the same cohort, within a bounded offset.
 * @module @deepseek-ai/dsh-faberloom-memory/src/certainty
 */

import type {
  CertaintyAdjustment,
  CertaintyEstimate,
  CertaintyFactor,
  CertaintyInput,
  CertaintyTone,
} from './types.ts'

/** Formula version this implementation signs. A change to weights bumps it. */
export const CERTAINTY_VERSION = 'certainty-v1'

/** Decisions a cohort needs before the needle stops being grey. */
export const CERTAINTY_DECISIONS_FOR_HISTORY = 10

/** Weight of each factor in `certainty-v1`. */
export const CERTAINTY_WEIGHTS = {
  'edit-size': 0.25,
  coverage: 0.45,
  agreement: 0.30,
} as const

/** Largest signed offset a human adjustment may add to a later estimate. */
export const CERTAINTY_CALIBRATION_BOUND = 20

/** Cohort identity of one estimate: the smallest population that shares it. */
export function certaintyCohortKey(input: CertaintyInput): string {
  return [
    input.tenantId ?? '',
    input.spaceId ?? '',
    input.routineId ?? '',
    input.routineVersion === undefined || input.routineVersion === null ? '' : String(input.routineVersion),
    input.agentId ?? '',
    input.actionType ?? '',
  ].join('\u0000')
}

/** Clamp one number to a closed range. */
function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value))
}

/** Round to one decimal so the panel and the audit read the same figure. */
function round(value: number): number {
  return Math.round(value * 10) / 10
}

/**
 * Average signed offset of the prior adjustments of one cohort.
 * @param adjustments - prior human adjustments, oldest or newest.
 * @param estimates - published percentage that each adjustment moved.
 * @returns a bounded signed offset, or 0 when no paired value exists.
 */
export function calibrationOf(
  adjustments: readonly { readonly value: number; readonly published: number | null }[],
): number {
  const deltas = adjustments
    .filter(entry => entry.published !== null)
    .map(entry => entry.value - (entry.published ?? 0))
  if (deltas.length === 0) return 0
  const average = deltas.reduce((total, delta) => total + delta, 0) / deltas.length
  return round(clamp(average, -CERTAINTY_CALIBRATION_BOUND, CERTAINTY_CALIBRATION_BOUND))
}

/**
 * Estimate one proposal's certainty without asking the model to score itself.
 * @param input - proposal identity, history size, edit size, coverage and agreement.
 * @param calibration - signed offset from prior human adjustments of the same cohort.
 * @param now - ISO-8601 instant the estimate is written.
 * @returns the estimate, with its factors and reasons.
 */
export function estimateCertainty(
  input: CertaintyInput,
  calibration = 0,
  now = new Date().toISOString(),
): CertaintyEstimate {
  // A missing or non-finite factor reads as no evidence, not as NaN.
  const safe = (value: number): number => Number.isFinite(value) ? value : 0
  // `editSize` is the share of the artifact the edit changes: a larger edit is
  // less certain, so the factor is its complement.
  const editSize = 1 - clamp(safe(input.editSize), 0, 1)
  const coverage = clamp(safe(input.coverage), 0, 1)
  const agreement = clamp(safe(input.agreement), 0, 1)
  const base = editSize * CERTAINTY_WEIGHTS['edit-size']
    + coverage * CERTAINTY_WEIGHTS.coverage
    + agreement * CERTAINTY_WEIGHTS.agreement
  const basePercent = round(clamp(base * 100, 0, 100))
  const hasHistory = input.decisions >= CERTAINTY_DECISIONS_FOR_HISTORY
  const calibrated = round(clamp(basePercent + calibration, 0, 100))
  const factors: CertaintyFactor[] = [
    {
      key: 'edit-size',
      value: editSize,
      weight: CERTAINTY_WEIGHTS['edit-size'],
      explanation: `tamaño de la edición ${String(Math.round((1 - editSize) * 100))} % (a menor edición, más certeza)`,
    },
    {
      key: 'coverage',
      value: coverage,
      weight: CERTAINTY_WEIGHTS.coverage,
      explanation: `cobertura de los tipos de caso ${String(Math.round(coverage * 100))} %`,
    },
    {
      key: 'agreement',
      value: agreement,
      weight: CERTAINTY_WEIGHTS.agreement,
      explanation: `coincidencia con decisiones ya tomadas ${String(Math.round(agreement * 100))} %`,
    },
  ]
  if (calibration !== 0) {
    factors.push({
      key: 'calibration',
      value: calibration,
      weight: 1,
      explanation: `calibración por ajustes humanos ${calibration > 0 ? '+' : ''}${String(calibration)} puntos`,
    })
  }
  const tone: CertaintyTone = hasHistory ? 'measured' : 'grey'
  const reasonParts = [
    hasHistory
      ? `historial ${String(input.decisions)} decisiones en la cohorte`
      : `sin historia: ${String(input.decisions)}/${String(CERTAINTY_DECISIONS_FOR_HISTORY)} decisiones, queda gris`,
    ...factors.map(factor => factor.explanation),
    `cálculo base ${String(basePercent)} %${hasHistory ? `, publicado ${String(calibrated)} %` : ''}`,
    `fórmula ${CERTAINTY_VERSION}; no usa autocalificación del modelo`,
  ]
  return {
    proposalId: input.proposalId,
    proposalVersion: input.proposalVersion ?? null,
    cohortKey: certaintyCohortKey(input),
    version: CERTAINTY_VERSION,
    decisions: input.decisions,
    basePercent,
    percent: hasHistory ? calibrated : null,
    tone,
    factors,
    reasons: reasonParts.join(' · '),
    estimatedAt: now,
  }
}

/**
 * Validate one human adjustment.
 * @param value - percentage the person chose.
 * @returns the value, 0..100, or throws.
 */
export function validateCertaintyAdjustment(value: number): number {
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new Error('faberloom: CERTAINTY_ADJUSTMENT_INVALID - the needle accepts 0..100')
  }
  return round(value)
}

/**
 * Build the record the panel reads: the estimate and the adjustment, apart.
 * @param estimate - published estimate.
 * @param adjustment - human adjustment, or null.
 * @returns the pair, with no computed field hidden.
 */
export function certaintyRecordOf(
  estimate: CertaintyEstimate,
  adjustment: CertaintyAdjustment | null,
): { estimate: CertaintyEstimate; adjustment: CertaintyAdjustment | null } {
  return { estimate, adjustment }
}
