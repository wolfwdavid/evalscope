import { analyseAb } from './analysis.ts';
import { stream } from './random.ts';
import { bootstrapInterval } from './stats.ts';

// Two pasted columns of numbers, read with the bundled experiments' own functions. This file
// adds no statistics of its own.

// The bootstrap of a paste is drawn from the stream seeded with this, so the same numbers give
// the same reading.
export const PASTE_SEED = 20261400;
export const MAX_CHARACTERS = 200000;
export const MAX_ROWS = 5000;
export const MAX_VALUE = 1000000000;

// An optional sign, digits, and optionally a point and digits: no exponent, no hex, no words.
const NUMBER = /^[+-]?\d+(\.\d+)?$/;
const COLUMNS = ['control', 'treatment'] as const;

export type Parsed =
	| { ok: true; control: number[]; treatment: number[] }
	| { ok: false; error: string };

// The limits are checked before any splitting or parsing; the first failure wins.
export function parsePaste(text: string): Parsed {
	const fail = (error: string): Parsed => ({ ok: false, error });
	if (text.trim() === '') return fail('Nothing to analyse: paste two columns of numbers');
	if (text.length > MAX_CHARACTERS) {
		return fail(`Too much data: at most ${MAX_CHARACTERS} characters, found ${text.length}`);
	}
	// Blank lines are skipped but keep their number, so an error names the line as pasted.
	const lines = text
		.split('\n')
		.map((line, i) => ({ row: i + 1, line }))
		.filter(({ line }) => line.trim() !== '');
	if (lines.length > MAX_ROWS) {
		return fail(`Too much data: at most ${MAX_ROWS} rows, found ${lines.length}`);
	}
	const values = { control: [] as number[], treatment: [] as number[] };
	for (const { row, line } of lines) {
		// A leading or trailing separator is an empty cell, so the line is not trimmed before this.
		const cells = /[\t,;]/.test(line)
			? line.split(/[\t,;]/).map((cell) => cell.trim())
			: line.trim().split(/ +/);
		if (cells.length !== 2) {
			return fail(`Row ${row}: expected two columns, found ${cells.length}`);
		}
		for (const [i, column] of COLUMNS.entries()) {
			const cell = cells[i];
			// An empty cell adds nothing: one column may be shorter than the other.
			if (cell === '') continue;
			if (!NUMBER.test(cell)) {
				// Cut by character, so a long cell is not echoed whole.
				const shown = [...cell].slice(0, 20).join('');
				return fail(`Row ${row}, ${column} column: "${shown}" is not a number`);
			}
			const value = Number(cell);
			if (value > MAX_VALUE || value < -MAX_VALUE) {
				return fail(
					`Row ${row}, ${column} column: the value is outside -${MAX_VALUE} to ${MAX_VALUE}`
				);
			}
			values[column].push(value);
		}
	}
	for (const [column, label] of [
		['control', 'Control'],
		['treatment', 'Treatment']
	] as const) {
		if (values[column].length < 2) {
			return fail(
				`${label} column: at least two values are needed, found ${values[column].length}`
			);
		}
	}
	return { ok: true, ...values };
}

// The reading of two columns. No sample-ratio check: pasted columns have no intended split.
export function analysePaste(control: number[], treatment: number[]) {
	const reading = analyseAb({
		id: 'paste',
		kind: 'ab',
		name: 'Pasted numbers',
		control: { y: control, x: [] },
		treatment: { y: treatment, x: [] }
	});
	return {
		control: reading.control,
		treatment: reading.treatment,
		diff: reading.diff,
		verdict: reading.verdict,
		naive: reading.naive,
		bootstrap: bootstrapInterval(control, treatment, stream(PASTE_SEED))
	};
}
