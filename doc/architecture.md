# Architecture

`pw-devserver` is implemented as a CommonJS Node package.

Confirmed runtime components:

- Whistle is used as the HTTP proxy and rule target.
- Whistle's `/cgi-bin/get-data` API is used for captured traffic reads.
- User-owned HTTP services provide mock responses outside core.
- Playwright launch options are generated with a proxy pointing at Whistle.

The main module, `index.js`, exports functions from `src/devserver.js`, `src/rules.js`, `src/whistle.js`, `src/playwright.js`, `src/traffic.js`, and `src/config.js`.

## Devserver Lifecycle

`createDevServer(config)` returns an object with:

- `config`
- `whistleUrl`
- `compileRules()`
- `start(options)`
- `applyRules(rulesText)`
- `getTraffic(options)`
- `getTrafficData(options)`
- `startTrafficRecording(options)`
- `findTraffic(sessions, matcher)`
- `createPlaywrightLaunchOptions()`
- `launchPlaywright()`
- `stop()`

`start(options)` performs these steps in order:

1. Starts Whistle unless `config.whistle.start === false` or `options.startWhistle === false`.
2. Waits for Whistle HTTP availability.
3. Applies generated rules unless `options.applyRules === false`.
4. Launches Playwright when `options.launchPlaywright` is truthy.

`stop()` closes the launched browser and stops the managed Whistle instance.

Source: `src/devserver.js`.
