# pw-devserver Documentation

`pw-devserver` is a CommonJS npm package named `pw-devserver` at version `0.0.1`. Its package description is "Whistle + Playwright devserver for routing browser traffic to user-owned mocks".

The project exposes both a CLI (`pw-devserver`) and a programmatic API from `index.js`.

## Details

- [Architecture](./architecture.md): confirmed runtime components and lifecycle.
- [Configuration](./configuration.md): default config shape and supported top-level fields.
- [CLI and API](./cli-api.md): commands, npm scripts, and exported functions.
- [Rule Generation](./rules.md): how `mocks`, `rules`, and `rawRules` compile into Whistle rules.
- [Traffic Capture](./traffic.md): reading captured Whistle sessions for verification and rule composition.
- [External Mock Servers](./external-mock-servers.md): how users route traffic to their own mock services.
- [Pet Store Demo](./pet-store-demo.md): demo app, mock API, and E2E flow.
- [Tests](./tests.md): test files and the behavior they assert.
