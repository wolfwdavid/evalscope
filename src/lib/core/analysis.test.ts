import { describe, expect, it } from 'vitest';
import { analyseAb, analyseModelRun, verdictOf } from './analysis.ts';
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
	'Intervals do not overlap: B is higher',
	'Intervals do not overlap: B is lower',
	'Intervals overlap: no difference can be claimed from them',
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

	it('reads intervals that do not overlap', () => {
		const reading = analyseModelRun(runs(a, plus(100)));
		expect(reading.a).toEqual({ estimate: 8140, lower: 8100.74, upper: 8179.26 });
		expect(reading.b).toEqual({ estimate: 8240, lower: 8200.74, upper: 8279.26 });
		expect(reading.verdict).toBe('Intervals do not overlap: B is higher');
		expect(analyseModelRun(runs(plus(100), a)).verdict).toBe(
			'Intervals do not overlap: B is lower'
		);
	});

	// 20 higher: 8160 minus 39.26 = 8120.74, below A's upper bound 8179.26.
	it('reads intervals that overlap', () => {
		expect(analyseModelRun(runs(a, plus(20))).verdict).toBe(
			'Intervals overlap: no difference can be claimed from them'
		);
	});

	it('says not defined when a configuration does not vary', () => {
		const e = runs([7, 7, 7, 7, 7], a);
		expect(analyseModelRun(e).verdict).toBe(NOT_DEFINED);
		expect(verdictOf(e)).toEqual({ verdict: NOT_DEFINED, warning: null });
	});
});

describe('the bundled experiments', () => {
	const read = () =>
		EXPERIMENTS.map((e) => (e.kind === 'ab' ? analyseAb(e) : analyseModelRun(e)));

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
			} else {
				expect(MODEL_RUN_VERDICTS, e.id).toContain(analyseModelRun(e).verdict);
			}
		}
	});

	it('include at least one failed sample-ratio check', () => {
		const failed = EXPERIMENTS.filter((e) => e.kind === 'ab' && analyseAb(e).srm.pass === false);
		expect(failed.length).toBeGreaterThan(0);
	});
});
