import { describe, expect, it } from 'vitest';
import { stream } from './random.ts';
import {
	BOOTSTRAP_RESAMPLES,
	CHI2_1DF_001,
	T_975,
	Z_95,
	bootstrapInterval,
	cupedInterval,
	diffInterval,
	fmt,
	mean,
	meanInterval,
	pairedInterval,
	round2,
	srm,
	variance,
	width
} from './stats.ts';

// Every expected number in this file was worked out by hand; the working is beside each case.

describe('the critical values', () => {
	it('are the table constants', () => {
		expect(Z_95).toBe(1.96);
		expect(CHI2_1DF_001).toBe(10.828);
		expect(T_975[4]).toBe(2.776);
		expect(T_975[10]).toBe(2.228);
		expect(T_975[11]).toBeUndefined();
	});
});

describe('mean and variance', () => {
	const values = [2, 4, 4, 4, 5, 5, 7, 9];

	it('mean: 40 / 8 = 5', () => {
		expect(mean(values)).toBe(5);
		expect(mean([])).toBeNull();
	});

	it('variance: squared distances from 5 are 9 1 1 1 0 0 4 16 = 32, over 7', () => {
		expect(variance(values)).toBeCloseTo(32 / 7, 10);
		expect(variance([3])).toBeNull();
	});
});

describe('round2 and fmt', () => {
	it('round to 2 decimals and never give negative zero', () => {
		expect(round2(2.345678)).toBe(2.35);
		expect(round2(-0.004)).toBe(0);
		expect(Object.is(round2(-0.004), 0)).toBe(true);
	});

	it('print 2 decimals, or say not defined', () => {
		expect(fmt(null)).toBe('not defined');
		expect(fmt(3)).toBe('3.00');
		expect(fmt(-0.92)).toBe('-0.92');
	});
});

describe('diffInterval', () => {
	// Each list is its mean with -4 -2 0 2 4 added: squared distances 16 4 0 4 16 = 40, over 4 = 10.
	const control = [10, 12, 14, 16, 18];

	it('means 14 and 17, standard error sqrt(10 / 5 + 10 / 5) = 2, half-width 1.96 * 2 = 3.92', () => {
		expect(diffInterval(control, [13, 15, 17, 19, 21])).toEqual({
			estimate: 3,
			lower: -0.92,
			upper: 6.92
		});
	});

	it('means 14 and 24, same half-width 3.92', () => {
		expect(diffInterval(control, [20, 22, 24, 26, 28])).toEqual({
			estimate: 10,
			lower: 6.08,
			upper: 13.92
		});
	});

	it('gives no bounds without variation: 7 - 5 = 2, standard error 0', () => {
		expect(diffInterval([5, 5, 5], [7, 7, 7])).toEqual({ estimate: 2, lower: null, upper: null });
	});

	it('gives no bounds for an arm of one value: 2 - 5 = -3', () => {
		expect(diffInterval([5], [1, 2, 3])).toEqual({ estimate: -3, lower: null, upper: null });
	});

	it('gives nothing for an empty arm', () => {
		expect(diffInterval([], [1, 2, 3])).toEqual({ estimate: null, lower: null, upper: null });
	});
});

describe('meanInterval', () => {
	// Mean 8140; squared distances 1600 400 0 400 1600 = 4000, over 4 = 1000.
	// sqrt(1000 / 5) = 14.1421..., times 2.776 (4 degrees of freedom) = 39.2586...
	it('8140 plus and minus 39.26', () => {
		expect(meanInterval([8100, 8120, 8140, 8160, 8180])).toEqual({
			estimate: 8140,
			lower: 8100.74,
			upper: 8179.26
		});
	});

	it('gives no bounds for one value, for no variation, or beyond the table', () => {
		expect(meanInterval([7])).toEqual({ estimate: 7, lower: null, upper: null });
		expect(meanInterval([4, 4, 4])).toEqual({ estimate: 4, lower: null, upper: null });
		// 12 values is 11 degrees of freedom; the table stops at 10. Mean 78 / 12 = 6.5.
		expect(meanInterval([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])).toEqual({
			estimate: 6.5,
			lower: null,
			upper: null
		});
	});

	it('gives nothing for no values', () => {
		expect(meanInterval([])).toEqual({ estimate: null, lower: null, upper: null });
	});
});

