# Traffic Capture

`pw-devserver` can read captured Whistle network sessions through:

```txt
http://<whistle.host>:<whistle.port>/cgi-bin/get-data
```

The package uses Whistle's row id cursor model. A recording starts by reading the current `endId`, then later fetches rows after that id.

## CLI

```bash
pw-devserver traffic baseline --config devserver.config.js
pw-devserver traffic fetch --config devserver.config.js --since <startId>
pw-devserver traffic fetch --config devserver.config.js --dump-count 20
pw-devserver traffic capture --config devserver.config.js -- npm run demo:e2e
pw-devserver traffic capture --config devserver.config.js --output /tmp/pw-traffic.json --poll-interval 500 -- npm run demo:e2e
```

`traffic baseline` prints a `startId`.

`traffic fetch --since <startId>` prints normalized sessions after that cursor.

`traffic capture -- <command>` records a baseline, runs the command, fetches sessions after the baseline, and exits with the command's exit code.

With `--output <path>`, capture polls while the command runs. It writes progress to a temporary file next to the target path and renames that temp file to the final path when capture completes. The output file contains:

```json
{
  "complete": true,
  "command": { "exitCode": 0, "signal": null },
  "output": "/tmp/pw-traffic.json",
  "startId": "1780502424835-579",
  "traffic": {
    "sessions": []
  }
}
```

By default, sensitive headers are redacted:

- `authorization`
- `cookie`
- `proxy-authorization`
- `set-cookie`
- `x-auth-token`
- `x-cross-region-token`

Use `--include-sensitive` only for local debugging. Use `--raw` to include raw Whistle session rows.

## API

```js
const { createDevServer } = require('pw-devserver');
const config = require('./devserver.config');

const devserver = createDevServer(config);
const recording = await devserver.startTrafficRecording();

// Run Playwright actions here.

const traffic = await recording.stop();
const matches = devserver.findTraffic(traffic.sessions, {
  method: 'GET',
  urlIncludes: '/api/pets',
  realUrlIncludes: '127.0.0.1:3101',
  statusCode: 200
});
```

Normalized session fields include:

- `id`
- `url`
- `realUrl`
- `method`
- `statusCode`
- `requestHeaders`
- `responseHeaders`
- `requestSize`
- `responseSize`
- `startTime`
- `requestTime`
- `responseTime`
- `endTime`
- `durationMs`
- `rules`

`url` is the browser-facing URL. `realUrl` is the upstream URL Whistle used after rule matching, which is useful for verifying whether a request was redirected correctly.
