import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import {
	commas,
	coverageCell,
	falsePositiveCell,
	powerCell,
	type MethodResult,
	type Results
} from '../src/lib/core/grading.ts';

let failedResponses: string[];
let consoleErrors: string[];
let offOriginRequests: string[];

test.beforeEach(({ page, baseURL }) => {
	const origin = new URL(baseURL ?? '').origin + '/';
	failedResponses = [];
	consoleErrors = [];
	offOriginRequests = [];
	page.on('response', (response) => {
		if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
	});
	page.on('console', (message) => {
		if (message.type() === 'error') consoleErrors.push(message.text());
	});
	page.on('request', (request) => {
		if (!request.url().startsWith(origin)) offOriginRequests.push(request.url());
	});
});

test.afterEach(() => {
	expect(failedResponses).toEqual([]);
	expect(consoleErrors).toEqual([]);
	expect(offOriginRequests).toEqual([]);
});

const AB_VERDICTS = [
	'Distinguishable from noise: treatment is higher',
	'Distinguishable from noise: treatment is lower',
	'Not distinguishable from noise'
];
const MODEL_RUN_VERDICTS = [
	'Distinguishable from noise: B is higher',
	'Distinguishable from noise: B is lower',
	'Not distinguishable from noise'
];
const NOT_DEFINED = 'Not defined: too little data or no variation';

async function ready(page: Page, path = './') {
	await page.goto(path);
	await page.locator('main[data-ready]').waitFor();
}

// Body rows of a table found by its caption, as lists of cell texts (row header included).
async function rows(page: Page, caption: string): Promise<string[][]> {
	return page
		.getByRole('table', { name: caption })
		.locator('tbody tr')
		.evaluateAll((trs) =>
			trs.map((tr) =>
				[...tr.querySelectorAll('th, td')].map((cell) =>
					(cell.textContent ?? '').replace(/\s+/g, ' ').trim()
				)
			)
		);
}

test('loads under the base path with the invented-data notice', async ({ page }) => {
	await ready(page);
	expect(new URL(page.url()).pathname).toBe('/evalscope/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Experiments');
	await expect(page.getByText('All data on this page is invented.')).toBeVisible();
});

test('lists 36 experiments with name, kind and verdict', async ({ page }) => {
	await ready(page);
	const table = page.getByRole('table', { name: 'Experiments' });
	await expect(table.getByRole('columnheader')).toHaveText(['Experiment', 'Kind', 'Verdict']);
	const list = await rows(page, 'Experiments');
	expect(list).toHaveLength(36);
	expect(list.filter((row) => row[1] === 'A/B test')).toHaveLength(24);
	expect(list.filter((row) => row[1] === 'Model runs')).toHaveLength(12);
	const names = list.map((row) => row[0]);
	expect(names.every((name) => name.length > 0)).toBe(true);
	expect(new Set(names).size).toBe(36);
	for (const [name, kind, verdict] of list) {
		const allowed = [...(kind === 'A/B test' ? AB_VERDICTS : MODEL_RUN_VERDICTS), NOT_DEFINED];
		expect(
			allowed.some((text) => verdict.startsWith(text)),
			`${name}: ${verdict}`
		).toBe(true);
	}
});

test('a failed sample-ratio check is carried on the verdict', async ({ page }) => {
	await ready(page);
	const warned = (await rows(page, 'Experiments')).filter((row) =>
		row[2].includes('Sample-ratio check failed')
	);
	expect(warned.length).toBeGreaterThan(0);
	for (const row of warned) expect(row[1]).toBe('A/B test');
});

test('the list is the same after a reload', async ({ page }) => {
	await ready(page);
	const before = await rows(page, 'Experiments');
	await page.reload();
	await page.locator('main[data-ready]').waitFor();
	expect(await rows(page, 'Experiments')).toEqual(before);
});

test('no true effect is shown', async ({ page }) => {
	await ready(page);
	expect(await page.locator('body').innerText()).not.toMatch(/true (effect|difference)|truth/i);
});

// A number as the pages print it: two decimals, or a plain integer.
function decimal(text: string): number {
	expect(text).toMatch(/^-?\d+\.\d{2}$/);
	return Number(text);
}
function integer(text: string): number {
	expect(text).toMatch(/^\d+$/);
	return Number(text);
}

const verdict = (page: Page) => page.getByTestId('verdict');
const chart = (page: Page, name: string) => page.getByRole('img', { name, exact: true });
const AB_CHART = 'Difference in means with its 95% interval';
const MEANS_CHART = 'Mean across seeds with its 95% interval';
const PAIRED_CHART = 'Paired difference with its 95% interval';
const ESTIMATE_HEADERS = ['Estimate', 'Method', 'Value', '95% lower', '95% upper', 'Width'];
const path = (page: Page) => new URL(page.url()).pathname;
const pad = (n: number) => String(n).padStart(2, '0');
const IDS = [
	...Array.from({ length: 24 }, (_, i) => `ab-${pad(i + 1)}`),
	...Array.from({ length: 12 }, (_, i) => `mr-${pad(i + 1)}`)
];

