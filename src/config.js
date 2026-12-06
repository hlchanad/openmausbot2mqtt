/** @param {NodeJS.ProcessEnv} env */
export function loadConfig(env) {
  const required = (/** @type {string} */ name) => {
    const value = env[name];
    if (!value) throw new Error(`Missing configuration: ${name}`);
    return value;
  };
  const bool = (
    /** @type {string} */ name,
    /** @type {boolean} */ fallback,
  ) => {
    const value = env[name];
    if (value === undefined) return fallback;
    if (value === "true") return true;
    if (value === "false") return false;
    throw new Error(`${name} must be true or false`);
  };
  const integer = (
    /** @type {string} */ name,
    /** @type {number} */ fallback,
    /** @type {number} */ min,
    /** @type {number} */ max,
  ) => {
    const value = env[name] === undefined ? fallback : Number(env[name]);
    if (!Number.isInteger(value) || value < min || value > max)
      throw new Error(`Invalid ${name}`);
    return value;
  };
  const topic = (
    /** @type {string} */ name,
    /** @type {string} */ fallback,
  ) => {
    const value = env[name] ?? fallback;
    if (!value || /[+#\0]/.test(value)) throw new Error(`Invalid ${name}`);
    return value;
  };
  const id = env.BRIDGE_ID ?? "openmausbot";
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error("Invalid BRIDGE_ID");
  return {
    sourceUrl: required("OMB_URL"),
    tokenFile: required("OMB_TOKEN_FILE"),
    mqttUrl: required("MQTT_URL"),
    mqttUsername: env.MQTT_USERNAME,
    mqttPasswordFile: env.MQTT_PASSWORD_FILE,
    mqttPrefix: topic("MQTT_PREFIX", "openmausbot"),
    haPrefix: topic("HA_PREFIX", "homeassistant"),
    id,
    statusEnabled: bool("STATUS_ENABLED", true),
    messageEnabled: bool("RECENT_MESSAGE_ENABLED", false),
    discovery: bool("HA_DISCOVERY", false),
    messageRetain: bool("RECENT_MESSAGE_RETAIN", false),
    statusInterval: integer("POLL_SECONDS", 30, 5, 86400),
    messageInterval: integer("RECENT_MESSAGE_INTERVAL", 30, 5, 86400),
    messageLength: integer("RECENT_MESSAGE_MAX_CHARACTERS", 200, 1, 10000),
    messageBots: (env.RECENT_MESSAGE_BOTS ?? "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  };
}
