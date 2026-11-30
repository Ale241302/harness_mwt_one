/**
 * Compatibility re-export: the approval minimum now lives in the board, the
 * operation that approves. The view consumes it from
 * `@deepseek-ai/dsh-faberloom-board`; this module keeps the view-local import
 * path for its tests.
 * @module @deepseek-ai/dsh-faberloom-view/approval
 */

export * from '@deepseek-ai/dsh-faberloom-board'
