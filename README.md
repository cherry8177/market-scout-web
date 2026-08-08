# Market Scout Web

A public, static dashboard for evidence-backed paper prediction markets. It displays:

- market listings, original Reddit thread links, and probability histories;
- an evaluation trace covering accepted, rejected, and quarantined seeds;
- topic, status, and text filters;
- public evidence and resolution rules;
- resolved outcomes and Brier scores;
- an aggregate calibration chart.

The checked-in dataset is a reviewed export from the private Market Scout workflow. The site stays read-only and can also render clearly labeled demo exports for development.

## Privacy boundary

This repository contains only a static, read-only publication layer. Each market and evaluation record may include its original public Reddit permalink and subreddit label as discovery provenance. The evaluation trace publishes aggregate engagement, stage scores, dispositions, reason codes, and generated rationales. The export intentionally excludes Reddit titles and excerpts, usernames, local file paths, private reports, and review notes. Reddit never serves as forecast or resolution evidence. `scripts/validate-site.mjs` checks that boundary before each GitHub Pages deployment.

There are no accounts, trades, payments, cookies, or server-side code. The markets are for personal paper forecasting only.

## Run locally

Serve the repository root with any static file server, then open `index.html` through that server. No package installation or build step is required.

## Publish

Pushing to `main` runs the validation checks and deploys the repository through GitHub Pages.

## License

MIT
