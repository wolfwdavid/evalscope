import { describe, expect, it } from 'vitest';
import { DESIGN, calibrate, grade, simulateAb, simulatePaired } from './calibration.ts';
import type { Design } from './grading.ts';

// Made-up intervals and small designs with their own seeds. The real design is never run here.

describe('grade', () => {
	const intervals = [
		{ estimate: 1, lower: -1, upper: 3 },
		{ estimate: 3, lower: 1, upper: 5 },
		{ estimate: 4, lower: 2, upper: 6 },
		{ estimate: 0, lower: null, upper: null },
		{ estimate: -3, lower: -5, upper: -1 }
	];

	// Against 2: (-1, 3) holds it, (1, 5) holds it, (2, 6) holds it at its end, the one without
	// bounds holds nothing, (-5, -1) does not: 3. Excluding zero: (1, 5), (2, 6), (-5, -1): 3.
	it('counts by hand against the effect 2', () => {
		expect(grade(intervals, 2)).toEqual({
			effect: 2,
			of: 5,
			covered: 3,
			excludesZero: 3,
			notDefined: 1
		});
	});

	// Against 0: only (-1, 3) holds it.
	it('counts by hand against the effect 0', () => {
		expect(grade(intervals, 0)).toEqual({
			effect: 0,
			of: 5,
			covered: 1,
			excludesZero: 3,
			notDefined: 1
		});
	});
});

describe('DESIGN', () => {
	it('holds the constants fixed before the run', () => {
		const { bootstrapExperiments, ...ab } = DESIGN.ab;
		expect(ab).toEqual({
			seed: 20261229,
			bootstrapSeed: 20270000,
			perArm: 200,
			experiments: 1000,
			effects: [0, 5, 10],
			bootstrapResamples: 999
		});
		expect([1000, 600, 400, 200]).toContain(bootstrapExperiments);
		expect((DESIGN.ab.bootstrapResamples + 1) % 40).toBe(0);
		expect(DESIGN.paired).toEqual({
			seed: 20261230,
			seeds: 5,
			comparisons: 1000,
			differences: [0, 25]
		});
	});
});

const SMALL: Design = {
	ab: {
		seed: 1,
		bootstrapSeed: 2,
		perArm: 20,
		experiments: 6,
		effects: [0, 5, 10],
		bootstrapResamples: 39,
		bootstrapExperiments: 4
	},
	paired: { seed: 3, seeds: 5, comparisons: 6, differences: [0, 25] }
};

describe('calibrate on a small design', () => {
	const results = calibrate(SMALL);

	it('returns the four methods in order, one set per effect', () => {
		expect(results.design).toEqual(SMALL);
		expect(results.methods.map((method) => [method.id, method.name])).toEqual([
			['normal', 'Normal approximation'],
			['bootstrap', 'Percentile bootstrap, 39 resamples'],
			['cuped', 'CUPED, normal approximation'],
			['paired', 'Paired, Student t, 4 degrees of freedom']
		]);
		for (const method of results.methods) {
			const paired = method.id === 'paired';
			expect(method.sets.map((set) => set.effect)).toEqual(paired ? [0, 25] : [0, 5, 10]);
			for (const set of method.sets) {
				expect(set.of).toBe(method.id === 'bootstrap' ? 4 : 6);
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
	});

	it('is the same on every pass', () => {
		expect(calibrate(SMALL)).toEqual(results);
	});

	it('does not let the bootstrap change the other methods', () => {
		const fewer = calibrate({ ...SMALL, ab: { ...SMALL.ab, bootstrapExperiments: 2 } });
		for (const i of [0, 2, 3]) expect(fewer.methods[i]).toEqual(results.methods[i]);
		expect(fewer.methods[1].sets.map((set) => set.of)).toEqual([2, 2, 2]);
	});

	it('is integers and fixed strings only', () => {
		const text = JSON.stringify(results);
		expect(text).not.toContain('null');
		expect(text).not.toContain('NaN');
		expect(text).not.toContain('.');
	});
});

describe('the simulated data', () => {
	it('A/B: fixed arm sizes, covariate 0 to 200, noise 0 to 160, effect on treatment only', () => {
		const sets = simulateAb(SMALL.ab);
		expect(sets).toHaveLength(3);
		for (const [s, experiments] of sets.entries()) {
			expect(experiments).toHaveLength(6);
			for (const { control, treatment } of experiments) {
				for (const [arm, effect] of [
					[control, 0],
					[treatment, SMALL.ab.effects[s]]
				] as const) {
					expect(arm.y).toHaveLength(20);
					expect(arm.x).toHaveLength(20);
					for (const [i, x] of arm.x.entries()) {
						expect(Number.isInteger(x)).toBe(true);
						expect(x).toBeGreaterThanOrEqual(0);
						expect(x).toBeLessThanOrEqual(200);
						const noise = arm.y[i] - x - 60 - effect;
						expect(noise).toBeGreaterThanOrEqual(0);
						expect(noise).toBeLessThanOrEqual(160);
					}
				}
			}
		}
	});

	it('paired: 5 seeds per configuration, the two differing by the difference and noise', () => {
		const sets = simulatePaired(SMALL.paired);
		expect(sets).toHaveLength(2);
		for (const [s, comparisons] of sets.entries()) {
			expect(comparisons).toHaveLength(6);
			for (const { a, b } of comparisons) {
				expect(a).toHaveLength(5);
				expect(b).toHaveLength(5);
				for (const [i, value] of a.entries()) {
					const gap = b[i] - value - SMALL.paired.differences[s];
					expect(gap).toBeGreaterThanOrEqual(-80);
					expect(gap).toBeLessThanOrEqual(80);
				}
			}
		}
	});
});
