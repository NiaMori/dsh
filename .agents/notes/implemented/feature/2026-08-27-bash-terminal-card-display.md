# Agent Note: Expandable bash terminal card in the web tool row

Status: implemented

[中文](2026-08-27-bash-terminal-card-display.zh.md) | English

## Problem

The web chat's keyed `bash` tool row collapsed to one summary line, and its expanded terminal card truncated long commands with an ellipsis, rendered every output line into the DOM for pathological output, and showed no readable duration or settled status outside the terminal's exit pill. A long `bash` command therefore had no complete input view, very large output could dominate the message flow, and readers could not see how long a call took without leaving the conversation.

## Decision

`BashRow` (`packages/client/ui-tool/src/client/tool/toolviews/bash-sample.tsx`) now expands into a terminal-style card with these facts visible:

- The whole summary row remains the expand toggle; the settled wall duration (`tool/result` time minus the paired `tool/call` time) also rides the collapsed row outside the ellipsized command summary.
- `TerminalBlock` renders the command with soft wrapping (`white-space: pre-wrap; overflow-wrap: anywhere`) so the full command is visible inside the banner's vertical scroll instead of being cut with an ellipsis. This is the shared primitive's behavior, so every terminal card benefits.
- Output is mounted with `BASH_TERMINAL_MAX_LINES = 200`. Results up to the cap render whole; larger results start as a bounded head/tail slice with TerminalBlock's existing "expand the rest" control, and the expanded DOM is opt-in. The output scroller is raised from 224px to 320px.
- A meta row under the card shows the readable state (`running`, `failed`, `stopped`, or `done`) and the localized duration.
- The complete recorded args are available under a native `details` disclosure labeled `bash.input`, with the same pre-wrap + bounded-scroll treatment as the IN/OUT fallback.
- The generic IN/OUT fallback for execution errors keeps its behavior and gains the same status/duration meta row.

Localized copy is the existing `duration.*` keys plus two new conversation keys, `bash.duration` (`用时 {duration}` / `Ran {duration}`) and `bash.input` (`完整输入` / `Full input`).

## Alternatives considered

- **Keep `maxLines={Infinity}` and only raise the CSS max-height.** The user can scroll, but every line of a very large output is parsed and mounted immediately; the finite cap plus explicit expand makes pathological output opt-in instead.
- **Build a separate community plugin over `tool.call.toolview`.** The shipped keyed `bash` registrant already owns that seat; a second plugin would shadow it and fork the bash row's interaction model.
- **Render the full args as an always-open JSON section.** Complete input becomes visible with no extra click, but it duplicates the terminal command and makes ordinary cards tall; a `details` disclosure keeps the complete data one click away without crowding the terminal.
- **Show duration only while expanded.** The collapsed row already shows the state dot; adding duration there keeps timing readable during a scan without expanding.

## Consequences

Long bash commands are fully readable inside the terminal banner, and very long output can no longer mount unbounded DOM in the chat row: results over 200 lines start collapsed to head/tail and expand only on request. Bash calls now display readable status and duration on both the collapsed and expanded row. The shared `TerminalBlock` command-wrap change also fixes the same truncation for `terminal_send`, persistent bash/pwsh, and any third-party terminal presenter.

The behavior is pinned by `packages/client/ui-tool/tests/terminal-card.client.spec.tsx` (duration/status meta, 205-line head/tail cap, complete-args disclosure) and the existing focused client suites. No model-visible text, session event, or wire format changes.
