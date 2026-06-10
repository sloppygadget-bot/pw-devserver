#!/usr/bin/env node
const fs = require('fs');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');
const { createDevServer, compileRules, getTraffic, loadConfig, startTrafficRecording } = require('..');

function parseArgs(argv) {
  const commandIndex = argv.indexOf('--');
  const ownArgs = commandIndex === -1 ? argv : argv.slice(0, commandIndex);
  const args = {
    command: undefined,
    subcommand: undefined,
    config: 'devserver.config.js',
    errors: [],
    help: false,
    launch: false,
    raw: false,
    includeSensitive: false,
    includeBodies: false,
    count: undefined,
    since: undefined,
    dumpCount: undefined,
    filterClientId: undefined,
    output: undefined,
    pollInterval: 1000,
    commandArgs: commandIndex === -1 ? [] : argv.slice(commandIndex + 1)
  };
  const positionals = [];

  function readValue(name, index) {
    const value = ownArgs[index + 1];
    if (value == null || value.startsWith('--')) {
      args.errors.push(`${name} requires a value`);
      return { value: undefined, nextIndex: index };
    }
    return { value, nextIndex: index + 1 };
  }

  function readNumber(name, index) {
    const result = readValue(name, index);
    if (result.value == null) {
      return result;
    }
    const value = Number(result.value);
    if (!Number.isFinite(value)) {
      args.errors.push(`${name} must be a number`);
      return { value: undefined, nextIndex: result.nextIndex };
    }
    return { value, nextIndex: result.nextIndex };
  }

  for (let index = 2; index < ownArgs.length; index += 1) {
    const arg = ownArgs[index];
    if (arg === '--config') {
      const result = readValue('--config', index);
      if (result.value != null) {
        args.config = result.value;
      }
      index = result.nextIndex;
    } else if (arg === '--help' || arg === '-h') {
      args.help = true;
    } else if (arg === '--launch') {
      args.launch = true;
    } else if (arg === '--raw') {
      args.raw = true;
    } else if (arg === '--include-sensitive') {
      args.includeSensitive = true;
    } else if (arg === '--include-bodies') {
      args.includeBodies = true;
    } else if (arg === '--count') {
      const result = readNumber('--count', index);
      args.count = result.value;
      index = result.nextIndex;
    } else if (arg === '--since') {
      const result = readValue('--since', index);
      args.since = result.value;
      index = result.nextIndex;
    } else if (arg === '--dump-count') {
      const result = readNumber('--dump-count', index);
      args.dumpCount = result.value;
      index = result.nextIndex;
    } else if (arg === '--filter-client-id') {
      const result = readValue('--filter-client-id', index);
      args.filterClientId = result.value;
      index = result.nextIndex;
    } else if (arg === '--output') {
      const result = readValue('--output', index);
      args.output = result.value;
      index = result.nextIndex;
    } else if (arg === '--poll-interval') {
      const result = readNumber('--poll-interval', index);
      if (result.value != null) {
        args.pollInterval = result.value;
      }
      index = result.nextIndex;
    } else if (arg.startsWith('-')) {
      args.errors.push(`Unknown option: ${arg}`);
    } else {
      positionals.push(arg);
    }
  }

  args.command = positionals[0];
  args.subcommand = positionals[1];

  return args;
}