describe('srm', () => {
	it('an even split: chi-square 0', () => {
		expect(srm(1000, 1000)).toEqual({ controlPct: 50, treatmentPct: 50, chi2: 0, pass: true });
	});

	it('900 and 1100: 200 * 200 / 2000 = 20, above 10.828', () => {
		expect(srm(900, 1100)).toEqual({ controlPct: 45, treatmentPct: 55, chi2: 20, pass: false });
	});

	it('1920 and 2080: 160 * 160 / 4000 = 6.4, below 10.828', () => {
		expect(srm(1920, 2080)).toEqual({ controlPct: 48, treatmentPct: 52, chi2: 6.4, pass: true });
	});

	it('100 and 200: 100 * 100 / 300 = 33.33', () => {
		expect(srm(100, 200)).toEqual({
			controlPct: 33.33,
			treatmentPct: 66.67,
			chi2: 33.33,
			pass: false
		});
	});

	it('nothing for no units', () => {
		expect(srm(0, 0)).toEqual({ controlPct: null, treatmentPct: null, chi2: null, pass: null });
	});
});

// A field is a number or null, never NaN (which JSON would hide as null).
function defined<T extends Record<string, number | null>>(result: T): T {
	for (const value of Object.values(result)) {
		expect(value === null || !Number.isNaN(value)).toBe(true);
	}
	return result;
}

describe('diffInterval with a critical value', () => {
	const control = [10, 12, 14, 16, 18];
	const treatment = [13, 15, 17, 19, 21];

	// Standard error 2 as above; half-width 2.576 * 2 = 5.152; 3 - 5.152 = -2.152, 3 + 5.152 = 8.152.
	it('uses the value it is given: 3 plus and minus 5.152', () => {
		expect(defined(diffInterval(control, treatment, 2.576))).toEqual({
			estimate: 3,
			lower: -2.15,
			upper: 8.15
		});
	});

	it('keeps 1.96 when none is given', () => {
		expect(defined(diffInterval(control, treatment))).toEqual({
			estimate: 3,
			lower: -0.92,
			upper: 6.92
		});
	});
});

describe('width', () => {
	// 6.92 - (-0.92) = 7.84.
	it('is upper minus lower', () => {
		expect(width(diffInterval([10, 12, 14, 16, 18], [13, 15, 17, 19, 21]))).toBe(7.84);
	});

	it('is not defined without bounds', () => {
		expect(width({ estimate: 2, lower: null, upper: null })).toBeNull();
		expect(width({ estimate: 2, lower: 1, upper: null })).toBeNull();
	});
});

// Replays a list of indices in order, as the picks of one bootstrap.
function scripted(indices: number[]): (n: number) => number {
	let next = 0;
	return (n) => {
		const index = indices[next];
		next += 1;
		if (index === undefined || index >= n) throw new Error(`bad scripted pick ${next}`);
		return index;
	};
}
const times = (v: number[], count: number) => Array.from({ length: count }, () => v).flat();

