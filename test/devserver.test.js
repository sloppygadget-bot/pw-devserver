const assert = require('assert');
const { createDevServer } = require('../src/devserver');

const devserver = createDevServer({
  whistle: {
    host: '127.0.0.1',
    port: 18899,
    start: false
  },
  mockserver: {
    host: '127.0.0.1',
    port: 13101
  },
  mocks: [
    {
      match: '/^https?:\\/\\/api\\.test\\/(v1\\/items.*)$/'
    }
  ]
});

assert.strictEqual(devserver.mockserver, undefined);
assert.strictEqual(devserver.whistleUrl, 'http://127.0.0.1:18899');
assert(devserver.compileRules().includes('http://127.0.0.1:13101/$1'));

console.log('devserver.test.js passed');
