# evalscope

A reader for experiment results that runs in the browser, with its interval methods measured against known answers. It shows A/B tests and model-run comparisons across random seeds, says in plain words whether a difference can be told from noise, and publishes how often each of its intervals contains the truth on simulated experiments, including the one method that fell short.

Live: https://wolfwdavid.github.io/evalscope/

## What it is

For someone who reads experiment results and wants to know how far to trust the interval beside a number. All data is invented, generated in the page from fixed seeds.

- **Experiments.** 36 invented experiments: 24 A/B tests and 12 comparisons of two model configurations across 5 seeds. The list can be narrowed by kind and by verdict.
- **An A/B test's page.** The difference in means with a 95% interval three ways (normal approximation, percentile bootstrap, and CUPED, which adjusts for a measurement taken before the experiment), the width of each, a sample-ratio check, and the verdict beside what a naive reading of the two means would have said.
- **A model-run page.** Every seed's result for both configurations, the paired difference with its interval, what each seed alone would have said, and how many seeds disagree with the verdict from all of them.
- **Several metrics.** Six A/B tests carry four metrics. Each metric's verdict is shown with and without the Holm correction for multiple comparisons, with a sentence naming the verdicts that change.
- **Calibration.** How often each method's 95% interval contains the true effect, its false positives when there is no effect, and its power, on simulated experiments whose true effect is known.
- **Your own numbers.** Paste two columns and get the same analysis from the same code. The numbers stay in the page: they are not stored and not sent anywhere.

Every chart has the same numbers in a table beside it.

- Holm: the correction changes a verdict on 2 of the 6 experiments with several metrics, 3 of their 24 metric verdicts

The extra metrics and their effects were fixed before any of them was generated, and that count is published as it came out.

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

`pnpm test` runs the unit tests, including the one that reruns the whole calibration and compares it with the committed results file. `pnpm test:e2e` builds the site with the production base path and runs the browser tests against a preview of that build, in Chromium. The first time, install the browser with `pnpm exec playwright install chromium`.

To regenerate the results file after a change to a method or to the simulation (Git Bash): `UPDATE_RESULTS=1 pnpm test`. The file is never edited by hand.

## Measured calibration

What was measured: each interval method was run on simulated experiments whose true effect is known, drawn from the same model as the bundled experiments on a separate seeded stream. The 36 bundled experiments are not used.

- A/B: 1,000 simulated experiments at each true effect of 0, 5 and 10 seconds, 200 units in each arm
- Bootstrap: 999 resamples, run on 1,000 experiments of each set
- Paired: 1,000 simulated comparisons across 5 seeds at each true difference of 0 and 25 basis points

How the counts are made:

- **Contains the truth.** The true effect lies between the interval's rounded bounds, ends included. Pooled over every effect size.
- **False positive.** The interval excludes zero when the true effect is zero.
- **Power.** The interval excludes zero when the true effect is not zero. It has no pass mark, because it depends on the size of the effect. The column gives it at each effect size: seconds for the A/B methods, basis points for the paired one.
- **Expected range.** Two standard errors either side of what a correct method gives at that number of experiments. It is there for judgement and is not a pass mark.

| Method | Intervals containing the truth | False positives at zero effect | Power |
| --- | --- | --- | --- |
| Normal approximation | 2,845 of 3,000 (94.8%); expected range 2,826 to 2,874 | 57 of 1,000 (5.7%); expected range 36 to 64 | +5: 251 of 1,000 (25.1%); +10: 767 of 1,000 (76.7%) |
| Percentile bootstrap, 999 resamples | 2,841 of 3,000 (94.7%); expected range 2,826 to 2,874 | 59 of 1,000 (5.9%); expected range 36 to 64 | +5: 243 of 1,000 (24.3%); +10: 757 of 1,000 (75.7%) |
| CUPED, normal approximation | 2,857 of 3,000 (95.2%); expected range 2,826 to 2,874 | 49 of 1,000 (4.9%); expected range 36 to 64 | +5: 570 of 1,000 (57.0%); +10: 995 of 1,000 (99.5%) |
| Paired, Student t, 4 degrees of freedom | 1,878 of 2,000 (93.9%); expected range 1,881 to 1,919 | 59 of 1,000 (5.9%); expected range 36 to 64 | +25: 675 of 1,000 (67.5%) |

- Normal approximation: Below 95%, within the range a correct method would give. False positives: Within the range a correct method would give.
- Percentile bootstrap, 999 resamples: Below 95%, within the range a correct method would give. False positives: Within the range a correct method would give.
- CUPED, normal approximation: At or above 95%, within the range a correct method would give. False positives: Within the range a correct method would give.
- Paired, Student t, 4 degrees of freedom: Falls short of 95%: below the range a correct method would give. False positives: Within the range a correct method would give.

One method fell short:

- Paired, Student t, 4 degrees of freedom is outside the expected range: 1,878 of 2,000 intervals contain the truth, 3 fewer than the lower end of the range.

