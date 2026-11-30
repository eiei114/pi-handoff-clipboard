## Pi SDK 1.6.0 compatibility

Development and test dependencies pin the frozen SDK wave exactly:

- `@earendil-works/pi-agent-core`: `1.6.0`
- `@earendil-works/pi-ai`: `1.6.0`
- `@earendil-works/pi-coding-agent`: `1.6.0`
- `@earendil-works/pi-tui`: `1.6.0`

The public peer dependency ranges remain `*`. This extension uses `input`,
`tool_call`, and `tool_result` lifecycle events, `registerCommand`, the Pi AI
`complete` API, and the coding-agent clipboard/TUI helpers. TypeScript checking
and the actual Pi process smoke exercise those APIs on the frozen versions.

### 1.6.0 release-note review

The [Pi v1.6.0](https://github.com/earendil-works/pi/releases/tag/v1.6.0)
release notes were reviewed for this update. The single breaking change is in
extension components: `render()` now returns `readonly string[]`, and a
`Container` returns the same cached array while its children are unchanged, so
extensions that mutate render output in place — including `super.render()` in a
`Container` subclass or an embedded component's output — must copy it first
(issue [#9549](https://github.com/earendil-works/pi/issues/9549)).

This package does not touch that surface. It registers one command
(`handoff:copy`) through `pi.registerCommand` and never builds a component, a
`Container`, or a render array, so no render output is produced or mutated. The
only TUI object it constructs is `BorderedLoader`, which is passed to
`ctx.ui.custom` as an opaque value and is never subclassed or rendered by this
package. A repository-wide search at the pinned revision finds no `Container`
reference and no `.render(` call outside `node_modules`. The verified smoke
evidence in `docs/verification/pi-sdk-smoke.json` was recorded against this
revision and covers the interactive `ctx.ui.custom` path through the real
`/handoff:copy` command, so the absence is checked by execution as well as by
search.

Other 1.6.0 notes do not reach this package: the model, provider, `find` tool
pattern, session/resume, and `/reload` changes described in the release notes
affect areas this extension does not configure, and the removed APIs listed in
earlier notes were already unused here. No deprecated API identified in the
reviewed notes is used by this extension, so no speculative replacement was
made.

### Functional smoke

`npm run ci:smoke` runs the documented CI checks and `npm run smoke:pi` against
the actual locally installed Pi 1.6.0 CLI and this repository's extension. The
harness uses an isolated `PI_CODING_AGENT_DIR` and a deterministic loopback
OpenAI-compatible stream; it makes no external or paid model requests. It checks extension registration,
`/handoff:copy` success and the handled empty-session error path, a second real
Pi process's registration/feature response/shutdown, and native shell startup.
The Windows smoke verifies the generated clipboard content and restores the
previous plain-text clipboard state; Linux headless runs assert the actual OSC 52
payload. The Linux child clears inherited display/Termux variables so CI runners
with a display variable still exercise that deterministic headless path; the
host environment is not modified. Its Linux RPC check reads OSC 52 from both
stdout and stderr because Pi's non-interactive output guard redirects extension
stdout to stderr while keeping RPC frames on the raw stdout stream. Non-text
Windows clipboard formats are never overwritten.

The harness derives its expected SDK versions from `package.json`
`devDependencies`, so a pin move alone cannot turn the smoke red; the recorded
report is what keeps the committed evidence bound to the actual pins. This
revision records the 1.6.0 run, with the `host_shell` case read from the real
Pi CLI process version rather than copied from the earlier 1.5.0 record.

Normal smoke runs do not modify the tracked report. After a successful run,
explicitly record its output with:

```sh
npm run smoke:pi -- --record
```

The committed evidence at `docs/verification/pi-sdk-smoke.json` uses
`pi-sdk-behavior-v2`. Parser regressions require the actual reload-process
feature response and intentionally reject missing responses; they supplement,
not replace, execution of the real Pi host.