test('every experiment has its own address', async ({ page }) => {
	test.setTimeout(120000);
	await ready(page);
	const links = await page
		.getByRole('table', { name: 'Experiments' })
		.locator('tbody a[href]')
		.evaluateAll((anchors) =>
			anchors.map((a) => ({
				name: (a.textContent ?? '').trim(),
				href: (a as HTMLAnchorElement).href
			}))
		);
	expect(links).toHaveLength(36);
	expect(new Set(links.map((link) => link.href)).size).toBe(36);
	for (const [i, link] of links.entries()) {
		await ready(page, link.href);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(link.name);
		expect(path(page)).toBe(`/evalscope/experiments/${IDS[i]}`);
		expect(await page.locator('body').innerText()).not.toMatch(/NaN|undefined|Infinity/);
	}
});

test('an A/B experiment shows arms, difference, interval and chart', async ({ page }) => {
	await ready(page, './experiments/ab-01');
	await expect(page.getByText('All data on this page is invented.')).toBeVisible();
	const arms = await rows(page, 'Arms');
	expect(arms.map((row) => row[0])).toEqual(['Control', 'Treatment']);
	for (const row of arms) {
		const units = integer(row[1]);
		expect(units).toBeGreaterThanOrEqual(200);
		expect(units).toBeLessThanOrEqual(5000);
		decimal(row[2]);
	}
	const estimates = await rows(page, 'Estimates');
	expect(estimates).toHaveLength(3);
	const [label, method, valueText, lowerText, upperText] = estimates[0];
	expect(label).toBe('Difference in means (treatment minus control)');
	expect(method).toBe('Normal approximation');
	const value = decimal(valueText);
	expect(decimal(lowerText)).toBeLessThanOrEqual(value);
	expect(value).toBeLessThanOrEqual(decimal(upperText));
	expect(Math.abs(value - (decimal(arms[1][2]) - decimal(arms[0][2])))).toBeLessThanOrEqual(0.011);
	const drawn = (await chart(page, AB_CHART).textContent()) ?? '';
	for (const text of [valueText, lowerText, upperText]) expect(drawn).toContain(text);
	await expect(chart(page, AB_CHART)).toHaveAttribute('aria-label', /\S/);
});

test('an A/B verdict agrees with its interval and sits beside the naive reading', async ({
	page
}) => {
	await ready(page, './experiments/ab-01');
	const [, , valueText, lowerText, upperText] = (await rows(page, 'Estimates'))[0];
	const value = decimal(valueText);
	let expected = 'Not distinguishable from noise';
	if (decimal(lowerText) > 0) expected = 'Distinguishable from noise: treatment is higher';
	else if (decimal(upperText) < 0) expected = 'Distinguishable from noise: treatment is lower';
	expect(((await verdict(page).textContent()) ?? '').trim().startsWith(expected)).toBe(true);
	let naive = 'Naive reading: the means are equal';
	if (value > 0) naive = 'Naive reading: treatment mean is higher';
	else if (value < 0) naive = 'Naive reading: treatment mean is lower';
	expect(((await page.getByTestId('naive').textContent()) ?? '').trim().startsWith(naive)).toBe(
		true
	);
});

test('the sample-ratio check is stated in words', async ({ page }) => {
	await ready(page, './experiments/ab-01');
	const arms = await rows(page, 'Arms');
	// The source wraps this paragraph over several lines; a reader sees single spaces.
	const text = ((await page.getByTestId('srm').textContent()) ?? '').replace(/\s+/g, ' ');
	for (const part of [
		'Observed split',
		arms[0][1],
		arms[1][1],
		'Intended split: 50% / 50%',
		'0.001',
		'10.828'
	]) {
		expect(text).toContain(part);
	}
	expect(text.includes('Passed') !== text.includes('Failed')).toBe(true);
});

test('a failed sample-ratio check warns on the detail page', async ({ page }) => {
	await ready(page);
	await page
		.getByRole('table', { name: 'Experiments' })
		.locator('tbody tr')
		.filter({ hasText: 'Sample-ratio check failed' })
		.first()
		.getByRole('link')
		.click();
	await expect(page).toHaveURL(/\/experiments\/ab-\d\d$/);
	await page.locator('main[data-ready]').waitFor();
	await expect(page.getByTestId('srm')).toContainText('Failed');
	await expect(verdict(page)).toContainText('Sample-ratio check failed');
});

test('a model-run experiment shows every seed and both intervals', async ({ page }) => {
	await ready(page, './experiments/mr-01');
	const seeds = await rows(page, 'Results by seed');
	expect(seeds.map((row) => row[0])).toEqual(['1', '2', '3', '4', '5']);
	const estimates = await rows(page, 'Estimates');
	expect(estimates.map((row) => row[0])).toEqual([
		'Configuration A',
		'Configuration B',
		'Paired difference (B minus A)'
	]);
	const drawn = (await chart(page, MEANS_CHART).textContent()) ?? '';
	for (const [i, [, method, valueText, lowerText, upperText]] of estimates.slice(0, 2).entries()) {
		expect(method).toBe('Student t, 4 degrees of freedom');
		const average = seeds.reduce((total, row) => total + integer(row[i + 1]), 0) / 5;
		const value = decimal(valueText);
		expect(Math.abs(value - average)).toBeLessThanOrEqual(0.0051);
		expect(decimal(lowerText)).toBeLessThanOrEqual(value);
		expect(value).toBeLessThanOrEqual(decimal(upperText));
		for (const text of [valueText, lowerText, upperText]) expect(drawn).toContain(text);
	}
	const shown = ((await verdict(page).textContent()) ?? '').trim();
	expect([...MODEL_RUN_VERDICTS, NOT_DEFINED].some((text) => shown.startsWith(text))).toBe(true);
});

