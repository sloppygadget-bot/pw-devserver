# Tests

The package defines `npm test` as:

```bash
node test/rules.test.js && node test/devserver.test.js && node test/traffic.test.js && node test/cli.test.js
```

Source: `package.json`.

## Unit-Style Tests

`test/rules.test.js` verifies:

- generated rule output starts with a generated-by comment
- mock rules route to the configured mock server
- generic rule operations include cache, response headers, capture, line props, and filters
- `rawRules` are appended after generated entries

`test/devserver.test.js` verifies:

- `createDevServer` does not expose a managed mock server
- Whistle URL generation
- legacy `mocks` still compile to an external target URL

`test/traffic.test.js` verifies:

- Whistle `get-data` cursor reads
- traffic baseline and stop behavior
- normalized session fields
- sensitive header redaction
- raw session opt-in
- `findTraffic` matching helpers

`test/cli.test.js` verifies:

- argument parsing for `--config`
- argument parsing for `--launch`
- argument parsing for traffic flags and captured commands
- usage text includes `pw-devserver start`
- `--help` output includes `pw-devserver rules compile`
- `rules compile` output includes the expected external mock target and raw rule
- `doctor` JSON includes config loaded state, Whistle URL, and rule counts
- `traffic baseline` and `traffic fetch` JSON output against a fake Whistle API
- `traffic capture --output` writes captured traffic to the requested file

## Demo E2E Script

`demo/pet-store/tests/pet-crud.spec.js` verifies the demo flow through Playwright and writes a trace to:

```txt
demo/pet-store/test-results/trace.zip
```