function usage(command, subcommand) {
  if (command === 'start') {
    return [
      'Usage:',
      '  pw-devserver start [--config devserver.config.js] [--launch]',
      '',
      'Starts or connects to Whistle, applies generated rules, and optionally launches Playwright.',
      '',
      'Options:',
      '  --config <path>  Config file path. Defaults to devserver.config.js.',
      '  --launch         Launch Playwright after applying rules.',
      '  --help, -h       Show this help.'
    ].join('\n');
  }

  if (command === 'rules') {
    return [
      'Usage:',
      '  pw-devserver rules compile [--config devserver.config.js]',
      '  pw-devserver rules apply [--config devserver.config.js]',
      '',
      'Commands:',
      '  compile          Print generated Whistle rules to stdout.',
      '  apply            Apply generated rules to the configured Whistle instance.',
      '',
      'Options:',
      '  --config <path>  Config file path. Defaults to devserver.config.js.',
      '  --help, -h       Show this help.'
    ].join('\n');
  }

  if (command === 'traffic' && subcommand === 'baseline') {
    return [
      'Usage:',
      '  pw-devserver traffic baseline [--config devserver.config.js]',
      '',
      'Reads Whistle get-data and prints the current traffic cursor as startId.',
      '',
      'Options:',
      '  --config <path>           Config file path. Defaults to devserver.config.js.',
      '  --filter-client-id <id>   Filter sessions by Whistle client id.',
      '  --help, -h                Show this help.'
    ].join('\n');
  }

  if (command === 'traffic' && subcommand === 'fetch') {
    return [
      'Usage:',
      '  pw-devserver traffic fetch [--config devserver.config.js] [--since id] [--count 100] [--dump-count n] [--raw]',
      '',
      'Fetches captured Whistle traffic and prints normalized JSON.',
      '',
      'Options:',
      '  --config <path>           Config file path. Defaults to devserver.config.js.',
      '  --since <id>              Fetch sessions after a Whistle row id cursor.',
      '  --count <n>               Maximum sessions to read. Defaults to 100.',
      '  --dump-count <n>          Ask Whistle for the latest n rows.',
      '  --filter-client-id <id>   Filter sessions by Whistle client id.',
      '  --raw                    Include raw Whistle rows.',
      '  --include-sensitive      Do not redact sensitive headers.',
      '  --include-bodies         Include request/response bodies when Whistle provides them.',
      '  --help, -h               Show this help.'
    ].join('\n');
  }

  if (command === 'traffic' && subcommand === 'capture') {
    return [
      'Usage:',
      '  pw-devserver traffic capture [--config devserver.config.js] [--count 100] [--raw] [--output traffic.json] [--poll-interval 1000] -- <command> [args...]',
      '',
      'Records a Whistle traffic baseline, runs a command, and captures sessions after the baseline.',
      '',
      'Options:',
      '  --config <path>           Config file path. Defaults to devserver.config.js.',
      '  --count <n>               Maximum sessions to read per poll. Defaults to 100.',
      '  --filter-client-id <id>   Filter sessions by Whistle client id.',
      '  --raw                    Include raw Whistle rows.',
      '  --include-sensitive      Do not redact sensitive headers.',
      '  --include-bodies         Include request/response bodies when Whistle provides them.',
      '  --output <path>          Persist capture JSON to this path.',
      '  --poll-interval <ms>     Poll interval while the command runs. Defaults to 1000.',
      '  --help, -h               Show this help.',
      '',
      'Example:',
      '  pw-devserver traffic capture --config devserver.config.js --output /tmp/pw-traffic.json -- npm run demo:e2e'
    ].join('\n');
  }

  if (command === 'traffic') {
    return [
      'Usage:',
      '  pw-devserver traffic baseline [--config devserver.config.js]',
      '  pw-devserver traffic fetch [--config devserver.config.js] [--since id] [--count 100] [--dump-count n] [--raw]',
      '  pw-devserver traffic capture [--config devserver.config.js] [--count 100] [--raw] [--output traffic.json] [--poll-interval 1000] -- <command> [args...]',
      '',
      'Commands:',
      '  baseline         Print the current Whistle traffic cursor.',
      '  fetch            Fetch captured traffic.',
      '  capture          Run a command and capture traffic during it.',
      '',
      'Use `pw-devserver traffic <command> --help` for command-specific help.'
    ].join('\n');
  }

  if (command === 'doctor') {
    return [
      'Usage:',
      '  pw-devserver doctor [--config devserver.config.js]',
      '',
      'Prints config, Whistle reachability, rule counts, and Playwright proxy info as JSON.',
      '',
      'Options:',
      '  --config <path>  Config file path. Defaults to devserver.config.js.',
      '  --help, -h       Show this help.'
    ].join('\n');
  }

  if (command === 'agent') {
    return [
      'Usage:',
      '  pw-devserver agent guide',
      '',
      'Prints machine-readable setup guidance for client app AI agents.',
      '',
      'Commands:',
      '  guide            Print JSON workflow, config shape, commands, and verification contract.',
      '',
      'Options:',
      '  --help, -h       Show this help.'
    ].join('\n');
  }

  return [
    'Usage:',
    '  pw-devserver start [--config devserver.config.js] [--launch]',
    '  pw-devserver rules compile [--config devserver.config.js]',
    '  pw-devserver rules apply [--config devserver.config.js]',
    '  pw-devserver traffic baseline [--config devserver.config.js]',
    '  pw-devserver traffic fetch [--config devserver.config.js] [--since id] [--count 100] [--dump-count n] [--raw]',
    '  pw-devserver traffic capture [--config devserver.config.js] [--count 100] [--raw] [--output traffic.json] [--poll-interval 1000] -- <command> [args...]',
    '  pw-devserver agent guide',
    '  pw-devserver doctor [--config devserver.config.js]',
    '',
    'Use `pw-devserver <command> --help` for command-specific help.'
  ].join('\n');
}

