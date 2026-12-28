# Changelog

All notable changes to this project will be documented in this file.

This project follows semantic versioning.

## [0.1.23] - 2026-12-29

### Changed

- Pin development and smoke-test dependencies to Pi SDK 1.10.0; keep the public
  peer dependency ranges unchanged.

## [0.1.22] - 2026-12-29

### Fixed

- Recover `grep` matches in files without an extension into `## Files involved`: a
  `path:line:` match whose path carries a separator (`src/Makefile:12:`,
  `scripts/pre-commit:3:`, `C:/Makefile:12:`) is now recorded, with the Windows drive
  prefix and the cwd-relative normalization unchanged. A dotless, separator-free token
  (`error:12:`) stays prose, and bare `find`/`ls` entries are left to the listing
  parser so filenames such as `scripts/job:12` keep their identity.

## [0.1.21] - 2026-12-29

### Fixed

- Stop reporting a prompt-generation failure as a clipboard failure in
  `/handoff:copy`: an error from `generatePrompt` that reaches the command handler
  (such as a provider with no usable API key, or a model/API failure escaping the
  interactive loader) now notifies `Handoff prompt generation failed: <message>`,
  so `Clipboard handoff failed:` stays reserved for the clipboard copy step and
  handoff context preparation. Interactive model failures caught inside the loader
  still show `Cancelled`, a missing model still shows `Select a model before
  running /handoff:copy`, and success, empty-conversation and no-UI notices are
  unchanged; the command still never throws out of its handler.

## [0.1.20] - 2026-12-09

### Changed

- State the release path once in the README `Release` section: publication stays
  a human-owned dispatch of the release and publish workflows described in
  `docs/release.md`, so the paragraph no longer names a prepared version that is
  not on npm and cannot go stale on the next bump.

## [0.1.19] - 2026-12-08

### Changed

- Refresh the README after the shipped releases: add the Publish and Trusted
  Publishing badges, pin the install example to the published npm version
  `0.1.18`, remove the scoped-package placeholder example, and replace the
  outdated "publication on hold" note with the actual release status and the
  human-owned dispatch step in `docs/release.md`.

## [0.1.18] - 2026-12-05

### Fixed

- Stop recording a search tool's directory root echoed in its result `details`: a
  directory-shaped `path`/`cwd`/`fullOutputPath` at the top level of `grep`, `find` or `ls`
  results is now skipped like the tool-call search root, so `## Files involved` lists the
  files a search matched instead of the directory that was searched. File paths and nested
  match entries in `details` stay recoverable.

## [0.1.17] - 2026-12-05

### Fixed

- Stop collapsing blank lines inside code fences when normalizing generated handoff
  prompts: blank runs in prose still collapse to one blank line, but the bytes between
  a fence's opening and closing lines (backtick and `~~~` fences, including nested
  fences) now survive verbatim, so pasted diffs and code snippets reach the clipboard
  unchanged.

## [0.1.16] - 2026-12-04

### Fixed

- Record an absolute Windows drive path recovered from `grep` output: a `C:/…` or `C:\…`
  match now lands in `## Files involved` instead of being dropped, so searches rooted
  outside the session directory are no longer lost on Windows hosts.

## [0.1.15] - 2026-12-03

### Changed

- Pin development and smoke-test dependencies to Pi SDK 1.6.0 and refresh the recorded
  `docs/pi-sdk-compatibility.md` / `docs/verification/pi-sdk-smoke.json` evidence; keep the
  public peer ranges unchanged.

### Fixed

- Show an error in the command UI when `/handoff:copy` cannot prepare the session context.
- Preserve inline `## Suggested skills` text when removing empty sections from generated handoff prompts.
- Stop listing `grep`'s search root as an observed file: a search tool's `path` argument is a
  root, so `## Files involved` now carries the files the search matched instead of the directory
  that was searched.

## [0.1.14] - 2026-11-07

### Changed

- Pin development and smoke-test dependencies to Pi SDK 1.5.0; keep the public peer ranges unchanged.

## [0.1.13] - 2026-10-16

### Changed

- Prepare Pi SDK 1.2.0 compatibility with exact development pins; public peer ranges stay unchanged.
- Hold automated release and npm publication pending a separately authorized protected release boundary. This version is prepared, not published.
## [0.1.13] - 2026-10-19

### Changed

- Reduce temporary array allocations when collecting handoff messages from session entries.
- Require an explicit workflow dispatch to release and publish the package.

## [0.1.12] - 2026-09-30

### Changed

- Update `@earendil-works/pi-*` dependencies to `0.99.1`.

## [0.1.11] - 2026-09-27

- chore: periodic patch bump after 7+ days without npm publish
## [0.1.10] - 2026-09-28

- chore: periodic patch bump after 7+ days without npm publish
## [0.1.9] - 2026-09-28

- chore: periodic patch bump after 7+ days without npm publish
## [0.1.8] - 2026-09-28

- chore: periodic patch bump after 7+ days without npm publish
## [0.1.7] - 2026-09-28

- chore: periodic patch bump after 7+ days without npm publish
## [0.1.6] - 2026-08-22

### Changed

- Merge the 2026-08-22 managed OSS dependency and maintenance PR batch.
## [0.1.5] - 2026-08-04

### Changed

- Add dotfield.xyz Discord community badge to README.
- Align README pinned install example with the released package version.
- Promote the 0.1.3 sponsor changelog entry and keep release docs in sync.
- Bump GitHub Actions `setup-node` to v7 in CI and publish workflows.
## [0.1.4] - 2026-07-21

### Changed

- Align CONTRIBUTING release push steps with the auto-release workflow.
- Add npm publish investigation notes and refresh ROADMAP maintenance direction.
## [0.1.3] - 2026-07-04

### Changed

- Add Buy Me a Coffee sponsor button to README and native GitHub funding link via `.github/FUNDING.yml`.
## [0.1.2] - 2026-06-17

### Changed

- Hardened `/handoff:copy` v1 flow with explicit clipboard-failure handling and regression tests for observed files and used-skill filtering.
- Added `ROADMAP.md` and aligned public docs with the shipped clipboard-first v1 state.
## [0.1.1] - 2026-06-09

### Changed

- `/handoff:copy` now writes a clipboard handoff immediately from the current conversation without asking for a separate next-session goal.
- Handoff prompt generation now infers the next task from unresolved conversation context and stays closer to the existing handoff-summary workflow.
## [0.1.0] - 2026-06-09

### Added

- `/handoff:copy` clipboard-first command scaffold and tracked-session handoff generation modules.
- Session-aware observed file and used-skill tracking for handoff prompt generation.
- Initial OSS bootstrap for `pi-handoff-clipboard`.
## Unreleased

