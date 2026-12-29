import { EXPERIMENTS } from '#lib/core/generator.ts';
import type { EntryGenerator } from './$types';

// One prerendered page per experiment.
export const entries: EntryGenerator = () => EXPERIMENTS.map(({ id }) => ({ id }));
