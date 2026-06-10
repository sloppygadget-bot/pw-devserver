const assert = require('assert');
const { execFile } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { agentGuide, isRunnableCommand, parseArgs, usage } = require('../bin/pw-devserver');

const bin = path.resolve(__dirname, '../bin/pw-devserver.js');

function run(args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(process.execPath, [bin].concat(args), options, (error, stdout, stderr) => {
      if (error) {
        error.stdout = stdout;
        error.stderr = stderr;
        reject(error);
        return;
      }
      resolve({ stdout, stderr });
    });
  });
}

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

(async () => {
  assert.strictEqual(parseArgs(['node', bin, 'rules', 'compile', '--config', 'x.js']).config, 'x.js');
  assert.strictEqual(parseArgs(['node', bin, '--config', 'x.js', 'rules', 'compile']).command, 'rules');
  assert.strictEqual(parseArgs(['node', bin, '--config', 'x.js', 'rules', 'compile']).subcommand, 'compile');
  assert.strictEqual(parseArgs(['node', bin, '--config', 'x.js', 'rules', 'compile']).config, 'x.js');
  assert.strictEqual(parseArgs(['node', bin, 'start', '--launch']).launch, true);
  assert.strictEqual(parseArgs(['node', bin, 'traffic', 'fetch', '--since', 'abc', '--count', '7']).since, 'abc');
  assert.strictEqual(parseArgs(['node', bin, 'traffic', 'fetch', '--since', 'abc', '--count', '7']).count, 7);
  assert.strictEqual(parseArgs(['node', bin, 'traffic', 'capture', '--output', 'traffic.json', '--poll-interval', '25']).output, 'traffic.json');
  assert.strictEqual(parseArgs(['node', bin, 'traffic', 'capture', '--output', 'traffic.json', '--poll-interval', '25']).pollInterval, 25);
  assert.deepStrictEqual(parseArgs(['node', bin, 'traffic', 'capture', '--', 'node', 'x.js']).commandArgs, ['node', 'x.js']);
  assert.deepStrictEqual(parseArgs(['node', bin, 'traffic', 'fetch', '--count', 'nope']).errors, ['--count must be a number']);
  assert.deepStrictEqual(parseArgs(['node', bin, 'rules', 'compile', '--config']).errors, ['--config requires a value']);
  assert.strictEqual(isRunnableCommand('rules', 'compile'), true);
  assert.strictEqual(isRunnableCommand('rules'), false);
  assert.strictEqual(isRunnableCommand('traffic', 'capture'), true);
  assert.strictEqual(isRunnableCommand('traffic', 'missing'), false);
  assert.strictEqual(isRunnableCommand('agent', 'guide'), true);
  assert.strictEqual(isRunnableCommand('agent', 'missing'), false);
  assert.strictEqual(agentGuide().verification.sourceOfTruth, 'Whistle traffic records');
  assert(usage().includes('pw-devserver start'));
  assert(usage().includes('pw-devserver agent guide'));
  assert(usage().includes('pw-devserver traffic fetch'));
  assert(!usage().includes('pw-devserver mock start'));

  const help = await run(['--help']);
  assert(help.stdout.includes('pw-devserver rules compile'));

  try {
    await run(['traffic', 'fetch', '--count', 'nope']);
    assert.fail('invalid numeric option should fail');
  } catch (error) {
    assert.strictEqual(error.code, 1);
    assert(error.stderr.includes('--count must be a number'));
    assert(error.stderr.includes('pw-devserver traffic fetch'));
  }

  const captureHelp = await run(['traffic', 'capture', '--help']);
  assert(captureHelp.stdout.includes('pw-devserver traffic capture'));
  assert(captureHelp.stdout.includes('--output <path>'));
  assert(captureHelp.stdout.includes('--poll-interval <ms>'));

  const fetchHelp = await run(['traffic', 'fetch', '--help']);
  assert(fetchHelp.stdout.includes('pw-devserver traffic fetch'));
  assert(fetchHelp.stdout.includes('--since <id>'));

  const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-devserver-cli-empty-'));
  try {
    const agentHelp = await run(['agent', '--help'], { cwd: emptyDir });
    assert(agentHelp.stdout.includes('pw-devserver agent guide'));

    const guide = await run(['agent', 'guide'], { cwd: emptyDir });
    const guideJson = JSON.parse(guide.stdout);
    assert.strictEqual(guideJson.tool, 'pw-devserver');
    assert.strictEqual(guideJson.task, 'site-routing-setup');
    assert.strictEqual(guideJson.commands.compile, 'pw-devserver rules compile --config devserver.config.js');
    assert.strictEqual(guideJson.verification.mustCompare.includes('realUrl'), true);

    await run(['rules'], { cwd: emptyDir });
    assert.fail('missing subcommand should fail');
  } catch (error) {
    assert.strictEqual(error.code, 1);
    assert(error.stderr.includes('pw-devserver rules compile'));
    assert(!error.stderr.includes('Cannot find module'));
  } finally {
    fs.rmSync(emptyDir, { recursive: true, force: true });
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-devserver-cli-'));
  const configPath = path.join(tempDir, 'devserver.config.js');
  fs.writeFileSync(
    configPath,
    [
      'module.exports = {',
      '  whistle: { host: "127.0.0.1", port: 18899 },',
      '  mockserver: { host: "127.0.0.1", port: 13101 },',
      '  mocks: [{ match: "/^https?:\\\\/\\\\/api\\\\.test\\\\/(v1\\\\/items.*)$/", route: "/v1/items" }],',
      '  rawRules: ["# cli raw"]',
      '};',
      ''
    ].join('\n')
  );

  try {
    const compiled = await run(['rules', 'compile', '--config', configPath]);
    assert(compiled.stdout.includes('http://127.0.0.1:13101/$1'));
    assert(compiled.stdout.includes('# cli raw'));

    const globalConfigCompile = await run(['--config', configPath, 'rules', 'compile']);
    assert(globalConfigCompile.stdout.includes('http://127.0.0.1:13101/$1'));

    const doctor = await run(['doctor', '--config', configPath]);
    const parsed = JSON.parse(doctor.stdout);
    assert.strictEqual(parsed.configLoaded, true);
    assert.strictEqual(parsed.whistleUrl, 'http://127.0.0.1:18899');
    assert.strictEqual(parsed.legacyMockCount, 1);
    assert.strictEqual(parsed.ruleCount, 0);
    assert.strictEqual(parsed.rawRuleCount, 1);
    assert.strictEqual(Object.prototype.hasOwnProperty.call(parsed, 'mockRouteCount'), false);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  const requests = [];
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    requests.push(Object.fromEntries(url.searchParams.entries()));
    const isBaseline = url.searchParams.get('count') === '0';
    const body = {
      ec: 0,
      version: '2.9.62',
      server: { host: 'fake-whistle', port: server.address().port, pid: 123 },
      interceptHttpsConnects: true,
      enableHttp2: true,
      data: isBaseline ? {
        ids: [],
        newIds: [],
        data: {},
        endId: 'start-id'
      } : {
        ids: [],
        newIds: ['row-id'],
        data: {
          'row-id': {
            id: 'row-id',
            url: 'https://example.test/api',
            realUrl: 'http://127.0.0.1:3001/api',
            req: { method: 'GET', headers: { cookie: 'secret=1' } },
            res: { statusCode: 200, headers: {} }
          }
        },
        lastId: 'row-id',
        endId: 'row-id'
      }
    };
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(body));
  });
  const port = await listen(server);
  const trafficDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-devserver-cli-traffic-'));
  const trafficConfig = path.join(trafficDir, 'devserver.config.js');
  fs.writeFileSync(
    trafficConfig,
    [
      'module.exports = {',
      `  whistle: { host: "127.0.0.1", port: ${port}, start: false }`,
      '};',
      ''
    ].join('\n')
  );
  try {
    const baseline = await run(['traffic', 'baseline', '--config', trafficConfig]);
    const baselineJson = JSON.parse(baseline.stdout);
    assert.strictEqual(baselineJson.startId, 'start-id');

    const fetched = await run(['traffic', 'fetch', '--config', trafficConfig, '--since', 'start-id']);
    const fetchedJson = JSON.parse(fetched.stdout);
    assert.strictEqual(fetchedJson.sessions[0].id, 'row-id');
    assert.strictEqual(fetchedJson.sessions[0].requestHeaders.cookie, '[redacted]');
    assert.strictEqual(requests[1].startTime, 'start-id');

    const outputPath = path.join(trafficDir, 'traffic.json');
    const captured = await run([
      'traffic',
      'capture',
      '--config',
      trafficConfig,
      '--output',
      outputPath,
      '--poll-interval',
      '20',
      '--',
      process.execPath,
      '-e',
      'setTimeout(function () {}, 50)'
    ]);
    assert(captured.stdout.includes(`Traffic written to ${outputPath}`));
    const captureJson = JSON.parse(fs.readFileSync(outputPath, 'utf8'));
    assert.strictEqual(captureJson.complete, true);
    assert.strictEqual(captureJson.output, outputPath);
    assert.strictEqual(captureJson.command.exitCode, 0);
    assert.strictEqual(captureJson.traffic.sessions[0].id, 'row-id');
  } finally {
    server.close();
    fs.rmSync(trafficDir, { recursive: true, force: true });
  }

  console.log('cli.test.js passed');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
