import { describe, expect, it } from 'vitest';
import { MAX_CHARACTERS, MAX_ROWS, MAX_VALUE, PASTE_SEED, analysePaste, parsePaste } from './paste.ts';

const NOT_DEFINED = 'Not defined: too little data or no variation';
const CONTROL = [10, 12, 14, 16, 18];
const TREATMENT = [13, 15, 17, 19, 21];
const rowsWith = (separator: string) => CONTROL.map((c, i) => `${c}${separator}${TREATMENT[i]}`);
const columns = (control: number[], treatment: number[]) => ({ ok: true, control, treatment });
const refused = (error: string) => ({ ok: false, error });

describe('the limits', () => {
	it('are the fixed constants', () => {
		expect([PASTE_SEED, MAX_CHARACTERS, MAX_ROWS, MAX_VALUE]).toEqual([
			20261400, 200000, 5000, 1000000000
		]);
	});
});

describe('parsePaste reads two columns', () => {
	it('separated by tabs', () => {
		expect(parsePaste(rowsWith('\t').join('\n'))).toEqual(columns(CONTROL, TREATMENT));
	});

	it('separated by commas, semicolons or spaces, with or without padding', () => {
		for (const separator of [',', ';', ' ', '   ', ', ', ' ; ', ' \t ']) {
			expect(parsePaste(rowsWith(separator).join('\n')), JSON.stringify(separator)).toEqual(
				columns(CONTROL, TREATMENT)
			);
		}
	});

	it('with Windows line endings, blank lines and outer spaces', () => {
		expect(parsePaste(`\r\n${rowsWith('\t').join('\r\n\r\n')}\r\n`)).toEqual(
			columns(CONTROL, TREATMENT)
		);
		expect(parsePaste('  1 2  \n\t\n 3 4 ')).toEqual(columns([1, 3], [2, 4]));
	});

	it('with decimals and a leading minus or plus', () => {
		expect(parsePaste('1.5,-2\n+3,0.25\n-0.5,007')).toEqual(columns([1.5, 3, -0.5], [-2, 0.25, 7]));
	});

	it('of unequal length: an empty cell adds nothing', () => {
		expect(parsePaste('1\t2\n20\t\n\t30\n4\t5')).toEqual(columns([1, 20, 4], [2, 30, 5]));
		expect(parsePaste('1,2\n3,\n,\n,4')).toEqual(columns([1, 3], [2, 4]));
	});

	it('up to the limits', () => {
		const most = parsePaste(Array.from({ length: MAX_ROWS }, () => '1\t2').join('\n'));
		expect(most.ok && most.control.length).toBe(MAX_ROWS);
		expect(parsePaste(`${MAX_VALUE},-${MAX_VALUE}\n1,2`)).toEqual(
			columns([MAX_VALUE, 1], [-MAX_VALUE, 2])
		);
	});
});

describe('parsePaste refuses, word for word', () => {
	it('only whitespace', () => {
		for (const text of ['', '   ', '\n\n', ' \t\r\n ']) {
			expect(parsePaste(text)).toEqual(refused('Nothing to analyse: paste two columns of numbers'));
		}
	});

	it('200,001 characters', () => {
		expect(parsePaste('1'.repeat(200001))).toEqual(
			refused('Too much data: at most 200000 characters, found 200001')
		);
	});

	it('5,001 rows', () => {
		expect(parsePaste(Array.from({ length: 5001 }, () => '1\t2').join('\n'))).toEqual(
			refused('Too much data: at most 5000 rows, found 5001')
		);
	});

	it('a row without exactly two columns', () => {
		expect(parsePaste('1 2\n1 2 3')).toEqual(refused('Row 2: expected two columns, found 3'));
		expect(parsePaste('1,2\n1,2,3,4')).toEqual(refused('Row 2: expected two columns, found 4'));
		expect(parsePaste('7')).toEqual(refused('Row 1: expected two columns, found 1'));
	});

	it('a cell that is not a number, naming the row and the column', () => {
		expect(parsePaste('1\t2\n3\t4\nabc\t5')).toEqual(
			refused('Row 3, control column: "abc" is not a number')
		);
		expect(parsePaste('1\t2\n3\tx')).toEqual(
			refused('Row 2, treatment column: "x" is not a number')
		);
		for (const cell of ['1e5', '1.', '.5', '0x10', 'Infinity', 'NaN', '1 000', '--1', '1.2.3', '١٢']) {
			expect(parsePaste(`1,2\n${cell},3`), cell).toEqual(
				refused(`Row 2, control column: "${cell}" is not a number`)
			);
		}
	});

	it('quoting only the first 20 characters of a long cell', () => {
		expect(parsePaste(`${'abcdefghij'.repeat(3)}\t1`)).toEqual(
			refused('Row 1, control column: "abcdefghijabcdefghij" is not a number')
		);
	});

	it('a value outside the range', () => {
		expect(parsePaste('1000000001\t1')).toEqual(
			refused('Row 1, control column: the value is outside -1000000000 to 1000000000')
		);
		expect(parsePaste('1\t-1000000000.5')).toEqual(
			refused('Row 1, treatment column: the value is outside -1000000000 to 1000000000')
		);
		// Too many digits for a number at all.
		expect(parsePaste(`${'9'.repeat(400)}\t1`)).toEqual(
			refused('Row 1, control column: the value is outside -1000000000 to 1000000000')
		);
	});

	it('a column with fewer than two values, control first', () => {
		expect(parsePaste('1\t2\n3\t\n4\t')).toEqual(
			refused('Treatment column: at least two values are needed, found 1')
		);
		expect(parsePaste('\t2\n\t3')).toEqual(
			refused('Control column: at least two values are needed, found 0')
		);
		expect(parsePaste('1\t2')).toEqual(
			refused('Control column: at least two values are needed, found 1')
		);
	});

	it('counting skipped blank lines in the row number', () => {
		expect(parsePaste('1\t2\n\n\n3\tabc')).toEqual(
			refused('Row 4, treatment column: "abc" is not a number')
		);
	});

	it('the first failure only', () => {
		expect(parsePaste('1 2 3\nabc\t1')).toEqual(refused('Row 1: expected two columns, found 3'));
	});
});

