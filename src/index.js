import mqtt from "mqtt";
import { readFile } from "node:fs/promises";
import { loadConfig } from "./config.js";
import { createSource } from "./openmausbot/client.js";
import { createPublisher } from "./mqtt/publisher.js";
import { createBridge } from "./bridge.js";

const config = loadConfig(process.env);
const password = config.mqttPasswordFile
  ? (await readFile(config.mqttPasswordFile, "utf8")).trimEnd()
  : undefined;
const base = `${config.mqttPrefix}/${config.id}`;
const client = mqtt.connect(config.mqttUrl, {
  username: config.mqttUsername,
  password,
  clientId: `omb2mqtt-${config.id}`,
  will: {
    topic: `${base}/availability`,
    payload: "offline",
    qos: 1,
    retain: true,
  },
  reconnectPeriod: 5000,
});
const publish = createPublisher(client);
const bridge = createBridge(
  config,
  createSource(config.sourceUrl, config.tokenFile),
  publish,
  () => client.connected,
);
client.on("error", (error) => console.error("MQTT error:", error.message));
client.on("connect", async () => {
  try {
    for (const provider of bridge.providers)
      await publish(provider.availability, "offline");
    await publish(bridge.availability, "online");
    await Promise.all(
      bridge.providers
        .filter((provider) => provider.enabled)
        .map((provider) => bridge.poll(provider)),
    );
  } catch {
    console.error("MQTT startup failed");
  }
});
const timers = bridge.providers
  .filter((provider) => provider.enabled)
  .map((provider) =>
    setInterval(() => void bridge.poll(provider), provider.interval * 1000),
  );
async function shutdown() {
  timers.forEach(clearInterval);
  if (client.connected)
    await publish(bridge.availability, "offline").catch(() => {});
  client.end(true);
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
