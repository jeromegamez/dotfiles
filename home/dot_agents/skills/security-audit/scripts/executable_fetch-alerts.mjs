#!/usr/bin/env node
// Fetch open GitHub security advisories (triage/draft), Dependabot alerts,
// code scanning alerts, and secret scanning alerts for beste + jeromegamez.
//
// Usage:
//   fetch-alerts.mjs [--json] [owner/repo ...]

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const CONCURRENCY = 8;
const MAX_BUFFER = 20 * 1024 * 1024;
const PERSONAL_OWNER = 'jeromegamez';

const rawArgs = process.argv.slice(2);
const asJson = rawArgs.includes('--json');
const targets = rawArgs.filter((a) => a !== '--json');

const FEATURE_UNAVAILABLE_PATTERNS = [
  /dependabot alerts are disabled/i,
  /vulnerability alerts are disabled/i,
  /code scanning is not enabled/i,
  /no analysis found/i,
  /secret scanning is disabled/i,
  /advanced security must be enabled/i,
  /repository security advisories are disabled/i,
  /security advisories are disabled/i,
  /private vulnerability reporting is disabled/i,
];

const HARD_FAILURE_PATTERNS = [
  /rate limit/i,
  /abuse detection/i,
  /bad credentials/i,
  /requires authentication/i,
  /resource not accessible/i,
  /must have admin/i,
  /needs admin/i,
  /saml|sso/i,
];

function formatError(err) {
  const detail = (err?.stderr || err?.message || String(err)).trim();
  return detail.split('\n')[0];
}

function isFeatureUnavailableError(err) {
  if (!err || err instanceof SyntaxError || err.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') {
    return false;
  }
  const text = `${err.stderr || ''}\n${err.message || ''}`;
  if (!/\bHTTP\s+(403|404)\b/i.test(text)) {
    return false;
  }
  if (HARD_FAILURE_PATTERNS.some((re) => re.test(text))) {
    return false;
  }
  return FEATURE_UNAVAILABLE_PATTERNS.some((re) => re.test(text));
}

async function ghApiSingle(endpoint) {
  const { stdout } = await execFileAsync('gh', ['api', endpoint], {
    encoding: 'utf8',
    maxBuffer: MAX_BUFFER,
  });
  return JSON.parse(stdout);
}

async function ghApiPaginated(endpoint) {
  const { stdout } = await execFileAsync('gh', ['api', '--paginate', '--slurp', endpoint], {
    encoding: 'utf8',
    maxBuffer: MAX_BUFFER,
  });
  const trimmed = stdout.trim();
  if (!trimmed) {
    throw new Error(`Empty JSON response for ${endpoint}`);
  }
  const parsed = JSON.parse(trimmed);
  if (!Array.isArray(parsed)) {
    throw new Error(`Unexpected JSON response for ${endpoint}`);
  }
  return parsed.every((page) => Array.isArray(page)) ? parsed.flat() : parsed;
}

