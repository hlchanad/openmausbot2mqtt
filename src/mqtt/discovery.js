/** @typedef {ReturnType<typeof import('../config.js').loadConfig>} Config */
/** @typedef {ReturnType<typeof import('./publisher.js').createPublisher>} Publish */
/** @param {Config} config @param {Publish} publish */
export function createDiscovery(config, publish) {
  const base = `${config.mqttPrefix}/${config.id}`;
  /** @param {string} id @param {string} name @param {'status'|'message'} kind */
  async function announce(id, name, kind) {
    if (!config.discovery) return;
    const isStatus = kind === "status";
    const suffix = isStatus ? "" : "_recent_message";
    await publish(
      `${config.haPrefix}/sensor/${config.id}_${id}${suffix}/config`,
      JSON.stringify({
        name: isStatus ? name : `${name} recent message`,
        unique_id: `${config.id}_${id}${suffix}`,
        state_topic: `${base}/bot/${id}/${isStatus ? "state" : "recent-message"}`,
        value_template: isStatus
          ? "{{ value_json.state if value_json.paused_state_known else value_json.state ~ ' (pause unknown)' }}"
          : "{{ value_json.text | truncate(255, true, '') }}",
        availability: [
          { topic: `${base}/availability` },
          {
            topic: isStatus
              ? `${base}/source`
              : `${base}/provider/recent-message/availability`,
          },
        ],
        availability_mode: "all",
        ...(isStatus ? {} : { expire_after: config.messageInterval * 2 + 40 }),
        device: { identifiers: [config.id], name: "OpenMausBot" },
      }),
    );
  }
  /** @param {string} id */
  async function removeStatus(id) {
    if (config.discovery)
      await publish(`${config.haPrefix}/sensor/${config.id}_${id}/config`, "");
  }
  return { announce, removeStatus };
}
