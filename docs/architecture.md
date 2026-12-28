# Architecture

This document describes the data flow behind `/handoff:copy`.

## End-to-end flow

1. The command handler in `lib/handoff-copy-command.ts` reads the current session branch with `ctx.sessionManager.getBranch()`.
2. `getHandoffMessages(branch)` from `lib/session-context.ts` converts the branch into conversation messages. It keeps the latest compaction summary and the entries retained after compaction, so the handoff represents the current context. The messages are converted with `convertToLlm` and serialized with `serializeConversation`.
3. The same branch supplies the session metadata used to enrich the prompt:
   - `collectObservedFiles(branch, ctx.cwd)` gathers files observed by tracked tools.
   - `collectUsedSkills(branch)` gathers explicitly invoked skills.
4. The extension's `generatePrompt` function in `extensions/index.ts` sends the serialized conversation, observed files, and suggested skills to `buildGenerationMessage` and the handoff model. The result is normalized by `normalizeGeneratedPrompt`.
5. If generation is not cancelled, `copyToClipboard(prompt)` copies the generated handoff prompt to the clipboard. The command then notifies the user of success or failure.

Failure notices are labelled by cause. A missing model is rejected before generation with `Select a model before running /handoff:copy`, and an error from `generatePrompt` that reaches the command handler — such as `No API key for <provider>` thrown in `extensions/index.ts` — is reported as `Handoff prompt generation failed: <message>` (`PROMPT_GENERATION_FAILED_PREFIX`). Model failures caught inside the interactive loader resolve as `Cancelled`. `Clipboard handoff failed: <message>` (`CLIPBOARD_HANDOFF_FAILED_PREFIX`) covers the rest of the flow: handoff context preparation and the clipboard copy itself. The command never throws out of the handler.

## Observed-file tracking and recovery

`extensions/index.ts` listens for both `tool_call` and `tool_result` events. When a tracked event yields paths, it appends a custom session entry with:

```ts
OBSERVED_FILES_ENTRY_TYPE // "pi-handoff-clipboard:observed-files"
{ toolName, paths }
```

`collectObservedFiles` reads these custom entries first. This is the primary record and also provides recovery for sessions recorded by the extension before compaction. For older or compacted branches where the custom entry is unavailable, it scans `toolResult` messages and recovers paths from their `details` and text content.

The tracked tool names are defined by `TRACKED_TOOL_NAMES` in `lib/observed-files.ts`:

- `read`
- `write`
- `edit`
- `grep`
- `find`
- `ls`
- `find_files`
- `fff_multi_grep`

These are Pi's built-in file tools (`read`, `write`, `edit`, `grep`, `find`, `ls`) plus the
`find_files` / `fff_multi_grep` search tools. `bash` and `powershell` stay untracked because their
output cannot be attributed to files reliably.

Text recovery has two shapes:

- `grep` output is read as `path:line:` matches only, so prose is never treated as a path. The match
  path counts as a file when it ends in an extension (`src/a.ts:12:`) or, for a file without an
  extension, when its complete path carries a separator and no space (`src/Makefile:12:`,
  `scripts/pre-commit:3:`, `C:/Makefile:12:`). A dotless, separator-free token (`error:12:`) and a
  prose prefix that merely contains a slash (`Found in src/deep: 12 matches`) are ignored.
- `find` and `ls` output is read as bare one-per-line entries. Entries ending in `/` (directories),
  lines containing spaces, and prose such as `No files found matching pattern` are ignored. A bare
  extensionless entry without a separator (`Makefile`) stays unrecovered on purpose: that shape
  shares `looksLikePath` with every other recorded value, and relaxing the predicate would also
  admit prose tokens. Bare entries are not re-parsed as `path:line:` matches, so a filename with a
  numeric colon suffix (`scripts/job:12`) keeps its full name.

The `path` argument of `grep`, `find` and `ls` is a search root (a directory, or for `grep` possibly a
file), so it is not recorded as an observed file; the file paths that come back in their results are.
A directory root echoed at the top level of a search tool's result `details` (`path`, `cwd`,
`fullOutputPath`) is skipped the same way: a value ending in a separator, or whose last segment has
no file extension, is treated as a directory, while file paths and nested match entries stay
recoverable.

Paths are normalized relative to `ctx.cwd`, deduplicated, and treated as authoritative input to prompt generation; the model must not invent additional files.

## Skill tracking

On `input`, the extension uses `parseSkillCommand` to recognize explicit skill invocations and appends `SKILL_USAGE_ENTRY_TYPE` entries. `collectUsedSkills` reads those entries (and compatible user messages), deduplicates the names, and passes them to `generatePrompt`. The generated prompt omits `## Suggested skills` when the list is empty.
