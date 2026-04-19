# Project Overview

This is a Node.js npm package named `max-private-npm-package`.

# Package Authentication

npm authentication is configured through `.npmrc` using the `NPM_TOKEN` environment secret:

```ini
//registry.npmjs.org/:_authToken=${NPM_TOKEN}
always-auth=true
```

Do not commit raw npm tokens to the repository. Store the token as the `NPM_TOKEN` secret in Replit instead.

# Runtime

- Node.js 20 via Replit modules
- Start command: `npm start`

# GitHub Export

- `scripts/push-to-github.js` creates a new GitHub repository through the GitHub API and pushes the current project state.
- Required secret: `GITHUB_TOKEN`
- Optional environment variables:
  - `GITHUB_REPO_NAME`
  - `GITHUB_OWNER`
  - `GITHUB_REPO_PRIVATE=false` for a public repository
  - `GITHUB_REPO_DESCRIPTION`
  - `GIT_COMMIT_MESSAGE`
