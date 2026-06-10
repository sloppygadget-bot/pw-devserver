# External Mock Servers

`pw-devserver` does not serve mock responses in core.

Users provide their own HTTP mock server, API fixture server, local backend, or test service. `pw-devserver` generates and applies Whistle rules that route matching browser traffic to that service.

## Preferred Routing

Use `rules` for Whistle-native routing:

```js
module.exports = {
  rules: [
    {
      match: '/^https?:\\/\\/api\\.example\\.com\\/(v1\\/users.*)$/',
      operations: [
        'http://127.0.0.1:3101/$1'
      ]
    }
  ]
};
```

This compiles to a Whistle rule that sends matching API traffic to a user-owned server at `127.0.0.1:3101`.

## Legacy `mocks`

`mocks` remains available as a compile-only shorthand for existing configs.

Legacy mock entries compile to routes using:

- `mock.match`
- `mock.capture`, defaulting to `$1`
- `mockserver.publicHost` or `mockserver.host`
- `mockserver.port`
- `mockserver.https`

`pw-devserver` does not use legacy fields such as `route`, `method`, `status`, `headers`, `body`, or `handler` to serve responses.