describe('bootstrapInterval', () => {
	// Control [1, 1] always resamples to mean 1. Treatment [0, 10]: indices (0, 0) give mean 0,
	// so 0 - 1 = -1; (0, 1) give mean 5, so 4; (1, 1) give mean 10, so 9. Each 13 times = 39.
	// k = (39 + 1) / 40 = 1: the smallest (-1) and the largest (9). Observed: 5 - 1 = 4.
	it('39 resamples: the smallest and the largest', () => {
		const picks = times([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 1], 13);
		expect(defined(bootstrapInterval([1, 1], [0, 10], scripted(picks), 39))).toEqual({
			estimate: 4,
			lower: -1,
			upper: 9
		});
	});

	// Control [0, 2], treatment [0, 10]; each resample is (control, control, treatment, treatment).
	// (1, 1, 0, 0): 0 - 2 = -2.   (0, 1, 0, 0): 0 - 1 = -1.   (0, 1, 0, 1): 5 - 1 = 4 (75 times).
	// (0, 1, 1, 1): 10 - 1 = 9.   (0, 0, 1, 1): 10 - 0 = 10.
	// Sorted: -2, -1, 4 (75 times), 9, 10. k = 80 / 40 = 2: the second smallest (-1) and the
	// second largest (9). Observed: 5 - 1 = 4.
	it('79 resamples: the second smallest and the second largest, whatever the order drawn', () => {
		const picks = [
			...times([0, 1, 0, 1], 40),
			...[0, 0, 1, 1],
			...[0, 1, 0, 0],
			...[0, 1, 1, 1],
			...[1, 1, 0, 0],
			...times([0, 1, 0, 1], 35)
		];
		expect(picks).toHaveLength(79 * 4);
		expect(defined(bootstrapInterval([0, 2], [0, 10], scripted(picks), 79))).toEqual({
			estimate: 4,
			lower: -1,
			upper: 9
		});
	});

	it('gives the same interval from the same seed, with 999 resamples by default', () => {
		expect(BOOTSTRAP_RESAMPLES).toBe(999);
		const control = [10, 12, 14, 16, 18];
		const treatment = [13, 15, 17, 19, 21];
		const first = defined(bootstrapInterval(control, treatment, stream(5)));
		expect(bootstrapInterval(control, treatment, stream(5))).toEqual(first);
		expect(first.estimate).toBe(3);
		expect(first.lower).not.toBeNull();
		// The default draws 999 resamples of 5 + 5 values.
		let draws = 0;
		const counting = (n: number) => {
			draws += 1;
			return draws % n;
		};
		bootstrapInterval(control, treatment, counting);
		expect(draws).toBe(999 * 10);
	});

	// Every resample is 7 - 5 = 2, so both bounds round to 2.
	it('gives no bounds without variation', () => {
		expect(defined(bootstrapInterval([5, 5, 5], [7, 7, 7], stream(1)))).toEqual({
			estimate: 2,
			lower: null,
			upper: null
		});
	});

	// 2 - 5 = -3.
	it('gives no bounds for an arm of one value', () => {
		expect(defined(bootstrapInterval([5], [1, 2, 3], stream(1)))).toEqual({
			estimate: -3,
			lower: null,
			upper: null
		});
	});

	it('gives nothing for an empty arm', () => {
		expect(defined(bootstrapInterval([], [1, 2, 3], stream(1)))).toEqual({
			estimate: null,
			lower: null,
			upper: null
		});
	});

	// 101 is not a multiple of 40, so the 2.5% point is not a whole position.
	it('gives no bounds for 100 resamples', () => {
		expect(
			defined(bootstrapInterval([10, 12, 14, 16, 18], [13, 15, 17, 19, 21], stream(1), 100))
		).toEqual({ estimate: 3, lower: null, upper: null });
	});
});

