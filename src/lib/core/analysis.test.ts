import { describe, expect, it } from 'vitest';
import {
	BUNDLED_BOOTSTRAP_SEED,
	abMethods,
	analyseAb,
	analyseModelRun,
	verdictOf
} from './analysis.ts';
import { EXPERIMENTS, type AbExperiment, type ModelRunExperiment } from './generator.ts';
import { round2 } from './stats.ts';

const ab = (control: number[], treatment: number[]): AbExperiment => ({
	id: 'test',
	kind: 'ab',
	name: 'Test',
	control: { y: control, x: control.map(() => 0) },
	treatment: { y: treatment, x: treatment.map(() => 0) }
});
const runs = (a: number[], b: number[]): ModelRunExperiment => ({
	id: 'test',
	kind: 'model-run',
	name: 'Test',
	a,
	b
});
const repeat = (v: number[], times: number) => Array.from({ length: times }, () => v).flat();

const LOW = [10, 12, 14, 16, 18];
const MID = [13, 15, 17, 19, 21];
const HIGH = [20, 22, 24, 26, 28];
const WARNING =
	'Sample-ratio check failed: the split differs from the intended one, so do not trust this result';
const NOT_DEFINED = 'Not defined: too little data or no variation';
const AB_VERDICTS = [
	'Distinguishable from noise: treatment is higher',
	'Distinguishable from noise: treatment is lower',
	'Not distinguishable from noise',
	NOT_DEFINED
];
const MODEL_RUN_VERDICTS = [
	'Distinguishable from noise: B is higher',
	'Distinguishable from noise: B is lower',
	'Not distinguishable from noise',
	NOT_DEFINED
];

// The intervals used here are worked out by hand in stats.test.ts.
describe('analyseAb', () => {
	it('reads an interval that holds zero as not distinguishable', () => {
		const reading = analyseAb(ab(LOW, MID));
		expect(reading.control).toEqual({ n: 5, mean: 14 });
		expect(reading.treatment).toEqual({ n: 5, mean: 17 });
		expect(reading.diff).toEqual({ estimate: 3, lower: -0.92, upper: 6.92 });
		expect(reading.verdict).toBe('Not distinguishable from noise');
		expect(reading.naive).toBe('Naive reading: treatment mean is higher');
		expect(reading.warning).toBeNull();
	});

	it('reads an interval above zero as higher', () => {
		expect(analyseAb(ab(LOW, HIGH)).verdict).toBe('Distinguishable from noise: treatment is higher');
	});

	it('reads an interval below zero as lower', () => {
		const reading = analyseAb(ab(HIGH, LOW));
		expect(reading.diff).toEqual({ estimate: -10, lower: -13.92, upper: -6.08 });
		expect(reading.verdict).toBe('Distinguishable from noise: treatment is lower');
		expect(reading.naive).toBe('Naive reading: treatment mean is lower');
	});

	it('says not defined when nothing varies', () => {
		const reading = analyseAb(ab([5, 5, 5], [5, 5, 5]));
		expect(reading.verdict).toBe(NOT_DEFINED);
		expect(reading.naive).toBe('Naive reading: the means are equal');
	});

	// 100 and 200 units: chi-square 100 * 100 / 300 = 33.33, above 10.828.
	it('carries a warning when the split is off', () => {
		const e = ab(repeat(LOW, 20), repeat(HIGH, 40));
		const reading = analyseAb(e);
		expect(reading.srm.pass).toBe(false);
		expect(reading.srm.chi2).toBe(33.33);
		expect(reading.warning).toBe(WARNING);
		expect(verdictOf(e)).toEqual({ verdict: reading.verdict, warning: reading.warning });
	});
});

