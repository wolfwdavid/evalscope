import { expect, test, type Page } from '@playwright/test';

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
	'Intervals do not overlap: B is higher',
	'Intervals do not overlap: B is lower',
	'Intervals overlap: no difference can be claimed from them'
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
const chart = (page: Page) => page.locator('figure svg[role="img"]');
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
	expect(estimates).toHaveLength(1);
	const [label, method, valueText, lowerText, upperText] = estimates[0];
	expect(label).toBe('Difference in means (treatment minus control)');
	expect(method).toBe('Normal approximation');
	const value = decimal(valueText);
	expect(decimal(lowerText)).toBeLessThanOrEqual(value);
	expect(value).toBeLessThanOrEqual(decimal(upperText));
	expect(Math.abs(value - (decimal(arms[1][2]) - decimal(arms[0][2])))).toBeLessThanOrEqual(0.011);
	const drawn = (await chart(page).textContent()) ?? '';
	for (const text of [valueText, lowerText, upperText]) expect(drawn).toContain(text);
	await expect(chart(page)).toHaveAttribute('aria-label', /\S/);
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
	expect(estimates.map((row) => row[0])).toEqual(['Configuration A', 'Configuration B']);
	const drawn = (await chart(page).textContent()) ?? '';
	for (const [i, [, method, valueText, lowerText, upperText]] of estimates.entries()) {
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
	await expect(page.locator('a[href]')).toHaveCount(38);
	// Which link has the focus (its place among all links) and how its outline is drawn.
	const focused = () =>
		page.evaluate(() => {
			const active = document.activeElement;
			const style = active ? getComputedStyle(active) : null;
			return {
				index: [...document.querySelectorAll('a[href]')].indexOf(active as Element),
				text: (active?.textContent ?? '').trim(),
				outlineStyle: style?.outlineStyle,
				outlineWidth: style?.outlineWidth
			};
		});
	const seen = new Set<number>();
	for (let press = 0; press < 38; press += 1) {
		await page.keyboard.press('Tab');
		const link = await focused();
		if (press === 0) expect(link.text).toBe('Skip to main content');
		expect(link.index, `Tab ${press + 1}`).toBeGreaterThanOrEqual(0);
		expect(link.outlineStyle, link.text).not.toBe('none');
		expect(link.outlineWidth, link.text).not.toBe('0px');
		seen.add(link.index);
	}
	expect(seen.size).toBe(38);

	// Open the first experiment and come back, with Tab and Enter only.
	async function tabTo(text: string) {
		for (let press = 0; press < 5; press += 1) {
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
	for (const id of ['ab-01', 'ab-24', 'mr-12']) {
		await ready(page, `./experiments/${id}`);
		await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('');
		expect(await page.locator('body').innerText()).not.toMatch(/true (effect|difference)|truth/i);
	}
});
