import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { DESIGN, calibrate } from './calibration.ts';
import type { Results } from './grading.ts';

const file = fileURLToPath(new URL('../data/results.json', import.meta.url));
const committed = () => JSON.parse(readFileSync(file, 'utf8')) as Results;

// No expected count is written in this file: only that the committed numbers are what the
// code gives, and that they agree with each other.
describe('committed results file', () => {
	let fresh: Results;
	beforeAll(() => {
		fresh = calibrate();
	}, 120000);

	it('equals a fresh run of the whole simulation', () => {
		// Regenerate with UPDATE_RESULTS=1 pnpm test. The file is never edited by hand.
		if (process.env.UPDATE_RESULTS) {
			writeFileSync(file, JSON.stringify(fresh, null, '\t') + '\n');
		}
		expect(fresh).toEqual(committed());
	});

	it('has the design, the four methods and their sets', () => {
		const { design, methods } = committed();
		expect(design).toEqual(DESIGN);
		expect(methods.map((method) => method.id)).toEqual(['normal', 'bootstrap', 'cuped', 'paired']);
		const of: Record<string, number> = {
			normal: design.ab.experiments,
			bootstrap: design.ab.bootstrapExperiments,
			cuped: design.ab.experiments,
			paired: design.paired.comparisons
		};
		for (const method of methods) {
			expect(method.sets.map((set) => set.effect)).toEqual(
				method.id === 'paired' ? [0, 25] : [0, 5, 10]
			);
			for (const set of method.sets) expect(set.of).toBe(of[method.id]);
		}
	});

	it('is consistent with itself', () => {
		const results = committed();
		for (const method of results.methods) {
			for (const set of method.sets) {
				for (const count of [set.covered, set.excludesZero, set.notDefined]) {
					expect(Number.isInteger(count)).toBe(true);
					expect(count).toBeGreaterThanOrEqual(0);
					expect(count).toBeLessThanOrEqual(set.of);
				}
				// At zero effect an interval holds zero, excludes it, or is not defined.
				if (set.effect === 0) {
					expect(set.covered + set.excludesZero + set.notDefined).toBe(set.of);
				}
			}
		}
		const text = JSON.stringify(results);
		expect(text).not.toContain('null');
		expect(text).not.toContain('NaN');
		expect(text).not.toContain('.');
	});
});
