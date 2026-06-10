function createPlaywrightLaunchOptions(config) {
  const server = `http://${config.whistle.host}:${config.whistle.port}`;
  return {
    headless: config.playwright.headed === false,
    proxy: {
      server
    }
  };
}

async function launchPlaywright(config) {
  const playwright = require('playwright');
  const browserName = config.playwright.browser || 'chromium';
  const launcher = playwright[browserName];
  if (!launcher || typeof launcher.launch !== 'function') {
    throw new Error(`Unsupported Playwright browser: ${browserName}`);
  }
  return launcher.launch(createPlaywrightLaunchOptions(config));
}

module.exports = {
  createPlaywrightLaunchOptions,
  launchPlaywright
};
