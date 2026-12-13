import path from "node:path";
import type { SessionEntry } from "@earendil-works/pi-coding-agent";
import { pushUnique } from "./unique-values.ts";

export const OBSERVED_FILES_ENTRY_TYPE = "pi-handoff-clipboard:observed-files";

export const TRACKED_TOOL_NAMES = new Set([
  "read",
  "write",
  "edit",
  "grep",
  "find",
  "ls",
  "find_files",
  "fff_multi_grep",
]);

// `find` and `ls` are Pi's read-only listing tools: their `path` argument is a
// search root or directory, and their text output is a bare entry per line.
const LISTING_TOOL_NAMES = new Set(["find", "ls"]);

// `grep`'s `path` argument is also a search root ("Directory or file to
// search"), so it is not recorded from the tool call either; the matched
// paths are recovered from its result text and details instead.
const SEARCH_ROOT_TOOL_NAMES = new Set(["grep", ...LISTING_TOOL_NAMES]);

type JsonRecord = Record<string, unknown>;

function toPosix(value: string): string {
  return value.replaceAll("\\", "/");
}

function looksLikePath(value: string): boolean {
  if (!value || value.length > 260) {
    return false;
  }

  if (/^https?:\/\//u.test(value)) {
    return false;
  }

  if (value.includes("\n")) {
    return false;
  }

  return (
    /^[a-zA-Z]:[\\/]/u.test(value) ||
    value.includes("/") ||
    value.includes("\\") ||
    /(^|\/)\.?[\w.-]+\.[a-zA-Z0-9]+$/u.test(value)
  );
}

function normalizeObservedPath(rawPath: string, cwd: string): string | undefined {
  const trimmed = rawPath.trim().replace(/^@/u, "");
  if (!looksLikePath(trimmed)) {
    return undefined;
  }

  if (path.isAbsolute(trimmed)) {
    const relative = path.relative(cwd, trimmed);
    if (relative && !relative.startsWith("..") && !path.isAbsolute(relative)) {
      return toPosix(relative);
    }

    return toPosix(path.normalize(trimmed));
  }

  const normalized = toPosix(path.normalize(trimmed));
  return normalized.replace(/^\.\//u, "");
}

// A search tool's result details echo the root it searched ("src/deep",
// "src/deep/") next to the matches. A directory-shaped scalar there is that
// root, not an observed file: it ends in a separator, or its last segment has
// no file extension.
function looksLikeDirectoryPath(value: string): boolean {
  const trimmed = value.trim().replace(/^@/u, "");
  if (/[\\/]$/u.test(trimmed)) {
    return true;
  }

  const lastSegment = toPosix(trimmed).split("/").pop() ?? "";
  return !lastSegment.includes(".");
}

function collectPathsFromUnknown(
  value: unknown,
  cwd: string,
  out: string[],
  seen: Set<string>,
  depth = 0,
  skipDirectoryRoots = false,
): void {
  if (depth > 4 || value === null || value === undefined) {
    return;
  }

  if (typeof value === "string") {
    pushUnique(out, seen, normalizeObservedPath(value, cwd));
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      collectPathsFromUnknown(item, cwd, out, seen, depth + 1, skipDirectoryRoots);
    }
    return;
  }

  if (typeof value !== "object") {
    return;
  }

  for (const [key, nested] of Object.entries(value as JsonRecord)) {
    if (["path", "file", "filePath", "fullOutputPath", "cwd"].includes(key) && typeof nested === "string") {
      // For the search-root tools, a directory-shaped `path`/`cwd`/`fullOutputPath`
      // at the top level of `details` is the echoed search root, mirroring the
      // tool-call exclusion. Nested entries (e.g. `matches`) name matched files
      // and stay recoverable.
      const isSearchRootEcho =
        skipDirectoryRoots &&
        depth === 0 &&
        ["path", "cwd", "fullOutputPath"].includes(key) &&
        looksLikeDirectoryPath(nested);
      if (!isSearchRootEcho) {
        pushUnique(out, seen, normalizeObservedPath(nested, cwd));
      }
      continue;
    }

    if (["paths", "files", "matches", "items", "readFiles", "modifiedFiles"].includes(key)) {
      collectPathsFromUnknown(nested, cwd, out, seen, depth + 1, skipDirectoryRoots);
      continue;
    }

    if (key === "text" || key === "content") {
      continue;
    }

    collectPathsFromUnknown(nested, cwd, out, seen, depth + 1, skipDirectoryRoots);
  }
}

function toBareListingEntry(line: string): string | undefined {
  const entry = line.trim();

  if (entry.length === 0) {
    return undefined;
  }

  // Directory entries ("src/"), lines with spaces, and prose or notice
  // sentences ("No files found matching pattern") are not observed files.
  if (entry.endsWith("/") || /\s/u.test(entry)) {
    return undefined;
  }

  return entry;
}

