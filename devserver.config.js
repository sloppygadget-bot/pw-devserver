module.exports = {
  whistle: {
    host: '127.0.0.1',
    port: 8899,
    ruleName: 'pw-devserver.generated'
  },
  playwright: {
    browser: 'chromium',
    headed: true
  },
  mocks: [],
  sites: {
    product: {
      hosts: ['product.local.test', 'www.product.local.test'],
      api: 'http://127.0.0.1:8080',
      apiPrefixes: ['/api/', '/graphql'],
      fallback: 'api',
      apps: {
        '/login/': {
          name: 'login',
          gui: 'http://127.0.0.1:5173',
          assets: ['/static/', '/ui/', '/@vite/', '/src/'],
          entries: ['/', '/resetpassword']
        },
        '/portal/': {
          name: 'portal',
          gui: 'http://127.0.0.1:5174',
          assets: ['/static/', '/ui/', '/@vite/', '/src/'],
          entries: ['/']
        }
      }
    }
  },
  rules: [
    {
      name: 'example-users',
      match: '/^https?:\\/\\/api\\.example\\.com\\/(v1\\/users.*)$/',
      operations: [
        'http://127.0.0.1:3101/$1'
      ]
    }
  ],
  rawRules: []
};
