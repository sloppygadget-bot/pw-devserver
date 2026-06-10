module.exports = {
  whistle: {
    host: '127.0.0.1',
    port: 38899,
    ruleName: 'pw-devserver.site-routing',
    start: true
  },
  playwright: {
    browser: 'chromium',
    headed: false
  },
  sites: {
    testsite: {
      hosts: ['pw-test.local.test'],
      api: 'http://127.0.0.1:33180',
      apiPrefixes: ['/api/'],
      fallback: 'api',
      apps: {
        '/login/': {
          name: 'login',
          gui: 'http://127.0.0.1:33173',
          assets: ['/static/'],
          entries: ['/']
        },
        '/portal/': {
          name: 'portal',
          gui: 'http://127.0.0.1:33174',
          assets: ['/static/'],
          entries: ['/']
        }
      }
    }
  }
};