// The path of a `path:line:` match is a file when it ends in an extension
// ("src/a.ts:12:"). An extensionless file is a file too when it carries a
// separator and no space ("src/Makefile:12:", "scripts/pre-commit:3:"); a
// dotless separator-free token ("error:12:") and a prose prefix that merely
// contains a slash ("Found in src/deep: 12 matches") stay prose.
//
// This is checked here instead of in `looksLikePath` on purpose: the bare
// `find`/`ls` listing path shares that predicate, and widening it to accept
// extensionless matched file paths does not affect those paths.
function looksLikeMatchedFilePath(value: string): boolean {
  if (!value) {
    return false;
  }

  // A matched file path from grep has the form `path:line:` where the path
  // portion may or may not have an extension. If it has a separator and no
  // space, it is a file path candidate (covers extensionless files like
  // "Makefile" or "scripts/pre-commit" as well as dotted paths).
  const trimmed = value.trim();
  if (/\s/u.test(trimmed)) {
    return false;
  }

  // Has a drive prefix (e.g. "C:/" or "C:\") -> candidate file
  if (/^[a-zA-Z]:[\\/]/u.test(trimmed)) {
    return true;
  }

  // Has a leading slash or backslash -> candidate file
  if (/^[\\/]/u.test(trimmed)) {
    return true;
  }

  // Has a separator (slash or backslash) in the middle -> file path candidate
  // (e.g. "src/Makefile", "scripts/pre-commit")
  if (/[\\/]/u.test(trimmed)) {
    return true;
  }

  // Has a dot in the path portion -> file
  if (/\./u.test(trimmed)) {
    return true;
  }

  return false;
}

function collectPathsFromText(
  text: string,
  cwd: string,
  out: string[],
  seen: Set<string>,
  acceptBareEntries = false,
): void {
  // A Windows drive absolute path ("C:/…" or "C:\…") carries a colon of its own, so the
  // drive prefix is matched separately from the colon-free remainder of the path.
  // The path portion no longer requires a dot: extensionless files like Makefile
  // are also valid matched file paths.
  const lineMatchRegex = /^([a-zA-Z]:[\\/])?([^:\n]+):(\d+)(?::|\b)/u;
  let start = 0;

  while (start < text.length) {
    let end = text.indexOf("\n", start);
    if (end === -1) {
      end = text.length;
    }

    let line = text.slice(start, end);
    if (line.endsWith("\r")) {
      line = line.slice(0, -1);
    }
    start = end + 1;

    if (line.length === 0) {
      continue;
    }

    if (line.includes(":")) {
      line = line.trim();
      const match = line.match(lineMatchRegex);
      if (match?.[2] && looksLikeMatchedFilePath(match[2])) {
        pushUnique(out, seen, normalizeObservedPath(`${match[1] ?? ""}${match[2]}`, cwd));
        continue;
      }
    }

    if (acceptBareEntries) {
      pushUnique(out, seen, normalizeObservedPath(toBareListingEntry(line) ?? "", cwd));
    }
  }
}

export function extractObservedPathsFromToolCall(toolName: string, input: unknown, cwd: string): string[] {
  if (!TRACKED_TOOL_NAMES.has(toolName) || input === null || typeof input !== "object") {
    return [];
  }

  const paths: string[] = [];
  const seen = new Set<string>();
  const record = input as JsonRecord;
  const isSearchRootTool = SEARCH_ROOT_TOOL_NAMES.has(toolName);

  // For `grep`, `find` and `ls` the `path` argument is a search root, not an observed file.
  if (typeof record.path === "string" && !isSearchRootTool) {
    pushUnique(paths, seen, normalizeObservedPath(record.path, cwd));
  }

  if (Array.isArray(record.paths)) {
    for (const value of record.paths) {
      if (typeof value === "string") {
        pushUnique(paths, seen, normalizeObservedPath(value, cwd));
      }
    }
  }

  return paths;
}

export function extractObservedPathsFromToolResult(
  toolName: string,
  details: unknown,
  content: unknown,
  cwd: string,
): string[] {
  if (!TRACKED_TOOL_NAMES.has(toolName)) {
    return [];
  }

  const paths: string[] = [];
  const seen = new Set<string>();

  const acceptBareEntries = LISTING_TOOL_NAMES.has(toolName);

  collectPathsFromUnknown(details, cwd, paths, seen, 0, SEARCH_ROOT_TOOL_NAMES.has(toolName));

  if (Array.isArray(content)) {
    for (const block of content) {
      if (block && typeof block === "object" && "type" in block && block.type === "text" && "text" in block) {
        collectPathsFromText(String(block.text), cwd, paths, seen, acceptBareEntries);
      }
    }
  }

  return paths;
}

export function collectObservedFiles(branch: SessionEntry[], cwd: string): string[] {
  const paths: string[] = [];
  const seen = new Set<string>();

  for (const entry of branch) {
    if (entry.type === "custom" && entry.customType === OBSERVED_FILES_ENTRY_TYPE) {
      const maybePaths =
        typeof entry.data === "object" && entry.data !== null && "paths" in entry.data ? entry.data.paths : undefined;

      if (Array.isArray(maybePaths)) {
        for (const observedPath of maybePaths) {
          if (typeof observedPath === "string") {
            pushUnique(paths, seen, normalizeObservedPath(observedPath, cwd));
          }
        }
      }
      continue;
    }

    if (entry.type !== "message" || entry.message.role !== "toolResult") {
      continue;
    }

    const recovered = extractObservedPathsFromToolResult(
      entry.message.toolName,
      entry.message.details,
      entry.message.content,
      cwd,
    );

    for (const recoveredPath of recovered) {
      pushUnique(paths, seen, recoveredPath);
    }
  }

  return paths;
}
