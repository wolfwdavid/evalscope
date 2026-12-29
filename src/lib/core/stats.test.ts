import { describe, expect, it } from 'vitest';
import {
	CHI2_1DF_001,
	T_975,
	Z_95,
	diffInterval,
	fmt,
	mean,
	meanInterval,
	round2,
	srm,
	variance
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
