# Configuration

The default config path used by the CLI is `devserver.config.js`.

`loadConfig(configPath)` resolves the path from `process.cwd()`, clears the module from `require.cache`, requires it, and applies defaults.

## Defaults

`withDefaults(config)` returns this shape:

```js
{
  whistle: {
    host: '127.0.0.1',
    port: 8899,
    ruleName: 'pw-devserver.generated',
    start: true
  },
  mockserver: {
    host: '127.0.0.1',
    port: 3101
  },
  playwright: {
    browser: 'chromium',
    headed: true
  },
  mocks: [],
  sites: {},
  rules: [],
  rawRules: []
}
```

Section defaults are shallow-merged for `whistle`, `mockserver`, and `playwright`.

`mocks`, `rules`, and `rawRules` are accepted only when the corresponding input value is an array; otherwise they default to an empty array.

`sites` is accepted when it is an object; otherwise it defaults to an empty object. It is keyed by browser-facing host:

```js
module.exports = {
  sites: {
    'login.local.test': {
      gui: 'http://127.0.0.1:5173',
      api: 'http://127.0.0.1:8081',
      apiPrefixes: ['/api/', '/graphql'],
      assets: ['/static/', '/ui/', '/@vite/', '/src/'],
      entries: ['/', '/login', '/resetpassword'],
      fallback: 'gui'
    }
  }
};
```

For each host, `apiPrefixes` route to `api`, `assets` and `entries` route to `gui`, and `fallback` may be `gui`, `api`, or a target URL.

For multiple host aliases or multiple GUI apps under one host, use a named site group:

```js
module.exports = {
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
          assets: ['/static/', '/ui/'],
          entries: ['/', '/resetpassword']
        },
        '/portal/': {
          name: 'portal',
          gui: 'http://127.0.0.1:5174',
          assets: ['/static/'],
          entries: ['/']
        }
      }
    }
  }
};
```

App-level paths are scoped under the app path key, so `assets: ['/static/']` under `apps['/login/']` routes `/login/static/*` to that app's GUI target. If an app entry already starts with the app path key, it is used as-is.

`mockserver` is an external target address used by the legacy `mocks` rule shorthand. Core does not start a mock server.

Source: `src/config.js`.
