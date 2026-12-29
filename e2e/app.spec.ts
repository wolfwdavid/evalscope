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