test('everything is reachable from the keyboard with a visible focus indicator', async ({
	page
}) => {
	await ready(page);
	// The stops: the skip link, the three navigation links, the two filters and the 36 experiments.
	const STOPS = 42;
	await expect(page.locator('a[href], select')).toHaveCount(STOPS);
	await expect(page.locator('select')).toHaveCount(2);
	await expect(page.getByRole('table', { name: 'Experiments' }).locator('tbody a[href]')).toHaveCount(
		36
	);
	// Which stop has the focus (its place among all stops) and how its outline is drawn.
	const focused = () =>
		page.evaluate(() => {
			const active = document.activeElement;
			const style = active ? getComputedStyle(active) : null;
			return {
				index: [...document.querySelectorAll('a[href], select')].indexOf(active as Element),
				text: (active?.textContent ?? '').trim(),
				outlineStyle: style?.outlineStyle,
				outlineWidth: style?.outlineWidth
			};
		});
	const seen = new Set<number>();
	for (let press = 0; press < STOPS; press += 1) {
		await page.keyboard.press('Tab');
		const link = await focused();
		if (press === 0) expect(link.text).toBe('Skip to main content');
		expect(link.index, `Tab ${press + 1}`).toBeGreaterThanOrEqual(0);
		expect(link.outlineStyle, link.text).not.toBe('none');
		expect(link.outlineWidth, link.text).not.toBe('0px');
		seen.add(link.index);
	}
	expect(seen.size).toBe(STOPS);

	// Open the first experiment and come back, with Tab and Enter only. The first experiment
	// comes after the skip link, the navigation links and the two filters.
	async function tabTo(text: string) {
		for (let press = 0; press < 8; press += 1) {
			await page.keyboard.press('Tab');
			if ((await focused()).text === text) return;
		}
		throw new Error(`Tab did not reach the link "${text}"`);
	}
	await page.reload();
	await page.locator('main[data-ready]').waitFor();
	const first = (await rows(page, 'Experiments'))[0][0];
	await tabTo(first);
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/evalscope\/experiments\/ab-01$/);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(first);
	await tabTo('All experiments');
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/evalscope\/$/);
});

test('no true effect is shown on a detail page', async ({ page }) => {
	for (const id of ['ab-01', 'ab-05', 'ab-24', 'mr-12']) {
		await ready(page, `./experiments/${id}`);
		await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('');
		expect(await page.locator('body').innerText()).not.toMatch(/true (effect|difference)|truth/i);
	}
});

test('the bootstrap interval sits beside the normal one', async ({ page }) => {
	await ready(page, './experiments/ab-01');
	await expect(
		page.getByRole('table', { name: 'Estimates' }).getByRole('columnheader')
	).toHaveText(ESTIMATE_HEADERS);
	const estimates = await rows(page, 'Estimates');
	const [label, method, valueText, lowerText, upperText] = estimates[1];
	expect(label).toBe('Difference in means, bootstrap interval');
	expect(method).toBe('Percentile bootstrap, 999 resamples');
	expect(valueText).toBe(estimates[0][2]);
	const value = decimal(valueText);
	expect(decimal(lowerText)).toBeLessThanOrEqual(value);
	expect(value).toBeLessThanOrEqual(decimal(upperText));
	await expect(page.getByTestId('bootstrap')).toBeVisible();
	await expect(page.getByTestId('bootstrap')).toHaveText(
		'The bootstrap interval comes from 999 resamples of each arm, drawn with a fixed seed, so it is the same on every reload.'
	);
	const drawn = (await chart(page, AB_CHART).textContent()) ?? '';
	for (const row of ['Normal', 'Bootstrap', 'CUPED']) expect(drawn).toContain(`${row}:`);
	for (const text of [valueText, lowerText, upperText]) expect(drawn).toContain(text);
});

test('the bootstrap interval is the same after a reload', async ({ page }) => {
	await ready(page, './experiments/ab-01');
	const before = await rows(page, 'Estimates');
	expect(before).toHaveLength(3);
	await page.reload();
	await page.locator('main[data-ready]').waitFor();
	expect(await rows(page, 'Estimates')).toEqual(before);
});

