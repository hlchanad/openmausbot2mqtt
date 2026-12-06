/** @param {Awaited<ReturnType<ReturnType<typeof import('../openmausbot/client.js').createSource>['status']>>[number]} bot */
export function statusPayload(bot) {
  return {
    schema_version: 1,
    id: bot.id,
    name: bot.name,
    state: bot.state,
    paused_state_known: bot.paused_state_known,
    observed_at: new Date().toISOString(),
  };
}

/** @param {import('../bridge.js').ProviderContext} ctx */
export function createStatusProvider(ctx) {
  let previous = new Set();
  return {
    name: "status",
    enabled: ctx.config.statusEnabled,
    interval: ctx.config.statusInterval,
    availability: `${ctx.base}/source`,
    async run() {
      const bots = await ctx.source.status();
      const current = new Set(bots.map((bot) => bot.id));
      for (const bot of bots) {
        await ctx.publish(
          `${ctx.base}/bot/${bot.id}/state`,
          JSON.stringify(statusPayload(bot)),
        );
        await ctx.discovery.announce(bot.id, bot.name, "status");
      }
      for (const id of previous)
        if (!current.has(id)) {
          await ctx.publish(`${ctx.base}/bot/${id}/state`, "");
          await ctx.discovery.removeStatus(id);
        }
      previous = current;
    },
  };
}
