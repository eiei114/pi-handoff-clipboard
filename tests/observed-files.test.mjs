import assert from "node:assert/strict";
import nodePath from "node:path";
import test from "node:test";

const {
  collectObservedFiles,
  extractObservedPathsFromToolCall,
  extractObservedPathsFromToolResult,
  OBSERVED_FILES_ENTRY_TYPE,
} = await import("../lib/observed-files.ts");

test("extractObservedPathsFromToolCall captures direct file paths", () => {
  const result = extractObservedPathsFromToolCall("read", { path: "src/index.ts" }, "C:/repo");
  assert.deepEqual(result, ["src/index.ts"]);
});

test("extractObservedPathsFromToolResult recovers file matches from details and text", () => {
  const result = extractObservedPathsFromToolResult(
    "grep",
    { matches: [{ path: "src/lib/file.ts" }] },
    [{ type: "text", text: "src/lib/other.ts:14: match" }],
    "C:/repo",
  );

  assert.deepEqual(result, ["src/lib/file.ts", "src/lib/other.ts"]);
});

test("extractObservedPathsFromToolResult recovers a find output list of bare paths", () => {
  const result = extractObservedPathsFromToolResult(
    "find",
    undefined,
    [{ type: "text", text: "src/index.ts\nsrc/lib/shorten.ts" }],
    "C:/repo",
  );

  assert.deepEqual(result, ["src/index.ts", "src/lib/shorten.ts"]);
});

test("extractObservedPathsFromToolResult keeps find files and drops directory entries", () => {
  const result = extractObservedPathsFromToolResult(
    "find",
    undefined,
    [{ type: "text", text: "./src/lib/plain.ts\ndocs/\n" }],
    "C:/repo",
  );

  assert.deepEqual(result, ["src/lib/plain.ts"]);
});

test("extractObservedPathsFromToolResult recovers an ls entry list with a directory entry", () => {
  const result = extractObservedPathsFromToolResult(
    "ls",
    undefined,
    [{ type: "text", text: "src/\npackage.json\nREADME.md\n.git/" }],
    "C:/repo",
  );

  assert.deepEqual(result, ["package.json", "README.md"]);
});

test("extractObservedPathsFromToolResult resolves absolute listing entries against cwd", () => {
  const cwd = nodePath.resolve(nodePath.parse(process.cwd()).root, "repo");
  const inside = nodePath.join(cwd, "lib", "observed-files.ts");
  const outside = nodePath.resolve(nodePath.parse(cwd).root, "other-root", "outside.ts");
  const text = [inside, outside].map((entry) => entry.split(nodePath.sep).join("/")).join("\n");

  assert.deepEqual(extractObservedPathsFromToolResult("find", undefined, [{ type: "text", text }], cwd), [
    "lib/observed-files.ts",
    outside.split(nodePath.sep).join("/"),
  ]);
});

test("extractObservedPathsFromToolResult deduplicates listing entries", () => {
  const result = extractObservedPathsFromToolResult(
    "find",
    undefined,
    [{ type: "text", text: "src/index.ts\n./src/index.ts\nsrc/index.ts" }],
    "C:/repo",
  );

  assert.deepEqual(result, ["src/index.ts"]);
});

test("extractObservedPathsFromToolResult ignores listing prose and notice lines", () => {
  const result = extractObservedPathsFromToolResult(
    "find",
    undefined,
    [
      {
        type: "text",
        text: "No files found matching pattern\n\n[1000 results limit reached. Use limit=2000 for more, or refine pattern]",
      },
    ],
    "C:/repo",
  );

  assert.deepEqual(result, []);
});

test("extractObservedPathsFromToolResult ignores listing output with no path shape", () => {
  const result = extractObservedPathsFromToolResult(
    "ls",
    undefined,
    [{ type: "text", text: "(empty directory)" }],
    "C:/repo",
  );

  assert.deepEqual(result, []);
});

test("extractObservedPathsFromToolResult does not treat grep prose as bare paths", () => {
  const result = extractObservedPathsFromToolResult(
    "grep",
    {},
    [{ type: "text", text: "Found 3 matches\npackage.json" }],
    "C:/repo",
  );

  assert.deepEqual(result, []);
});

test("extractObservedPathsFromToolCall ignores a directory path argument for listing tools", () => {
  assert.deepEqual(extractObservedPathsFromToolCall("find", { pattern: "*.ts", path: "src" }, "C:/repo"), []);
  assert.deepEqual(extractObservedPathsFromToolCall("ls", { path: "docs" }, "C:/repo"), []);
});

