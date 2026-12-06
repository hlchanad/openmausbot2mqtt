# Contributing

This project is experimental. Please discuss substantial changes in an issue before investing in an implementation. Never include credentials, private bot data, or personal network addresses in issues or sample output.

Use Node 24, run `npm ci`, then `npm run check`. The checks include type checking, linting, formatting, and unit tests. Build the container with `docker build -t openmausbot2mqtt:local .` when changing packaging. Describe the behavior changed and how it was verified in pull requests.

The MQTT payload and discovery topics are interfaces to other software. Preserve compatibility or document changes and migration steps.

## Adding a provider

Providers are registered in `src/bridge.js`. A provider factory receives the shared source client, validated configuration, publisher, discovery adapter, and topic base. It returns a unique name, enabled flag, polling interval, availability topic, and async `run()` method. The bridge prevents overlapping runs for each provider and reports provider availability independently. Providers must avoid logging source output, publish only opted-in data, document their payload and retention policy, and add tests for enabled, disabled, failure, and recovery paths. Keep the existing status topic and schema compatible.
