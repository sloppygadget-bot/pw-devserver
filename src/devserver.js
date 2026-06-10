const { withDefaults } = require('./config');
const { compileRules } = require('./rules');
const { applyRules, getWhistleUrl, startWhistle, waitForHttp } = require('./whistle');
const { createPlaywrightLaunchOptions, launchPlaywright } = require('./playwright');
const { findTraffic, getTraffic, getTrafficData, startTrafficRecording } = require('./traffic');

function closeServer(server) {
  if (!server || typeof server.close !== 'function') {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    server.close(() => resolve());
  });
}

async function stopWhistle(instance) {
  if (!instance) {
    return;
  }
  if (typeof instance.close === 'function') {
    instance.close();
    return;
  }
  if (typeof instance.stop === 'function') {
    instance.stop();
    return;
  }
  await Promise.all([
    closeServer(instance.server),
    closeServer(instance.httpServer),
    closeServer(instance.httpsServer),
    closeServer(instance.socksServer)
  ]);
}

function createDevServer(inputConfig) {
  const config = withDefaults(inputConfig);
  let whistleInstance;
  let browser;

  return {
    config,
    get whistleUrl() {
      return getWhistleUrl(config);
    },
    compileRules() {
      return compileRules(config);
    },
    async start(options) {
      const opts = options || {};
      if (config.whistle.start !== false && opts.startWhistle !== false) {
        whistleInstance = startWhistle(config);
      }
      await waitForHttp(getWhistleUrl(config), { timeoutMs: opts.timeoutMs || 15000 });
      if (opts.applyRules !== false) {
        await this.applyRules();
      }
      if (opts.launchPlaywright) {
        browser = await launchPlaywright(config);
      }
      return this;
    },
    applyRules(rulesText) {
      return applyRules(config, rulesText);
    },
    getTraffic(options) {
      return getTraffic(config, options);
    },
    getTrafficData(options) {
      return getTrafficData(config, options);
    },
    startTrafficRecording(options) {
      return startTrafficRecording(config, options);
    },
    findTraffic(sessions, matcher) {
      return findTraffic(sessions, matcher);
    },
    createPlaywrightLaunchOptions() {
      return createPlaywrightLaunchOptions(config);
    },
    async launchPlaywright() {
      browser = await launchPlaywright(config);
      return browser;
    },
    async stop() {
      if (browser) {
        await browser.close();
        browser = null;
      }
      await stopWhistle(whistleInstance);
      whistleInstance = null;
    }
  };
}

module.exports = {
  createDevServer
};
