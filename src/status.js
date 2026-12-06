/** @param {string} text @returns {{ id: string, name: string, state: string, paused_state_known: boolean }[]} */
export function parseStatus(text) {
  const data = JSON.parse(text);
  if (!Array.isArray(data.bots) || typeof data.pausedKnown !== "boolean")
    throw new Error(
      "Incomplete status: bot list or paused-state visibility missing",
    );
  const seen = new Set();
  return data.bots.map(
    (
      /** @type {{ id: unknown, name: unknown, state: unknown }} */ {
        id,
        name,
        state,
      },
    ) => {
      if (
        typeof id !== "string" ||
        !/^[a-zA-Z0-9_-]+$/.test(id) ||
        seen.has(id) ||
        typeof name !== "string" ||
        typeof state !== "string"
      )
        throw new Error("Invalid bot status");
      seen.add(id);
      return { id, name, state, paused_state_known: data.pausedKnown };
    },
  );
}