test("extractObservedPathsFromToolCall ignores grep's directory search root", () => {
  assert.deepEqual(extractObservedPathsFromToolCall("grep", { pattern: "TODO", path: "src/lib" }, "C:/repo"), []);
});

test("extractObservedPathsFromToolCall ignores grep's file path argument; results still recover it", () => {
  assert.deepEqual(extractObservedPathsFromToolCall("grep", { pattern: "TODO", path: "src/lib/file.ts" }, "C:/repo"), []);
  assert.deepEqual(
    extractObservedPathsFromToolResult("grep", {}, [{ type: "text", text: "src/lib/file.ts:3: TODO match" }], "C:/repo"),
    ["src/lib/file.ts"],
  );
});

test("extractObservedPathsFromToolResult ignores a directory search root echoed in details", () => {
  for (const toolName of ["grep", "find", "ls"]) {
    assert.deepEqual(extractObservedPathsFromToolResult(toolName, { path: "src/deep" }, [], "/repo"), []);
    assert.deepEqual(extractObservedPathsFromToolResult(toolName, { path: "src/deep/" }, [], "/repo"), []);
    assert.deepEqual(extractObservedPathsFromToolResult(toolName, { cwd: "/repo" }, [], "/repo"), []);
  }
});

test("extractObservedPathsFromToolResult keeps a file path echoed in search-tool details", () => {
  for (const toolName of ["grep", "find", "ls"]) {
    assert.deepEqual(extractObservedPathsFromToolResult(toolName, { path: "src/deep/a.ts" }, [], "/repo"), [
      "src/deep/a.ts",
    ]);
  }
});

test("extractObservedPathsFromToolResult keeps nested match files while dropping the details search root", () => {
  assert.deepEqual(
    extractObservedPathsFromToolResult("grep", { path: "src/deep", matches: [{ path: "bin/cli" }] }, [], "/repo"),
    ["bin/cli"],
  );
});

test("extractObservedPathsFromToolResult leaves read, write and edit details untouched", () => {
  for (const toolName of ["read", "write", "edit"]) {
    assert.deepEqual(extractObservedPathsFromToolResult(toolName, { path: "src/a.ts" }, [], "/repo"), ["src/a.ts"]);
  }

  assert.deepEqual(extractObservedPathsFromToolResult("read", { path: "src/deep" }, [], "/repo"), ["src/deep"]);
});

test("extractObservedPathsFromToolCall still captures the interactive tools' path argument", () => {
  assert.deepEqual(extractObservedPathsFromToolCall("read", { path: "src/index.ts" }, "C:/repo"), [
    "src/index.ts",
  ]);
  assert.deepEqual(extractObservedPathsFromToolCall("fff_multi_grep", { paths: ["src/a.ts"] }, "C:/repo"), [
    "src/a.ts",
  ]);
  assert.deepEqual(extractObservedPathsFromToolCall("find_files", { path: "src/b.ts" }, "C:/repo"), [
    "src/b.ts",
  ]);
});

test("collectObservedFiles returns empty list when no tracked evidence exists", () => {
  assert.deepEqual(extractObservedPathsFromToolResult("bash", {}, [{ type: "text", text: "src/a.ts" }], "C:/repo"), []);
  assert.deepEqual(
    extractObservedPathsFromToolResult("powershell", {}, [{ type: "text", text: "src/a.ts" }], "C:/repo"),
    [],
  );
  collectObservedFilesEmpty();
});

function collectObservedFilesEmpty() {
  const result = collectObservedFiles(
    [
      {
        type: "message",
        id: "1",
        parentId: null,
        timestamp: "2026-06-09T00:00:00.000Z",
        message: {
          role: "toolResult",
          toolName: "bash",
          content: [{ type: "text", text: "src/index.ts:1: output" }],
          timestamp: 1,
        },
      },
    ],
    "C:/repo",
  );

  assert.deepEqual(result, []);
}

test("extractObservedPathsFromToolResult scans CRLF grep output without splitting lines", () => {
  const result = extractObservedPathsFromToolResult(
    "grep",
    {},
    [{ type: "text", text: "src/a.ts:1: match\r\nsrc/b.ts:2: match" }],
    "C:/repo",
  );

  assert.deepEqual(result, ["src/a.ts", "src/b.ts"]);
});

