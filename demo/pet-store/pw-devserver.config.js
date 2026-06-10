module.exports = {
  whistle: {
    host: '127.0.0.1',
    port: 38899,
    ruleName: 'pet-store.demo',
    start: true
  },
  playwright: {
    browser: 'chromium',
    headed: false
  },
  rules: [
    {
      name: 'pet-crud',
      match: '/^http:\\/\\/pet\\.store\\/(api\\/pets.*)$/',
      operations: [
        'http://127.0.0.1:33101/$1'
      ]
    }
  ],
  rawRules: [
    'pet.store disable://cache'
  ]
};
