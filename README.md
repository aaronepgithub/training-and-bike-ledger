# Training & Bike Ledger

A read-only fitness, power progression, and bike comparison dashboard.

## Run locally

**Prerequisite:** Node.js 22 or newer.

```powershell
npm ci
npm run dev
```

Open the local URL printed by the server (usually `http://localhost:3000`).

## Publish with GitHub Pages

The site is deployed automatically whenever changes are pushed to `main`. The
workflow also supports manual runs from the repository's **Actions** tab.

1. In the repository, open **Settings → Pages**.
2. Set **Build and deployment → Source** to **GitHub Actions**.
3. Push a change to `main`, or run **Deploy to GitHub Pages** from **Actions**.
4. Open <https://aaronepgithub.github.io/training-and-bike-ledger/>.

The workflow installs dependencies, type-checks, builds the static site for its
repository subpath, and deploys the build artifact. GitHub Pages only hosts the
frontend; in the Pages build the browser calls the fitness API directly. The API
must allow the origin `https://aaronepgithub.github.io` via CORS.

For local development, the app continues to use its Express proxy by default.
