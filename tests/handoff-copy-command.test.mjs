import assert from "node:assert/strict";
import test from "node:test";

const {
  CLIPBOARD_HANDOFF_FAILED_PREFIX,
  PROMPT_GENERATION_FAILED_PREFIX,
  runHandoffCopyCommand,
} = await import("../lib/handoff-copy-command.ts");

function createContext(overrides = {}) {
  const notifications = [];

  return {
    context: {
      hasUI: true,
      model: { provider: "test" },
      cwd: "/repo",
      sessionManager: {
        getBranch: () => [
          {
            type: "message",
            id: "1",
            parentId: null,
            timestamp: "2026-06-09T00:00:00.000Z",
            message: { role: "user", content: "continue the refactor", timestamp: 1 },
          },
        ],
      },
      ui: {
        notify(message, level) {
          notifications.push({ message, level });
        },
        custom: async () => "generated prompt",
      },
      ...overrides,
    },
    notifications,
  };
}

test("runHandoffCopyCommand copies generated prompt to clipboard", async () => {
  const { context, notifications } = createContext();
  let copied = null;

  await runHandoffCopyCommand("", context, {
    generatePrompt: async () => "## Context\nA",
    copyToClipboard: async (prompt) => {
      copied = prompt;
    },
  });

  assert.equal(copied, "## Context\nA");
  assert.deepEqual(notifications, [{ message: "Handoff prompt copied to clipboard", level: "info" }]);
});

test("runHandoffCopyCommand surfaces clipboard failure without fallback artifacts", async () => {
  const { context, notifications } = createContext();
  let writeAttempted = false;

  await runHandoffCopyCommand("", context, {
    generatePrompt: async () => "## Context\nA",
    copyToClipboard: async () => {
      writeAttempted = true;
      throw new Error("clipboard unavailable");
    },
  });

  assert.equal(writeAttempted, true);
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].level, "error");
  assert.match(notifications[0].message, new RegExp(`${CLIPBOARD_HANDOFF_FAILED_PREFIX} clipboard unavailable`));
});

test("runHandoffCopyCommand stops when generation is cancelled", async () => {
  const { context, notifications } = createContext();
  let copied = false;

  await runHandoffCopyCommand("", context, {
    generatePrompt: async () => null,
    copyToClipboard: async () => {
      copied = true;
    },
  });

  assert.equal(copied, false);
  assert.deepEqual(notifications, [{ message: "Cancelled", level: "info" }]);
});

test("runHandoffCopyCommand reads the session branch once per invocation", async () => {
  let branchReads = 0;
  const branch = [
    {
      type: "message",
      id: "1",
      parentId: null,
      timestamp: "2026-06-09T00:00:00.000Z",
      message: { role: "user", content: "continue the refactor", timestamp: 1 },
    },
  ];

  const { context } = createContext({
    sessionManager: {
      getBranch: () => {
        branchReads += 1;
        return branch;
      },
    },
  });

  await runHandoffCopyCommand("", context, {
    generatePrompt: async () => "## Context\nA",
    copyToClipboard: async () => {},
  });

  assert.equal(branchReads, 1);
});

test("runHandoffCopyCommand rejects empty conversation context", async () => {
  const { context, notifications } = createContext({
    sessionManager: { getBranch: () => [] },
  });

  await runHandoffCopyCommand("", context, {
    generatePrompt: async () => "## Context\nA",
    copyToClipboard: async () => {},
  });

  assert.deepEqual(notifications, [
    { message: "No conversation context available to hand off", level: "error" },
  ]);
});

test("runHandoffCopyCommand reports context preparation failures without generating or copying", async () => {
  const { context, notifications } = createContext({
    sessionManager: {
      getBranch: () => {
        throw new Error("session branch unavailable");
      },
    },
  });
  let generateCalls = 0;
  let copyCalls = 0;

  await runHandoffCopyCommand("", context, {
    generatePrompt: async () => {
      generateCalls += 1;
      return "## Context\nA";
    },
    copyToClipboard: async () => {
      copyCalls += 1;
    },
  });

  assert.equal(generateCalls, 0);
  assert.equal(copyCalls, 0);
  assert.deepEqual(notifications, [
    { message: `${CLIPBOARD_HANDOFF_FAILED_PREFIX} session branch unavailable`, level: "error" },
  ]);
});

test("runHandoffCopyCommand rejects non-interactive contexts", async () => {
  const { context, notifications } = createContext({ hasUI: false });
  let generateCalled = false;

  await runHandoffCopyCommand("", context, {
    generatePrompt: async () => {
      generateCalled = true;
      return "## Context\nA";
    },
    copyToClipboard: async () => {},
  });

  assert.equal(generateCalled, false);
  assert.deepEqual(notifications, [
    { message: "/handoff:copy requires interactive or RPC UI support", level: "error" },
  ]);
});

test("runHandoffCopyCommand rejects missing model selection", async () => {
  const { context, notifications } = createContext({ model: null });
  let generateCalled = false;

  await runHandoffCopyCommand("", context, {
    generatePrompt: async () => {
      generateCalled = true;
      return "## Context\nA";
    },
    copyToClipboard: async () => {},
  });

  assert.equal(generateCalled, false);
  assert.deepEqual(notifications, [
    { message: "Select a model before running /handoff:copy", level: "error" },
  ]);
});

test("runHandoffCopyCommand surfaces generation failures without copying", async () => {
  const { context, notifications } = createContext();
  let copied = false;

  await runHandoffCopyCommand("", context, {
    generatePrompt: async () => {
      throw new Error("model timeout");
    },
    copyToClipboard: async () => {
      copied = true;
    },
  });

  assert.equal(copied, false);
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].level, "error");
  assert.equal(
    notifications[0].message,
    `${PROMPT_GENERATION_FAILED_PREFIX} model timeout`,
  );
  assert.ok(!notifications[0].message.includes("Clipboard"));
});

for (const generationMessage of ["No model selected", "No API key for test"]) {
  test(`runHandoffCopyCommand reports "${generationMessage}" as a generation failure`, async () => {
    const { context, notifications } = createContext();
    let copied = false;

    await runHandoffCopyCommand("", context, {
      generatePrompt: async () => {
        throw new Error(generationMessage);
      },
      copyToClipboard: async () => {
        copied = true;
      },
    });

    assert.equal(copied, false);
    assert.deepEqual(notifications, [
      { message: `${PROMPT_GENERATION_FAILED_PREFIX} ${generationMessage}`, level: "error" },
    ]);
  });
}
