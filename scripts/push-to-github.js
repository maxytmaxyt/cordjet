'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

/**
 * Safe GitHub sync helper: reuses the canonical repository if it already exists
 * instead of creating duplicate timestamped repositories.
 */

const root = path.resolve(__dirname, '..');
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;

if (!token) {
  console.error('Missing GITHUB_TOKEN (or GH_TOKEN). Set a GitHub token with repo permissions.');
  process.exit(1);
}

function run(command, args, options = {}) {
  try {
    return execFileSync(command, args, {
      cwd: root,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      encoding: 'utf8',
      stdio: options.stdio || ['ignore', 'pipe', 'pipe']
    }).trim();
  } catch (error) {
    const stdout = error.stdout ? error.stdout.toString() : '';
    const stderr = error.stderr ? error.stderr.toString() : '';
    const message = [stdout, stderr].filter(Boolean).join('\n').trim() || error.message;
    throw new Error(message);
  }
}

function sanitizeRepoName(value) {
  return String(value || '')
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, 100) || 'max-private-npm-package';
}

function defaultRepoName() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    if (pkg.name) return pkg.name;
  } catch {}
  return path.basename(root);
}

async function github(method, endpoint, body) {
  const response = await fetch(`https://api.github.com${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'max-private-npm-package-sync'
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) {
    const detail = data.message ? `${data.message}${data.errors ? ` (${JSON.stringify(data.errors)})` : ''}` : text;
    const error = new Error(detail || `GitHub API error ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return data;
}

async function getOrCreateRepository() {
  const user = await github('GET', '/user');
  const owner = process.env.GITHUB_OWNER || user.login;
  const repoName = sanitizeRepoName(process.env.GITHUB_REPO_NAME || defaultRepoName());

  try {
    return await github('GET', `/repos/${owner}/${repoName}`);
  } catch (err) {
    if (err.status !== 404) throw err;
  }

  const isOrg = owner !== user.login;
  const endpoint = isOrg ? `/orgs/${owner}/repos` : '/user/repos';
  const visibilityPrivate = process.env.GITHUB_REPO_PRIVATE === 'true';
  const description = process.env.GITHUB_REPO_DESCRIPTION || 'All-in-one zero-dependency Node.js & Discord developer toolkit';

  return github('POST', endpoint, {
    name: repoName,
    private: visibilityPrivate,
    description,
    auto_init: false
  });
}

function commitProjectState() {
  run('git', ['add', '-A'], { stdio: 'pipe' });
  let hasStagedChanges = true;
  try {
    run('git', ['diff', '--cached', '--quiet']);
    hasStagedChanges = false;
  } catch {
    hasStagedChanges = true;
  }

  if (hasStagedChanges) {
    const message = process.env.GIT_COMMIT_MESSAGE || `Sync ${new Date().toISOString()}`;
    run('git', ['commit', '-m', message], { stdio: 'pipe' });
  }

  try {
    return run('git', ['symbolic-ref', '--short', 'HEAD']) || 'main';
  } catch {
    run('git', ['branch', '-M', 'main']);
    return 'main';
  }
}

async function main() {
  const repo = await getOrCreateRepository();
  const branch = commitProjectState();
  const remoteUrl = repo.clone_url;
  const pushUrl = remoteUrl.replace('https://', `https://x-access-token:${encodeURIComponent(token)}@`);

  try {
    run('git', ['remote', 'set-url', 'origin', remoteUrl]);
  } catch {
    run('git', ['remote', 'add', 'origin', remoteUrl]);
  }

  run('git', ['push', '-u', pushUrl, branch], { stdio: 'pipe' });
  console.log(`Synced cleanly to ${repo.html_url} (${branch})`);
}

main().catch((error) => {
  console.error(error.message.replaceAll(token, '[GITHUB_TOKEN]'));
  process.exit(1);
});