test("extractObservedPathsFromToolResult records a Windows drive absolute grep path like the tool-call side", () => {
  const drivePath = "C:/repo/src/a.ts";
  const result = extractObservedPathsFromToolResult(
    "grep",
    {},
    [{ type: "text", text: `${drivePath}:12:const x = 1;` }],
    "C:/repo",
  );

  // On a Windows host the drive path is inside cwd and is recorded relative to it;
  // on other hosts it stays as written. Either way it matches the tool-call side.
  assert.deepEqual(result, extractObservedPathsFromToolCall("read", { path: drivePath }, "C:/repo"));
  assert.match(result[0], /(?:^|\/)src\/a\.ts$/u);
});

test("extractObservedPathsFromToolResult records Windows drive paths outside cwd with both separators", () => {
  const result = extractObservedPathsFromToolResult(
    "grep",
    {},
    [{ type: "text", text: "D:/other/b.ts:7: match\r\nD:\\other\\c.ts:8: match" }],
    "C:/repo",
  );

  assert.deepEqual(result, ["D:/other/b.ts", "D:/other/c.ts"]);
});

test("extractObservedPathsFromToolResult recovers extensionless grep matches that carry a separator", () => {
  for (const cwd of ["/repo", "C:/repo"]) {
    const result = extractObservedPathsFromToolResult(
      "grep",
      {},
      [{ type: "text", text: "src/Makefile:12: target: build\nscripts/pre-commit:3: exit 1" }],
      cwd,
    );

    assert.deepEqual(result, ["src/Makefile", "scripts/pre-commit"]);
  }
});

test("extractObservedPathsFromToolResult recovers an extensionless grep match written with backslashes", () => {
  const result = extractObservedPathsFromToolResult(
    "grep",
    {},
    [{ type: "text", text: "src\\Makefile:12: target: build" }],
    "C:/repo",
  );

  assert.deepEqual(result, ["src/Makefile"]);
});

test("extractObservedPathsFromToolResult recovers drive-root extensionless grep matches", () => {
  for (const matchedPath of ["C:/Makefile", "C:\\Makefile"]) {
    const result = extractObservedPathsFromToolResult(
      "grep",
      {},
      [{ type: "text", text: `${matchedPath}:12: target: build` }],
      "C:/repo",
    );

    assert.deepEqual(result, ["C:/Makefile"]);
  }
});

test("extractObservedPathsFromToolResult resolves an absolute extensionless grep match against cwd", () => {
  const cwd = nodePath.resolve(nodePath.parse(process.cwd()).root, "repo");
  const inside = nodePath.join(cwd, "Makefile");
  const text = `${inside.split(nodePath.sep).join("/")}:12: target: build`;

  assert.deepEqual(extractObservedPathsFromToolResult("grep", {}, [{ type: "text", text }], cwd), ["Makefile"]);
});

test("extractObservedPathsFromToolResult still ignores dotless separator-free prose in grep output", () => {
  const text = [
    "error:12: something",
    "Makefile:12: target: build",
    "Found in src/deep: 12 matches",
    "See docs/guide: 3 notes",
  ].join("\n");

  assert.deepEqual(extractObservedPathsFromToolResult("grep", {}, [{ type: "text", text }], "C:/repo"), []);
});

test("extractObservedPathsFromToolResult leaves the bare listing path unchanged for extensionless entries", () => {
  const result = extractObservedPathsFromToolResult(
    "find",
    undefined,
    [{ type: "text", text: "Makefile\nscripts/pre-commit\ndocs/\nNo files found matching pattern" }],
    "C:/repo",
  );

  assert.deepEqual(result, ["scripts/pre-commit"]);
});

test("extractObservedPathsFromToolResult keeps listing filenames with numeric colon suffixes intact", () => {
  const result = extractObservedPathsFromToolResult(
    "find",
    undefined,
    [{ type: "text", text: "scripts/job:12\nscripts/run.sh:12" }],
    "C:/repo",
  );

  assert.deepEqual(result, ["scripts/job:12", "scripts/run.sh:12"]);
});

test("extractObservedPathsFromToolResult keeps absolute and relative grep paths apart", () => {
  const cwd = nodePath.resolve(nodePath.parse(process.cwd()).root, "repo");
  const outside = nodePath.resolve(nodePath.parse(cwd).root, "other-root", "outside.ts");
  const text = [`${outside.split(nodePath.sep).join("/")}:3: match`, "src/inside.ts:4: match"].join("\n");

  assert.deepEqual(extractObservedPathsFromToolResult("grep", {}, [{ type: "text", text }], cwd), [
    outside.split(nodePath.sep).join("/"),
    "src/inside.ts",
  ]);
});

