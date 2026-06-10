const assert = require('assert');
const http = require('http');
const {
  createDevServer,
  findTraffic,
  getTraffic,
  startTrafficRecording
} = require('..');

const sampleSession = {
  useH2: false,
  startTime: 1780502442005,
  id: '1780502442003-581',
  url: 'https://example.test/static/js/main.bundle.js',
  req: {
    method: 'GET',
    ip: '127.0.0.1',
    port: '52656',
    headers: {
      host: '127.0.0.1:3001',
      cookie: 'secret=1',
      authorization: 'Bearer secret',
      accept: '*/*'
    },
    size: 0,
    body: false
  },
  res: {
    ip: '127.0.0.1',
    port: '3001',
    statusCode: 200,
    statusMessage: 'OK',
    headers: {
      'content-type': 'application/javascript',
      'set-cookie': 'secret=2'
    },
    size: 3018715,
    body: false
  },
  rules: {
    rule: {
      raw: 'example.test http://127.0.0.1:3001'
    }
  },
  realUrl: 'http://127.0.0.1:3001/static/js/main.bundle.js',
  requestTime: 1780502442007,
  responseTime: 1780502442026,
  endTime: 1780502442242
};

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

(async () => {
  const requests = [];
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    requests.push({
      pathname: url.pathname,
      query: Object.fromEntries(url.searchParams.entries()),
      headers: req.headers
    });

    const isBaseline = url.searchParams.get('count') === '0';
    const body = isBaseline ? {
      ec: 0,
      version: '2.9.62',
      interceptHttpsConnects: true,
      enableHttp2: true,
      server: { host: 'fake-whistle', port: Number(server.address().port), pid: 123 },
      data: {
        ids: [],
        newIds: [],
        data: {},
        endId: '1780502424835-579'
      }
    } : {
      ec: 0,
      version: '2.9.62',
      interceptHttpsConnects: true,
      enableHttp2: true,
      server: { host: 'fake-whistle', port: Number(server.address().port), pid: 123 },
      data: {
        ids: [],
        newIds: [sampleSession.id],
        data: {
          [sampleSession.id]: sampleSession
        },
        lastId: sampleSession.id,
        endId: sampleSession.id
      }
    };

    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(body));
  });
  const port = await listen(server);
  const config = {
    whistle: {
      host: '127.0.0.1',
      port,
      start: false
    }
  };

  try {
    const recording = await startTrafficRecording(config);
    assert.strictEqual(recording.startId, '1780502424835-579');

    const traffic = await recording.stop({ raw: true, filterClientId: 'recording-1' });
    assert.strictEqual(traffic.newIds[0], sampleSession.id);
    assert.strictEqual(traffic.sessions.length, 1);
    assert.strictEqual(traffic.sessions[0].method, 'GET');
    assert.strictEqual(traffic.sessions[0].statusCode, 200);
    assert.strictEqual(traffic.sessions[0].requestHeaders.cookie, '[redacted]');
    assert.strictEqual(traffic.sessions[0].requestHeaders.authorization, '[redacted]');
    assert.strictEqual(traffic.sessions[0].responseHeaders['set-cookie'], '[redacted]');
    assert.strictEqual(traffic.sessions[0].realUrl, sampleSession.realUrl);
    assert.strictEqual(traffic.rawSessions[0].req.headers.cookie, 'secret=1');
    assert.strictEqual(requests[1].query.startTime, '1780502424835-579');
    assert.strictEqual(requests[1].query.lastRowId, '1780502424835-579');
    assert.strictEqual(requests[1].headers['x-whistle-filter-client-id'], 'recording-1');

    const sensitiveTraffic = await getTraffic(config, { includeSensitive: true, dumpCount: 1 });
    assert.strictEqual(sensitiveTraffic.sessions[0].requestHeaders.cookie, 'secret=1');
    assert.strictEqual(requests[2].query.dumpCount, '1');

    const matches = findTraffic(traffic.sessions, {
      urlIncludes: '/static/js/',
      realUrlIncludes: '127.0.0.1:3001',
      method: 'GET',
      statusCode: 200
    });
    assert.strictEqual(matches.length, 1);

    const devserver = createDevServer(config);
    const devTraffic = await devserver.getTraffic({ dumpCount: 1 });
    assert.strictEqual(devTraffic.sessions[0].id, sampleSession.id);
  } finally {
    server.close();
  }

  console.log('traffic.test.js passed');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