describe('analyseModelRun', () => {
	const a = [8100, 8120, 8140, 8160, 8180];
	const plus = (amount: number) => a.map((value) => value + amount);
	const by = (amounts: number[]) => a.map((value, i) => value + amounts[i]);
	const HIGHER = 'B is higher';
	const LOWER = 'B is lower';

	// A constant difference: the two separate intervals can be read, the paired one cannot.
	it('reads intervals that do not overlap', () => {
		const reading = analyseModelRun(runs(a, plus(100)));
		expect(reading.a).toEqual({ estimate: 8140, lower: 8100.74, upper: 8179.26 });
		expect(reading.b).toEqual({ estimate: 8240, lower: 8200.74, upper: 8279.26 });
		expect(reading.overlap).toBe('Intervals do not overlap: B is higher');
		expect(reading.diffs).toEqual([100, 100, 100, 100, 100]);
		expect(reading.paired).toEqual({ estimate: 100, lower: null, upper: null });
		expect(reading.verdict).toBe(NOT_DEFINED);
		expect(reading.singles).toEqual([HIGHER, HIGHER, HIGHER, HIGHER, HIGHER]);
		expect(reading.disagree).toBeNull();
		expect(analyseModelRun(runs(plus(100), a)).overlap).toBe(
			'Intervals do not overlap: B is lower'
		);
	});

	// 20 higher: 8160 minus 39.26 = 8120.74, below A's upper bound 8179.26.
	it('reads intervals that overlap', () => {
		expect(analyseModelRun(runs(a, plus(20))).overlap).toBe(
			'Intervals overlap: no difference can be claimed from them'
		);
	});

	// The differences 8093 8113 8133 8153 8173 vary and are far above zero, so the paired
	// reading is defined although the separate one is not.
	it('says not defined for the separate intervals when a configuration does not vary', () => {
		const e = runs([7, 7, 7, 7, 7], a);
		const reading = analyseModelRun(e);
		expect(reading.overlap).toBe(NOT_DEFINED);
		expect(reading.verdict).toBe('Distinguishable from noise: B is higher');
		expect(verdictOf(e)).toEqual({ verdict: reading.verdict, warning: null });
	});

	// The paired intervals below are worked out by hand in stats.test.ts.
	it('pairs the seeds: every seed higher', () => {
		const e = runs(a, by([10, 20, 30, 40, 50]));
		const reading = analyseModelRun(e);
		expect(reading.diffs).toEqual([10, 20, 30, 40, 50]);
		expect(reading.paired).toEqual({ estimate: 30, lower: 10.37, upper: 49.63 });
		expect(reading.verdict).toBe('Distinguishable from noise: B is higher');
		expect(reading.singles).toEqual([HIGHER, HIGHER, HIGHER, HIGHER, HIGHER]);
		expect(reading.disagree).toBe(0);
		expect(verdictOf(e)).toEqual({ verdict: reading.verdict, warning: null });
	});

	// The verdict claims no difference; only the seed with difference 0 says the same.
	it('pairs the seeds: mixed directions, 4 of 5 disagree', () => {
		const reading = analyseModelRun(runs(a, by([-10, 5, 0, 10, 20])));
		expect(reading.diffs).toEqual([-10, 5, 0, 10, 20]);
		expect(reading.paired).toEqual({ estimate: 5, lower: -8.88, upper: 18.88 });
		expect(reading.verdict).toBe('Not distinguishable from noise');
		expect(reading.singles).toEqual([LOWER, HIGHER, 'No difference', HIGHER, HIGHER]);
		expect(reading.disagree).toBe(4);
	});

	it('pairs the seeds: one seed against the rest', () => {
		const reading = analyseModelRun(runs(a, by([30, 40, -5, 35, 50])));
		expect(reading.diffs).toEqual([30, 40, -5, 35, 50]);
		expect(reading.paired).toEqual({ estimate: 30, lower: 4.03, upper: 55.97 });
		expect(reading.verdict).toBe('Distinguishable from noise: B is higher');
		expect(reading.disagree).toBe(1);
	});

	it('pairs the seeds: every seed lower', () => {
		const reading = analyseModelRun(runs(a, by([-10, -20, -30, -40, -50])));
		expect(reading.diffs).toEqual([-10, -20, -30, -40, -50]);
		expect(reading.paired).toEqual({ estimate: -30, lower: -49.63, upper: -10.37 });
		expect(reading.verdict).toBe('Distinguishable from noise: B is lower');
		expect(reading.singles).toEqual([LOWER, LOWER, LOWER, LOWER, LOWER]);
		expect(reading.disagree).toBe(0);
	});
});

