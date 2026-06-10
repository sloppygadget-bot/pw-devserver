const path = require('path');

const DEFAULT_CONFIG = {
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
};

function mergeSection(defaults, value) {
  return Object.assign({}, defaults, value || {});
}

function withDefaults(config) {
  const input = config || {};
  return {
    whistle: mergeSection(DEFAULT_CONFIG.whistle, input.whistle),
    mockserver: mergeSection(DEFAULT_CONFIG.mockserver, input.mockserver),
    playwright: mergeSection(DEFAULT_CONFIG.playwright, input.playwright),
    mocks: Array.isArray(input.mocks) ? input.mocks : [],
    sites: input.sites && typeof input.sites === 'object' ? input.sites : {},
    rules: Array.isArray(input.rules) ? input.rules : [],
    rawRules: Array.isArray(input.rawRules) ? input.rawRules : []
  };
}

function loadConfig(configPath) {
  const resolved = path.resolve(process.cwd(), configPath || 'devserver.config.js');
  delete require.cache[resolved];
  return withDefaults(require(resolved));
}

module.exports = {
  DEFAULT_CONFIG,
  loadConfig,
  withDefaults
};
