# Contributing

This project is experimental. Please discuss substantial changes in an issue before investing in an implementation. Never include credentials, private bot data, or personal network addresses in issues or sample output.

Use Node 24, run `npm ci`, then `npm run check`. The checks include type checking, linting, formatting, and unit tests. Build the container with `docker build -t openmausbot2mqtt:local .` when changing packaging. Describe the behavior changed and how it was verified in pull requests.

The MQTT payload and discovery topics are interfaces to other software. Preserve compatibility or document changes and migration steps.