test('the CUPED-adjusted estimate sits beside the unadjusted one with both widths', async ({
	page
}) => {
	await ready(page, './experiments/ab-01');
	const estimates = await rows(page, 'Estimates');
	expect(estimates).toHaveLength(3);
	expect(estimates[2][0]).toBe('Difference in means, adjusted with the pre-experiment covariate');
	expect(estimates[2][1]).toBe('CUPED, normal approximation');
	for (const [, , , lowerText, upperText, widthText] of estimates) {
		const gap = decimal(upperText) - decimal(lowerText);
		expect(Math.abs(decimal(widthText) - gap)).toBeLessThanOrEqual(0.011);
	}
	const text = ((await page.getByTestId('cuped').textContent()) ?? '').replace(/\s+/g, ' ');
	expect(text).toContain('coefficient');
	expect(text).toContain(`Interval width: ${estimates[0][5]} unadjusted, ${estimates[2][5]} adjusted.`);
});

// What one seed's difference says on its own.
function alone(difference: number): string {
	if (difference > 0) return 'B is higher';
	if (difference < 0) return 'B is lower';
	return 'No difference';
}

test('a model-run experiment shows the paired comparison', async ({ page }) => {
	await ready(page, './experiments/mr-01');
	await expect(
		page.getByRole('table', { name: 'Results by seed' }).getByRole('columnheader')
	).toHaveText([
		'Seed',
		'Configuration A',
		'Configuration B',
		'Difference (B minus A)',
		'This seed alone'
	]);
	await expect(
		page.getByRole('table', { name: 'Estimates' }).getByRole('columnheader')
	).toHaveText(ESTIMATE_HEADERS);
	const seeds = await rows(page, 'Results by seed');
	expect(seeds).toHaveLength(5);
	let total = 0;
	for (const row of seeds) {
		expect(row[3]).toMatch(/^-?\d+$/);
		expect(Number(row[3])).toBe(integer(row[2]) - integer(row[1]));
		total += Number(row[3]);
	}
	const [label, method, valueText, lowerText, upperText, widthText] = (
		await rows(page, 'Estimates')
	)[2];
	expect(label).toBe('Paired difference (B minus A)');
	expect(method).toBe('Paired, Student t, 4 degrees of freedom');
	expect(Math.abs(decimal(valueText) - total / 5)).toBeLessThanOrEqual(0.0051);
	const lower = decimal(lowerText);
	const upper = decimal(upperText);
	expect(Math.abs(decimal(widthText) - (upper - lower))).toBeLessThanOrEqual(0.011);
	let expected = 'Not distinguishable from noise';
	if (lower > 0) expected = 'Distinguishable from noise: B is higher';
	else if (upper < 0) expected = 'Distinguishable from noise: B is lower';
	const shown = ((await verdict(page).textContent()) ?? '').replace(/\s+/g, ' ').trim();
	expect(shown).toBe(`${expected}. This reading pairs the two configurations seed by seed.`);
	const overlap = ((await page.getByTestId('overlap').textContent()) ?? '').trim();
	expect(overlap.startsWith('Read as two separate intervals:')).toBe(true);
	const drawn = (await chart(page, PAIRED_CHART).textContent()) ?? '';
	expect(drawn).toContain('B minus A:');
	for (const text of [valueText, lowerText, upperText]) expect(drawn).toContain(text);
});

test('each seed alone and the count that disagree', async ({ page }) => {
	for (const id of ['mr-01', 'mr-12']) {
		await ready(page, `./experiments/${id}`);
		const seeds = await rows(page, 'Results by seed');
		expect(seeds).toHaveLength(5);
		for (const row of seeds) expect(row[4], id).toBe(alone(Number(row[3])));
		const shown = ((await verdict(page).textContent()) ?? '').trim();
		let all = 'No difference';
		if (shown.startsWith('Distinguishable from noise: B is higher')) all = 'B is higher';
		else if (shown.startsWith('Distinguishable from noise: B is lower')) all = 'B is lower';
		else expect(shown.startsWith('Not distinguishable from noise'), id).toBe(true);
		const count = seeds.filter((row) => row[4] !== all).length;
		const text = ((await page.getByTestId('disagree').textContent()) ?? '')
			.replace(/\s+/g, ' ')
			.trim();
		expect(text, id).toBe(
			`${count} of 5 seeds, read alone, disagree with the verdict from all seeds.`
		);
	}
});

// The committed measurement. Playwright runs from the project root.
function committed(): Results {
	return JSON.parse(readFileSync('src/lib/data/results.json', 'utf8')) as Results;
}
const text = async (page: Page, id: string) =>
	((await page.getByTestId(id).textContent()) ?? '').replace(/\s+/g, ' ').trim();
// "0, 5 and 10".
const listed = (values: number[]) =>
	`${values.slice(0, -1).join(', ')} and ${values[values.length - 1]}`;

test('the calibration page is linked from every page', async ({ page }) => {
	for (const start of ['./', './experiments/ab-01']) {
		await ready(page, start);
		const links = page.getByRole('navigation', { name: 'Pages' }).getByRole('link');
		await expect(links).toHaveText(['All experiments', 'Calibration', 'Your own numbers']);
		await links.nth(1).click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Calibration');
		await page.locator('main[data-ready]').waitFor();
		expect(path(page)).toBe('/evalscope/calibration');
		await expect(page).toHaveTitle('Calibration - evalscope');
		await expect(page.getByText('All data on this page is invented.')).toBeVisible();
		await links.nth(0).click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Experiments');
		expect(path(page)).toBe('/evalscope/');
	}
});

