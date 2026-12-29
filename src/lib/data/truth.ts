// The true effects behind the invented experiments. Only the generator reads this file.
// share is the actual assignment percentage to treatment; the intended split is always 50 / 50.

export const AB_TRUTH: readonly {
	id: string;
	name: string;
	units: number;
	share: number;
	effect: number;
}[] = [
	{ id: 'ab-01', name: 'Checkout button wording', units: 600, share: 50, effect: 0 },
	{ id: 'ab-02', name: 'Search results per page', units: 1000, share: 50, effect: 0 },
	{ id: 'ab-03', name: 'Onboarding checklist', units: 2000, share: 50, effect: 0 },
	{ id: 'ab-04', name: 'Weekly digest email', units: 3000, share: 50, effect: 0 },
	{ id: 'ab-05', name: 'Dark sidebar', units: 4000, share: 50, effect: 0 },
	{ id: 'ab-06', name: 'Shorter sign-up form', units: 6000, share: 50, effect: 0 },
	{ id: 'ab-07', name: 'Recommendation carousel', units: 8000, share: 50, effect: 0 },
	{ id: 'ab-08', name: 'Pricing page layout', units: 9000, share: 50, effect: 0 },
	{ id: 'ab-09', name: 'Autosave indicator', units: 800, share: 50, effect: 2 },
	{ id: 'ab-10', name: 'Inline help tips', units: 1500, share: 50, effect: 1 },
	{ id: 'ab-11', name: 'Faster image loading', units: 2500, share: 50, effect: 2 },
	{ id: 'ab-12', name: 'Simplified navigation', units: 4000, share: 50, effect: 3 },
	{ id: 'ab-13', name: 'Reminder notifications', units: 5000, share: 50, effect: -2 },
	{ id: 'ab-14', name: 'Related articles panel', units: 7000, share: 50, effect: 1 },
	{ id: 'ab-15', name: 'Progress bar in setup', units: 9000, share: 50, effect: 2 },
	{ id: 'ab-16', name: 'Sticky header', units: 3500, share: 50, effect: -3 },
	{ id: 'ab-17', name: 'One-page checkout', units: 600, share: 50, effect: 8 },
	{ id: 'ab-18', name: 'Saved filters', units: 1000, share: 50, effect: 12 },
	{ id: 'ab-19', name: 'Guided first project', units: 2000, share: 50, effect: 15 },
	{ id: 'ab-20', name: 'Mandatory tutorial', units: 3000, share: 50, effect: -10 },
	{ id: 'ab-21', name: 'Keyboard shortcuts hint', units: 6000, share: 50, effect: 8 },
	{ id: 'ab-22', name: 'New ranking model', units: 3000, share: 56, effect: 0 },
	{ id: 'ab-23', name: 'Promo banner', units: 5000, share: 56, effect: 3 },
	{ id: 'ab-24', name: 'Redesigned home feed', units: 8000, share: 56, effect: 10 }
];

export const MODEL_RUN_TRUTH: readonly { id: string; name: string; base: number; diff: number }[] =
	[
		{ id: 'mr-01', name: 'Learning-rate warm-up', base: 8120, diff: 0 },
		{ id: 'mr-02', name: 'Label smoothing', base: 7640, diff: 0 },
		{ id: 'mr-03', name: 'Larger batch size', base: 8810, diff: 0 },
		{ id: 'mr-04', name: 'Stronger weight decay', base: 7930, diff: 0 },
		{ id: 'mr-05', name: 'Cosine schedule', base: 8450, diff: 10 },
		{ id: 'mr-06', name: 'Dropout in the head', base: 7780, diff: 15 },
		{ id: 'mr-07', name: 'Mixed precision', base: 9020, diff: -15 },
		{ id: 'mr-08', name: 'Data augmentation', base: 8260, diff: 20 },
		{ id: 'mr-09', name: 'Gradient clipping', base: 7510, diff: 25 },
		{ id: 'mr-10', name: 'Wider hidden layer', base: 8690, diff: 40 },
		{ id: 'mr-11', name: 'Pretrained encoder', base: 7350, diff: 60 },
		{ id: 'mr-12', name: 'Longer training', base: 8940, diff: 80 }
	];
