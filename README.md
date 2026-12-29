# evalscope

A reader for experiment results that runs in the browser. It will show, for invented A/B tests and model-run comparisons across random seeds, an effect estimate with a confidence interval and a plain-words verdict beside what a naive reading of the raw means would have said. Today it is an empty page that ships through the full check and deploy pipeline. It was not checked with a screen reader or in browsers other than Chromium. All data is invented.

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
