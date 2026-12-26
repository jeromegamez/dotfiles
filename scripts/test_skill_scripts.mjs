import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const FETCH_ALERTS = resolve(
  REPO_ROOT,
  'home/dot_agents/skills/security-audit/scripts/executable_fetch-alerts.mjs',
);
const FETCH_STATUS = resolve(
  REPO_ROOT,
  'home/dot_agents/skills/repo-status/scripts/executable_fetch-status.mjs',
);
const RENDER_HTML = resolve(
  REPO_ROOT,
  'home/dot_agents/skills/repo-status/scripts/executable_render-html.mjs',
);

function withFakeGh(handlerBody, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'skill-test-'));
  const ghPath = join(dir, 'gh');
  writeFileSync(
    ghPath,
    `#!${process.execPath}\nconst args = process.argv.slice(2);\n${handlerBody}\n`,
    'utf8',
  );
  chmodSync(ghPath, 0o755);
  const env = { ...process.env, PATH: `${dir}:${process.env.PATH || ''}` };
  return Promise.resolve()
    .then(() => fn(env))
    .finally(() => rmSync(dir, { recursive: true, force: true }));
}

test('fetch-alerts surfaces HTTP 500 errors and exits non-zero', async () => {
  await withFakeGh(
    `
    if (args[0] === 'auth' && args[1] === 'status') process.exit(0);
    if (args[0] === 'api' && args[1] === 'user') {
      process.stdout.write(JSON.stringify({ login: 'jeromegamez' }));
      process.exit(0);
    }
    const endpoint = args[args.length - 1];
    if (endpoint.startsWith('user/repos')) {
      process.stdout.write(JSON.stringify([[{ full_name: 'jeromegamez/app', owner: { login: 'jeromegamez' }, archived: false, fork: false, private: true }]]));
      process.exit(0);
    }
    process.stderr.write('gh: Internal Server Error (HTTP 500)\\n');
    process.exit(1);
    `,
    async (env) => {
      let failed = false;
      try {
        await execFileAsync(process.execPath, [FETCH_ALERTS, '--json'], { env, encoding: 'utf8' });
      } catch (err) {
        failed = true;
        assert.notEqual(err.code, 0);
        const parsed = JSON.parse(err.stdout);
        assert.ok(parsed.errors.length > 0, 'expected errors to be recorded');
        assert.ok(parsed.errors.some((e) => e.message.includes('HTTP 500')));
      }
      assert.equal(failed, true, 'expected non-zero exit when API returns HTTP 500');
    },
  );
});

test('fetch-alerts rejects blank stdout with exit 0 as an error', async () => {
  await withFakeGh(
    `
    if (args[0] === 'auth' && args[1] === 'status') process.exit(0);
    process.stdout.write('');
    process.exit(0);
    `,
    async (env) => {
      let failed = false;
      try {
        await execFileAsync(process.execPath, [FETCH_ALERTS, '--json', 'beste/app'], {
          env,
          encoding: 'utf8',
        });
      } catch (err) {
        failed = true;
        assert.notEqual(err.code, 0);
        const parsed = JSON.parse(err.stdout);
        assert.equal(parsed.errors.length, 4);
        assert.ok(parsed.errors.every((e) => e.message.includes('Empty JSON response')));
      }
      assert.equal(failed, true, 'expected non-zero exit when API returns blank stdout');
    },
  );
});

