import { EXTRA_METRICS, EXTRA_TRUTH } from '../data/extra-truth.ts';
import { EXPERIMENTS } from './generator.ts';
import { stream } from './random.ts';

// The extra metrics of the six multi-metric experiments, drawn from their own stream so that no
// bundled number changes. The generated metrics carry no effect field.

export const EXTRA_SEED = 20270101;

export type Metric = { name: string; control: number[]; treatment: number[] };

// One stream for all six, so the order of the draws below is part of the data. The bundled
// experiments are read for their arm sizes only.
export function generateExtra(): Readonly<Record<string, Metric[]>> {
	const pick = stream(EXTRA_SEED);
	const extra: Record<string, Metric[]> = {};
	for (const { id, effects } of EXTRA_TRUTH) {
		const e = EXPERIMENTS.find((experiment) => experiment.id === id);
		if (e?.kind !== 'ab') continue;
		extra[id] = EXTRA_METRICS.map(({ name, base, range }, i) => {
			const draw = (effect: number) => base + pick(range) + pick(range) + pick(range) + pick(range) + effect;
			return {
				name,
				control: e.control.y.map(() => draw(0)),
				treatment: e.treatment.y.map(() => draw(effects[i]))
			};
		});
	}
	return extra;
}

export const EXTRA = generateExtra();
