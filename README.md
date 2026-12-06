# OpenMausBot to MQTT (proof of concept)

Polls the OpenMausBot 0.1.192 CLI and publishes bot status to MQTT. This is an experimental proof of concept. It has been tested with OpenMausBot 0.1.192, a remote MQTT broker, and Home Assistant discovery in one environment; it is not yet production-ready. By default it does not publish task titles or message text. Bot names and IDs are published, so restrict broker access appropriately.

## Setup

1. Obtain a dedicated OpenMausBot token using the [0.1.192 CLI instructions](https://github.com/milind-soni/OpenMausBot/blob/v0.1.192/docs/headless-cli.md). Store it in `secrets/omb_token`; do not commit it. A client-scoped token can provide bot activity but cannot necessarily read paused states. When paused states are unavailable, the bridge publishes the CLI-reported state with `paused_state_known: false`; a bot reported idle or working may actually be paused. Home Assistant labels these states with “pause unknown”. Test the token's permissions before deploying. The available scopes may grant more than read access; protect and revoke the token accordingly.
2. Put the MQTT password in `secrets/mqtt_password` and ensure both files are readable by the container's non-root user (UID 1000). Restrict access on the host. For a broker without authentication create an empty password file and omit `MQTT_USERNAME`.
3. Create a local `.env` file with `OMB_URL`, `MQTT_URL` (for example `mqtt://broker:1883`), optionally `MQTT_USERNAME`, and `HA_DISCOVERY=true` if desired. Use a URL reachable from the bridge container, not the server's loopback address. Use TLS where required (`mqtts://`); the CLI's server address must match the address used to create its token.
4. Run `docker compose up --build -d` and check `docker compose logs bridge`. Check that source and bridge availability are online.

The compose example uses local file-backed secrets. Docker Compose mounts may preserve host ownership, so check readability on the target NAS. The image runs as UID 1000.

## Providers

Status is enabled by default (`STATUS_ENABLED=true`) and uses `POLL_SECONDS` (default 30; minimum 5). Recent bot messages are disabled by default. Set `RECENT_MESSAGE_ENABLED=true` to opt in. The provider reads the latest bot-authored text in each bot's current conversation, not a verified completed-task result. It never publishes user messages or tool activities, but bot text can still contain sensitive information. Protect MQTT access and use TLS on untrusted networks.

| Variable                        | Default | Purpose                                                                                                               |
| ------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------- |
| `RECENT_MESSAGE_INTERVAL`       | `30`    | Polling interval in seconds (5–86400).                                                                                |
| `RECENT_MESSAGE_MAX_CHARACTERS` | `200`   | Maximum Unicode code points in published text (1–10000). HA sensor state is capped at 255 characters.                 |
| `RECENT_MESSAGE_RETAIN`         | `false` | Retain message text at the broker. A non-retained message is republished each interval for newly connected consumers. |
| `RECENT_MESSAGE_BOTS`           | empty   | Comma-separated bot IDs to include; empty selects all visible bots.                                                   |
| `STATUS_ENABLED`                | `true`  | Enable status publication.                                                                                            |
| `HA_DISCOVERY`                  | `false` | Enable Home Assistant discovery independently of provider selection.                                                  |

When enabled, message payloads go to `<prefix>/<bridge_id>/bot/<id>/recent-message` with `schema_version`, `bot_id`, `text`, `truncated`, `message_id`, `message_at`, and `observed_at`. Message availability is at `<prefix>/<bridge_id>/provider/recent-message/availability`; it is separate from status availability. If text retention was previously enabled, disabling it does not erase existing retained messages; remove those retained topics manually. Likewise, removing a bot or disabling a provider does not currently remove retained message discovery entities. HA message sensors expire if no new message is published for twice the polling interval plus 40 seconds.

## Topics

Default prefix is `openmausbot/openmausbot`; configure `MQTT_PREFIX` and `BRIDGE_ID` for multiple instances. Both default to `openmausbot`. State is retained at `<prefix>/<bridge_id>/bot/<id>/state`, with JSON fields `schema_version` (1), `id`, `name`, `state`, `paused_state_known`, and `observed_at` (UTC). State values follow the CLI. Bridge and source availability are retained as `online` or `offline` at `<prefix>/<bridge_id>/availability` and `/source`. The bridge uses an MQTT last will; source goes offline on a failed or incomplete poll. Polling defaults to 30 seconds (`POLL_SECONDS`, minimum 5).

Optional Home Assistant discovery publishes retained sensor definitions under `homeassistant` (override with `HA_PREFIX`). Both availability topics must be online for the sensors to be available. Discovery is republished on every successful poll, including after broker reconnects and HA restarts. Removed bots are cleaned up if the bridge observed them during its current run. Retained topics for bots removed while the bridge was stopped, and discovery records when discovery is disabled, must currently be removed manually. Use a unique `BRIDGE_ID` per source.

The bridge requires a working MQTT connection to report availability and cannot report source failure while it is disconnected from the broker. The source is marked offline on reconnection until a successful poll. Do not expose the OpenMausBot server or broker publicly just for this bridge.

## Development

Run `npm ci` and `npm test` with Node 24. `npm run test:coverage` measures source coverage across the test runner and bridge subprocess, and enforces 90% line, statement and function coverage; branch coverage must reach 80%. Vitest runs unit tests and end-to-end tests against a local ephemeral MQTT broker and a mock CLI; these tests do not connect to a real OpenMausBot instance or Home Assistant. The CLI dependency is pinned to the server version observed during the proof of concept. Compatibility with other versions and the optional Home Assistant app wrapper remain to be verified.

Run `npm run check` before committing to run TypeScript checks on the JavaScript, ESLint, Prettier verification, and tests. `npm run format` applies formatting. `npm ci` installs the Husky pre-commit hook locally; CI runs the same checks and builds the container image. Node 24 is required.
