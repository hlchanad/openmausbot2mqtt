import { createStatusProvider } from "./providers/status.js";
import { createMessageProvider } from "./providers/recent-message.js";
import { createDiscovery } from "./mqtt/discovery.js";

/** @typedef {ReturnType<typeof import('./config.js').loadConfig>} Config */
/** @typedef {ReturnType<typeof import('./openmausbot/client.js').createSource>} Source */
/** @typedef {ReturnType<typeof import('./mqtt/publisher.js').createPublisher>} Publish */
/** @typedef {{ config: Config, source: Source, publish: Publish, base: string, discovery: ReturnType<typeof createDiscovery> }} ProviderContext */
/** @param {Config} config @param {Source} source @param {Publish} publish @param {() => boolean} connected */
export function createBridge(config, source, publish, connected) {
  const base = `${config.mqttPrefix}/${config.id}`;
  const context = {
    config,
    source,
    publish,
    base,
    discovery: createDiscovery(config, publish),
  };
  const providers = [
    createStatusProvider(context),
    createMessageProvider(context),
  ].filter((provider) => provider.enabled);
  const running = new Set();
  /** @param {typeof providers[number]} provider */
  async function poll(provider) {
    if (running.has(provider.name) || !connected()) return;
    running.add(provider.name);
    try {
      await provider.run();
      await publish(provider.availability, "online");
    } catch {
      // Source output can contain private message text.
      console.error(`${provider.name} provider failed`);
      if (connected())
        await publish(provider.availability, "offline").catch(() => {});
    } finally {
      running.delete(provider.name);
    }
  }
  return { providers, poll, availability: `${base}/availability` };
}
