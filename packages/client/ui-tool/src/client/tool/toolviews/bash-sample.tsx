// Bash toolview registrant: third-party posture over the keyed toolview hole
// (ctx.slots.register + ToolRowProps only — never imports the chat domain).
// Product chrome matches ToolRow / Think (figma: Bash · {description}).
//
// A bash call normally declares the terminal render intent, so this row renders
// the command's own output through TerminalBlock. Execution failures that
// settle without terminal material use the bounded generic IN/OUT fallback.
// Both paths are expand-gated: the whole summary row is the toggle (click /
// Enter / Space, icon→chevron hover preview; the summary stays inline while
// open). The expanded terminal keeps the command fully visible, caps very long
// output behind TerminalBlock's head/tail + expand-all control, and shows the
// settled run status and wall duration plus the complete recorded args. An
// error row's collapsed summary is the failure's first line in the error color.

import { useState, type KeyboardEvent } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import clsx from 'clsx'
import {
  IconApiOutline14, IconChevronDownOutline14, IconInspectOutline12, StateDot, TerminalBlock,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import type { ToolCallViewProps } from '../../contract/slots.ts'
import { terminalBlockLabels, terminalCardModel, terminalFailed } from '../models/terminal-card-model.ts'
import { toolRowModel, type ToolCallBlock, type ToolRowState } from '../models/tool-call-model.ts'
import { CONVERSATION_NS as NS } from '../../locale.ts'
import css from './bash-sample.module.css'

/**
 * Output lines rendered before TerminalBlock collapses the middle. A very long
 * command result therefore mounts with a bounded head/tail slice and one
 * explicit "expand the rest" control; shorter results render whole. The value
 * is deliberately well above the primitive's default so ordinary commands no
 * longer read as truncated while pathological output still cannot dominate the
 * message flow.
 */
export const BASH_TERMINAL_MAX_LINES = 200

/** Bash row props: the toolview runtime share plus the standard locale seat. */
type BashRowProps = ToolCallViewProps & PropsLocale<'conversation'>

function leadingFor(state: ToolRowState) {
  switch (state) {
    case 'error': return <StateDot state="error" />
    case 'stopped': return <StateDot state="warning" />
    // Running keeps the icon — the row sweep carries the in-flight signal.
    default: return <IconApiOutline14 size={14} />
  }
}

/** Visually hidden status — StateDot is aria-hidden; AT needs a text label. */
function stateStatus(state: ToolRowState, t: BashRowProps['t']): string | null {
  switch (state) {
    case 'running': return t('bash.running')
    case 'error': return t('bash.failed')
    case 'stopped': return t('bash.stopped')
    default: return null
  }
}

/**
 * Settled wall duration for a call whose paired start is still in-window.
 * Running calls and window-truncated results carry no duration, and a negative
 * clock skew clamps to zero rather than rendering a negative label.
 * @param block - running or settled bash call slice.
 * @returns elapsed milliseconds, or null when one timestamp is absent.
 */
function settledDurationMs(block: ToolCallBlock): number | null {
  if (!('kind' in block) || block.callTime === null) return null
  return Math.max(0, block.time - block.callTime)
}

/**
 * Localized bash duration with one decimal below ten seconds and whole seconds
 * from there — bash calls are usually sub-second, where flooring to `0秒`
 * would hide the signal the meta row exists to show.
 * @param ms - non-negative elapsed milliseconds.
 * @param t - conversation locale seat.
 * @returns localized duration text.
 */
function formatBashDuration(ms: number, t: BashRowProps['t']): string {
  const seconds = Math.max(0, ms) / 1000
  if (seconds < 60) {
    const value = seconds < 10 ? String(Math.round(seconds * 10) / 10) : String(Math.round(seconds))
    return t('duration.seconds', { seconds: value })
  }
  const minutes = Math.floor(seconds / 60)
  const rest = String(Math.floor(seconds % 60)).padStart(2, '0')
  return t('duration.minutes', { minutes, seconds: rest })
}

/** Visible status text for the expanded meta row; the collapsed row keeps the dot/aria label only. */
function visibleStatus(state: ToolRowState, t: BashRowProps['t']): string {
  switch (state) {
    case 'running': return t('bash.running')
    case 'error': return t('bash.failed')
    case 'stopped': return t('bash.stopped')
    default: return t('terminal.done')
  }
}

/**
 * Bash row: icon + Bash · {description} in the shared ToolRow chrome, the
 * whole row toggling the command's terminal or generic error card (ToolRow's unified
 * expand interaction, replicated locally per the registrant posture).
 */
export function BashRow({ toolName, block, sessionId, useSessions, inspect, t }: BashRowProps) {
  const model = toolRowModel(toolName, block)
  // Session workspace root: the terminal view's cwd resolves against it (an
  // omitted workdir IS the workspace), which the pure presenter cannot do.
  const cwd = useSessions(list => list.byId[sessionId]?.cwd)
  const terminal = terminalCardModel(block, cwd)
  // A failing exit status is the terminal card's own error signal (the call
  // itself settles isError:false), surfaced as the row's red state dot.
  const state = model.state === 'ok' && terminal !== null && terminalFailed(terminal)
    ? 'error'
    : model.state
  const status = stateStatus(state, t)
  const [expanded, setExpanded] = useState(false)
  // Execution failures (for example cancellation before the process reports a
  // terminal result) use the generic presenter. Keep their recorded args and
  // full error reachable instead of collapsing the row to the first line.
  const genericError = terminal === null
    && model.state === 'error'
    && (model.body !== null || model.output !== null)
  const expandable = terminal !== null || genericError
  const open = expanded && expandable
  const failureLine = model.state === 'error' ? model.errorSummary : null
  const durationMs = settledDurationMs(block)
  const durationText = durationMs === null
    ? null
    : t('bash.duration', { duration: formatBashDuration(durationMs, t) })
  const statusLabel = visibleStatus(state, t)
  const toggleExpand = () => {
    setExpanded(v => !v)
  }
  const toggleFromKeyboard = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!expandable || (event.key !== 'Enter' && event.key !== ' ')) return
    event.preventDefault()
    toggleExpand()
  }
  const leading = open
    ? <IconChevronDownOutline14 className={css.chevron} />
    : expandable
      ? (
        <>
          <span className={css.iconIdle}>{leadingFor(state)}</span>
          <IconChevronDownOutline14 className={clsx(css.chevron, css.chevronHover)} />
        </>
      )
      : leadingFor(state)
  return (
    <div className={css.card}>
      <div
        className={css.root}
        data-sample="bash"
        data-variant="bash"
        data-state={state}
        data-expandable={expandable || undefined}
        role={expandable ? 'button' : undefined}
        tabIndex={expandable ? 0 : undefined}
        aria-expanded={expandable ? open : undefined}
        onClick={expandable ? toggleExpand : undefined}
        onKeyDown={expandable ? toggleFromKeyboard : undefined}
      >
        <span className={css.leading}>{leading}</span>
        {status !== null && <span className={css.visuallyHidden}>{status}</span>}
        <span className={css.title}>{model.title}</span>
        <span className={css.sep} aria-hidden />
        {/* The terminal presenter's description is the contractual
            above-card summary; a failure's first line outranks both. */}
        <span className={clsx(css.summary, failureLine !== null && css.errorSummary)}>
          {failureLine ?? terminal?.description ?? model.summary}
        </span>
        {durationText !== null && (
          <>
            <span className={css.sep} aria-hidden />
            <span className={css.duration}>{durationText}</span>
          </>
        )}
      </div>
      {open && (
        /* Same hover-Inspect posture as ToolRow's expanded body, replicated
           locally per the registrant posture. */
        <div className={css.bodyWrap}>
          {terminal !== null
            ? (
              <div className={css.terminalWrap}>
                <TerminalBlock
                  {...terminal.card}
                  maxLines={BASH_TERMINAL_MAX_LINES}
                  labels={terminalBlockLabels(t)}
                  className={css.terminal}
                />
                <div className={css.metaBar} data-bash-meta="">
                  <span className={css.metaStatus} data-state={state}>{statusLabel}</span>
                  {durationText !== null && (
                    <>
                      <span className={css.metaSep} aria-hidden />
                      <span className={css.metaDuration}>{durationText}</span>
                    </>
                  )}
                </div>
                {model.body !== null && (
                  <details className={css.inputDetails}>
                    <summary className={css.inputSummary}>{t('bash.input')}</summary>
                    <pre className={css.inputText}>{model.body}</pre>
                  </details>
                )}
              </div>
            )
            : (
              <>
                <div className={css.ioCard}>
                  {model.body !== null && (
                    <div className={css.ioSection}>
                      <span className={css.ioLabel}>IN</span>
                      <span className={css.ioText}>{model.body}</span>
                    </div>
                  )}
                  {model.body !== null && model.output !== null && (
                    <span className={css.ioDivider} aria-hidden />
                  )}
                  {model.output !== null && (
                    <div className={css.ioSection}>
                      <span className={css.ioLabel}>OUT</span>
                      <span className={css.ioText} data-error>
                        {model.output}
                      </span>
                    </div>
                  )}
                </div>
                <div className={css.metaBar} data-bash-meta="">
                  <span className={css.metaStatus} data-state={state}>{statusLabel}</span>
                  {durationText !== null && (
                    <>
                      <span className={css.metaSep} aria-hidden />
                      <span className={css.metaDuration}>{durationText}</span>
                    </>
                  )}
                </div>
              </>
            )}
          {inspect !== undefined && (
            <button type="button" className={css.inspectButton} onClick={inspect}>
              <IconInspectOutline12 />
              Inspect
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * The sample as a plain registrant plugin. Slot injection follows the chat
 * toolview declaration across independent activation and reload lifetimes.
 */
export const bashToolviewSample = {
  name: 'bash-toolview-sample',
  inject: ['slots'],
  /**
   * Register the bash row into the Tool-owned keyed view slot.
   * @param ctx - registrant context (disposal rides ctx.effect inside slots.register).
   */
  apply(ctx: Context): void {
    ctx.slots.inject('tool.call.toolview', () =>
      ctx.slots.register({ name: 'tool.call.toolview', key: 'bash', locale: NS }, BashRow))
  },
}
