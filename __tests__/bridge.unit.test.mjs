import { expect, test, vi } from "vitest";
import { createBridge } from "../src/bridge.js";
import { loadConfig } from "../src/config.js";
const env = {
  OMB_URL: "https://example.test",
  OMB_TOKEN_FILE: "/token",
  MQTT_URL: "mqtt://localhost",
  RECENT_MESSAGE_ENABLED: "true",
  HA_DISCOVERY: "false",
};
const bot = {
  id: "b1",
  name: "Test",
  state: "idle",
  paused_state_known: false,
};
test("a message failure marks only the message provider offline", async () => {
  const source = {
    status: vi.fn().mockResolvedValue([bot]),
    messages: vi.fn().mockRejectedValue(new Error("private text")),
  };
  const publish = vi.fn().mockResolvedValue(undefined);
  const bridge = createBridge(loadConfig(env), source, publish, () => true);
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    await Promise.all(
      bridge.providers.filter((p) => p.enabled).map((p) => bridge.poll(p)),
    );
    expect(publish).toHaveBeenCalledWith(
      "openmausbot/openmausbot/provider/recent-message/availability",
      "offline",
    );
    expect(publish).toHaveBeenCalledWith(
      "openmausbot/openmausbot/source",
      "online",
    );
    expect(JSON.stringify(error.mock.calls)).not.toContain("private text");
  } finally {
    error.mockRestore();
  }
});
test("disabled message provider never reads messages", async () => {
  const source = {
    status: vi.fn().mockResolvedValue([bot]),
    messages: vi.fn(),
  };
  const bridge = createBridge(
    loadConfig({ ...env, RECENT_MESSAGE_ENABLED: "false" }),
    source,
    vi.fn().mockResolvedValue(undefined),
    () => true,
  );
  await Promise.all(
    bridge.providers.filter((p) => p.enabled).map((p) => bridge.poll(p)),
  );
  expect(source.messages).not.toHaveBeenCalled();
});
test("message provider respects bot allowlist", async () => {
  const source = {
    status: vi.fn().mockResolvedValue([bot]),
    messages: vi.fn(),
  };
  const bridge = createBridge(
    loadConfig({
      ...env,
      STATUS_ENABLED: "false",
      RECENT_MESSAGE_BOTS: "another",
    }),
    source,
    vi.fn().mockResolvedValue(undefined),
    () => true,
  );
  await Promise.all(
    bridge.providers.filter((p) => p.enabled).map((p) => bridge.poll(p)),
  );
  expect(source.messages).not.toHaveBeenCalled();
});
