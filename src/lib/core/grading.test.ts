import { describe, expect, it } from 'vitest';
import {
	commas,
	countText,
	coverageCell,
	coverageNote,
	expectedRange,
	falsePositiveCell,
	falsePositiveNote,
	pooled,
	powerCell,
	rangeText,
	type MethodResult
} from './grading.ts';

// Every expected text and number here was worked out by hand. The counts are made up to
// exercise the wording rules; none of them is a measured number.

describe('commas', () => {
	it('puts a comma before the last three digits from 1000 up', () => {
		expect(commas(0)).toBe('0');
		expect(commas(999)).toBe('999');
		expect(commas(1000)).toBe('1,000');
		expect(commas(2850)).toBe('2,850');
		expect(commas(12345)).toBe('12,345');
	});
});

describe('countText', () => {
	// Tenths of a percent are floor((2000 * count + of) / (2 * of)).
	it('gives the count, the denominator and the percentage to one decimal', () => {
		// (1896000 + 1000) / 2000 = 948.5, floor 948.
		expect(countText(948, 1000)).toBe('948 of 1,000 (94.8%)');
		// (5700000 + 3000) / 6000 = 950.5, floor 950.
		expect(countText(2850, 3000)).toBe('2,850 of 3,000 (95.0%)');
		// 2003 / 6 = 333.8, floor 333.
		expect(countText(1, 3)).toBe('1 of 3 (33.3%)');
		// 4003 / 6 = 667.2, floor 667: 66.67 rounds up.
		expect(countText(2, 3)).toBe('2 of 3 (66.7%)');
		// 2001000 / 2000 = 1000.5, floor 1000.
		expect(countText(1000, 1000)).toBe('1,000 of 1,000 (100.0%)');
	});

	it('says not defined for no intervals', () => {
		expect(countText(0, 0)).toBe('not defined (0 of 0)');
	});
});

describe('expectedRange', () => {
	// sqrt(1000 * 95 * 5) / 100 = sqrt(475000) / 100 = 6.892; twice is 13.784.
	// 950 - 13.784 + 0.5 = 936.716; 950 + 13.784 + 0.5 = 964.284.
	it('1000 at 95%: 950, from 936 to 964', () => {
		expect(expectedRange(1000, 95)).toEqual({ expected: 950, lo: 936, hi: 964 });
	});

	// Same standard error: 50 - 13.784 + 0.5 = 36.716; 50 + 13.784 + 0.5 = 64.284.
	it('1000 at 5%: 50, from 36 to 64', () => {
		expect(expectedRange(1000, 5)).toEqual({ expected: 50, lo: 36, hi: 64 });
	});

	// sqrt(3000 * 475) / 100 = sqrt(1425000) / 100 = 11.937; twice is 23.875.
	// 2850 - 23.875 + 0.5 = 2826.625; 2850 + 23.875 + 0.5 = 2874.375.
	it('3000 at 95%: 2850, from 2826 to 2874', () => {
		expect(expectedRange(3000, 95)).toEqual({ expected: 2850, lo: 2826, hi: 2874 });
	});

	// sqrt(2000 * 475) / 100 = sqrt(950000) / 100 = 9.747; twice is 19.494.
	// 1900 - 19.494 + 0.5 = 1881.006; 1900 + 19.494 + 0.5 = 1919.994.
	it('2000 at 95%: 1900, from 1881 to 1919', () => {
		expect(expectedRange(2000, 95)).toEqual({ expected: 1900, lo: 1881, hi: 1919 });
	});

	// 100 - 19.494 + 0.5 = 81.006; 100 + 19.494 + 0.5 = 119.994.
	it('2000 at 5%: 100, from 81 to 119', () => {
		expect(expectedRange(2000, 5)).toEqual({ expected: 100, lo: 81, hi: 119 });
	});

	it('reads as a sentence', () => {
		expect(rangeText(1000, 95)).toBe(
			'950 of 1,000 expected; 936 to 964 is within two standard errors'
		);
	});
});

describe('the notes', () => {
	const SHORT = 'Falls short of 95%: below the range a correct method would give';
	const BELOW = 'Below 95%, within the range a correct method would give';
	const AT = 'At or above 95%, within the range a correct method would give';
	const WIDE = 'Above the range a correct method would give: the intervals are wider than needed';

	// Out of 1000 the range is 936 to 964 and the 95% line is 950.
	it('coverage: four wordings by where the count falls', () => {
		expect(coverageNote(935, 1000)).toBe(SHORT);
		expect(coverageNote(936, 1000)).toBe(BELOW);
		expect(coverageNote(949, 1000)).toBe(BELOW);
		expect(coverageNote(950, 1000)).toBe(AT);
		expect(coverageNote(964, 1000)).toBe(AT);
		expect(coverageNote(965, 1000)).toBe(WIDE);
	});

	// Out of 1000 the range is 36 to 64.
	it('false positives: three wordings by where the count falls', () => {
		const within = 'Within the range a correct method would give';
		expect(falsePositiveNote(35, 1000)).toBe('Fewer false positives than a correct method would give');
		expect(falsePositiveNote(36, 1000)).toBe(within);
		expect(falsePositiveNote(64, 1000)).toBe(within);
		expect(falsePositiveNote(65, 1000)).toBe('More false positives than a correct method would give');
	});
});

describe('the cells', () => {
	const method: MethodResult = {
		id: 'made-up',
		name: 'Made up',
		sets: [
			{ effect: 0, of: 1000, covered: 950, excludesZero: 50, notDefined: 0 },
			{ effect: 5, of: 1000, covered: 940, excludesZero: 300, notDefined: 2 },
			{ effect: 10, of: 1000, covered: 955, excludesZero: 800, notDefined: 0 }
		]
	};

	// 950 + 940 + 955 = 2845; 0 + 2 + 0 = 2.
	it('pooled sums the sets', () => {
		expect(pooled(method.sets)).toEqual({ covered: 2845, of: 3000, notDefined: 2 });
	});

	// 2845 of 3000: (5690000 + 3000) / 6000 = 948.8, floor 948, so 94.8%. The range out of
	// 3000 is 2826 to 2874 and the 95% line is 2850: below it, inside the range.
	it('coverage: count, range, note and the intervals that were not defined', () => {
		expect(coverageCell(method)).toBe(
			'2,845 of 3,000 (94.8%). 2,850 of 3,000 expected; 2,826 to 2,874 is within two standard errors. Below 95%, within the range a correct method would give. 2 not defined, counted as not containing it.'
		);
		// One set alone: 950 of 1000 sits on the 95% line, and nothing was not defined.
		expect(coverageCell({ ...method, sets: [method.sets[0]] })).toBe(
			'950 of 1,000 (95.0%). 950 of 1,000 expected; 936 to 964 is within two standard errors. At or above 95%, within the range a correct method would give.'
		);
	});

	// 50 of 1000: (100000 + 1000) / 2000 = 50.5, floor 50, so 5.0%.
	it('false positives: count, range and note', () => {
		expect(falsePositiveCell(method.sets[0])).toBe(
			'50 of 1,000 (5.0%). 50 of 1,000 expected; 36 to 64 is within two standard errors. Within the range a correct method would give.'
		);
	});

	it('power: the count alone', () => {
		expect(powerCell(method.sets[1])).toBe('300 of 1,000 (30.0%)');
		expect(powerCell(method.sets[2])).toBe('800 of 1,000 (80.0%)');
	});
});
