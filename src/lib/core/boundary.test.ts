import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

// Lints a short probe as if it were the named file, with the project's own config.
const eslint = new ESLint({ cwd: fileURLToPath(new URL('../../../', import.meta.url)) });

async function banned(
	source: string,
	filePath: string,
	ruleId = 'no-restricted-imports'
): Promise<boolean> {
	const [result] = await eslint.lintText(source + '\n', { filePath });
	return result.messages.some((message) => message.ruleId === ruleId && message.severity === 2);
}

const TRUTH = "import { AB_TRUTH } from '#lib/data/truth.ts';";
const probe = { timeout: 30000 };

describe('only the generator reads the true effects', () => {
	for (const filePath of [
		'src/lib/core/stats.ts',
		'src/lib/core/analysis.ts',
		'src/lib/core/probe.ts',
		'src/lib/core/analysis.test.ts',
		'src/routes/probe.ts',
		'src/routes/experiments/[id]/probe.ts',
		'src/lib/ui/probe.ts',
		'e2e/probe.ts'
	]) {
		it(`${filePath} may not import the truth record`, probe, async () => {
			expect(await banned(TRUTH, filePath)).toBe(true);
		});
	}

	it('a relative spelling is caught too', probe, async () => {
		expect(
			await banned("import { AB_TRUTH } from '../data/truth.ts';", 'src/lib/core/analysis.ts')
		).toBe(true);
	});

	for (const filePath of ['src/lib/core/generator.ts', 'src/lib/core/generator.test.ts']) {
		it(`${filePath} may import the truth record`, probe, async () => {
			expect(await banned(TRUTH, filePath)).toBe(false);
		});
	}

	it('the generator still may not import the framework', probe, async () => {
		expect(await banned("import { page } from '$app/state';", 'src/lib/core/generator.ts')).toBe(
			true
		);
	});
});

const EXTRA_TRUTH = "import { EXTRA_TRUTH } from '#lib/data/extra-truth.ts';";

describe('only the extra metrics generator reads their true effects', () => {
	for (const filePath of [
		'src/lib/core/holm.ts',
		'src/lib/core/analysis.ts',
		'src/lib/core/paste.ts',
		'src/routes/experiments/[id]/probe.ts',
		'src/lib/ui/probe.ts',
		'e2e/probe.ts'
	]) {
		it(`${filePath} may not import the extra truth record`, probe, async () => {
			expect(await banned(EXTRA_TRUTH, filePath)).toBe(true);
		});
	}

	it('a relative spelling is caught too', probe, async () => {
		expect(
			await banned("import { EXTRA_TRUTH } from '../data/extra-truth.ts';", 'src/lib/core/holm.ts')
		).toBe(true);
	});

	for (const filePath of ['src/lib/core/extra.ts', 'src/lib/core/extra.test.ts']) {
		it(`${filePath} may import the extra truth record`, probe, async () => {
			expect(await banned(EXTRA_TRUTH, filePath)).toBe(false);
		});
	}

	it('extra.ts still may not import the framework or the calibration', probe, async () => {
		expect(await banned("import { page } from '$app/state';", 'src/lib/core/extra.ts')).toBe(true);
		expect(
			await banned("import { calibrate } from './calibration.ts';", 'src/lib/core/extra.ts')
		).toBe(true);
	});
});

const CALIBRATION = "import { calibrate } from '#lib/core/calibration.ts';";

describe('only the calibration tests run the simulation with its known effects', () => {
	for (const filePath of [
		'src/lib/core/stats.ts',
		'src/lib/core/analysis.ts',
		'src/lib/core/random.ts',
		'src/lib/core/grading.ts',
		'src/lib/core/generator.ts',
		'src/routes/probe.ts',
		'src/routes/calibration/probe.ts',
		'src/lib/ui/probe.ts',
		'e2e/probe.ts'
	]) {
		it(`${filePath} may not import the calibration`, probe, async () => {
			expect(await banned(CALIBRATION, filePath)).toBe(true);
		});
	}

	it('a relative spelling is caught too', probe, async () => {
		expect(
			await banned("import { calibrate } from './calibration.ts';", 'src/lib/core/analysis.ts')
		).toBe(true);
	});

	it('a type-only import is caught too', probe, async () => {
		expect(
			await banned(
				"import type { calibrate } from '#lib/core/calibration.ts';",
				'src/routes/calibration/probe.ts'
			)
		).toBe(true);
	});

	for (const filePath of ['src/lib/core/calibration.test.ts', 'src/lib/core/results.test.ts']) {
		it(`${filePath} may import the calibration`, probe, async () => {
			expect(await banned(CALIBRATION, filePath)).toBe(false);
		});
	}

	for (const filePath of [
		'src/lib/core/calibration.ts',
		'src/lib/core/calibration.test.ts',
		'src/lib/core/results.test.ts',
		'src/lib/core/grading.ts',
		'src/lib/core/random.ts'
	]) {
		it(`${filePath} may not import the truth record`, probe, async () => {
			expect(await banned(TRUTH, filePath)).toBe(true);
		});
	}
});

describe('the earlier bans still hold', () => {
	for (const filePath of ['src/lib/core/calibration.ts', 'src/lib/core/stats.ts']) {
		it(`${filePath} has no randomness and no clock`, probe, async () => {
			expect(
				await banned('export const x = Math.random();', filePath, 'no-restricted-properties')
			).toBe(true);
			expect(await banned('export const x = Date.now();', filePath, 'no-restricted-properties')).toBe(
				true
			);
		});
	}

	it('core has no ** operator', probe, async () => {
		expect(
			await banned('export const x = 2 ** 3;', 'src/lib/core/calibration.ts', 'no-restricted-syntax')
		).toBe(true);
	});

	for (const filePath of ['src/lib/core/calibration.ts', 'src/lib/core/generator.ts']) {
		it(`${filePath} may not import the framework`, probe, async () => {
			expect(await banned("import { page } from '$app/state';", filePath)).toBe(true);
		});
	}

	it('a page makes no network call', probe, async () => {
		expect(
			await banned("fetch('x');", 'src/routes/calibration/probe.ts', 'no-restricted-globals')
		).toBe(true);
	});

	// The probes above would pass vacuously if the helper said yes to everything.
	it('a harmless line is not flagged', probe, async () => {
		for (const ruleId of ['no-restricted-properties', 'no-restricted-syntax', 'no-restricted-imports']) {
			expect(await banned('export const x = 2 * 3;', 'src/lib/core/calibration.ts', ruleId)).toBe(
				false
			);
		}
	});
});
