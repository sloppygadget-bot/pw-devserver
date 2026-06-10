const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { createDevServer } = require('../../..');
const { startDemoApp } = require('../app');
const { startPetsMockServer } = require('../mocks/pets');
const config = require('../pw-devserver.config');

const resultsDir = path.join(__dirname, '../test-results');
const tracePath = path.join(resultsDir, 'trace.zip');

async function main() {
  fs.mkdirSync(resultsDir, { recursive: true });
  fs.rmSync(tracePath, { force: true });

  const app = await startDemoApp({ host: '127.0.0.1', port: 3200 });
  const petsMock = await startPetsMockServer({ host: '127.0.0.1', port: 33101 });
  const devserver = createDevServer(config);
  let browser;

  try {
    await devserver.start({ timeoutMs: 20000 });
    browser = await chromium.launch({
      ...devserver.createPlaywrightLaunchOptions(),
      executablePath: chromium.executablePath()
    });
    const context = await browser.newContext();
    await context.tracing.start({ screenshots: true, snapshots: true, sources: true });
    const page = await context.newPage();

    await page.goto(app.url);
    await page.locator('#username').fill('manager');
    await page.locator('#password').fill('secret');
    await Promise.all([
      page.waitForResponse((response) => response.url().endsWith('/api/login') && response.status() === 200),
      page.locator('#loginForm button[type="submit"]').click()
    ]);

    await page.waitForSelector('#workspace:not(.hidden)');
    assert.strictEqual(await page.locator('#sessionUser').textContent(), 'Store Manager');
    await page.waitForSelector('tr[data-pet-id="1"]');
    assert.strictEqual(await page.locator('#petCount').textContent(), '3 pets');

    await page.locator('#petName').fill('Pebble');
    await page.locator('#petSpecies').fill('gecko');
    await page.locator('#petStatus').selectOption('available');
    await Promise.all([
      page.waitForResponse((response) => response.url() === 'http://pet.store/api/pets' && response.status() === 201),
      page.locator('#savePet').click()
    ]);
    await page.waitForSelector('tr:has-text("Pebble")');
    assert.strictEqual(await page.locator('#petCount').textContent(), '4 pets');

    const row = page.locator('tr:has-text("Pebble")');
    await row.locator('button[data-action="edit"]').click();
    await page.locator('#petName').fill('Pebble Prime');
    await page.locator('#petStatus').selectOption('pending');
    await Promise.all([
      page.waitForResponse((response) => response.url().includes('http://pet.store/api/pets/4') && response.status() === 200),
      page.locator('#savePet').click()
    ]);
    await page.waitForSelector('tr:has-text("Pebble Prime")');
    assert.strictEqual(await page.locator('tr:has-text("Pebble Prime") td').nth(2).textContent(), 'pending');

    await Promise.all([
      page.waitForResponse((response) => response.url().includes('http://pet.store/api/pets/4') && response.status() === 204),
      page.locator('tr:has-text("Pebble Prime") button[data-action="delete"]').click()
    ]);
    await page.waitForFunction(() => !document.body.textContent.includes('Pebble Prime'));
    assert.strictEqual(await page.locator('#petCount').textContent(), '3 pets');

    await context.tracing.stop({ path: tracePath });
    await context.close();
    console.log(`pet-crud.spec.js passed; trace written to ${tracePath}`);
  } finally {
    if (browser) {
      await browser.close();
    }
    await devserver.stop();
    await petsMock.stop();
    await app.stop();
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