function isRunnableCommand(command, subcommand) {
  if (command === 'start' || command === 'doctor') {
    return !subcommand;
  }
  if (command === 'rules') {
    return subcommand === 'compile' || subcommand === 'apply';
  }
  if (command === 'traffic') {
    return subcommand === 'baseline' || subcommand === 'fetch' || subcommand === 'capture';
  }
  if (command === 'agent') {
    return subcommand === 'guide';
  }
  return false;
}

function agentGuide() {
  return {
    tool: 'pw-devserver',
    command: 'agent guide',
    task: 'site-routing-setup',
    purpose: 'Guide a client app AI agent through fake-domain GUI/API routing setup and Whistle traffic verification.',
    workflow: [
      'discover-local-targets',
      'draft-sites-config',
      'compile-rules',
      'apply-or-start-devserver',
      'navigate-through-playwright-proxy',
      'inspect-whistle-traffic',
      'patch-config-until-url-realUrl-mappings-pass'
    ],
    configShape: {
      sites: {
        siteName: {
          hosts: ['example.local.test'],
          api: 'http://127.0.0.1:8080',
          apiPrefixes: ['/api/'],
          fallback: 'api',
          apps: {
            '/login/': {
              name: 'login',
              gui: 'http://127.0.0.1:5173',
              assets: ['/static/', '/assets/', '/@vite/', '/src/'],
              entries: ['/']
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
    },
    discovery: {
      collect: [
        'browser-facing hosts',
        'GUI app path keys',
        'GUI local target URLs',
        'GUI asset prefixes relative to each app path',
        'API local target URL',
        'API prefixes',
        'fallback owner'
      ],
      probes: [
        'curl <gui-target><app-path>',
        'curl <api-target><api-prefix>health-or-known-endpoint'
      ]
    },
    commands: {
      compile: 'pw-devserver rules compile --config devserver.config.js',
      apply: 'pw-devserver rules apply --config devserver.config.js',
      start: 'pw-devserver start --config devserver.config.js',
      baseline: 'pw-devserver traffic baseline --config devserver.config.js',
      fetch: 'pw-devserver traffic fetch --config devserver.config.js --since <startId>',
      capture: 'pw-devserver traffic capture --config devserver.config.js -- <test-command>'
    },
    verification: {
      sourceOfTruth: 'Whistle traffic records',
      mustCompare: ['url', 'realUrl', 'statusCode'],
      expectedMappings: [
        {
          kind: 'entry',
          url: 'http://example.local.test/login/',
          realUrl: 'http://127.0.0.1:5173/login/',
          statusCode: 200
        },
        {
          kind: 'asset',
          url: 'http://example.local.test/login/static/app.js',
          realUrl: 'http://127.0.0.1:5173/login/static/app.js',
          statusCode: 200
        },
        {
          kind: 'api',
          url: 'http://example.local.test/api/session',
          realUrl: 'http://127.0.0.1:8080/api/session',
          statusCode: 200
        },
        {
          kind: 'fallback',
          url: 'http://example.local.test/not-gui-owned',
          realUrl: 'http://127.0.0.1:8080/not-gui-owned'
        }
      ]
    },
    patchRules: [
      {
        symptom: 'asset request routes to API or fallback',
        action: 'Add the missing asset prefix under the owning app.'
      },
      {
        symptom: 'API request routes to GUI',
        action: 'Add the missing API prefix to site.apiPrefixes.'
      },
      {
        symptom: 'path routes to the wrong GUI',
        action: 'Add or correct the path key in sites.<site>.apps.'
      },
      {
        symptom: 'root app swallows a nested app',
        action: 'Keep both app keys; pw-devserver emits longer app paths before root.'
      }
    ],
    doneCriteria: [
      'compiled rules match intended ownership',
      'browser navigation succeeds for every app entry',
      'Whistle traffic proves expected url to realUrl mappings for entries, assets, API calls, and fallback'
    ]
  };
}

function get(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve({ ok: true, statusCode: res.statusCode });
    });
    req.on('error', (error) => resolve({ ok: false, error }));
    req.setTimeout(1000, () => {
      req.destroy(new Error(`Timed out reaching ${url}`));
    });
  });
}