describe('cupedInterval', () => {
	// Control: x mean 2, y mean 5; products (-1)(-3) + (0)(2) + (1)(1) = 4; squares 1 + 0 + 1 = 2.
	// Treatment: x mean 3, y mean 9; products (-1)(-3) + (0)(2) + (1)(1) = 4; squares 2.
	// theta = (4 + 4) / (2 + 2) = 2.
	// Adjusted control y - 2x: 0 3 0, mean 1, variance (1 + 4 + 1) / 2 = 3.
	// Adjusted treatment: 2 5 2, mean 3, variance 3.
	// Standard error sqrt(3 / 3 + 3 / 3) = 1.41421..., times 1.96 = 2.77186...
	const control = { x: [1, 2, 3], y: [2, 7, 6] };
	const treatment = { x: [2, 3, 4], y: [6, 11, 10] };

	it('2 plus and minus 2.77, with coefficient 2', () => {
		expect(defined(cupedInterval(control, treatment))).toEqual({
			estimate: 2,
			lower: -0.77,
			upper: 4.77,
			theta: 2
		});
	});

	// Unadjusted: means 5 and 9, both variances (9 + 4 + 1) / 2 = 7.
	// sqrt(7 / 3 + 7 / 3) = 2.16025..., times 1.96 = 4.23409...
	it('is narrower than the unadjusted interval on the same data: 5.54 against 8.46', () => {
		const plain = diffInterval(control.y, treatment.y);
		expect(plain).toEqual({ estimate: 4, lower: -0.23, upper: 8.23 });
		expect(width(plain)).toBe(8.46);
		expect(width(cupedInterval(control, treatment))).toBe(5.54);
	});

	// Both arms: products 1 + 0 + 1 = 2, squares 2, so theta = 4 / 4 = 1.
	// Adjusted control 10 10 10, adjusted treatment 13 13 13: 3, with nothing left to vary.
	it('gives no bounds when the covariate explains everything', () => {
		expect(
			defined(cupedInterval({ x: [1, 2, 3], y: [11, 12, 13] }, { x: [2, 3, 4], y: [15, 16, 17] }))
		).toEqual({ estimate: 3, lower: null, upper: null, theta: 1 });
	});

	it('gives nothing when it cannot be computed', () => {
		const nothing = { estimate: null, lower: null, upper: null, theta: null };
		// The covariate does not vary.
		expect(
			defined(cupedInterval({ x: [0, 0, 0], y: [2, 7, 6] }, { x: [0, 0, 0], y: [6, 11, 10] }))
		).toEqual(nothing);
		// An arm of one unit.
		expect(defined(cupedInterval({ x: [1], y: [2] }, treatment))).toEqual(nothing);
		// x shorter than y.
		expect(defined(cupedInterval({ x: [1, 2], y: [2, 7, 6] }, treatment))).toEqual(nothing);
	});
});

describe('pairedInterval', () => {
	const a = [8100, 8120, 8140, 8160, 8180];
	const plus = (amounts: number[]) => a.map((value, i) => value + amounts[i]);

	// Mean 30; squared distances 400 100 0 100 400 = 1000, over 4 = 250.
	// sqrt(250 / 5) = 7.0711..., times 2.776 = 19.6293...
	it('differences 10 20 30 40 50: 30 plus and minus 19.63', () => {
		expect(defined(pairedInterval(a, plus([10, 20, 30, 40, 50])))).toEqual({
			estimate: 30,
			lower: 10.37,
			upper: 49.63
		});
	});

	// Mean 5; squared distances 225 0 25 25 225 = 500, over 4 = 125.
	// sqrt(125 / 5) = 5, times 2.776 = 13.88.
	it('differences -10 5 0 10 20: 5 plus and minus 13.88', () => {
		expect(defined(pairedInterval(a, plus([-10, 5, 0, 10, 20])))).toEqual({
			estimate: 5,
			lower: -8.88,
			upper: 18.88
		});
	});

	// Mean 150 / 5 = 30; squared distances 0 100 1225 25 400 = 1750, over 4 = 437.5.
	// sqrt(437.5 / 5) = 9.3541..., times 2.776 = 25.9671...
	it('differences 30 40 -5 35 50: 30 plus and minus 25.97', () => {
		expect(defined(pairedInterval(a, plus([30, 40, -5, 35, 50])))).toEqual({
			estimate: 30,
			lower: 4.03,
			upper: 55.97
		});
	});

	it('gives no bounds for a constant difference', () => {
		expect(defined(pairedInterval(a, plus([20, 20, 20, 20, 20])))).toEqual({
			estimate: 20,
			lower: null,
			upper: null
		});
	});

	it('gives nothing for unequal lengths or no values', () => {
		const nothing = { estimate: null, lower: null, upper: null };
		expect(defined(pairedInterval([1, 2, 3], [1, 2]))).toEqual(nothing);
		expect(defined(pairedInterval([], []))).toEqual(nothing);
	});
});
