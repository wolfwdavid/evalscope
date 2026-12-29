import { AB_TRUTH, MODEL_RUN_TRUTH } from '../data/truth.ts';

// The fixed set of invented experiments. This is the only file that reads the true effects:
// it copies each experiment's id and name out of the truth record and nothing else.

export const SEED = 20261228;
export const AB_METRIC = 'Session length (seconds)';
export const MODEL_RUN_METRIC = 'Validation accuracy (basis points)';

export type Arm = { y: number[]; x: number[] };
export type AbExperiment = { id: string; kind: 'ab'; name: string; control: Arm; treatment: Arm };
// Index i of a and b is seed i + 1.
export type ModelRunExperiment = {
	id: string;
	kind: 'model-run';
	name: string;
	a: number[];
	b: number[];
};
export type Experiment = AbExperiment | ModelRunExperiment;

// mulberry32 on 32-bit integers; pick(n) is the next draw modulo n.
function stream(seed: number): (n: number) => number {
	let a = seed;
	return (n) => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) % n;
	};
}

// One stream for the whole set, so the order of the draws below is part of the data.
export function generate(): Experiment[] {
	const pick = stream(SEED);
	const four = (n: number) => pick(n) + pick(n) + pick(n) + pick(n);

	const abs = AB_TRUTH.map((truth): AbExperiment => {
		const control: Arm = { y: [], x: [] };
		const treatment: Arm = { y: [], x: [] };
		for (let unit = 0; unit < truth.units; unit += 1) {
			const treated = pick(100) < truth.share;
			const x = four(51); // pre-experiment covariate, 0..200
			const e = four(41); // 0..160
			const arm = treated ? treatment : control;
			arm.y.push(60 + x + e + (treated ? truth.effect : 0));
			arm.x.push(x);
		}
		return { id: truth.id, kind: 'ab', name: truth.name, control, treatment };
	});

	const runs = MODEL_RUN_TRUTH.map((truth): ModelRunExperiment => {
		const a: number[] = [];
		const b: number[] = [];
		for (let seed = 1; seed <= 5; seed += 1) {
			const shared = four(61) - 120; // the part both configurations share on this seed
			a.push(truth.base + shared + (four(21) - 40));
			b.push(truth.base + truth.diff + shared + (four(21) - 40));
		}
		return { id: truth.id, kind: 'model-run', name: truth.name, a, b };
	});

	return [...abs, ...runs];
}

export const EXPERIMENTS: readonly Experiment[] = generate();