async function doctor(config) {
  const devserver = createDevServer(config);
  const whistle = await get(devserver.whistleUrl);
  return {
    configLoaded: true,
    whistleUrl: devserver.whistleUrl,
    whistleReachable: whistle.ok,
    whistleStatusCode: whistle.statusCode || null,
    legacyMockCount: config.mocks.length,
    ruleCount: config.rules.length,
    rawRuleCount: config.rawRules.length,
    playwrightProxy: devserver.createPlaywrightLaunchOptions().proxy.server
  };
}

function getTrafficOptions(args) {
  const options = {
    count: args.count,
    dumpCount: args.dumpCount,
    raw: args.raw,
    includeSensitive: args.includeSensitive,
    includeBodies: args.includeBodies,
    filterClientId: args.filterClientId
  };
  if (args.since) {
    options.startTime = args.since;
    options.lastRowId = args.since;
  }
  return options;
}

function printJson(value) {
  console.log(JSON.stringify(value, null, 2));
}

function writeJsonFile(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function createTrafficWriter(outputPath) {
  if (!outputPath) {
    return null;
  }
  const resolved = path.resolve(process.cwd(), outputPath);
  const tempPath = `${resolved}.tmp-${process.pid}-${Date.now()}`;
  return {
    path: resolved,
    tempPath,
    write(value) {
      writeJsonFile(tempPath, value);
    },
    finish(value) {
      this.write(value);
      fs.renameSync(tempPath, resolved);
    }
  };
}

function mergeTraffic(target, source) {
  const seen = new Set(target.sessions.map((session) => session.id));
  source.sessions.forEach((session) => {
    if (!seen.has(session.id)) {
      seen.add(session.id);
      target.sessions.push(session);
    }
  });

  if (target.rawSessions && source.rawSessions) {
    const rawSeen = new Set(target.rawSessions.map((session) => session.id));
    source.rawSessions.forEach((session) => {
      if (!rawSeen.has(session.id)) {
        rawSeen.add(session.id);
        target.rawSessions.push(session);
      }
    });
  }

  source.newIds.forEach((id) => {
    if (target.newIds.indexOf(id) === -1) {
      target.newIds.push(id);
    }
  });

  target.ids = source.ids || target.ids;
  target.lastId = source.lastId || target.lastId;
  target.endId = source.endId || target.endId;
  target.hasNew = target.hasNew || source.hasNew;
  target.ec = source.ec;
  target.version = source.version || target.version;
  target.whistle = source.whistle || target.whistle;
  return target;
}

function createEmptyTraffic() {
  return {
    ids: [],
    newIds: [],
    sessions: [],
    hasNew: false
  };
}

function runCommand(commandArgs) {
  const promise = new Promise((resolve) => {
    if (!commandArgs.length) {
      resolve({ exitCode: 1, signal: null, error: 'Missing command after --' });
      return;
    }
    const child = spawn(commandArgs[0], commandArgs.slice(1), {
      stdio: 'inherit',
      shell: false
    });
    child.on('error', (error) => {
      resolve({ exitCode: 1, signal: null, error: error.message });
    });
    child.on('exit', (exitCode, signal) => {
      resolve({ exitCode, signal });
    });
  });
  return {
    promise
  };
}

async function captureTraffic(config, args) {
  const trafficOptions = getTrafficOptions(args);
  const recording = await startTrafficRecording(config, trafficOptions);
  const writer = createTrafficWriter(args.output);
  const captured = createEmptyTraffic();
  if (args.raw) {
    captured.rawSessions = [];
  }
  let cursor = recording.startId;
  let command;
  let commandDone = false;
  const intervalMs = args.pollInterval > 0 ? args.pollInterval : 1000;

  function snapshot(extra) {
    return Object.assign({
      command: command || null,
      output: writer && writer.path,
      tempOutput: writer && writer.tempPath,
      startId: recording.startId,
      traffic: captured
    }, extra || {});
  }

  async function poll() {
    const traffic = await getTraffic(config, Object.assign({}, trafficOptions, {
      startTime: cursor,
      lastRowId: cursor
    }));
    mergeTraffic(captured, traffic);
    cursor = traffic.lastId || traffic.endId || cursor;
    if (writer) {
      writer.write(snapshot({ complete: false }));
    }
  }

  if (writer) {
    writer.write(snapshot({ complete: false }));
  }

  const running = runCommand(args.commandArgs);
  const timer = setInterval(() => {
    if (!commandDone) {
      poll().catch((error) => {
        if (writer) {
          writer.write(snapshot({ complete: false, pollError: error.message }));
        }
      });
    }
  }, intervalMs);

  try {
    command = await running.promise;
    commandDone = true;
    await poll();
  } finally {
    clearInterval(timer);
  }

  const result = snapshot({ complete: true });
  if (writer) {
    writer.finish(result);
    console.log(`Traffic written to ${writer.path}`);
    return result;
  }
  printJson(result);
  return result;
}

function installShutdown(devserver) {
  let stopping = false;

  async function shutdown(signal) {
    if (stopping) {
      return;
    }
    stopping = true;
    try {
      await devserver.stop();
      process.exitCode = signal === 'SIGINT' || signal === 'SIGTERM' ? 0 : process.exitCode;
    } catch (error) {
      console.error(error.stack || error.message);
      process.exitCode = 1;
    }
  }

  process.once('SIGINT', () => {
    shutdown('SIGINT').finally(() => process.exit());
  });
  process.once('SIGTERM', () => {
    shutdown('SIGTERM').finally(() => process.exit());
  });
}

async function main(argv = process.argv) {
  const args = parseArgs(argv);
  if (!args.command || args.command === '--help' || args.command === '-h' || args.help) {
    console.log(usage(args.command, args.subcommand));
    return;
  }

  if (args.errors.length) {
    console.error(args.errors.join('\n'));
    console.error('');
    console.error(usage(args.command, args.subcommand));
    process.exitCode = 1;
    return;
  }

  if (!isRunnableCommand(args.command, args.subcommand)) {
    console.error(usage(args.command, args.subcommand));
    process.exitCode = 1;
    return;
  }

  if (args.command === 'agent' && args.subcommand === 'guide') {
    printJson(agentGuide());
    return;
  }

  const config = loadConfig(args.config);

  if (args.command === 'rules' && args.subcommand === 'compile') {
    process.stdout.write(compileRules(config));
  } else if (args.command === 'rules' && args.subcommand === 'apply') {
    const devserver = createDevServer(config);
    const result = await devserver.applyRules();
    console.log(`Applied ${result.ruleName} to ${result.url}`);
  } else if (args.command === 'doctor') {
    console.log(JSON.stringify(await doctor(config), null, 2));
  } else if (args.command === 'traffic' && args.subcommand === 'baseline') {
    const recording = await startTrafficRecording(config, getTrafficOptions(args));
    printJson({
      whistleUrl: createDevServer(config).whistleUrl,
      startId: recording.startId,
      baseline: recording.baseline
    });
  } else if (args.command === 'traffic' && args.subcommand === 'fetch') {
    printJson(await getTraffic(config, getTrafficOptions(args)));
  } else if (args.command === 'traffic' && args.subcommand === 'capture') {
    const result = await captureTraffic(config, args);
    if (result.command && result.command.exitCode) {
      process.exitCode = result.command.exitCode;
    }
  } else if (args.command === 'start') {
    const devserver = createDevServer(config);
    await devserver.start({ launchPlaywright: args.launch });
    installShutdown(devserver);
    console.log(`Whistle UI: ${devserver.whistleUrl}`);
    console.log(`Playwright proxy: ${devserver.createPlaywrightLaunchOptions().proxy.server}`);
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.stack || error.message);
    process.exitCode = 1;
  });
}

module.exports = {
  doctor,
  agentGuide,
  captureTraffic,
  isRunnableCommand,
  main,
  parseArgs,
  usage
};
