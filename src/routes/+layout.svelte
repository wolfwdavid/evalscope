<script lang="ts">
	import { resolve } from '$app/paths';
	import favicon from '#lib/assets/favicon.svg';
	import { status } from '#lib/ui/status.svelte.ts';
	import '#lib/ui/theme.css';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	let main: HTMLElement | undefined = $state();

	// Marks the page once it is live, so a test does not act on it before hydration.
	$effect(() => {
		main?.setAttribute('data-ready', '');
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<a href="#main">Skip to main content</a>

<nav aria-label="Pages">
	<a href={resolve('/')}>All experiments</a>
	<a href={resolve('/calibration')}>Calibration</a>
	<a href={resolve('/paste')}>Your own numbers</a>
</nav>

<main id="main" tabindex="-1" bind:this={main}>
	{@render children()}
</main>

<!-- The one status region of the app: every dynamic update is announced here. -->
<p role="status">{status.text}</p>