test('fetch-alerts includes private personal repos, extracts org advisory repo, and preserves ][ in text', async () => {
  await withFakeGh(
    `
    if (args[0] === 'auth' && args[1] === 'status') process.exit(0);
    if (args[0] === 'api' && args[1] === 'user') {
      process.stdout.write(JSON.stringify({ login: 'jeromegamez' }));
      process.exit(0);
    }
    const endpoint = args[args.length - 1];
    if (endpoint.startsWith('user/repos')) {
      process.stdout.write(JSON.stringify([[
        { full_name: 'jeromegamez/private-repo', owner: { login: 'jeromegamez' }, archived: false, fork: false, private: true },
        { full_name: 'jeromegamez/archived-repo', owner: { login: 'jeromegamez' }, archived: true, fork: false, private: true },
      ]]));
      process.exit(0);
    }
    if (endpoint.startsWith('orgs/beste/security-advisories')) {
      process.stdout.write(JSON.stringify([[
        {
          ghsa_id: 'GHSA-1111-2222-3333',
          state: 'triage',
          severity: 'high',
          summary: 'Contains a][b brackets',
          url: 'https://api.github.com/repos/beste/firebase-php/security-advisories/GHSA-1111-2222-3333',
          html_url: 'https://github.com/beste/firebase-php/security/advisories/GHSA-1111-2222-3333',
        },
      ]]));
      process.exit(0);
    }
    if (endpoint.startsWith('repos/jeromegamez/private-repo/dependabot/alerts')) {
      process.stdout.write(JSON.stringify([[
        {
          number: 7,
          security_advisory: { severity: 'medium', summary: 'Private alert a][b' },
          dependency: { package: { name: 'pkg' }, manifest_path: 'composer.lock' },
          html_url: 'https://github.com/jeromegamez/private-repo/security/dependabot/7',
        },
      ]]));
      process.exit(0);
    }
    if (endpoint.includes('/code-scanning/alerts')) {
      process.stderr.write('gh: Code scanning is not enabled for this repository. (HTTP 403)\\n');
      process.exit(1);
    }
    process.stdout.write(JSON.stringify([[]]));
    `,
    async (env) => {
      const { stdout } = await execFileAsync(process.execPath, [FETCH_ALERTS, '--json'], {
        env,
        encoding: 'utf8',
      });
      const parsed = JSON.parse(stdout);
      assert.deepEqual(parsed.errors, []);
      assert.equal(parsed.advisories.length, 1);
      assert.equal(parsed.advisories[0].repo, 'beste/firebase-php');
      assert.equal(parsed.advisories[0].summary, 'Contains a][b brackets');
      assert.equal(parsed.dependabot.length, 1);
      assert.equal(parsed.dependabot[0].repo, 'jeromegamez/private-repo');
      assert.equal(parsed.dependabot[0].summary, 'Private alert a][b');
    },
  );
});

test('fetch-status derives securityTotals from filtered repos and exposes incomplete coverage', async () => {
  await withFakeGh(
    `
    if (args[0] === 'auth' && args[1] === 'status') process.exit(0);
    if (args[0] === 'api' && args[1] === 'graphql') {
      const ownerArg = args.find((a) => a.startsWith('owner='));
      const owner = ownerArg ? ownerArg.slice(6) : '';
      const nodes = owner === 'beste'
        ? [{
            nameWithOwner: 'beste/active',
            name: 'active',
            url: 'https://github.com/beste/active',
            isPrivate: false,
            isArchived: false,
            pushedAt: '2026-12-20T00:00:00Z',
            defaultBranchRef: null,
            latestRelease: null,
            issues: { totalCount: 0, nodes: [] },
            vulnerabilityAlerts: { totalCount: 3 },
            pullRequests: { totalCount: 0, nodes: [] },
          }]
        : [];
      process.stdout.write(JSON.stringify({
        data: {
          repositoryOwner: {
            __typename: 'Organization',
            login: owner,
            repositories: { pageInfo: { hasNextPage: false, endCursor: null }, nodes },
          },
        },
      }));
      process.exit(0);
    }
    if (args[0] === 'api' && args[1] === 'user') {
      process.stdout.write(JSON.stringify({ login: 'jeromegamez' }));
      process.exit(0);
    }
    const endpoint = args[args.length - 1];
    if (endpoint.startsWith('orgs/beste/dependabot/alerts')) {
      process.stderr.write('gh: Internal Server Error (HTTP 500)\\n');
      process.exit(1);
    }
    if (endpoint.startsWith('orgs/beste/code-scanning/alerts')) {
      process.stdout.write(JSON.stringify([[
        {
          repository: { full_name: 'beste/archived-ignored' },
          number: 1,
          tool: { name: 'CodeQL' },
          rule: { id: 'r1', severity: 'high' },
          most_recent_instance: { location: { path: 'a.js' } },
        },
      ]]));
      process.exit(0);
    }
    process.stdout.write(JSON.stringify([[]]));
    `,
    async (env) => {
      const { stdout } = await execFileAsync(process.execPath, [FETCH_STATUS], {
        env,
        encoding: 'utf8',
      });
      const parsed = JSON.parse(stdout);
      assert.equal(parsed.securityIncomplete, true);
      assert.ok(parsed.securityErrors.length > 0);
      assert.equal(parsed.repos.length, 1);
      assert.equal(parsed.repos[0].security.dependabot, 3);
      assert.equal(parsed.repos[0].security.total, 3);
      // Headline must match filtered repos (3 from GraphQL fallback, not 0 and not counting archived org repo).
      assert.equal(parsed.securityTotals.dependabot, 3);
      assert.equal(parsed.securityTotals.codeScanning, 0);
      assert.equal(parsed.securityTotals.total, 3);
    },
  );
});

