const { createDevServer } = require('./src/devserver');
const { compileRules } = require('./src/rules');
const { applyRules } = require('./src/whistle');
const { createPlaywrightLaunchOptions } = require('./src/playwright');
const { loadConfig, withDefaults } = require('./src/config');
const {
  findTraffic,
  getTraffic,
  getTrafficData,
  normalizeSession,
  normalizeTrafficResponse,
  startTrafficRecording
} = require('./src/traffic');

module.exports = {
  applyRules,
  compileRules,
  createDevServer,
  createPlaywrightLaunchOptions,
  findTraffic,
  getTraffic,
  getTrafficData,
  loadConfig,
  normalizeSession,
  normalizeTrafficResponse,
  startTrafficRecording,
  withDefaults
};
