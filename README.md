# pw-devserver

`pw-devserver` is a debugging devserver for Playwright browser traffic. It combines:

- **Whistle**: proxy engine and debugging GUI.
- **Rule generation**: config-driven Whistle rules for routing and debugging.
- **Playwright**: launch options configured to send browser traffic through Whistle.

Users run their own mock servers. `pw-devserver` does not serve mock responses in core; it routes matching browser traffic to whichever HTTP service the user provides.

## Install

```bash
npm install
```

## Config

The default config file is `devserver.config.js`.

```js
module.exports = {
  whistle: {
    host: '127.0.0.1',
    port: 8899,
    ruleName: 'pw-devserver.generated'
  },
  playwright: {
    browser: 'chromium',
    headed: true
  },
  mocks: [],
  sites: {
    product: {
      hosts: ['product.local.test', 'www.product.local.test'],
      api: 'http://127.0.0.1:8080',
      apiPrefixes: ['/api/', '/graphql'],
      fallback: 'api',
      apps: {
        '/login/': {
          name: 'login',
          gui: 'http://127.0.0.1:5173',
          assets: ['/static/', '/ui/', '/@vite/', '/src/'],
          entries: ['/', '/resetpassword']
        },
        '/portal/': {
          name: 'portal',
          gui: 'http://127.0.0.1:5174',
          assets: ['/static/', '/ui/', '/@vite/', '/src/'],
          entries: ['/']
        }
      }
    }
  },
  rules: [
    {
      name: 'example-users',
      match: '/^https?:\\/\\/api\\.example\\.com\\/(v1\\/users.*)$/',
      operations: [
        'http://127.0.0.1:3101/$1'
      ]
    }
  ],
  rawRules: []
};
```

`sites` is the preferred high-level interface for browser-facing domains. A site can be keyed directly by host, or can declare `hosts` aliases. Site-level `apiPrefixes` route to the API server. `apps` route path-mounted GUI apps by app path key; app `assets`, `entries`, and catch-all rules are scoped under that path. `fallback` may be `gui`, `api`, or a target URL.

`rules` is the lower-level escape hatch. Each rule compiles to Whistle syntax using `match`, `operations`, `lineProps`, and `filters`.

`mockserver` is only needed for legacy `mocks` configs. Legacy mock entries compile to rules that route matching traffic to `mockserver.host` / `mockserver.port`, but `pw-devserver` does not start that mock server.

## CLI

```bash
npm start
npm run rules:compile
npm run rules:apply
npm run doctor
npm run demo:e2e
```

Direct CLI usage:

```bash
pw-devserver start --config devserver.config.js --launch
pw-devserver rules compile --config devserver.config.js
pw-devserver rules apply --config devserver.config.js
pw-devserver traffic baseline --config devserver.config.js
pw-devserver traffic fetch --config devserver.config.js --since <id>
pw-devserver traffic capture --config devserver.config.js -- npm run demo:e2e
pw-devserver traffic capture --config devserver.config.js --output /tmp/pw-traffic.json -- npm run demo:e2e
pw-devserver agent guide
pw-devserver doctor --config devserver.config.js
```

Help:

```bash
pw-devserver --help
pw-devserver traffic capture --help
```

`start` starts or connects to Whistle, applies generated rules, and optionally launches Playwright when `--launch` is passed.

`traffic` commands read Whistle's captured network sessions through `/cgi-bin/get-data`. They return normalized sessions with sensitive headers redacted by default, plus raw Whistle rows when `--raw` is passed.

`agent guide` prints machine-readable JSON for client app AI agents. It describes the site-routing setup workflow, preferred `sites` config shape, commands to run, and Whistle traffic verification contract.

## Demo E2E

The pet store demo lives in `demo/pet-store`.

- The browser opens the real local demo site.
- `POST /api/login` is served by the demo app and backed by a SQLite database through `sql.js`.
- Pet CRUD calls target the fake domain `http://pet.store/api/pets`.
- The demo starts its own Express pet mock server on `127.0.0.1:33101`.
- `pw-devserver` starts Whistle, applies a rule for `pet.store`, and routes CRUD calls to the demo-owned mock server.

Run it with:

```bash
npm run demo:e2e
```

The spec records a Playwright trace at `demo/pet-store/test-results/trace.zip`.

## Programmatic API

```js
const { createDevServer } = require('pw-devserver');
const config = require('./devserver.config');

module.exports = async function globalSetup() {
  const devserver = createDevServer(config);
  await devserver.start();

  process.env.PW_DEVSERVER_PROXY =
    devserver.createPlaywrightLaunchOptions().proxy.server;

  return async () => {
    await devserver.stop();
  };
};
```

Exports:

- `createDevServer(config)`
- `compileRules(config)`
- `applyRules(config, rulesText)`
- `createPlaywrightLaunchOptions(config)`
- `getTraffic(config, options)`
- `startTrafficRecording(config, options)`
- `findTraffic(sessions, matcher)`
- `loadConfig(configPath)`
- `withDefaults(config)`

## Whistle Rule Apply

Generated rules are applied to Whistle with:

```txt
POST http://<whistleHost>:<whistlePort>/cgi-bin/rules/add
```

The managed rule group defaults to `pw-devserver.generated`. Re-running apply updates that group and selects it.

## Security

Token files such as `gittoken*` are ignored by Git. Do not hardcode credentials in config or source files; use environment variables or local-only ignored files.
