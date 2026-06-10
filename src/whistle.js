const http = require('http');
const { compileRules } = require('./rules');

function getWhistleUrl(config) {
  return `http://${config.whistle.host}:${config.whistle.port}`;
}

function waitForHttp(url, options) {
  const timeoutMs = options && options.timeoutMs ? options.timeoutMs : 10000;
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
        } else {
          setTimeout(check, 250);
        }
      });
      req.setTimeout(1000, () => {
        req.destroy(new Error(`Timed out reaching ${url}`));
      });
    }
    check();
  });
}

function postForm(url, form) {
  const body = new URLSearchParams(form).toString();
  const parsed = new URL(url);
  const options = {
    hostname: parsed.hostname,
    port: parsed.port || 80,
    path: `${parsed.pathname}${parsed.search}`,
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      'content-length': Buffer.byteLength(body)
    }
  };

  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject(new Error(`Whistle API returned ${res.statusCode}: ${data}`));
          return;
        }
        resolve(data);
      });
    });
    req.on('error', reject);
    req.end(body);
  });
}

function getJson(url, headers) {
  const parsed = new URL(url);
  const options = {
    hostname: parsed.hostname,
    port: parsed.port || 80,
    path: `${parsed.pathname}${parsed.search}`,
    method: 'GET',
    headers: headers || {}
  };

  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject(new Error(`Whistle API returned ${res.statusCode}: ${data}`));
          return;
        }
        try {
          resolve(JSON.parse(data));
        } catch (error) {
          reject(new Error(`Whistle API returned invalid JSON: ${error.message}`));
        }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function applyRules(config, rulesText) {
  const value = rulesText || compileRules(config);
  const url = `${getWhistleUrl(config)}/cgi-bin/rules/add`;
  const body = await postForm(url, {
    name: config.whistle.ruleName,
    value,
    selected: '1'
  });
  return {
    url,
    ruleName: config.whistle.ruleName,
    body
  };
}

function startWhistle(config) {
  const whistle = require('whistle');
  if (typeof whistle === 'function') {
    return whistle({
      host: config.whistle.host,
      port: config.whistle.port
    });
  }
  if (whistle && typeof whistle.start === 'function') {
    return whistle.start({
      host: config.whistle.host,
      port: config.whistle.port
    });
  }
  throw new Error('Installed whistle package does not expose a start function');
}

module.exports = {
  applyRules,
  getJson,
  getWhistleUrl,
  startWhistle,
  waitForHttp
};