test("extractObservedPathsFromToolResult ignores prose colons and URL authorities in grep output", () => {
  const text = [
    "Note: 12 items",
    "Note: 12 items in src.",
    "https://example.test:443/path/file.ts",
    "See http://example.test:8080/path/file.ts:12: match",
  ].join("\n");

  assert.deepEqual(extractObservedPathsFromToolResult("grep", {}, [{ type: "text", text }], "C:/repo"), []);
});

test("extractObservedPathsFromToolResult handles large grep output efficiently", () => {
  const text = Array.from({ length: 10_000 }, (_, index) => `src/file-${index % 25}.ts:${index + 1}: match`).join(
    "\n",
  );

  const started = performance.now();
  const result = extractObservedPathsFromToolResult("grep", {}, [{ type: "text", text }], "C:/repo");
  const elapsedMs = performance.now() - started;

  assert.equal(result.length, 25);
  assert.ok(elapsedMs < 50, `expected large grep scan under 50ms, got ${elapsedMs.toFixed(2)}ms`);
});

test("collectObservedFiles deduplicates recorded entries", () => {
  const result = collectObservedFiles(
    [
      {
        type: "custom",
        id: "1",
        parentId: null,
        timestamp: "2026-06-09T00:00:00.000Z",
        customType: OBSERVED_FILES_ENTRY_TYPE,
        data: { paths: ["src/index.ts", "src/index.ts"] },
      },
    ],
    "C:/repo",
  );

  assert.deepEqual(result, ["src/index.ts"]);
});

test("collectObservedFiles recovers and normalizes legacy custom-entry paths", () => {
  const result = collectObservedFiles(
    [
      {
        type: "custom",
        id: "legacy-observed-files",
        parentId: null,
        timestamp: "2026-06-09T00:00:00.000Z",
        customType: OBSERVED_FILES_ENTRY_TYPE,
        data: {
          toolName: "read",
          paths: [
            "@./src/../src/index.ts",
            "src/index.ts",
            "https://example.test/file.ts",
            "plain-text",
            "malformed\nsrc/ignored.ts",
          ],
        },
      },
    ],
    "C:/repo",
  );

  assert.deepEqual(result, ["src/index.ts"]);
});

test("collectObservedFiles ignores malformed custom-entry data without throwing", () => {
  const malformedData = [
    null,
    "not-an-object",
    42,
    ["src/file.ts"],
    { paths: null },
    { paths: [null, 42, { path: "src/file.ts" }, "https://example.test/file.ts", "plain-text"] },
  ];
  const branch = malformedData.map((data, index) => ({
    type: "custom",
    id: `malformed-${index}`,
    parentId: null,
    timestamp: "2026-06-09T00:00:00.000Z",
    customType: OBSERVED_FILES_ENTRY_TYPE,
    data,
  }));

  assert.doesNotThrow(() => collectObservedFiles(branch, "C:/repo"));
  assert.deepEqual(collectObservedFiles(branch, "C:/repo"), []);
});

test("collectObservedFiles recovers paths from a compacted branch with only tool results", () => {
  const branch = [
    {
      type: "message",
      id: "read-result",
      parentId: null,
      timestamp: "2026-06-09T00:00:00.000Z",
      message: {
        role: "toolResult",
        toolName: "read",
        details: {
          path: "@./src/../src/index.ts",
          matches: [{ path: "src/from-details.ts" }],
        },
        content: [
          {
            type: "text",
            text: "src/index.ts:4: existing content\nsrc/from-content.ts:5: text-only evidence",
          },
        ],
        timestamp: 1,
      },
    },
    {
      type: "message",
      id: "grep-result",
      parentId: "read-result",
      timestamp: "2026-06-09T00:00:01.000Z",
      message: {
        role: "toolResult",
        toolName: "grep",
        details: { matches: [{ path: "./docs/guide.md" }] },
        content: [{ type: "text", text: "docs/from-grep-content.md:12: matching line" }],
        timestamp: 2,
      },
    },
  ];

  assert.ok(branch.every((entry) => entry.type === "message" && entry.message.role === "toolResult"));
  assert.deepEqual(collectObservedFiles(branch, "C:/repo"), [
    "src/index.ts",
    "src/from-details.ts",
    "src/from-content.ts",
    "docs/guide.md",
    "docs/from-grep-content.md",
  ]);
});
