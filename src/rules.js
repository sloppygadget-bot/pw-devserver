const { withDefaults } = require('./config');

function normalizeOperation(operation) {
  if (typeof operation === 'string') {
    return operation;
  }
  if (!operation || typeof operation !== 'object') {
    throw new TypeError('Rule operation must be a string or object');
  }
  if (!operation.protocol) {
    throw new TypeError('Rule operation object requires a protocol');
  }
  if (operation.value == null || operation.value === '') {
    return String(operation.protocol);
  }
  return `${operation.protocol}://${formatValue(operation.value)}`;
}

function formatValue(value) {
  if (typeof value === 'string') {
    return needsParens(value) ? `(${value})` : value;
  }
  if (Buffer.isBuffer(value)) {
    return `(${value.toString('utf8')})`;
  }
  if (typeof value === 'object') {
    return `(${JSON.stringify(value)})`;
  }
  return String(value);
}

function needsParens(value) {
  return /\s|\n|\r|\t/.test(value);
}

function normalizeArray(value, name) {
  if (value == null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new TypeError(`${name} must be an array`);
  }
  return value;
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

function normalizeTarget(target, name) {
  if (typeof target !== 'string' || !target) {
    throw new TypeError(`${name} requires a target URL`);
  }
  return target.replace(/\/+$/, '');
}

function normalizePathPrefix(prefix, name) {
  if (typeof prefix !== 'string' || !prefix.startsWith('/')) {
    throw new TypeError(`${name} entries must be absolute paths`);
  }
  return prefix;
}

function unique(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

function joinMountPath(mount, value, name) {
  const normalizedMount = normalizePathPrefix(mount, name);
  if (value == null || value === '') {
    return normalizedMount;
  }
  if (typeof value !== 'string') {
    throw new TypeError(`${name} entries must be strings`);
  }
  if (value === '/') {
    return normalizedMount;
  }
  if (value.startsWith(normalizedMount)) {
    return value;
  }
  const separator = normalizedMount.endsWith('/') ? '' : '/';
  return `${normalizedMount}${separator}${value.replace(/^\/+/, '')}`;
}

function compileHostPrefixRule(host, prefix, target, name) {
  const pathPrefix = normalizePathPrefix(prefix, name);
  const normalizedTarget = normalizeTarget(target, name);
  const suffixPattern = pathPrefix.endsWith('/') ? '(.*)' : '($|[/?#].*)';
  return compileGenericRule({
    name,
    match: `/^https?:\\/\\/${escapeRegex(host)}${escapeRegex(pathPrefix)}${suffixPattern}$/`,
    operations: [`${normalizedTarget}${pathPrefix}$1`]
  });
}

function compileHostEntryRule(host, entry, target, name) {
  const path = normalizePathPrefix(entry, name);
  const normalizedTarget = normalizeTarget(target, name);
  return compileGenericRule({
    name,
    match: `/^https?:\\/\\/${escapeRegex(host)}${escapeRegex(path)}(\\?.*)?$/`,
    operations: [`${normalizedTarget}${path}$1`]
  });
}

function compileHostFallbackRule(host, target, name) {
  const normalizedTarget = normalizeTarget(target, name);
  return compileGenericRule({
    name,
    match: `/^https?:\\/\\/${escapeRegex(host)}\\/(.*)$/`,
    operations: [`${normalizedTarget}/$1`]
  });
}

function getSiteEntries(sites) {
  if (Array.isArray(sites)) {
    return sites.map((site, index) => {
      if (!site || typeof site !== 'object') {
        throw new TypeError(`sites[${index}] must be an object`);
      }
      return [site.name || site.host || `site-${index}`, site];
    });
  }
  return Object.keys(sites || {}).map((name) => [name, sites[name]]);
}

function getSiteHosts(siteName, site) {
  const hosts = [];
  if (/[.:]/.test(siteName)) {
    hosts.push(siteName);
  }
  if (site.host) {
    hosts.push(site.host);
  }
  normalizeArray(site.hosts, `${siteName}.hosts`).forEach((host) => hosts.push(host));
  if (!hosts.length) {
    hosts.push(siteName);
  }
  return unique(hosts);
}

function getFallbackTarget(scope, scopeName, inherited) {
  const fallback = scope.fallback == null ? inherited : scope.fallback;
  if (!fallback) {
    return null;
  }
  if (fallback === 'gui') {
    return scope.gui;
  }
  if (fallback === 'api') {
    return scope.api;
  }
  if (typeof fallback === 'string') {
    return fallback;
  }
  if (fallback && typeof fallback === 'object' && fallback.target) {
    return fallback.target;
  }
  throw new TypeError(`${scopeName}.fallback must be "gui", "api", or a target URL`);
}

function getAppEntries(apps, siteName) {
  if (apps == null) {
    return [];
  }
  if (Array.isArray(apps)) {
    return apps.map((app, index) => {
      if (!app || typeof app !== 'object') {
        throw new TypeError(`${siteName}.apps[${index}] must be an object`);
      }
      return [normalizePathPrefix(app.mount, `${siteName}.apps[${index}].mount`), app, index];
    });
  }
  if (typeof apps !== 'object') {
    throw new TypeError(`${siteName}.apps must be an object or array`);
  }
  return Object.keys(apps).map((mount, index) => {
    const app = apps[mount];
    if (!app || typeof app !== 'object') {
      throw new TypeError(`${siteName}.apps.${mount} must be an object`);
    }
    return [normalizePathPrefix(mount, `${siteName}.apps key`), app, index];
  });
}

function compareMountSpecificity(left, right) {
  if (left[0] === right[0]) {
    return left[2] - right[2];
  }
  return right[0].length - left[0].length;
}

function compileScopedSiteRules(host, scope, scopeName) {
  const lines = [];
  normalizeArray(scope.apiPrefixes, `${scopeName}.apiPrefixes`).forEach((prefix) => {
    lines.push(compileHostPrefixRule(host, prefix, scope.api, `${host}:api:${prefix}`));
  });

  normalizeArray(scope.assets, `${scopeName}.assets`).forEach((prefix) => {
    lines.push(compileHostPrefixRule(host, prefix, scope.gui, `${host}:asset:${prefix}`));
  });

  normalizeArray(scope.entries, `${scopeName}.entries`).forEach((entry) => {
    lines.push(compileHostEntryRule(host, entry, scope.gui, `${host}:entry:${entry}`));
  });
  return lines;
}

function compileMountedAppRules(host, site, mount, app, appName) {
  if (!app || typeof app !== 'object') {
    throw new TypeError(`${appName} must be an object`);
  }
  const appScope = Object.assign({}, app, {
    api: app.api || site.api
  });
  const lines = [];

  normalizeArray(appScope.apiPrefixes, `${appName}.apiPrefixes`).forEach((prefix) => {
    lines.push(compileHostPrefixRule(host, joinMountPath(mount, prefix, `${appName}.apiPrefixes`), appScope.api, `${host}:${app.name || mount}:api:${prefix}`));
  });

  normalizeArray(appScope.assets, `${appName}.assets`).forEach((prefix) => {
    lines.push(compileHostPrefixRule(host, joinMountPath(mount, prefix, `${appName}.assets`), appScope.gui, `${host}:${app.name || mount}:asset:${prefix}`));
  });

  const entries = normalizeArray(appScope.entries, `${appName}.entries`);
  (entries.length ? entries : [mount]).forEach((entry) => {
    lines.push(compileHostEntryRule(host, joinMountPath(mount, entry, `${appName}.entries`), appScope.gui, `${host}:${app.name || mount}:entry:${entry}`));
  });

  lines.push(compileHostPrefixRule(host, mount, appScope.gui, `${host}:${app.name || mount}:mount`));
  return lines;
}

function compileSiteRules(sites) {
  const lines = [];
  getSiteEntries(sites).forEach(([siteKey, site]) => {
    const siteName = `sites.${siteKey}`;
    if (!site || typeof site !== 'object') {
      throw new TypeError(`${siteName} must be an object`);
    }

    getSiteHosts(siteKey, site).forEach((host) => {
      compileScopedSiteRules(host, site, siteName).forEach((line) => lines.push(line));

      getAppEntries(site.apps, siteName)
        .sort(compareMountSpecificity)
        .forEach(([mount, app, index]) => {
          compileMountedAppRules(host, site, mount, app, `${siteName}.apps[${index}]`).forEach((line) => lines.push(line));
        });

      const fallbackTarget = getFallbackTarget(site, siteName);
      if (fallbackTarget) {
        lines.push(compileHostFallbackRule(host, fallbackTarget, `${host}:fallback`));
      }
    });
  });
  return lines;
}

function compileMockRule(mock, mockserver) {
  if (!mock || typeof mock !== 'object') {
    throw new TypeError('Mock entry must be an object');
  }
  if (!mock.match) {
    throw new TypeError('Mock entry requires a match pattern');
  }
  const protocol = mockserver.https ? 'https' : 'http';
  const host = mockserver.publicHost || mockserver.host;
  const capture = mock.capture || '$1';
  return `${mock.match} ${protocol}://${host}:${mockserver.port}/${capture}`;
}

function compileGenericRule(rule) {
  if (!rule || typeof rule !== 'object') {
    throw new TypeError('Rule entry must be an object');
  }
  if (!rule.match) {
    throw new TypeError('Rule entry requires a match pattern');
  }
  const parts = [rule.match];
  normalizeArray(rule.operations, 'operations').forEach((operation) => {
    parts.push(normalizeOperation(operation));
  });
  normalizeArray(rule.lineProps, 'lineProps').forEach((lineProp) => parts.push(lineProp));
  normalizeArray(rule.filters, 'filters').forEach((filter) => parts.push(filter));
  return parts.join(' ');
}

function compileRules(config) {
  const normalized = withDefaults(config);
  const lines = [
    '# Generated by pw-devserver from devserver.config.js',
    '# Do not edit this rule group directly; update config and re-apply.'
  ];

  normalized.mocks.forEach((mock) => {
    lines.push(compileMockRule(mock, normalized.mockserver));
  });

  compileSiteRules(normalized.sites).forEach((line) => {
    lines.push(line);
  });

  normalized.rules.forEach((rule) => {
    lines.push(compileGenericRule(rule));
  });

  normalized.rawRules.forEach((line) => {
    if (typeof line !== 'string') {
      throw new TypeError('rawRules entries must be strings');
    }
    lines.push(line);
  });

  return `${lines.join('\n')}\n`;
}

module.exports = {
  compileSiteRules,
  compileGenericRule,
  compileMockRule,
  compileRules,
  escapeRegex,
  formatValue
};
