// The shape of a calibration result and the texts built from its counts. Integer arithmetic,
// Math.floor and Math.sqrt only, so a text is the same on every machine. The wording rules
// here were fixed before anything was measured.

export type SetResult = {
	effect: number;
	of: number;
	covered: number;
	excludesZero: number;
	notDefined: number;
};
export type MethodResult = { id: string; name: string; sets: SetResult[] };
export type Design = {
	ab: {
		seed: number;
		bootstrapSeed: number;
		perArm: number;
		experiments: number;
		effects: number[];
		bootstrapResamples: number;
		bootstrapExperiments: number;
	};
	paired: { seed: number; seeds: number; comparisons: number; differences: number[] };
};
export type Results = { design: Design; methods: MethodResult[] };

// A non-negative integer below one million, with a comma before its last three digits.
export function commas(n: number): string {
	if (n < 1000) return String(n);
	return `${Math.floor(n / 1000)},${String(n % 1000).padStart(3, '0')}`;
}

// "948 of 1,000 (94.8%)": the percentage to one decimal, rounded half up on integers.
export function countText(count: number, of: number): string {
	if (of === 0) return 'not defined (0 of 0)';
	const tenths = Math.floor((2000 * count + of) / (2 * of));
	return `${commas(count)} of ${commas(of)} (${Math.floor(tenths / 10)}.${tenths % 10}%)`;
}

// What a method that is right percent% of the time would give out of `of`, and two standard
// errors either side of it, rounded to whole counts.
export function expectedRange(
	of: number,
	percent: number
): { expected: number; lo: number; hi: number } {
	const expected = (of * percent) / 100;
	const se = Math.sqrt(of * percent * (100 - percent)) / 100;
	return {
		expected,
		lo: Math.floor(expected - 2 * se + 0.5),
		hi: Math.floor(expected + 2 * se + 0.5)
	};
}

export function rangeText(of: number, percent: number): string {
	const { expected, lo, hi } = expectedRange(of, percent);
	return `${commas(expected)} of ${commas(of)} expected; ${commas(lo)} to ${commas(hi)} is within two standard errors`;
}

export function pooled(sets: SetResult[]): { covered: number; of: number; notDefined: number } {
	let covered = 0;
	let of = 0;
	let notDefined = 0;
	for (const set of sets) {
		covered += set.covered;
		of += set.of;
		notDefined += set.notDefined;
	}
	return { covered, of, notDefined };
}

export function coverageNote(count: number, of: number): string {
	const { lo, hi } = expectedRange(of, 95);
	if (count < lo) return 'Falls short of 95%: below the range a correct method would give';
	if (count * 100 < of * 95) return 'Below 95%, within the range a correct method would give';
	if (count <= hi) return 'At or above 95%, within the range a correct method would give';
	return 'Above the range a correct method would give: the intervals are wider than needed';
}

export function falsePositiveNote(count: number, of: number): string {
	const { lo, hi } = expectedRange(of, 5);
	if (count > hi) return 'More false positives than a correct method would give';
	if (count < lo) return 'Fewer false positives than a correct method would give';
	return 'Within the range a correct method would give';
}

export function coverageCell(method: MethodResult): string {
	const { covered, of, notDefined } = pooled(method.sets);
	const text = `${countText(covered, of)}. ${rangeText(of, 95)}. ${coverageNote(covered, of)}.`;
	if (notDefined === 0) return text;
	return `${text} ${commas(notDefined)} not defined, counted as not containing it.`;
}

export function falsePositiveCell(set: SetResult): string {
	return `${countText(set.excludesZero, set.of)}. ${rangeText(set.of, 5)}. ${falsePositiveNote(set.excludesZero, set.of)}.`;
}

export function powerCell(set: SetResult): string {
	return countText(set.excludesZero, set.of);
}
