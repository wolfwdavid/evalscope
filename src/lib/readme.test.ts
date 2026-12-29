import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EXTRA } from './core/extra.ts';
import { AB_METRIC, EXPERIMENTS } from './core/generator.ts';
import {
	commas,
	countText,
	coverageNote,
	expectedRange,
	falsePositiveNote,
	pooled,
	type MethodResult,
	type Results
} from './core/grading.ts';
import { holm } from './core/holm.ts';

const read = (path: string) =>
	readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const readme = read('../../README.md');
const results = JSON.parse(read('./data/results.json')) as Results;

const HEADINGS = [
	'## What it is',
	'## Run it',
	'## Measured calibration',
	'## What these numbers do not show',
	'## Accessibility',
	'## How it is built',
	'## Not checked',
	'## Build',
	'## License'
];
const TABLE_HEADER = '| Method | Intervals containing the truth | False positives at zero effect | Power |';
const NO_SHORTFALL = 'No method fell outside the range a correct method would give.';

// "0, 5 and 10".
const listed = (values: number[]) =>
	`${values.slice(0, -1).join(', ')} and ${values[values.length - 1]}`;
const range = (of: number, percent: number) => {
	const { lo, hi } = expectedRange(of, percent);
	return `expected range ${commas(lo)} to ${commas(hi)}`;
};
const zeroSet = (method: MethodResult) => method.sets.filter((set) => set.effect === 0)[0];
const notes = (method: MethodResult) => {
	const { covered, of } = pooled(method.sets);
	const zero = zeroSet(method);
	return {
		coverage: coverageNote(covered, of),
		falsePositives: falsePositiveNote(zero.excludesZero, zero.of)
	};
};
const outside = (method: MethodResult) =>
	!notes(method).coverage.includes('within the range') ||
	!notes(method).falsePositives.startsWith('Within the range');

function tableRow(method: MethodResult): string {
	const { covered, of } = pooled(method.sets);
	const zero = zeroSet(method);
	const power = method.sets
		.filter((set) => set.effect !== 0)
		.map((set) => `+${set.effect}: ${countText(set.excludesZero, set.of)}`)
		.join('; ');
	return `| ${method.name} | ${countText(covered, of)}; ${range(of, 95)} | ${countText(zero.excludesZero, zero.of)}; ${range(zero.of, 5)} | ${power} |`;
}

// The line for a method with a note outside its range: how far outside, from the file.
function outsideLine(method: MethodResult): string {
	const { covered, of } = pooled(method.sets);
	const { lo, hi } = expectedRange(of, 95);
	const zero = zeroSet(method);
	const parts: string[] = [];
	if (covered < lo) {
		parts.push(
			`${commas(covered)} of ${commas(of)} intervals contain the truth, ${lo - covered} fewer than the lower end of the range`
		);
	}
	if (covered > hi) {
		parts.push(
			`${commas(covered)} of ${commas(of)} intervals contain the truth, ${covered - hi} more than the upper end of the range`
		);
	}
	if (!notes(method).falsePositives.startsWith('Within the range')) {
		parts.push(`${commas(zero.excludesZero)} of ${commas(zero.of)} false positives at zero effect`);
	}
	return `- ${method.name} is outside the expected range: ${parts.join('; ')}.`;
}

// What CUPED buys at the smaller effect, against the unadjusted normal approximation.
function cupedLine(R: Results): string {
	const at = (id: string) => R.methods.filter((method) => method.id === id)[0].sets[1];
	const [cuped, normal] = [at('cuped'), at('normal')];
	return `- CUPED at +${cuped.effect} seconds: ${countText(cuped.excludesZero, cuped.of)} intervals exclude zero, against ${countText(normal.excludesZero, normal.of)} for the normal approximation on the same experiments`;
}

// Every line of the README that carries a measured or design number, built from the results file.
function generated(R: Results): string[] {
	const { ab, paired } = R.design;
	const off = R.methods.filter(outside);
	return [
		`- A/B: ${commas(ab.experiments)} simulated experiments at each true effect of ${listed(ab.effects)} seconds, ${ab.perArm} units in each arm`,
		`- Bootstrap: ${ab.bootstrapResamples} resamples, run on ${commas(ab.bootstrapExperiments)} experiments of each set`,
		`- Paired: ${commas(paired.comparisons)} simulated comparisons across ${paired.seeds} seeds at each true difference of ${listed(paired.differences)} basis points`,
		...R.methods.map(tableRow),
		...R.methods.map(
			(method) =>
				`- ${method.name}: ${notes(method).coverage}. False positives: ${notes(method).falsePositives}.`
		),
		...(off.length === 0 ? [NO_SHORTFALL] : off.map(outsideLine)),
		cupedLine(R)
	];
}

