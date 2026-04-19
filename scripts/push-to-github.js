const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;

if (!token) {
  console.error("Fehlt: GITHUB_TOKEN als Replit Secret. Lege ein GitHub Personal Access Token mit repo-Rechten an und speichere es als GITHUB_TOKEN.");
  process.exit(1);
}

function run(command, args, options = {}) {
  try {
    return execFileSync(command, args, {
      cwd: root,
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
      encoding: "utf8",
      stdio: options.stdio || ["ignore", "pipe", "pipe"],
    }).trim();
  } catch (error) {
    const stdout = error.stdout ? error.stdout.toString() : "";
    const stderr = error.stderr ? error.stderr.toString() : "";
    const message = [stdout, stderr].filter(Boolean).join("\n").trim() || error.message;
    throw new Error(message);
  }
}

function sanitizeRepoName(value) {
  return String(value || "")
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "")
    .slice(0, 100) || "replit-project";
}

function defaultRepoName() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
    if (pkg.name) return pkg.name;
  } catch {}
  return process.env.REPL_SLUG || path.basename(root);
}

async function github(method, endpoint, body) {
  const response = await fetch(`https://api.github.com${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "replit-github-sync",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : {};
  if (!response.ok) {
    const detail = data.message ? `${data.message}${data.errors ? ` (${JSON.stringify(data.errors)})` : ""}` : text;
    const error = new Error(detail || `GitHub API error ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return data;
}

async function createRepository() {
  const user = await github("GET", "/user");
  const owner = process.env.GITHUB_OWNER || user.login;
  const isOrg = owner !== user.login;
  const baseName = sanitizeRepoName(process.env.GITHUB_REPO_NAME || defaultRepoName());
  const visibilityPrivate = process.env.GITHUB_REPO_PRIVATE !== "false";
  const endpoint = isOrg ? `/orgs/${owner}/repos` : "/user/repos";
  const description = process.env.GITHUB_REPO_DESCRIPTION || "Synced from Replit";

  for (const name of [baseName, `${baseName}-${Date.now()}`]) {
    try {
      const repo = await github("POST", endpoint, {
        name,
        private: visibilityPrivate,
        description,
        auto_init: false,
      });
      return repo;
    } catch (error) {
      if (error.status !== 422 || name !== baseName) throw error;
    }
  }
}

async function getExistingRemoteRepository() {
  try {
    const remoteUrl = run("git", ["remote", "get-url", "github-sync"]);
    const match = remoteUrl.match(/github\.com[:/](.+?)\/(.+?)(?:\.git)?$/);
    if (!match) return null;
    const owner = match[1];
    const repoName = match[2];
    return await github("GET", `/repos/${owner}/${repoName}`);
  } catch {
    return null;
  }
}

function ensureGitReady() {
  const gitDir = path.join(root, ".git");
  if (!fs.existsSync(gitDir)) {
    run("git", ["init"]);
  }

  const lockPath = path.join(gitDir, "index.lock");
  if (fs.existsSync(lockPath)) {
    const ageMs = Date.now() - fs.statSync(lockPath).mtimeMs;
    if (ageMs > 30000) {
      fs.unlinkSync(lockPath);
    } else {
      throw new Error("Git ist gerade gesperrt (.git/index.lock). Warte kurz und starte den Workflow erneut.");
    }
  }

  try {
    run("git", ["config", "user.name"]);
  } catch {
    run("git", ["config", "user.name", process.env.GIT_AUTHOR_NAME || "Replit GitHub Sync"]);
  }

  try {
    run("git", ["config", "user.email"]);
  } catch {
    run("git", ["config", "user.email", process.env.GIT_AUTHOR_EMAIL || "replit-sync@users.noreply.github.com"]);
  }
}

function commitProjectState() {
  run("git", ["add", "-A"], { stdio: "pipe" });

  let hasStagedChanges = true;
  try {
    run("git", ["diff", "--cached", "--quiet"]);
    hasStagedChanges = false;
  } catch {
    hasStagedChanges = true;
  }

  if (hasStagedChanges) {
    const message = process.env.GIT_COMMIT_MESSAGE || `Sync from Replit ${new Date().toISOString()}`;
    run("git", ["commit", "-m", message], { stdio: "pipe" });
  }

  try {
    const branch = run("git", ["symbolic-ref", "--short", "HEAD"]);
    return branch || "main";
  } catch {
    run("git", ["branch", "-M", "main"]);
    return "main";
  }
}

function pushRepository(repo, branch) {
  const remoteName = "github-sync";
  const remoteUrl = repo.clone_url;
  const pushUrl = remoteUrl.replace("https://", `https://x-access-token:${encodeURIComponent(token)}@`);

  try {
    run("git", ["remote", "get-url", remoteName]);
    run("git", ["remote", "set-url", remoteName, remoteUrl]);
  } catch {
    run("git", ["remote", "add", remoteName, remoteUrl]);
  }

  run("git", ["push", "-u", pushUrl, branch], { stdio: "pipe" });
}

async function main() {
  console.log("Bereite Git-Commit vor...");
  ensureGitReady();
  const existingRepo = await getExistingRemoteRepository();
  let repo = existingRepo;
  if (repo) {
    console.log(`Nutze vorhandenes Repository: ${repo.html_url}`);
  } else {
    console.log("Erstelle neues GitHub-Repository...");
    repo = await createRepository();
    console.log(`Repository erstellt: ${repo.html_url}`);
  }
  const branch = commitProjectState();
  console.log(`Pushe Branch ${branch} nach GitHub...`);
  pushRepository(repo, branch);
  console.log(`Fertig: ${repo.html_url}`);
}

main().catch((error) => {
  const redacted = error.message.replace(token, "[GITHUB_TOKEN]");
  console.error(redacted);
  process.exit(1);
});