test('the design is stated', async ({ page }) => {
	const { ab, paired } = committed().design;
	await ready(page, './calibration');
	expect(await text(page, 'design-ab')).toBe(
		`${commas(ab.experiments)} simulated A/B experiments at each true effect of ${listed(ab.effects)} seconds, with ${commas(ab.perArm)} units in each arm, drawn from the same model as the bundled experiments on a separate seeded stream. The 36 bundled experiments are not used here.`
	);
	const fewer = `To keep the check fast it was run on the first ${commas(ab.bootstrapExperiments)} experiments of each set, so its denominators are smaller.`;
	expect(await text(page, 'design-bootstrap')).toBe(
		`The bootstrap uses ${commas(ab.bootstrapResamples)} resamples.` +
			(ab.bootstrapExperiments < ab.experiments ? ` ${fewer}` : '')
	);
	expect(await text(page, 'design-paired')).toBe(
		`${commas(paired.comparisons)} simulated comparisons of two configurations across ${paired.seeds} seeds at each true difference of ${listed(paired.differences)} basis points.`
	);
});

// One body row as the page should print it: the method, coverage, false positives, then power.
function expectedRow(method: MethodResult): string[] {
	return [
		method.name,
		coverageCell(method),
		...method.sets.map((set) => (set.effect === 0 ? falsePositiveCell(set) : powerCell(set)))
	];
}

async function rowHeaders(page: Page, caption: string): Promise<number> {
	return page.getByRole('table', { name: caption }).locator('tbody tr > th[scope="row"]:first-child').count();
}

test('A/B method numbers equal the committed results file', async ({ page }) => {
	const { design, methods } = committed();
	await ready(page, './calibration');
	const caption = 'A/B interval methods';
	await expect(page.getByRole('table', { name: caption }).getByRole('columnheader')).toHaveText([
		'Method',
		'Intervals containing the true effect',
		'False positives at zero effect',
		...design.ab.effects.filter((effect) => effect !== 0).map((effect) => `Power at +${effect} seconds`)
	]);
	const ab = methods.filter((method) => method.id !== 'paired');
	expect(ab.map((method) => method.id)).toEqual(['normal', 'bootstrap', 'cuped']);
	expect(await rows(page, caption)).toEqual(ab.map(expectedRow));
	expect(await rowHeaders(page, caption)).toBe(3);
});

test('paired numbers equal the committed results file', async ({ page }) => {
	const { design, methods } = committed();
	await ready(page, './calibration');
	const caption = 'Across-seed paired interval';
	await expect(page.getByRole('table', { name: caption }).getByRole('columnheader')).toHaveText([
		'Method',
		'Intervals containing the true difference',
		'False positives at zero difference',
		...design.paired.differences
			.filter((difference) => difference !== 0)
			.map((difference) => `Power at +${difference} basis points`)
	]);
	const paired = methods.filter((method) => method.id === 'paired');
	expect(paired).toHaveLength(1);
	expect(await rows(page, caption)).toEqual(paired.map(expectedRow));
	expect(await rowHeaders(page, caption)).toBe(1);
});

test('how to read the numbers and where they come from', async ({ page }) => {
	await ready(page, './calibration');
	const reading = await text(page, 'reading');
	for (const part of ['ends included', 'excludes zero', 'two standard errors']) {
		expect(reading).toContain(part);
	}
	expect(await text(page, 'source')).toBe(
		'These numbers are read from a results file committed with the code. A test reruns the whole simulation and fails when the file differs. This page does not rerun it. Nothing was changed after the first run.'
	);
});

test('the experiment pages still show no true effect after the calibration page was visited', async ({
	page
}) => {
	await ready(page, './calibration');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Calibration');
	await page.getByRole('navigation', { name: 'Pages' }).getByRole('link').nth(0).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Experiments');
	expect(await page.locator('main').innerText()).not.toMatch(/true (effect|difference)|truth/i);
	await page.getByRole('table', { name: 'Experiments' }).locator('tbody a[href]').first().click();
	await expect(page).toHaveURL(/\/experiments\/ab-01$/);
	await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Experiments');
	expect(await page.locator('main').innerText()).not.toMatch(/true (effect|difference)|truth/i);
});

const MULTI_IDS = ['ab-05', 'ab-08', 'ab-12', 'ab-19', 'ab-21', 'ab-24'];
const HOLM_TABLE = 'Metrics with and without the Holm correction';
const METRICS = [
	'Session length (seconds)',
	'Time to first action (milliseconds)',
	'Scroll depth (pixels)',
	'Revenue per session (cents)'
];

