const assert = require('assert');
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');
const playwright = require('playwright');
const { createDevServer } = require('..');
const config = require('./site-routing.config');

const testsiteRoot = path.resolve(__dirname, '../../pw-testsite');

function waitForHttp(url, timeoutMs = 10000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    function check() {
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', (error) => {
        if (Date.now() - started > timeoutMs) {
          reject(error);
          return;
        }
        setTimeout(check, 100);
      });
      req.setTimeout(1000, () => req.destroy(new Error(`Timed out reaching ${url}`)));
    }
    check();
  });
}

function startTestsite() {
  const child = spawn(process.execPath, ['server.js'], {
    cwd: testsiteRoot,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout.on('data', (chunk) => process.stdout.write(chunk));
  child.stderr.on('data', (chunk) => process.stderr.write(chunk));
  return child;
}

function stopChild(child) {
  return new Promise((resolve) => {
    if (!child || child.exitCode != null) {
      resolve();
      return;
    }
    child.once('exit', () => resolve());
    child.kill('SIGTERM');
    setTimeout(() => {
      if (child.exitCode == null) {
        child.kill('SIGKILL');
      }
    }, 1000);
  });
}

function hasRoute(traffic, urlIncludes, realUrlIncludes, statusCode) {
  return traffic.sessions.some((session) => (
    String(session.url || '').includes(urlIncludes) &&
    String(session.realUrl || '').includes(realUrlIncludes) &&
    (statusCode == null || session.statusCode === statusCode)
  ));
}

(async () => {
  const site = startTestsite();
  let devserver;
  let browser;

  try {
    await Promise.all([
      waitForHttp('http://127.0.0.1:33173/login/'),
      waitForHttp('http://127.0.0.1:33174/portal/'),
      waitForHttp('http://127.0.0.1:33180/api/session')
    ]);

    devserver = createDevServer(config);
    await devserver.start();
    const recording = await devserver.startTrafficRecording();

    browser = await playwright.chromium.launch(devserver.createPlaywrightLaunchOptions());
    const page = await browser.newPage();

    await page.goto('http://pw-test.local.test/login/', { waitUntil: 'networkidle' });
    assert.strictEqual(await page.locator('[data-app-title]').textContent(), 'Login App');
    assert.strictEqual(await page.locator('[data-api-result]').textContent(), 'api-session');
    assert.strictEqual(await page.evaluate(() => window.__LOGIN_ASSET_LOADED__), true);

    await page.goto('http://pw-test.local.test/portal/', { waitUntil: 'networkidle' });
    assert.strictEqual(await page.locator('[data-app-title]').textContent(), 'Portal App');
    assert.strictEqual(await page.locator('[data-api-result]').textContent(), 'api-portal');
    assert.strictEqual(await page.evaluate(() => window.__PORTAL_ASSET_LOADED__), true);

    const fallback = await page.goto('http://pw-test.local.test/not-gui-owned', { waitUntil: 'networkidle' });
    assert.strictEqual(fallback.status(), 418);
    assert.deepStrictEqual(await fallback.json(), {
      service: 'api-fallback',
      path: '/not-gui-owned'
    });

    const traffic = await recording.stop();
    assert(hasRoute(traffic, 'pw-test.local.test/login/', '127.0.0.1:33173/login/', 200));
    assert(hasRoute(traffic, 'pw-test.local.test/login/static/login.js', '127.0.0.1:33173/login/static/login.js', 200));
    assert(hasRoute(traffic, 'pw-test.local.test/api/session', '127.0.0.1:33180/api/session', 200));
    assert(hasRoute(traffic, 'pw-test.local.test/portal/', '127.0.0.1:33174/portal/', 200));
    assert(hasRoute(traffic, 'pw-test.local.test/portal/static/portal.js', '127.0.0.1:33174/portal/static/portal.js', 200));
    assert(hasRoute(traffic, 'pw-test.local.test/api/portal', '127.0.0.1:33180/api/portal', 200));
    assert(hasRoute(traffic, 'pw-test.local.test/not-gui-owned', '127.0.0.1:33180/not-gui-owned', 418));

    console.log('site-routing.test.js passed');
  } finally {
    if (browser) {
      await browser.close();
    }
    if (devserver) {
      await devserver.stop();
    }
    await stopChild(site);
  }
})().then(() => {
  process.exit(0);
}).catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});
