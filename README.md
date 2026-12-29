# evalscope

A reader for experiment results that runs in the browser. A visitor browses a fixed set of invented experiments, A/B tests and model-run comparisons across random seeds, generated in the page from a fixed seed. Each A/B test has its own page with the difference in means, its 95% confidence interval, a sample-ratio check and a plain-words verdict beside what a naive reading of the raw means would have said, and also shows a bootstrap interval and a covariate-adjusted (CUPED) estimate. Each model-run comparison shows every seed's result for both configurations, with each configuration's mean and 95% interval across seeds, the paired comparison between the two configurations and what each seed alone would have said. Every page has a small chart with the same numbers in a table beside it. A calibration page shows how often each method's intervals contain the known truth on simulated experiments. It was not checked with a screen reader or in browsers other than Chromium. All data is invented.

Live: https://wolfwdavid.github.io/evalscope/

## Run it

Needs Node 24 and pnpm.

```bash
pnpm install
pnpm dev
pnpm lint
pnpm check
pnpm test
pnpm test:e2e   # set E2E_PORT if port 4173 is taken
```

`pnpm test` runs the unit tests. `pnpm test:e2e` builds the site with the production base path and runs the browser test against a preview of that build, in Chromium. The first time, install the browser with `pnpm exec playwright install chromium`.

## Build

A hand-run base-path build in Git Bash on Windows: `MSYS_NO_PATHCONV=1 BASE_PATH=/evalscope pnpm build`

## License

MIT. See `LICENSE`.
