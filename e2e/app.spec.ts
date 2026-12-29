import { expect, test } from '@playwright/test';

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

test('shell loads under the base path', async ({ page }) => {
	await page.goto('./');
	await page.locator('main[data-ready]').waitFor();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('evalscope');
	await expect(page.getByText('All data on this page is invented.')).toBeVisible();
	expect(new URL(page.url()).pathname).toBe('/evalscope/');
});
