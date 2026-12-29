import type { AbExperiment, Experiment, ModelRunExperiment } from './generator.ts';
import { stream } from './random.ts';
import {
	bootstrapInterval,
	cupedInterval,
	diffInterval,
	mean,
	meanInterval,
	pairedInterval,
	round2,
	srm,
	type CupedInterval,
	type Interval
} from './stats.ts';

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
// overlap reads the two configurations as separate intervals; verdict reads the paired
// difference. singles[i] is what seed i + 1 says alone, and disagree counts the seeds whose
// direction differs from the direction of the verdict.
export type ModelRunReading = {
	a: Interval;
	b: Interval;
	overlap: string;
	diffs: number[];
	paired: Interval;
	verdict: string;
	singles: string[];
	disagree: number | null;
};

// The bootstrap of bundled experiment number n is drawn from the stream seeded with this plus n.
export const BUNDLED_BOOTSTRAP_SEED = 20261300;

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

// Uses the metric only; the pre-experiment covariate is read by abMethods below.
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

// The two other interval methods of an A/B page. Kept out of analyseAb so that the list page,
// which reads every experiment, runs no bootstrap.
export function abMethods(e: AbExperiment): { bootstrap: Interval; cuped: CupedInterval } {
	const pick = stream(BUNDLED_BOOTSTRAP_SEED + Number(e.id.slice(3)));
	return {
		bootstrap: bootstrapInterval(e.control.y, e.treatment.y, pick),
		cuped: cupedInterval(e.control, e.treatment)
	};
}

const HIGHER = 'B is higher';
const LOWER = 'B is lower';
const NONE = 'No difference';

export function analyseModelRun(e: ModelRunExperiment): ModelRunReading {
	const a = meanInterval(e.a);
	const b = meanInterval(e.b);
	let overlap = 'Intervals overlap: no difference can be claimed from them';
	if (a.lower === null || a.upper === null || b.lower === null || b.upper === null) {
		overlap = NOT_DEFINED;
	} else if (a.upper < b.lower) overlap = 'Intervals do not overlap: B is higher';
	else if (b.upper < a.lower) overlap = 'Intervals do not overlap: B is lower';

	const paired = pairedInterval(e.a, e.b);
	const diffs = paired.estimate === null ? [] : e.a.map((value, i) => e.b[i] - value);
	const singles = diffs.map((d) => (d > 0 ? HIGHER : d < 0 ? LOWER : NONE));
	if (paired.lower === null || paired.upper === null) {
		return { a, b, overlap, diffs, paired, verdict: NOT_DEFINED, singles, disagree: null };
	}
	const all = paired.lower > 0 ? HIGHER : paired.upper < 0 ? LOWER : NONE;
	return {
		a,
		b,
		overlap,
		diffs,
		paired,
		verdict: all === NONE ? 'Not distinguishable from noise' : `Distinguishable from noise: ${all}`,
		singles,
		disagree: singles.filter((single) => single !== all).length
	};
}

export function verdictOf(e: Experiment): { verdict: string; warning: string | null } {
	if (e.kind === 'ab') {
		const { verdict, warning } = analyseAb(e);
		return { verdict, warning };
	}
	return { verdict: analyseModelRun(e).verdict, warning: null };
}
