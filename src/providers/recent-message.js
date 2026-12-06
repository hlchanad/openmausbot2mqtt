/** Extract a recent bot-authored text message, not a verified task completion.
 * @param {unknown} payload @param {number} maxCharacters */
export function recentMessage(payload, maxCharacters) {
  if (
    !payload ||
    typeof payload !== "object" ||
    !("messages" in payload) ||
    !Array.isArray(payload.messages)
  )
    throw new Error("Invalid message response");
  const message = [...payload.messages]
    .reverse()
    .find(
      (m) =>
        m &&
        m.role === "bot" &&
        m.kind === "text" &&
        typeof m.text === "string" &&
        m.text.trim(),
    );
  if (!message) return null;
  return {
    text: Array.from(message.text).slice(0, maxCharacters).join(""),
    truncated: Array.from(message.text).length > maxCharacters,
    message_id: typeof message.id === "string" ? message.id : null,
    message_at:
      typeof message.at === "number"
        ? new Date(message.at).toISOString()
        : null,
  };
}

/** @param {import('../bridge.js').ProviderContext} ctx */
export function createMessageProvider(ctx) {
  return {
    name: "recent-message",
    enabled: ctx.config.messageEnabled,
    interval: ctx.config.messageInterval,
    availability: `${ctx.base}/provider/recent-message/availability`,
    async run() {
      const bots = await ctx.source.status();
      const selected = bots.filter(
        (bot) =>
          !ctx.config.messageBots.length ||
          ctx.config.messageBots.includes(bot.id),
      );
      for (const bot of selected) {
        const message = recentMessage(
          await ctx.source.messages(bot.id),
          ctx.config.messageLength,
        );
        if (!message) continue;
        await ctx.publish(
          `${ctx.base}/bot/${bot.id}/recent-message`,
          JSON.stringify({
            schema_version: 1,
            bot_id: bot.id,
            ...message,
            observed_at: new Date().toISOString(),
          }),
          ctx.config.messageRetain,
        );
        await ctx.discovery.announce(bot.id, bot.name, "message");
      }
    },
  };
}