describe('abMethods', () => {
	// The CUPED case worked out by hand in stats.test.ts; the observed difference is 9 - 5 = 4.
	it('gives the CUPED result and a bootstrap around the observed difference', () => {
		const methods = abMethods({
			id: 'ab-01',
			kind: 'ab',
			name: 'Test',
			control: { x: [1, 2, 3], y: [2, 7, 6] },
			treatment: { x: [2, 3, 4], y: [6, 11, 10] }
		});
		expect(methods.cuped).toEqual({ estimate: 2, lower: -0.77, upper: 4.77, theta: 2 });
		expect(methods.bootstrap.estimate).toBe(4);
	});

	it('is the same on every pass for a bundled experiment', () => {
		expect(BUNDLED_BOOTSTRAP_SEED).toBe(20261300);
		const first = EXPERIMENTS[0];
		if (first.kind !== 'ab') throw new Error('the first experiment is an A/B test');
		const methods = abMethods(first);
		expect(abMethods(first)).toEqual(methods);
		expect(methods.bootstrap.estimate).toBe(analyseAb(first).diff.estimate);
		// Recorded once from the first run, so a change to the stream or the method is noticed.
		expect([methods.bootstrap.lower, methods.bootstrap.upper]).toEqual([-9.87, 2.27]);
	});
});

describe('the bundled experiments', () => {
	const read = () =>
		EXPERIMENTS.map((e) =>
			e.kind === 'ab' ? { ...analyseAb(e), ...abMethods(e) } : analyseModelRun(e)
		);

	function numbers(value: unknown): number[] {
		if (typeof value === 'number') return [value];
		if (value !== null && typeof value === 'object') return Object.values(value).flatMap(numbers);
		return [];
	}

	it('give 36 readings, the same on every pass, rounded to 2 decimals', () => {
		const readings = read();
		expect(readings).toHaveLength(36);
		expect(read()).toEqual(readings);
		for (const value of numbers(readings)) expect(value).toBe(round2(value));
	});

	it('give a defined interval and a known verdict for each kind', () => {
		for (const e of EXPERIMENTS) {
			if (e.kind === 'ab') {
				const reading = analyseAb(e);
				expect(reading.diff.lower, e.id).not.toBeNull();
				expect(reading.diff.upper, e.id).not.toBeNull();
				expect(AB_VERDICTS, e.id).toContain(reading.verdict);
				const { bootstrap, cuped } = abMethods(e);
				for (const { estimate, lower, upper } of [bootstrap, cuped]) {
					if (estimate === null || lower === null || upper === null) {
						throw new Error(`${e.id}: an interval is not defined`);
					}
					expect(lower, e.id).toBeLessThanOrEqual(estimate);
					expect(estimate, e.id).toBeLessThanOrEqual(upper);
				}
			} else {
				const reading = analyseModelRun(e);
				expect(MODEL_RUN_VERDICTS, e.id).toContain(reading.verdict);
				expect(reading.paired.lower, e.id).not.toBeNull();
				expect(reading.paired.upper, e.id).not.toBeNull();
				expect(reading.singles, e.id).toHaveLength(5);
				expect([0, 1, 2, 3, 4, 5], e.id).toContain(reading.disagree);
			}
		}
	});

	it('include at least one failed sample-ratio check', () => {
		const failed = EXPERIMENTS.filter((e) => e.kind === 'ab' && analyseAb(e).srm.pass === false);
		expect(failed.length).toBeGreaterThan(0);
	});
});
