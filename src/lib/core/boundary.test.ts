import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

// Lints a short probe as if it were the named file, with the project's own config.
const eslint = new ESLint({ cwd: fileURLToPath(new URL('../../../', import.meta.url)) });

async function banned(source: string, filePath: string): Promise<boolean> {
	const [result] = await eslint.lintText(source + '\n', { filePath });
	return result.messages.some(
		(message) => message.ruleId === 'no-restricted-imports' && message.severity === 2
	);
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
