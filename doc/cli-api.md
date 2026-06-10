# CLI and API

## Package Metadata

The package is named `pw-devserver`, uses CommonJS, and declares `index.js` as `main`.

The CLI binary name is `pw-devserver`, mapped to `./bin/pw-devserver.js`.

Source: `package.json`.

## Npm Scripts

Defined scripts:

- `npm start`: runs `node ./bin/pw-devserver.js start`.
- `npm run rules:compile`: runs `node ./bin/pw-devserver.js rules compile`.
- `npm run rules:apply`: runs `node ./bin/pw-devserver.js rules apply`.
- `npm run doctor`: runs `node ./bin/pw-devserver.js doctor`.
- `npm run demo:e2e`: runs `node demo/pet-store/tests/pet-crud.spec.js`.
- `npm run test:site-routing`: runs `node test/site-routing.test.js`.
- `npm test`: runs `test/rules.test.js`, `test/devserver.test.js`, and `test/cli.test.js`.

## CLI Commands

The CLI supports:

```txt
pw-devserver start [--config devserver.config.js] [--launch]
pw-devserver rules compile [--config devserver.config.js]
pw-devserver rules apply [--config devserver.config.js]
pw-devserver traffic baseline [--config devserver.config.js]
pw-devserver traffic fetch [--config devserver.config.js] [--since id] [--count 100] [--dump-count n] [--raw]
pw-devserver traffic capture [--config devserver.config.js] [--count 100] [--raw] [--output traffic.json] [--poll-interval 1000] -- <command> [args...]
pw-devserver agent guide
pw-devserver doctor [--config devserver.config.js]
```

The default config path is `devserver.config.js`.

Top-level and command-specific help are available:

```bash
pw-devserver --help
pw-devserver traffic --help
pw-devserver traffic capture --help
pw-devserver traffic fetch --help
```

`start` starts or connects to Whistle through `createDevServer`, applies rules, and launches Playwright when `--launch` is present.

`traffic baseline` calls Whistle's `/cgi-bin/get-data` endpoint with an empty network read and prints the current `endId` as `startId`.

`traffic fetch` reads Whistle traffic. With `--since <id>`, it fetches sessions after that cursor. With `--dump-count <n>`, it asks Whistle for the most recent `n` rows. Output includes normalized `sessions`; sensitive request and response headers are redacted by default. Use `--raw` to include raw Whistle rows and `--include-sensitive` only for local debugging.

`traffic capture -- <command>` records a baseline, runs the command, then fetches traffic after the baseline. This is useful for wrapping Playwright test commands. With `--output <path>`, it polls while the command is running, writes progress to a temporary file next to the target path, then atomically renames it to the target path when capture completes.

`agent guide` prints JSON for client app AI agents. The JSON includes the setup workflow, preferred path-keyed `sites.apps` config shape, discovery probes, pw-devserver commands, traffic fields to compare, example `url` to `realUrl` mappings, patch rules, and done criteria. It does not require a config file.

`doctor` prints JSON containing:

- `configLoaded`
- `whistleUrl`
- `whistleReachable`
- `whistleStatusCode`
- `legacyMockCount`
- `ruleCount`
- `rawRuleCount`
- `playwrightProxy`

Source: `bin/pw-devserver.js`.

## Programmatic API

`index.js` exports:

- `applyRules`
- `compileRules`
- `createDevServer`
- `createPlaywrightLaunchOptions`
- `findTraffic`
- `getTraffic`
- `getTrafficData`
- `loadConfig`
- `normalizeSession`
- `normalizeTrafficResponse`
- `startTrafficRecording`
- `withDefaults`

Traffic API example:

```js
const { createDevServer } = require('pw-devserver');
const config = require('./devserver.config');

const devserver = createDevServer(config);
const recording = await devserver.startTrafficRecording();

// Run Playwright page actions here.

const traffic = await recording.stop();
const redirected = devserver.findTraffic(traffic.sessions, {
  urlIncludes: '/api/pets',
  realUrlIncludes: '127.0.0.1:3101',
  statusCode: 200
});
```
