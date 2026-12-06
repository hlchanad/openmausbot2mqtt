import { expect, test } from "vitest";
import { recentMessage } from "../src/providers/recent-message.js";
import { loadConfig } from "../src/config.js";
const base = {
  OMB_URL: "https://example.test",
  OMB_TOKEN_FILE: "/tmp/token",
  MQTT_URL: "mqtt://localhost",
};
test("defaults to status and disables messages", () => {
  expect(loadConfig(base)).toMatchObject({
    statusEnabled: true,
    messageEnabled: false,
    messageRetain: false,
    messageLength: 200,
  });
});
test("validates configuration and allows an explicit bot filter", () => {
  expect(
    loadConfig({
      ...base,
      RECENT_MESSAGE_ENABLED: "true",
      RECENT_MESSAGE_BOTS: "a,b",
    }).messageBots,
  ).toEqual(["a", "b"]);
  expect(() =>
    loadConfig({ ...base, RECENT_MESSAGE_ENABLED: "yes" }),
  ).toThrow();
  expect(() =>
    loadConfig({ ...base, RECENT_MESSAGE_MAX_CHARACTERS: "0" }),
  ).toThrow();
  expect(() => loadConfig({ ...base, BRIDGE_ID: "bad/" })).toThrow();
  expect(() => loadConfig({ ...base, MQTT_PREFIX: "+" })).toThrow();
  expect(() => loadConfig({})).toThrow();
});
test("selects latest bot text and truncates unicode without publishing user or tool messages", () => {
  const result = recentMessage(
    {
      messages: [
        { role: "bot", kind: "text", id: "m1", at: 1, text: "hi 🌍 there" },
        { role: "user", kind: "text", text: "secret" },
        { role: "bot", kind: "activity", text: "tool" },
      ],
    },
    4,
  );
  expect(result).toEqual({
    text: "hi 🌍",
    truncated: true,
    message_id: "m1",
    message_at: "1970-01-01T00:00:00.001Z",
  });
});
test("returns no message for empty or non-bot messages and rejects malformed output", () => {
  expect(
    recentMessage(
      { messages: [{ role: "user", kind: "text", text: "hello" }] },
      20,
    ),
  ).toBeNull();
  expect(() => recentMessage({}, 20)).toThrow();
});
