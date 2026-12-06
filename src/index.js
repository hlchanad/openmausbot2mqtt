import mqtt from "mqtt";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { parseStatus } from "./status.js";

const run = promisify(execFile);
const {
  OMB_URL,
  OMB_TOKEN_FILE,
  MQTT_URL,
  MQTT_USERNAME,
  MQTT_PASSWORD_FILE,
  MQTT_PREFIX = "openmausbot",
  POLL_SECONDS = "30",
  HA_DISCOVERY = "false",
  HA_PREFIX = "homeassistant",
  BRIDGE_ID = "openmausbot",
} = process.env;
if (
  !OMB_URL ||
  !OMB_TOKEN_FILE ||
  !MQTT_URL ||
  !/^[a-zA-Z0-9_-]+$/.test(BRIDGE_ID) ||
  !/^[^+#]+$/.test(MQTT_PREFIX) ||
  !/^[^+#]+$/.test(HA_PREFIX) ||
  !Number.isFinite(Number(POLL_SECONDS)) ||
  Number(POLL_SECONDS) < 5
)
  throw new Error("Invalid or missing configuration");
/** @type {string} */
const sourceUrl = OMB_URL;
/** @type {string} */
const tokenFile = OMB_TOKEN_FILE;
const { readFile } = await import("node:fs/promises");
const password = MQTT_PASSWORD_FILE
  ? (await readFile(MQTT_PASSWORD_FILE, "utf8")).trimEnd()
  : undefined;
const base = `${MQTT_PREFIX}/${BRIDGE_ID}`;
const availability = `${base}/availability`;
const source = `${base}/source`;
const client = mqtt.connect(MQTT_URL, {
  username: MQTT_USERNAME,
  password,
  clientId: `omb2mqtt-${BRIDGE_ID}`,
  will: { topic: availability, payload: "offline", qos: 1, retain: true },
  reconnectPeriod: 5000,
});
let previous = new Set();
let polling = false;
/** @param {string} topic @param {string} message @returns {Promise<void>} */
const publish = (topic, message) =>
  new Promise((resolve, reject) => {
    const deadline = setTimeout(() => {
      client.stream.destroy(
        new Error("MQTT publish acknowledgement timed out"),
      );
      reject(new Error("MQTT publish acknowledgement timed out"));
    }, 15000);
    client.publish(topic, message, { qos: 1, retain: true }, (error) => {
      clearTimeout(deadline);
      if (error) reject(error);
      else resolve();
    });
  });
async function poll() {
  if (polling || !client.connected) return;
  polling = true;
  try {
    const { stdout } = await run(
      "openmausbot",
      ["status", "--json", "--url", sourceUrl, "--token-file", tokenFile],
      { timeout: 20000, maxBuffer: 4 * 1024 * 1024 },
    );
    const bots = parseStatus(stdout);
    const current = new Set(bots.map((bot) => bot.id));
    for (const bot of bots) {
      const topic = `${base}/bot/${bot.id}/state`;
      await publish(
        topic,
        JSON.stringify({
          schema_version: 1,
          id: bot.id,
          name: bot.name,
          state: bot.state,
          paused_state_known: bot.paused_state_known,
          observed_at: new Date().toISOString(),
        }),
      );
      if (HA_DISCOVERY === "true")
        await publish(
          `${HA_PREFIX}/sensor/${BRIDGE_ID}_${bot.id}/config`,
          JSON.stringify({
            name: bot.name,
            unique_id: `${BRIDGE_ID}_${bot.id}`,
            state_topic: topic,
            value_template:
              "{{ value_json.state if value_json.paused_state_known else value_json.state ~ ' (pause unknown)' }}",
            availability: [{ topic: availability }, { topic: source }],
            availability_mode: "all",
            device: { identifiers: [BRIDGE_ID], name: "OpenMausBot" },
          }),
        );
    }
    for (const id of previous)
      if (!current.has(id)) {
        await publish(`${base}/bot/${id}/state`, "");
        if (HA_DISCOVERY === "true")
          await publish(`${HA_PREFIX}/sensor/${BRIDGE_ID}_${id}/config`, "");
      }
    previous = current;
    await publish(source, "online");
  } catch (error) {
    console.error(
      "Source poll failed:",
      (error instanceof Error ? error.message : String(error)).split("\n")[0],
    );
    if (client.connected) await publish(source, "offline").catch(() => {});
  } finally {
    polling = false;
  }
}
client.on("error", (error) => console.error("MQTT error:", error.message));
client.on("connect", async () => {
  try {
    await publish(source, "offline");
    await publish(availability, "online");
    await poll();
  } catch (error) {
    console.error(
      "MQTT publish failed:",
      error instanceof Error ? error.message : String(error),
    );
  }
});
const timer = setInterval(poll, Number(POLL_SECONDS) * 1000);
async function shutdown() {
  clearInterval(timer);
  if (client.connected) await publish(availability, "offline").catch(() => {});
  client.end(true);
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
