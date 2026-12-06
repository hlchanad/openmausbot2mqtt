import { afterEach, beforeEach, expect, test } from "vitest";
import { Aedes } from "aedes";
import { createServer } from "node:net";
import { spawn, spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile, chmod } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import mqtt from "mqtt";

let broker, server, observer, bridge, dir;
let messages;
const base = "test-bridge/example";

async function waitFor(predicate, timeout = 12000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Timed out; bridge log: ${bridge?.stderrText ?? ""}`);
}
async function setStatus(state) {
  await writeFile(join(dir, "status.json"), JSON.stringify(state));
}
const fixture = (state) => ({
  pausedKnown: false,
  bots: [{ id: "bot-1", name: "Test bot", state }],
});

beforeEach(async () => {
  messages = new Map();
  dir = await mkdtemp(join(tmpdir(), "omb-e2e-"));
  await writeFile(join(dir, "openmausbot"), '#!/bin/sh\ncat "$MOCK_STATUS"\n');
  await chmod(join(dir, "openmausbot"), 0o755);
  await setStatus(fixture("idle"));
  broker = await Aedes.createBroker();
  server = createServer(broker.handle);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = `mqtt://127.0.0.1:${server.address().port}`;
  observer = mqtt.connect(url);
  await once(observer, "connect");
  observer.on("message", (topic, payload) =>
    messages.set(topic, payload.toString()),
  );
  await new Promise((resolve, reject) =>
    observer.subscribe("#", (err) => (err ? reject(err) : resolve())),
  );
  bridge = spawn(process.execPath, ["src/index.js"], {
    env: {
      ...process.env,
      PATH: `${dir}:${process.env.PATH}`,
      MOCK_STATUS: join(dir, "status.json"),
      OMB_URL: "http://127.0.0.1:8799",
      OMB_TOKEN_FILE: join(dir, "token"),
      MQTT_URL: url,
      MQTT_USERNAME: "",
      MQTT_PASSWORD_FILE: "",
      MQTT_PREFIX: "test-bridge",
      BRIDGE_ID: "example",
      POLL_SECONDS: "5",
      HA_DISCOVERY: "true",
    },
    stdio: ["ignore", "ignore", "pipe"],
  });
  bridge.stderrText = "";
  bridge.stderr.on("data", (data) => {
    bridge.stderrText += data;
  });
});

afterEach(async () => {
  if (bridge && bridge.exitCode === null) {
    const exited = once(bridge, "exit");
    bridge.kill("SIGTERM");
    await exited;
  }
  if (observer) await observer.endAsync(true);
  if (server) await new Promise((resolve) => server.close(resolve));
  if (broker) await broker.close();
  if (dir) await rm(dir, { recursive: true, force: true });
});

test("publishes discovery, status changes and offline availability when source fails", async () => {
  const state = `${base}/bot/bot-1/state`;
  const source = `${base}/source`;
  const discovery = "homeassistant/sensor/example_bot-1/config";
  await waitFor(
    () => messages.get(source) === "online" && messages.has(discovery),
  );
  expect(JSON.parse(messages.get(state))).toMatchObject({
    id: "bot-1",
    state: "idle",
    paused_state_known: false,
  });
  expect(JSON.parse(messages.get(discovery))).toMatchObject({
    state_topic: state,
    availability_mode: "all",
  });
  await setStatus(fixture("working"));
  await waitFor(() => JSON.parse(messages.get(state)).state === "working");
  await writeFile(join(dir, "status.json"), "not-json");
  await waitFor(() => messages.get(source) === "offline");
  await setStatus(fixture("idle"));
  await waitFor(
    () =>
      messages.get(source) === "online" &&
      JSON.parse(messages.get(state)).state === "idle",
  );
  await setStatus({ pausedKnown: false, bots: [] });
  await waitFor(
    () => messages.get(state) === "" && messages.get(discovery) === "",
  );
}, 35000);

test("graceful shutdown publishes bridge offline", async () => {
  const availability = `${base}/availability`;
  await waitFor(() => messages.get(`${base}/source`) === "online");
  const exited = once(bridge, "exit");
  bridge.kill("SIGTERM");
  await exited;
  await waitFor(() => messages.get(availability) === "offline");
});

test("rejects missing required configuration", () => {
  const result = spawnSync(process.execPath, ["src/index.js"], {
    env: { PATH: process.env.PATH },
    encoding: "utf8",
  });
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain("Invalid or missing configuration");
});