test('a multi-metric experiment shows unadjusted and Holm-adjusted verdicts side by side', async ({
	page
}) => {
	await ready(page, './experiments/ab-12');
	await expect(page.getByRole('heading', { level: 2, name: 'Several metrics' })).toBeVisible();
	await expect(page.getByRole('table', { name: HOLM_TABLE }).getByRole('columnheader')).toHaveText([
		'Metric',
		'Difference',
		'95% lower',
		'95% upper',
		'Unadjusted verdict',
		'Holm-adjusted verdict'
	]);
	const metrics = await rows(page, HOLM_TABLE);
	expect(metrics.map((row) => row[0])).toEqual(METRICS);
	expect(await rowHeaders(page, HOLM_TABLE)).toBe(4);
	for (const [name, valueText, lowerText, upperText, unadjusted, adjusted] of metrics) {
		expect([...AB_VERDICTS, NOT_DEFINED], name).toContain(unadjusted);
		expect([...AB_VERDICTS, NOT_DEFINED], name).toContain(adjusted);
		const value = decimal(valueText);
		expect(decimal(lowerText)).toBeLessThanOrEqual(value);
		expect(value).toBeLessThanOrEqual(decimal(upperText));
		let expected = 'Not distinguishable from noise';
		if (decimal(lowerText) > 0) expected = 'Distinguishable from noise: treatment is higher';
		else if (decimal(upperText) < 0) expected = 'Distinguishable from noise: treatment is lower';
		expect(unadjusted, name).toBe(expected);
	}
	// The first row is the page's own primary reading.
	expect(metrics[0].slice(1, 4)).toEqual((await rows(page, 'Estimates'))[0].slice(2, 5));
	const how = await text(page, 'holm-how');
	for (const part of ['2.498', '2.394', '2.241', '1.96', 'stops']) expect(how).toContain(part);
});

test('the page says in words when the two verdicts differ', async ({ page }) => {
	for (const id of MULTI_IDS) {
		await ready(page, `./experiments/${id}`);
		const metrics = await rows(page, HOLM_TABLE);
		expect(metrics, id).toHaveLength(4);
		const changed = metrics.filter((row) => row[4] !== row[5]).map((row) => row[0]);
		expect(await text(page, 'holm'), id).toBe(
			changed.length === 0
				? 'The Holm correction changes no verdict here.'
				: `The Holm correction changes ${changed.length} of 4 verdicts: ${changed.join('; ')}.`
		);
	}
});

test('an experiment with one metric has no multi-metric section', async ({ page }) => {
	for (const id of ['ab-01', 'mr-01']) {
		await ready(page, `./experiments/${id}`);
		await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('');
		await expect(page.getByRole('heading', { name: 'Several metrics' })).toHaveCount(0);
		await expect(page.getByRole('table', { name: HOLM_TABLE })).toHaveCount(0);
	}
});

const showing = (n: number) => `Showing ${n} of 36 experiments.`;
const NO_MATCH = 'No experiments match these filters.';
const VERDICT_OPTIONS = [
	'Distinguishable: higher',
	'Distinguishable: lower',
	'Not distinguishable from noise',
	'Not defined'
];
const kindFilter = (page: Page) => page.getByRole('combobox', { name: 'Kind', exact: true });
const verdictFilter = (page: Page) => page.getByRole('combobox', { name: 'Verdict', exact: true });

// The verdict option a list row belongs to. A sample-ratio warning after the verdict is not part of it.
function verdictOption(cell: string): string {
	const shown = cell.split('. Sample-ratio')[0];
	if (shown.endsWith('is higher')) return VERDICT_OPTIONS[0];
	if (shown.endsWith('is lower')) return VERDICT_OPTIONS[1];
	if (shown === 'Not distinguishable from noise') return VERDICT_OPTIONS[2];
	return VERDICT_OPTIONS[3];
}

test('filter by kind', async ({ page }) => {
	await ready(page);
	const all = await rows(page, 'Experiments');
	await expect(kindFilter(page).locator('option')).toHaveText(['All kinds', 'A/B test', 'Model runs']);
	await expect(page.getByTestId('count')).toHaveText(showing(36));
	// Nothing is announced when the page loads.
	await expect(page.getByRole('status')).toHaveText('');
	for (const [option, n] of [
		['A/B test', 24],
		['Model runs', 12]
	] as const) {
		await kindFilter(page).selectOption(option);
		await expect(page.getByTestId('count')).toHaveText(showing(n));
		await expect(page.getByRole('status')).toHaveText(showing(n));
		const shown = await rows(page, 'Experiments');
		expect(shown).toHaveLength(n);
		expect(shown).toEqual(all.filter((row) => row[1] === option));
	}
	await kindFilter(page).selectOption('All kinds');
	await expect(page.getByTestId('count')).toHaveText(showing(36));
	await expect(page.getByRole('status')).toHaveText(showing(36));
	expect(await rows(page, 'Experiments')).toEqual(all);
});

test('filter by verdict', async ({ page }) => {
	await ready(page);
	const all = await rows(page, 'Experiments');
	await expect(verdictFilter(page).locator('option')).toHaveText(['All verdicts', ...VERDICT_OPTIONS]);
	let total = 0;
	for (const option of VERDICT_OPTIONS) {
		const expected = all.filter((row) => verdictOption(row[2]) === option);
		await verdictFilter(page).selectOption(option);
		await expect(page.getByTestId('count')).toHaveText(showing(expected.length));
		await expect(page.getByRole('status')).toHaveText(showing(expected.length));
		expect(await rows(page, 'Experiments'), option).toEqual(expected);
		total += expected.length;
	}
	// Every experiment belongs to exactly one option.
	expect(total).toBe(36);
});

