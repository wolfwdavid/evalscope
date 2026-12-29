import type { AbExperiment, Experiment, ModelRunExperiment } from './generator.ts';
import { diffInterval, mean, meanInterval, round2, srm, type Interval } from './stats.ts';

// Readings and verdicts. Every verdict is read from the rounded bounds, so a shown interval
// and its verdict cannot disagree.

export type AbReading = {
	control: { n: number; mean: number | null };
	treatment: { n: number; mean: number | null };
	diff: Interval;
	srm: ReturnType<typeof srm>;
	verdict: string;
	warning: string | null;
	naive: string;
};
export type ModelRunReading = { a: Interval; b: Interval; verdict: string };

const NOT_DEFINED = 'Not defined: too little data or no variation';
const SRM_WARNING =
	'Sample-ratio check failed: the split differs from the intended one, so do not trust this result';

function side(v: number[]): { n: number; mean: number | null } {
	const m = mean(v);
	return { n: v.length, mean: m === null ? null : round2(m) };
}

function abVerdict({ lower, upper }: Interval): string {
	if (lower === null || upper === null) return NOT_DEFINED;
	if (lower > 0) return 'Distinguishable from noise: treatment is higher';
	if (upper < 0) return 'Distinguishable from noise: treatment is lower';
	return 'Not distinguishable from noise';
}

function naiveReading(estimate: number | null): string {
	if (estimate === null) return 'Naive reading: not defined';
	if (estimate > 0) return 'Naive reading: treatment mean is higher';
	if (estimate < 0) return 'Naive reading: treatment mean is lower';
	return 'Naive reading: the means are equal';
}

// Uses the metric only; the pre-experiment covariate is not read here.
export function analyseAb(e: AbExperiment): AbReading {
	const diff = diffInterval(e.control.y, e.treatment.y);
	const check = srm(e.control.y.length, e.treatment.y.length);
	return {
		control: side(e.control.y),
		treatment: side(e.treatment.y),
		diff,
		srm: check,
		verdict: abVerdict(diff),
		warning: check.pass === false ? SRM_WARNING : null,
		naive: naiveReading(diff.estimate)
	};
}

export function analyseModelRun(e: ModelRunExperiment): ModelRunReading {
	const a = meanInterval(e.a);
	const b = meanInterval(e.b);
	let verdict = 'Intervals overlap: no difference can be claimed from them';
	if (a.lower === null || a.upper === null || b.lower === null || b.upper === null) {
		verdict = NOT_DEFINED;
	} else if (a.upper < b.lower) verdict = 'Intervals do not overlap: B is higher';
	else if (b.upper < a.lower) verdict = 'Intervals do not overlap: B is lower';
	return { a, b, verdict };
}

export function verdictOf(e: Experiment): { verdict: string; warning: string | null } {
	if (e.kind === 'ab') {
		const { verdict, warning } = analyseAb(e);
		return { verdict, warning };
	}
	return { verdict: analyseModelRun(e).verdict, warning: null };
}
