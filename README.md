# Market Scout Web

A public, static dashboard for evidence-backed paper prediction markets. It displays:

- market listings and probability histories;
- topic, status, and text filters;
- public evidence and resolution rules;
- resolved outcomes and Brier scores;
- an aggregate calibration chart.

The first release uses clearly labeled fictional demo markets so the full experience can be reviewed without exposing private source records. Later releases can replace `data/markets.json` with a reviewed export from the private Market Scout workflow.

## Privacy boundary

This repository contains only a static, read-only publication layer. The export intentionally excludes raw Reddit posts, Reddit URLs and excerpts, local file paths, private reports, and review notes. `scripts/validate-site.mjs` checks that boundary before each GitHub Pages deployment.

There are no accounts, trades, payments, cookies, or server-side code. The markets are for personal paper forecasting only.

## Run locally

Serve the repository root with any static file server, then open `index.html` through that server. No package installation or build step is required.

## Publish

Pushing to `main` runs the validation checks and deploys the repository through GitHub Pages.

## License

MIT