test('both filters together, and nothing matching', async ({ page }) => {
	await ready(page);
	const all = await rows(page, 'Experiments');
	await kindFilter(page).selectOption('Model runs');
	for (const option of VERDICT_OPTIONS) {
		const expected = all.filter(
			(row) => row[1] === 'Model runs' && verdictOption(row[2]) === option
		);
		await verdictFilter(page).selectOption(option);
		await expect(page.getByTestId('count')).toHaveText(showing(expected.length));
		await expect(page.getByRole('status')).toHaveText(showing(expected.length));
		expect(await rows(page, 'Experiments'), option).toEqual(expected);
		await expect(page.getByRole('table', { name: 'Experiments' })).toBeVisible();
		await expect(page.getByText(NO_MATCH)).toHaveCount(expected.length === 0 ? 1 : 0);
	}
	// No bundled experiment is without a verdict, so this pair always matches nothing.
	await verdictFilter(page).selectOption('Not defined');
	await expect(page.getByText(NO_MATCH)).toBeVisible();
	await expect(page.getByRole('table', { name: 'Experiments' }).locator('tbody tr')).toHaveCount(0);
	await expect(page.getByTestId('count')).toHaveText(showing(0));
});

const LIVE = '[role="status"], [role="alert"], [aria-live], output';

// The app has one status region. The framework adds its own route announcer outside main, which
// is empty until a navigation; nothing else may be a live region.
async function oneStatusRegion(page: Page, label: string) {
	await expect(page.getByRole('status'), label).toHaveCount(1);
	await expect(page.locator(`main :is(${LIVE})`), label).toHaveCount(0);
	const live = await page
		.locator(LIVE)
		.evaluateAll((all) => all.map((element) => element.getAttribute('role') ?? element.id));
	expect(live.sort(), label).toEqual(['status', 'svelte-announcer']);
}

test('one status region', async ({ page }) => {
	for (const start of [
		'./',
		'./experiments/ab-05',
		'./experiments/mr-01',
		'./calibration',
		'./paste'
	]) {
		await ready(page, start);
		await oneStatusRegion(page, start);
		await expect(page.getByRole('status'), start).toHaveText('');
		await expect(page.locator('#svelte-announcer'), start).toHaveText('');
	}
	await ready(page);
	await kindFilter(page).selectOption('Model runs');
	await expect(page.getByRole('status')).toHaveText(showing(12));
	await oneStatusRegion(page, 'after a filter change');
});

const FIVE_ROWS = '10\t13\n12\t15\n14\t17\n16\t19\n18\t21';
const PASTE_LABEL = 'Two columns of numbers: control, then treatment';
const PASTE_ESTIMATES = 'Estimates for your numbers';
const pasteBox = (page: Page) => page.getByRole('textbox', { name: PASTE_LABEL });

async function analyse(page: Page, pasted: string) {
	await pasteBox(page).fill(pasted);
	await page.getByRole('button', { name: 'Analyse' }).click();
}

test('paste two columns and get the reading', async ({ page }) => {
	await ready(page, './paste');
	await expect(page).toHaveTitle('Your own numbers - evalscope');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your own numbers');
	expect(await text(page, 'privacy')).toBe(
		'Your numbers stay in this page. They are not stored and not sent anywhere, and reloading the page clears them.'
	);
	await expect(pasteBox(page)).toHaveAccessibleDescription(
		'One row per line, the two values separated by a tab, a comma or a semicolon. A cell may be left empty when one column is shorter. Numbers only, no header row; at most 5,000 rows.'
	);
	await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0);
	await analyse(page, FIVE_ROWS);
	await expect(page.getByRole('heading', { level: 2 })).toHaveText('Reading of your numbers');
	expect(await text(page, 'unpublished')).toBe(
		'This reading is not part of the published calibration numbers.'
	);
	expect(await text(page, 'paste-verdict')).toBe('Not distinguishable from noise.');
	expect((await text(page, 'paste-naive')).startsWith('Naive reading: treatment mean is higher')).toBe(
		true
	);
	await expect(page.getByRole('table', { name: 'Your columns' }).getByRole('columnheader')).toHaveText([
		'Column',
		'Values',
		'Mean'
	]);
	expect(await rows(page, 'Your columns')).toEqual([
		['Control', '5', '14.00'],
		['Treatment', '5', '17.00']
	]);
	await expect(
		page.getByRole('table', { name: PASTE_ESTIMATES }).getByRole('columnheader')
	).toHaveText(ESTIMATE_HEADERS);
	const estimates = await rows(page, PASTE_ESTIMATES);
	expect(estimates).toHaveLength(2);
	// Standard error sqrt(10 / 5 + 10 / 5) = 2, so the bounds are 3 minus and plus 3.92.
	expect(estimates[0]).toEqual([
		'Difference in means (treatment minus control)',
		'Normal approximation',
		'3.00',
		'-0.92',
		'6.92',
		'7.84'
	]);
	expect(estimates[1].slice(0, 3)).toEqual([
		'Difference in means, bootstrap interval',
		'Percentile bootstrap, 999 resamples',
		'3.00'
	]);
	expect(decimal(estimates[1][3])).toBeLessThanOrEqual(3);
	expect(decimal(estimates[1][4])).toBeGreaterThanOrEqual(3);
	await expect(page.getByRole('status')).toHaveText(
		'Analysed 5 control and 5 treatment values. Not distinguishable from noise.'
	);
	await expect(pasteBox(page)).not.toHaveAttribute('aria-invalid', 'true');
	expect(path(page)).toBe('/evalscope/paste');
});

