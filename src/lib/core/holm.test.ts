import { describe, expect, it } from 'vitest';
import { analyseAb } from './analysis.ts';
import { EXTRA } from './extra.ts';
import { AB_METRIC, EXPERIMENTS } from './generator.ts';
import { Z_HOLM, holm } from './holm.ts';
import { Z_95 } from './stats.ts';

// Every expected number in this file was worked out by hand; the working is beside each case.

const HIGHER = 'Distinguishable from noise: treatment is higher';
const LOWER = 'Distinguishable from noise: treatment is lower';
const NONE = 'Not distinguishable from noise';
const NOT_DEFINED = 'Not defined: too little data or no variation';

// Mean 140; squared distances 1600 400 0 400 1600 = 4000, over 4: variance 1000.
const CONTROL = [100, 120, 140, 160, 180];
// The control plus d has the same variance, so the standard error of the difference is
// sqrt(1000 / 5 + 1000 / 5) = sqrt(400) = 20 and the strength is d / 20.
const metric = (d: number) => ({
	name: `d ${d}`,
	control: CONTROL,
	treatment: CONTROL.map((value) => value + d)
});

describe('the critical values', () => {
	it('are the table constants', () => {
		expect(Z_HOLM).toEqual({ 1: 1.96, 2: 2.241, 3: 2.394, 4: 2.498, 5: 2.576 });
		expect(Z_HOLM[1]).toBe(Z_95);
	});
});

describe('holm', () => {
	it('asks less of each weaker metric, unlike dividing 0.05 by 3 for all', () => {
		// Strengths 2.1, 2.3, 2.7. Strongest first:
		// 54 at 2.394: half 47.88, bounds 6.12 and 101.88, passes.
		// 46 at 2.241: half 44.82, bounds 1.18 and 90.82, passes.
		// 42 at 1.96: half 39.2, bounds 2.8 and 81.2, passes.
		// At 2.394 for all three, 46 (-1.88) and 42 (-5.88) would have failed.
		const result = holm([metric(42), metric(46), metric(54)]);
		expect(result.map((row) => row.name)).toEqual(['d 42', 'd 46', 'd 54']);
		expect(result.map((row) => row.unadjusted)).toEqual([HIGHER, HIGHER, HIGHER]);
		expect(result.map((row) => row.adjusted)).toEqual([HIGHER, HIGHER, HIGHER]);
		expect(result.map((row) => row.differs)).toEqual([false, false, false]);
		// The shown interval is the unadjusted one: 42 - 39.2 and 42 + 39.2.
		expect(result[0].diff).toEqual({ estimate: 42, lower: 2.8, upper: 81.2 });
	});

	it('stops at the first metric that fails, and every weaker one fails with it', () => {
		// 54 at 2.394 passes (6.12 and 101.88). 44 at 2.241: half 44.82, bounds -0.82 and 88.82,
		// fails. The procedure stops, so 42 is not read at 1.96, where it would pass (2.8 and 81.2).
		// Unadjusted: 44 gives 4.8 and 83.2, 42 gives 2.8 and 81.2, both higher.
		const result = holm([metric(42), metric(44), metric(54)]);
		expect(result.map((row) => row.name)).toEqual(['d 42', 'd 44', 'd 54']);
		expect(result.map((row) => row.unadjusted)).toEqual([HIGHER, HIGHER, HIGHER]);
		expect(result.map((row) => row.adjusted)).toEqual([NONE, NONE, HIGHER]);
		expect(result.map((row) => row.differs)).toEqual([true, true, false]);
		expect(result[1].diff).toEqual({ estimate: 44, lower: 4.8, upper: 83.2 });
	});

	it('reads a family of one at 1.96, with its direction', () => {
		// -54 at 1.96: bounds -93.2 and -14.8.
		const [only] = holm([metric(-54)]);
		expect(only.diff).toEqual({ estimate: -54, lower: -93.2, upper: -14.8 });
		expect(only.unadjusted).toBe(LOWER);
		expect(only.adjusted).toBe(LOWER);
		expect(only.differs).toBe(false);
	});

	it('leaves a metric with no variation out of the family', () => {
		// The flat metric has a standard error of 0. The other two are a family of two:
		// 46 at 2.241 passes (1.18 and 90.82), then 42 at 1.96 passes (2.8 and 81.2).
		// In a family of three, 46 would have been read at 2.394 and failed (-1.88).
		const flat = { name: 'flat', control: [5, 5, 5], treatment: [7, 7, 7] };
		const result = holm([metric(42), flat, metric(46)]);
		expect(result.map((row) => row.unadjusted)).toEqual([HIGHER, NOT_DEFINED, HIGHER]);
		expect(result.map((row) => row.adjusted)).toEqual([HIGHER, NOT_DEFINED, HIGHER]);
		expect(result.map((row) => row.differs)).toEqual([false, false, false]);
	});

	it('a family of two fails its stronger metric at 2.241 and stops', () => {
		// 44 at 2.241 fails (-0.82), so 42 fails too although both pass at 1.96.
		const result = holm([metric(42), metric(44)]);
		expect(result.map((row) => row.adjusted)).toEqual([NONE, NONE]);
		expect(result.map((row) => row.differs)).toEqual([true, true]);
	});

	it('takes ties in the order given', () => {
		// Both have strength 2.2. The first is read at 2.241: 44 - 44.82 fails, so both fail.
		const result = holm([metric(44), metric(-44)]);
		expect(result.map((row) => row.unadjusted)).toEqual([HIGHER, LOWER]);
		expect(result.map((row) => row.adjusted)).toEqual([NONE, NONE]);
	});

	it('has no table row for more than five metrics', () => {
		const result = holm([54, 60, 66, 72, 78, 84].map(metric));
		expect(result.map((row) => row.unadjusted)).toEqual(Array(6).fill(HIGHER));
		expect(result.map((row) => row.adjusted)).toEqual(Array(6).fill(NOT_DEFINED));
	});

	it('gives nothing for no metrics, and not defined for an empty arm', () => {
		expect(holm([])).toEqual([]);
		const [empty] = holm([{ name: 'empty', control: [], treatment: [1, 2] }]);
		expect(empty.unadjusted).toBe(NOT_DEFINED);
		expect(empty.adjusted).toBe(NOT_DEFINED);
	});
});

describe('the six multi-metric experiments', () => {
	for (const id of Object.keys(EXTRA)) {
		it(`${id}: the first of its four rows is the page's own reading`, () => {
			const e = EXPERIMENTS.find((experiment) => experiment.id === id);
			if (e?.kind !== 'ab') throw new Error(`${id} is not an A/B experiment`);
			const result = holm([
				{ name: AB_METRIC, control: e.control.y, treatment: e.treatment.y },
				...EXTRA[id]
			]);
			expect(result).toHaveLength(4);
			expect(result[0].diff).toEqual(analyseAb(e).diff);
			expect(result[0].unadjusted).toBe(analyseAb(e).verdict);
		});
	}
});
