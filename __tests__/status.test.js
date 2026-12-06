import { test } from "vitest";
import { strict as assert } from "node:assert";
import { parseStatus } from "../src/status.js";
test("keeps only status fields", () =>
  assert.deepEqual(
    parseStatus(
      JSON.stringify({
        pausedKnown: true,
        bots: [
          { id: "abc-123", name: "Bot", state: "working", team: "private" },
        ],
      }),
    ),
    [
      {
        id: "abc-123",
        name: "Bot",
        state: "working",
        paused_state_known: true,
      },
    ],
  ));
test("marks status when paused information is unavailable", () =>
  assert.equal(
    parseStatus(
      JSON.stringify({
        pausedKnown: false,
        bots: [{ id: "a", name: "A", state: "idle" }],
      }),
    )[0].paused_state_known,
    false,
  ));
test("rejects missing paused visibility", () =>
  assert.throws(() => parseStatus('{"bots":[]}')));
test("rejects duplicate IDs", () =>
  assert.throws(() =>
    parseStatus(
      JSON.stringify({
        pausedKnown: true,
        bots: [
          { id: "a", name: "A", state: "idle" },
          { id: "a", name: "B", state: "idle" },
        ],
      }),
    ),
  ));
test("rejects a missing bot list", () =>
  assert.throws(() => parseStatus('{"pausedKnown":true}')));
test("rejects invalid bot fields", () => {
  for (const bot of [
    { id: "bad/id", name: "Bot", state: "idle" },
    { id: "ok", name: null, state: "idle" },
    { id: "ok", name: "Bot", state: null },
  ]) {
    assert.throws(() =>
      parseStatus(JSON.stringify({ pausedKnown: true, bots: [bot] })),
    );
  }
});