The cause was not investigated, and the method was not changed. A guess, not a finding: with 5 seeds, and noise built from sums of bounded draws, the assumptions behind the Student t interval hold only approximately. No test in this repository shows that this is the reason. A correct method also lands outside a two-standard-error range about one time in twenty, and this single run cannot tell a small real shortfall from that.

What the adjustment buys:

- CUPED at +5 seconds: 570 of 1,000 (57.0%) intervals exclude zero, against 251 of 1,000 (25.1%) for the normal approximation on the same experiments

The design, the seeds, the critical values and the rounding rule were fixed before the first run. The first run is the one published. Nothing was changed after the first run.

The counts come from `src/lib/data/results.json`. On every push a unit test reruns the whole simulation and compares it with that file, a browser test compares the file with what the calibration page shows, and another unit test builds the lines above from the file and compares them with this README.

## What these numbers do not show

- All data is invented, and it comes from a simple model with well-behaved noise. Real metrics with heavy tails, or with dependence between units, may behave worse under every method here.
- One sample size in each arm and three effect sizes for the A/B methods; one number of seeds and two differences for the paired one. Nothing is claimed anywhere else.
- The Holm correction is tested on hand-computed cases, but its family-wise false-positive rate was not measured. The count of verdicts it changes on the bundled experiments describes those six experiments and nothing more.
- No sequential testing. Looking at an experiment repeatedly and stopping when it looks good is not covered by any number here.
- No real experiment was analysed and no research finding is claimed.
- The same person wrote the simulation and the methods. The numbers describe these methods on this simulation.
- Pasted numbers get the same code, but none of the checks above apply to them: nothing is known about where they come from.

## Accessibility

What is checked, and how:

- Contrast of text, links, table and control borders, chart text, chart lines and dots, and the focus outline, in a light and a dark theme, against WCAG 2.2 AA (4.5 to 1 for text, 3 to 1 for the rest). A unit test computes the ratios from the colour tokens; a browser test measures the rendered pages with the same formula and checks that every colour found is one of the tokens.
- Nothing is told by colour alone: the visible words are the same in both themes, every chart mark has its numbers in a line of text, and two verdicts or two calibration notes never differ in colour.
- One `main`, one navigation, one `h1` and one status region per page, heading levels that do not skip, a visible label for every field and a name for every chart.
- Every table has a caption, column headers and a row header on each row.
- Focus order follows the page from top to bottom, and every stop reached with Tab shows a focus outline.
- No sideways page scroll at 320 pixels, and links in the navigation, fields and buttons at least 24 pixels tall. A table too wide for the screen scrolls inside its own box.
- Filter counts, the reading of pasted numbers and refusals of a paste are announced through the one status region.

## How it is built

A static SvelteKit site on GitHub Pages. `src/lib/core` holds the generator, the statistics, the readings and the calibration, in plain TypeScript with no framework code. `src/lib/data` holds the true effects and the committed results file. `src/lib/ui` and `src/routes` hold the pages.

- **A seeded integer generator.** The experiments, the bootstrap resamples and the simulations are drawn from seeded integer streams, so every machine gets the same numbers on every run.
- **Statistics by hand.** Add, subtract, multiply, divide and square root only, with critical values from tables. Every result is rounded to two decimals and every verdict is read from the rounded bounds, so a shown interval and its verdict cannot disagree.
- **The analysis cannot see the answers.** The true effects of the bundled experiments, of the extra metrics and of the simulations are fenced off by lint rules: only the generators read the first two, and only the calibration tests run the third. Probe tests show that each ban fires.
- **No clock, randomness, storage or network.** Lint bans them in the logic, and the content security policy allows connections to the site's own origin only.
- **A results file held by tests.** The calibration is regenerated by a test on every push and must equal the committed file.

Lint, type check, unit tests and browser tests run on every push, and the site is deployed only when they pass.

## Not checked

- No screen reader was used. How the status messages, the chart names and the table headers are spoken was never heard.
- No automated accessibility scanner was used. The checks above are hand-written assertions.
- Browsers other than Chromium, and real devices at 320 pixels; the reflow test uses a resized desktop browser.
- Scrolling a wide table's box from the keyboard. Chromium lets a scrolling box take focus; other browsers were not tried.
- The contrast of parts the browser draws, such as the arrow of a select.
- The colour of a visited link on the rendered page: a browser reports the unvisited colour to scripts, so the visited colour is checked from the tokens only.
- Why the paired interval falls short.
- How long a paste of the largest allowed size takes to analyse.
- Real data of any kind.
- The deployed site in CI. The browser tests run against a preview of the same build, locally and in CI; the deployed pages are checked separately after a deploy.

## Build

A hand-run base-path build in Git Bash on Windows: `MSYS_NO_PATHCONV=1 BASE_PATH=/evalscope pnpm build`

## License

MIT. See `LICENSE`.