test('fetch-status marks custom-owner runs as dependabot-only and render-html surfaces it', async () => {
  await withFakeGh(
    `
    if (args[0] === 'api' && args[1] === 'graphql') {
      process.stdout.write(JSON.stringify({
        data: {
          repositoryOwner: {
            __typename: 'Organization',
            login: 'beste',
            repositories: {
              pageInfo: { hasNextPage: false, endCursor: null },
              nodes: [{
                nameWithOwner: 'beste/app',
                name: 'app',
                url: 'https://github.com/beste/app',
                isPrivate: false,
                isArchived: false,
                pushedAt: '2026-12-20T00:00:00Z',
                defaultBranchRef: null,
                latestRelease: null,
                issues: { totalCount: 0, nodes: [] },
                vulnerabilityAlerts: { totalCount: 1 },
                pullRequests: { totalCount: 0, nodes: [] },
              }],
            },
          },
        },
      }));
      process.exit(0);
    }
    process.exit(1);
    `,
    async (env) => {
      const { stdout } = await execFileAsync(process.execPath, [FETCH_STATUS, 'beste'], {
        env,
        encoding: 'utf8',
      });
      const parsed = JSON.parse(stdout);
      assert.equal(parsed.securityScope, 'dependabot-only');
      assert.equal(parsed.securityIncomplete, false);
      assert.equal(parsed.securityTotals.total, 1);

      const child = execFile(process.execPath, [RENDER_HTML], { encoding: 'utf8' });
      child.stdin.end(stdout);
      const html = await new Promise((resolvePromise, rejectPromise) => {
        let out = '';
        let err = '';
        child.stdout.on('data', (chunk) => (out += chunk));
        child.stderr.on('data', (chunk) => (err += chunk));
        child.on('close', (code) =>
          code === 0 ? resolvePromise(out) : rejectPromise(new Error(`exit ${code}: ${err}`)),
        );
      });
      assert.match(html, /1 dependabot \(Dependabot only\)/);
    },
  );
});

test('render-html sums openPrCount for headline and flags incomplete security coverage', async () => {
  const listedPrs = Array.from({ length: 50 }, (_, idx) => ({
    number: idx + 1,
    title: `PR ${idx + 1}`,
    url: `https://github.com/beste/app/pull/${idx + 1}`,
    isDraft: false,
    author: 'alice',
    isBot: false,
    createdAt: '2026-12-20T00:00:00Z',
    updatedAt: '2026-12-20T00:00:00Z',
    mergeable: 'MERGEABLE',
    ci: 'SUCCESS',
  }));

  const payload = {
    fetchedAt: '2026-12-26T20:00:00Z',
    owners: ['beste'],
    repoCount: 1,
    securityIncomplete: true,
    securityErrors: [{ endpoint: 'orgs/beste/dependabot/alerts', message: 'HTTP 500' }],
    securityTotals: { advisories: 0, dependabot: 2, codeScanning: 0, secretScanning: 0, total: 2 },
    repos: [
      {
        owner: 'beste',
        name: 'app',
        nameWithOwner: 'beste/app',
        url: 'https://github.com/beste/app',
        isPrivate: false,
        pushedAt: '2026-12-25T00:00:00Z',
        defaultBranch: 'main',
        ci: 'SUCCESS',
        latestRelease: null,
        commitsSinceRelease: null,
        openIssues: 0,
        issues: [],
        dependabotAlerts: 2,
        security: { advisories: 0, dependabot: 2, codeScanning: 0, secretScanning: 0, total: 2 },
        openPrCount: 51,
        pullRequests: listedPrs,
      },
    ],
  };

  const child = execFile(process.execPath, [RENDER_HTML], { encoding: 'utf8' });
  child.stdin.end(JSON.stringify(payload));
  const stdout = await new Promise((resolvePromise, rejectPromise) => {
    let out = '';
    let err = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    child.stderr.on('data', (chunk) => (err += chunk));
    child.on('close', (code) =>
      code === 0 ? resolvePromise(out) : rejectPromise(new Error(`exit ${code}: ${err}`)),
    );
  });

  assert.match(stdout, /<div class="kpi-label">Open PRs<\/div>\s*<div class="kpi-val">51<\/div>/);
  assert.match(stdout, /Open Pull Requests \(50 of 51\)/);
  assert.match(stdout, /Security coverage incomplete \(1 failed request\)/);
});
