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