// What the Holm correction does on the bundled experiments with several metrics, from the code.
function holmLine(): string {
	let experiments = 0;
	let verdicts = 0;
	let metrics = 0;
	for (const [id, extra] of Object.entries(EXTRA)) {
		const e = EXPERIMENTS.find((experiment) => experiment.id === id);
		if (e?.kind !== 'ab') throw new Error(`${id} is not an A/B experiment`);
		const rows = holm([{ name: AB_METRIC, control: e.control.y, treatment: e.treatment.y }, ...extra]);
		const changed = rows.filter((row) => row.differs).length;
		metrics += rows.length;
		verdicts += changed;
		if (changed > 0) experiments += 1;
	}
	return `- Holm: the correction changes a verdict on ${experiments} of the ${Object.keys(EXTRA).length} experiments with several metrics, ${verdicts} of their ${metrics} metric verdicts`;
}

describe('README', () => {
	const lines = readme.split('\n');
	const flat = readme.replace(/\s+/g, ' ');
	const expected = generated(results);

	it('has its nine sections once each, in order', () => {
		expect(lines.filter((line) => line.startsWith('## '))).toEqual(HEADINGS);
	});

	it('gives the measured calibration word for word, in order, in its section', () => {
		const section = lines.slice(
			lines.indexOf('## Measured calibration') + 1,
			lines.indexOf('## What these numbers do not show')
		);
		const n = results.methods.length;
		expect(n).toBe(4);
		expect(new Set(expected).size).toBe(expected.length);
		expect(section.filter((line) => expected.includes(line))).toEqual(expected);
		// The table: header, separator, one row for each method, then a blank line.
		const header = section.indexOf(TABLE_HEADER);
		expect(header).toBeGreaterThanOrEqual(0);
		expect(section[header + 1]).toBe('| --- | --- | --- | --- |');
		expect(section.slice(header + 2, header + 2 + n)).toEqual(results.methods.map(tableRow));
		expect(section[header + 2 + n]).toBe('');
	});

	it('writes no count over a denominator and no decimal percentage anywhere else', () => {
		const numbered = lines.filter((line) => /\d of \d|\d\.\d+\s?%/.test(line));
		expect(numbered.length).toBeGreaterThanOrEqual(results.methods.length);
		expect(numbered.filter((line) => !expected.includes(line) && line !== holmLine())).toEqual([]);
	});

	it('gives the Holm count as the code gives it', () => {
		expect(lines.filter((line) => line.startsWith('- Holm: '))).toEqual([holmLine()]);
	});

	it('would fail on a changed count', () => {
		const changed = structuredClone(results);
		changed.methods[0].sets[0].covered += 1;
		const row = tableRow(changed.methods[0]);
		expect(row).not.toBe(tableRow(results.methods[0]));
		expect(readme).not.toContain(row);
		expect(readme).toContain(tableRow(results.methods[0]));
	});

	it('names every method outside its expected range, or says that none is', () => {
		const off = results.methods.filter(outside);
		expect(lines.includes(NO_SHORTFALL)).toBe(off.length === 0);
		expect(lines.filter((line) => line.includes(' is outside the expected range:'))).toEqual(
			off.map(outsideLine)
		);
		for (const method of off) {
			expect(lines.filter((line) => line.startsWith(`- ${method.name} is outside`))).toHaveLength(1);
		}
		// A method inside its range has no such line.
		const inside = structuredClone(results.methods[0]);
		expect(outside(inside)).toBe(false);
		// A shortfall of any size is named: lower one count below the range and the line appears.
		const { of } = pooled(inside.sets);
		inside.sets[0].covered -= pooled(inside.sets).covered - expectedRange(of, 95).lo + 1;
		expect(outside(inside)).toBe(true);
		expect(outsideLine(inside)).toContain('1 fewer than the lower end of the range');
	});

	// The explanation of a shortfall was not itself tested, and the README must say so.
	it('marks the reading of a shortfall as a guess that was not investigated', () => {
		if (results.methods.filter(outside).length === 0) return;
		expect(flat).toContain('The cause was not investigated');
		expect(flat).toContain('A guess, not a finding');
	});

	it('says where it is, what the numbers do not show and what was not checked', () => {
		for (const phrase of [
			'https://wolfwdavid.github.io/evalscope/',
			'All data is invented',
			'Nothing was changed after the first run',
			'family-wise',
			'was not measured',
			'No sequential testing',
			'No real experiment',
			'No screen reader',
			'Chromium',
			'No automated accessibility scanner'
		]) {
			expect(flat, phrase).toContain(phrase);
		}
	});
});
