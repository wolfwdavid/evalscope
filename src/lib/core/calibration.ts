import type { Design, MethodResult, Results, SetResult } from './grading.ts';
import { stream } from './random.ts';
import {
	bootstrapInterval,
	cupedInterval,
	diffInterval,
	pairedInterval,
	type Interval
} from './stats.ts';

// Grades the interval methods on simulated experiments whose true effect is known. The effects
// below are the simulation's truth and live nowhere else; lint keeps this file out of reach of
// the methods and the pages. The 36 bundled experiments are not used.

export const DESIGN: Design = {
	ab: {
		seed: 20261229,
		bootstrapSeed: 20270000,
		perArm: 200,
		experiments: 1000,
		effects: [0, 5, 10], // seconds
		bootstrapResamples: 999,
		bootstrapExperiments: 1000
	},
	paired: { seed: 20261230, seeds: 5, comparisons: 1000, differences: [0, 25] } // basis points
};

type Arm = { y: number[]; x: number[] };

// The model of the bundled experiments, written again because their generator is frozen.
// One stream for every set, so the order of the draws below is part of the data: sets in the
// order of the effects, then experiments, then the control arm before the treatment arm.
export function simulateAb(ab: Design['ab']): { control: Arm; treatment: Arm }[][] {
	const pick = stream(ab.seed);
	const four = (n: number) => pick(n) + pick(n) + pick(n) + pick(n);
	const arm = (effect: number): Arm => {
		const y: number[] = [];
		const x: number[] = [];
		for (let unit = 0; unit < ab.perArm; unit += 1) {
			const covariate = four(51); // 0..200
			const noise = four(41); // 0..160
			y.push(60 + covariate + noise + effect);
			x.push(covariate);
		}
		return { y, x };
	};
	return ab.effects.map((effect) =>
		Array.from({ length: ab.experiments }, () => {
			const control = arm(0);
			return { control, treatment: arm(effect) };
		})
	);
}

// One comparison is two configurations on the same seeds; each seed has a part both share.
export function simulatePaired(paired: Design['paired']): { a: number[]; b: number[] }[][] {
	const pick = stream(paired.seed);
	const four = (n: number) => pick(n) + pick(n) + pick(n) + pick(n);
	return paired.differences.map((difference) =>
		Array.from({ length: paired.comparisons }, () => {
			const a: number[] = [];
			const b: number[] = [];
			for (let seed = 0; seed < paired.seeds; seed += 1) {
				const shared = four(61) - 120;
				a.push(8000 + shared + (four(21) - 40));
				b.push(8000 + difference + shared + (four(21) - 40));
			}
			return { a, b };
		})
	);
}

// Counts over one set of intervals, read from the rounded bounds a visitor sees. An interval
// without bounds contains nothing and excludes nothing, and stays in the denominator.
export function grade(intervals: Interval[], effect: number): SetResult {
	let covered = 0;
	let excludesZero = 0;
	let notDefined = 0;
	for (const { lower, upper } of intervals) {
		if (lower === null || upper === null) {
			notDefined += 1;
			continue;
		}
		if (lower <= effect && effect <= upper) covered += 1;
		if (lower > 0 || upper < 0) excludesZero += 1;
	}
	return { effect, of: intervals.length, covered, excludesZero, notDefined };
}

export function calibrate(design: Design = DESIGN): Results {
	const { ab, paired } = design;
	const normal: SetResult[] = [];
	const bootstrap: SetResult[] = [];
	const cuped: SetResult[] = [];
	for (const [s, experiments] of simulateAb(ab).entries()) {
		const effect = ab.effects[s];
		normal.push(
			grade(
				experiments.map((e) => diffInterval(e.control.y, e.treatment.y)),
				effect
			)
		);
		// Each bootstrap has its own stream, so the data does not depend on how many are run.
		bootstrap.push(
			grade(
				experiments.slice(0, ab.bootstrapExperiments).map((e, i) =>
					bootstrapInterval(
						e.control.y,
						e.treatment.y,
						stream(ab.bootstrapSeed + s * ab.experiments + i),
						ab.bootstrapResamples
					)
				),
				effect
			)
		);
		cuped.push(
			grade(
				experiments.map((e) => cupedInterval(e.control, e.treatment)),
				effect
			)
		);
	}
	const pairedSets = simulatePaired(paired).map((comparisons, s) =>
		grade(
			comparisons.map((c) => pairedInterval(c.a, c.b)),
			paired.differences[s]
		)
	);
	const methods: MethodResult[] = [
		{ id: 'normal', name: 'Normal approximation', sets: normal },
		{
			id: 'bootstrap',
			name: `Percentile bootstrap, ${ab.bootstrapResamples} resamples`,
			sets: bootstrap
		},
		{ id: 'cuped', name: 'CUPED, normal approximation', sets: cuped },
		{ id: 'paired', name: 'Paired, Student t, 4 degrees of freedom', sets: pairedSets }
	];
	return { design, methods };
}
