const { withDefaults } = require('./config');
const { getJson, getWhistleUrl } = require('./whistle');

const DEFAULT_COUNT = 100;
const SENSITIVE_HEADERS = new Set([
  'authorization',
  'cookie',
  'proxy-authorization',
  'set-cookie',
  'x-auth-token',
  'x-cross-region-token'
]);

function buildQuery(params) {
  const search = new URLSearchParams();
  Object.keys(params).forEach((key) => {
    const value = params[key];
    if (value == null || value === '') {
      return;
    }
    if (Array.isArray(value)) {
      if (value.length) {
        search.set(key, value.join(','));
      }
      return;
    }
    search.set(key, String(value));
  });
  return search.toString();
}

function getTrafficUrl(config, options) {
  const query = buildQuery(Object.assign({
    clientId: options.clientId,
    startLogTime: -2,
    startSvrLogTime: -2,
    ids: options.ids,
    startTime: options.startTime,
    dumpCount: options.dumpCount || 0,
    lastRowId: options.lastRowId,
    logId: options.logId || '',
    count: options.count == null ? DEFAULT_COUNT : options.count,
    _: Date.now()
  }, options.query || {}));
  return `${getWhistleUrl(config)}/cgi-bin/get-data?${query}`;
}

function getFilterHeaders(options) {
  const headers = {};
  if (options.filterClientId) {
    headers['x-whistle-filter-client-id'] = options.filterClientId;
  }
  if (options.filterKey && options.filterValue != null) {
    headers['x-whistle-filter-key'] = options.filterKey;
    headers['x-whistle-filter-value'] = String(options.filterValue);
  }
  return headers;
}

async function getTrafficData(inputConfig, options) {
  const config = withDefaults(inputConfig);
  const opts = options || {};
  const url = getTrafficUrl(config, opts);
  const body = await getJson(url, getFilterHeaders(opts));
  return {
    url,
    body
  };
}

function redactHeaders(headers, includeSensitive) {
  if (!headers || includeSensitive) {
    return headers || {};
  }
  const result = {};
  Object.keys(headers).forEach((name) => {
    result[name] = SENSITIVE_HEADERS.has(name.toLowerCase()) ? '[redacted]' : headers[name];
  });
  return result;
}

function getBody(data, includeBodies) {
  if (!includeBodies || !data) {
    return undefined;
  }
  if (data.base64) {
    return {
      base64: data.base64
    };
  }
  if (data.body === false) {
    return false;
  }
  return data.body;
}

function normalizeSession(item, options) {
  const opts = options || {};
  const req = item.req || {};
  const res = item.res || {};
  return {
    id: item.id,
    url: item.url,
    realUrl: item.realUrl,
    method: req.method,
    statusCode: res.statusCode,
    statusMessage: res.statusMessage,
    useH2: item.useH2,
    requestHeaders: redactHeaders(req.headers, opts.includeSensitive),
    responseHeaders: redactHeaders(res.headers, opts.includeSensitive),
    requestBody: getBody(req, opts.includeBodies),
    responseBody: getBody(res, opts.includeBodies),
    requestSize: req.size,
    responseSize: res.size,
    requestIp: req.ip,
    requestPort: req.port,
    responseIp: res.ip,
    responsePort: res.port,
    startTime: item.startTime,
    dnsTime: item.dnsTime,
    requestTime: item.requestTime,
    responseTime: item.responseTime,
    endTime: item.endTime,
    durationMs: item.endTime && item.startTime ? item.endTime - item.startTime : undefined,
    rules: item.rules,
    rulesHeaders: item.rulesHeaders
  };
}

function getRawSessions(responseBody) {
  const rows = responseBody && responseBody.data && responseBody.data.data;
  return rows ? Object.keys(rows).map((id) => rows[id]) : [];
}

function normalizeTrafficResponse(responseBody, options) {
  const data = responseBody && responseBody.data || {};
  const rawSessions = getRawSessions(responseBody);
  return {
    ec: responseBody && responseBody.ec,
    version: responseBody && responseBody.version,
    whistle: {
      host: responseBody && responseBody.server && responseBody.server.host,
      port: responseBody && responseBody.server && responseBody.server.port,
      pid: responseBody && responseBody.server && responseBody.server.pid,
      interceptHttpsConnects: responseBody && responseBody.interceptHttpsConnects,
      enableHttp2: responseBody && responseBody.enableHttp2
    },
    ids: data.ids || [],
    newIds: data.newIds || [],
    lastId: data.lastId,
    endId: data.endId,
    hasNew: !!data.hasNew,
    sessions: rawSessions.map((item) => normalizeSession(item, options)),
    rawSessions: options && options.raw ? rawSessions : undefined
  };
}

async function getTraffic(inputConfig, options) {
  const result = await getTrafficData(inputConfig, options);
  return normalizeTrafficResponse(result.body, options);
}

async function startTrafficRecording(inputConfig, options) {
  const config = withDefaults(inputConfig);
  const opts = options || {};
  const baselineResult = await getTrafficData(config, Object.assign({}, opts, {
    count: 0,
    startTime: -2,
    dumpCount: 0
  }));
  const baseline = normalizeTrafficResponse(baselineResult.body, opts);
  const startId = baseline.endId || baseline.lastId || '0';

  return {
    config,
    startId,
    baseline,
    async read(readOptions) {
      const merged = Object.assign({}, opts, readOptions || {}, {
        startTime: startId,
        lastRowId: startId
      });
      return getTraffic(config, merged);
    },
    async stop(readOptions) {
      return this.read(readOptions);
    }
  };
}

function matchesValue(actual, expected) {
  if (expected == null) {
    return true;
  }
  if (expected instanceof RegExp) {
    return expected.test(String(actual || ''));
  }
  return actual === expected;
}

function findTraffic(sessions, matcher) {
  if (typeof matcher === 'function') {
    return sessions.filter(matcher);
  }
  const criteria = matcher || {};
  return sessions.filter((session) => {
    if (!matchesValue(session.method, criteria.method)) {
      return false;
    }
    if (!matchesValue(session.statusCode, criteria.statusCode)) {
      return false;
    }
    if (criteria.urlIncludes && String(session.url || '').indexOf(criteria.urlIncludes) === -1) {
      return false;
    }
    if (criteria.realUrlIncludes && String(session.realUrl || '').indexOf(criteria.realUrlIncludes) === -1) {
      return false;
    }
    if (criteria.url && !matchesValue(session.url, criteria.url)) {
      return false;
    }
    if (criteria.realUrl && !matchesValue(session.realUrl, criteria.realUrl)) {
      return false;
    }
    return true;
  });
}

module.exports = {
  findTraffic,
  getRawSessions,
  getTraffic,
  getTrafficData,
  normalizeSession,
  normalizeTrafficResponse,
  startTrafficRecording
};