test('the same numbers give the same reading again', async ({ page }) => {
	await ready(page, './paste');
	await analyse(page, FIVE_ROWS);
	await expect(page.getByRole('status')).toContainText('Analysed 5 control');
	const before = [await rows(page, 'Your columns'), await rows(page, PASTE_ESTIMATES)];
	expect(before[1]).toHaveLength(2);
	await page.getByRole('button', { name: 'Analyse' }).click();
	await expect(page.getByRole('status')).toContainText('Analysed 5 control');
	expect([await rows(page, 'Your columns'), await rows(page, PASTE_ESTIMATES)]).toEqual(before);
});

test('input that cannot be analysed is refused with the row and the problem', async ({ page }) => {
	await ready(page, './paste');
	await analyse(page, '1\t2\nabc\t3\n4\t5');
	const error = 'Row 2, control column: "abc" is not a number';
	await expect(page.getByTestId('paste-error')).toHaveText(error);
	await expect(pasteBox(page)).toHaveAttribute('aria-invalid', 'true');
	await expect(pasteBox(page)).toBeFocused();
	await expect(page.getByRole('status')).toHaveText(error);
	await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0);
	await expect(page.getByRole('table')).toHaveCount(0);

	await analyse(page, '1\t2\n3\t\n4\t');
	await expect(page.getByTestId('paste-error')).toHaveText(
		'Treatment column: at least two values are needed, found 1'
	);

	// A good paste clears the error; a later bad one removes the reading.
	await analyse(page, FIVE_ROWS);
	await expect(page.getByRole('heading', { level: 2 })).toHaveText('Reading of your numbers');
	await expect(page.getByTestId('paste-error')).toHaveCount(0);
	await expect(pasteBox(page)).not.toHaveAttribute('aria-invalid', 'true');
	await analyse(page, '1 2 3');
	await expect(page.getByTestId('paste-error')).toHaveText('Row 1: expected two columns, found 3');
	await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0);
	await expect(page.getByTestId('paste-verdict')).toHaveCount(0);
	await expect(page.getByRole('table')).toHaveCount(0);
});

test('pasted markup is shown as text', async ({ page }) => {
	const dialogs: string[] = [];
	page.on('dialog', (dialog) => {
		dialogs.push(dialog.message());
		void dialog.dismiss();
	});
	await ready(page, './paste');
	await analyse(page, '<img src=x onerror=alert(1)>\t5\n1\t2');
	await expect(page.getByTestId('paste-error')).toHaveText(
		'Row 1, control column: "<img src=x onerror=a" is not a number'
	);
	await expect(page.locator('main img, main script')).toHaveCount(0);
	await expect(page.getByRole('status')).toContainText('<img src=x onerror=a');
	await expect(page.locator('[role="status"] *')).toHaveCount(0);
	expect(dialogs).toEqual([]);
});

test('too much data is refused', async ({ page }) => {
	await ready(page, './paste');
	await analyse(page, Array.from({ length: 5001 }, () => '1\t2').join('\n'));
	await expect(page.getByTestId('paste-error')).toHaveText(
		'Too much data: at most 5000 rows, found 5001'
	);
	await expect(page.getByRole('table')).toHaveCount(0);
});

test('pasted numbers never leave the page and are not kept', async ({ page }) => {
	await ready(page, './paste');
	const requests: string[] = [];
	page.on('request', (request) => requests.push(request.url()));
	await analyse(page, FIVE_ROWS);
	await expect(page.getByRole('status')).toContainText('Analysed 5 control');
	await expect(page.getByRole('table', { name: PASTE_ESTIMATES })).toBeVisible();
	expect(requests).toEqual([]);
	expect(
		await page.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie])
	).toEqual([0, 0, '']);
	expect(path(page)).toBe('/evalscope/paste');
	expect(new URL(page.url()).search + new URL(page.url()).hash).toBe('');
	await page.reload();
	await page.locator('main[data-ready]').waitFor();
	await expect(pasteBox(page)).toHaveValue('');
	await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0);
	await expect(page.getByRole('table')).toHaveCount(0);
	// Whatever the framework keeps across a reload, it holds none of the pasted numbers.
	const kept = await page.evaluate(() =>
		JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie])
	);
	expect(kept).not.toMatch(/1[0-9]\\t|\b(13|15|17|19|21)\b/);
});

test('the paste page is linked from every page', async ({ page }) => {
	for (const start of ['./', './experiments/ab-01', './calibration']) {
		await ready(page, start);
		const links = page.getByRole('navigation', { name: 'Pages' }).getByRole('link');
		await expect(links).toHaveText(['All experiments', 'Calibration', 'Your own numbers']);
		await links.nth(2).click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your own numbers');
		expect(path(page)).toBe('/evalscope/paste');
	}
});