describe('parsePaste never throws', () => {
	for (const text of [
		'\t',
		',;,;\t',
		'\n\r\n\r',
		'<img src=x onerror=alert(1)>\t<script>alert(1)</script>',
		'x'.repeat(199999),
		`${'1,'.repeat(50000)}`,
		'\u0000￿\ud83d',
		'"1","2"',
		'control,treatment\n1,2'
	]) {
		it(`for ${JSON.stringify(text.slice(0, 30))}`, () => {
			const result = parsePaste(text);
			expect(typeof result.ok).toBe('boolean');
			if (!result.ok) expect(result.error.length).toBeLessThan(120);
		});
	}
});

describe('analysePaste', () => {
	it('gives the hand-computed reading of five rows', () => {
		// Means 14 and 17; each variance is (16 + 4 + 0 + 4 + 16) / 4 = 10. Standard error
		// sqrt(10 / 5 + 10 / 5) = 2, half-width 1.96 * 2 = 3.92: bounds -0.92 and 6.92.
		const reading = analysePaste(CONTROL, TREATMENT);
		expect(reading.control).toEqual({ n: 5, mean: 14 });
		expect(reading.treatment).toEqual({ n: 5, mean: 17 });
		expect(reading.diff).toEqual({ estimate: 3, lower: -0.92, upper: 6.92 });
		expect(reading.verdict).toBe('Not distinguishable from noise');
		expect(reading.naive).toBe('Naive reading: treatment mean is higher');
		expect(reading.bootstrap.estimate).toBe(3);
		expect(reading.bootstrap.lower).toBeLessThanOrEqual(3);
		expect(reading.bootstrap.upper).toBeGreaterThanOrEqual(3);
		expect(analysePaste(CONTROL, TREATMENT)).toEqual(reading);
	});

	it('reads what parsePaste gives it', () => {
		const parsed = parsePaste(rowsWith(';').join('\n'));
		if (!parsed.ok) throw new Error(parsed.error);
		expect(analysePaste(parsed.control, parsed.treatment)).toEqual(analysePaste(CONTROL, TREATMENT));
	});

	it('has no sample-ratio reading, also for unequal columns', () => {
		const reading = analysePaste([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], [1, 2]);
		expect(Object.keys(reading).sort()).toEqual(
			['bootstrap', 'control', 'diff', 'naive', 'treatment', 'verdict'].sort()
		);
		expect(reading).not.toHaveProperty('warning');
		expect(reading).not.toHaveProperty('srm');
	});

	it('is not defined when nothing varies', () => {
		const reading = analysePaste([5, 5, 5], [5, 5, 5]);
		expect(reading.verdict).toBe(NOT_DEFINED);
		expect(reading.diff).toEqual({ estimate: 0, lower: null, upper: null });
		expect(reading.bootstrap).toEqual({ estimate: 0, lower: null, upper: null });
	});
});