async function mapPool(items, limit, fn) {
  const results = new Array(items.length);
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const idx = i++;
      results[idx] = await fn(items[idx]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function extractAdvisoryRepo(advisory, fallbackRepo) {
  if (advisory.repository?.full_name) {
    return advisory.repository.full_name;
  }
  if (typeof advisory.url === 'string') {
    const apiMatch = advisory.url.match(/\/repos\/([^/]+\/[^/]+)\/security-advisories(?:\/|$)/);
    if (apiMatch) return apiMatch[1];
  }
  if (typeof advisory.html_url === 'string') {
    const htmlMatch = advisory.html_url.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/security\/advisories(?:\/|$)/);
    if (htmlMatch) return htmlMatch[1];
  }
  return fallbackRepo || '';
}

const mapAdvisory = (repo) => (a) => ({
  repo: extractAdvisoryRepo(a, repo),
  id: a.ghsa_id,
  state: a.state,
  severity: a.severity || 'unknown',
  summary: a.summary || '',
  url: a.html_url || null,
});

const mapDependabot = (repo) => (a) => ({
  repo: a.repository?.full_name || repo,
  number: a.number,
  severity: a.security_advisory?.severity || 'unknown',
  package: a.dependency?.package?.name || '',
  manifest: a.dependency?.manifest_path || '',
  summary: a.security_advisory?.summary || '',
  url: a.html_url || null,
});

const mapCodeScan = (repo) => (a) => ({
  repo: a.repository?.full_name || repo,
  number: a.number,
  tool: a.tool?.name || '',
  rule: a.rule?.id || '',
  severity: a.rule?.security_severity_level || a.rule?.severity || 'unknown',
  path: a.most_recent_instance?.location?.path || '',
  url: a.html_url || null,
});

const mapSecret = (repo) => (a) => ({
  repo: a.repository?.full_name || repo,
  number: a.number,
  type: a.secret_type_display_name || a.secret_type || '',
  state: a.state || '',
  url: a.html_url || null,
});

function buildTasks(repoTargets) {
  const tasks = [];
  const addRepo = (r) => {
    tasks.push(
      { kind: 'advisories', repo: r, endpoint: `repos/${r}/security-advisories?per_page=100` },
      { kind: 'dependabot', repo: r, endpoint: `repos/${r}/dependabot/alerts?state=open&per_page=100` },
      { kind: 'codeScanning', repo: r, endpoint: `repos/${r}/code-scanning/alerts?state=open&per_page=100` },
      { kind: 'secretScanning', repo: r, endpoint: `repos/${r}/secret-scanning/alerts?state=open&per_page=100` },
    );
  };
  for (const r of repoTargets) addRepo(r);
  return tasks;
}

try {
  await execFileAsync('gh', ['auth', 'status']);
} catch {
  process.stderr.write("error: gh is not authenticated (run 'gh auth login')\n");
  process.exit(1);
}

const out = { advisories: [], dependabot: [], codeScanning: [], secretScanning: [], errors: [] };

let tasks = [];
if (targets.length > 0) {
  tasks = buildTasks(targets);
} else {
  tasks.push(
    { kind: 'advisories', repo: 'beste', endpoint: 'orgs/beste/security-advisories?per_page=100' },
    { kind: 'dependabot', repo: 'beste', endpoint: 'orgs/beste/dependabot/alerts?state=open&per_page=100' },
    { kind: 'codeScanning', repo: 'beste', endpoint: 'orgs/beste/code-scanning/alerts?state=open&per_page=100' },
    { kind: 'secretScanning', repo: 'beste', endpoint: 'orgs/beste/secret-scanning/alerts?state=open&per_page=100' },
  );

  try {
    const viewer = await ghApiSingle('user');
    const viewerLogin = typeof viewer?.login === 'string' ? viewer.login : '';
    let userRepos;
    if (viewerLogin.toLowerCase() === PERSONAL_OWNER) {
      userRepos = await ghApiPaginated('user/repos?affiliation=owner&per_page=100');
      userRepos = userRepos.filter((r) => r.owner?.login?.toLowerCase() === PERSONAL_OWNER);
    } else {
      out.errors.push({
        kind: 'repos',
        repo: PERSONAL_OWNER,
        endpoint: 'user/repos?affiliation=owner&per_page=100',
        message: `Authenticated as ${viewerLogin || 'unknown'}; private ${PERSONAL_OWNER} repositories were not enumerated`,
      });
      userRepos = await ghApiPaginated(`users/${PERSONAL_OWNER}/repos?type=owner&per_page=100`);
    }
    const active = userRepos.filter((r) => !r.archived && !r.fork).map((r) => r.full_name);
    tasks.push(...buildTasks(active));
  } catch (err) {
    out.errors.push({
      kind: 'repos',
      repo: PERSONAL_OWNER,
      endpoint: 'user/repos?affiliation=owner&per_page=100',
      message: formatError(err),
    });
  }
}

await mapPool(tasks, CONCURRENCY, async (t) => {
  let items;
  try {
    items = await ghApiPaginated(t.endpoint);
  } catch (err) {
    // shortcut: 403/404 from repos with a feature disabled are ignored; upgrade if we need to audit which repos lack scanning
    if (isFeatureUnavailableError(err)) {
      return;
    }
    out.errors.push({
      kind: t.kind,
      repo: t.repo,
      endpoint: t.endpoint,
      message: formatError(err),
    });
    return;
  }

  if (!Array.isArray(items) || items.length === 0) return;
  const fallbackRepo = t.repo.includes('/') ? t.repo : '';
  if (t.kind === 'advisories') {
    const open = items.filter((a) => a.state !== 'published' && a.state !== 'closed');
    out.advisories.push(...open.map(mapAdvisory(fallbackRepo)));
  } else if (t.kind === 'dependabot') {
    out.dependabot.push(...items.map(mapDependabot(fallbackRepo)));
  } else if (t.kind === 'codeScanning') {
    out.codeScanning.push(...items.map(mapCodeScan(fallbackRepo)));
  } else if (t.kind === 'secretScanning') {
    out.secretScanning.push(...items.map(mapSecret(fallbackRepo)));
  }
});

if (asJson) {
  process.stdout.write(JSON.stringify({ fetchedAt: new Date().toISOString(), ...out }, null, 2) + '\n');
} else {
  const printSection = (title, lines) => {
    process.stdout.write(`=== ${title} ===\n`);
    process.stdout.write(lines.length ? `${lines.join('\n')}\n\n` : '(none)\n\n');
  };
  printSection(
    'Security Advisories (triage / draft)',
    out.advisories.map((a) => `${a.repo} | ${a.id} | ${a.state} | ${a.severity} | ${a.summary}`),
  );
  printSection(
    'Dependabot Alerts (open)',
    out.dependabot.map((a) => `${a.repo}#${a.number} | ${a.severity} | ${a.package} (${a.manifest}) | ${a.summary}`),
  );
  printSection(
    'Code Scanning Alerts (open)',
    out.codeScanning.map((a) => `${a.repo}#${a.number} | ${a.tool} | ${a.rule} (${a.severity}) | ${a.path}`),
  );
  printSection(
    'Secret Scanning Alerts (open)',
    out.secretScanning.map((a) => `${a.repo}#${a.number} | ${a.type} | ${a.state}`),
  );
  if (out.errors.length > 0) {
    printSection(
      'Errors (Incomplete Coverage)',
      out.errors.map((e) => `${e.repo} | ${e.kind} | ${e.endpoint} | ${e.message}`),
    );
  }
}

if (out.errors.length > 0) {
  process.stderr.write(`error: security audit incomplete (${out.errors.length} failed request(s))\n`);
  process.exitCode = 1;
}
