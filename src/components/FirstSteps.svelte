<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '../lib/i18n/t.svelte';
  import type { Key } from '../lib/i18n/i18n.svelte';
  import { onboarding } from '../lib/onboarding.svelte';

  /**
   * Premiers pas : 3 petites bulles (dessiner, publier, ajouter des amis) posées sur les liens du menu,
   * montrées une seule fois. Si le lien n'est pas visible (menu « Plus » sur téléphone), la bulle se met en bas.
   */
  const SEEN = 'dt.firstSteps';
  const STEPS: { tip: string; title: Key; text: Key }[] = [
    { tip: 'draw', title: 'tips.draw.title', text: 'tips.draw.text' },
    { tip: 'publish', title: 'tips.publish.title', text: 'tips.publish.text' },
    { tip: 'friends', title: 'tips.friends.title', text: 'tips.friends.text' },
  ];
  let step = $state(-1);
  let pos = $state<{ x: number; y: number; below: boolean; side: boolean } | null>(null);

  onMount(() => {
    try {
      if (localStorage.getItem(SEEN)) return;
    } catch {
      return;
    }
    onboarding.firstSteps = true;
    // Laisse la page s'afficher avant la première bulle
    const timer = setTimeout(() => go(0), 700);
    const onResize = () => place();
    addEventListener('resize', onResize);
    return () => (clearTimeout(timer), removeEventListener('resize', onResize), (onboarding.firstSteps = false));
  });

  function target(tip: string): HTMLElement | null {
    for (const el of document.querySelectorAll<HTMLElement>(`[data-tip="${tip}"]`)) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return el;
    }
    return null;
  }
  function place() {
    if (step < 0) return;
    const el = target(STEPS[step].tip);
    if (!el) return (pos = null);
    const r = el.getBoundingClientRect();
    const below = r.top < innerHeight / 2;
    // Bulle à droite d'un menu sur le côté, sinon au-dessus / en dessous du lien
    if (r.right < innerWidth * 0.3 && r.height < 120) pos = { x: r.right + 12, y: r.top + r.height / 2, below: false, side: true };
    else pos = { x: r.left + r.width / 2, y: below ? r.bottom + 12 : r.top - 12, below, side: false };
  }
  function go(n: number) {
    step = n;
    if (n >= STEPS.length) return done();
    place();
  }
  function done() {
    step = -1;
    onboarding.firstSteps = false;
    try {
      localStorage.setItem(SEEN, '1');
    } catch {
      /* rien */
    }
  }
</script>

{#if step >= 0 && step < STEPS.length}
  {@const s = STEPS[step]}
  <div class="tip" class:side={pos?.side} class:below={pos?.below} class:floating={!pos} role="dialog" aria-live="polite" aria-label={t(s.title)}
    style:left={pos ? `${pos.x}px` : undefined} style:top={pos ? `${pos.y}px` : undefined}>
    <b>{t(s.title)}</b>
    <p>{t(s.text)}</p>
    <div class="row">
      <span class="dots" aria-hidden="true">{#each STEPS as _, i (i)}<i class:on={i === step}></i>{/each}</span>
      <button class="skip" onclick={done}>{t('tips.skip')}</button>
      <button class="next" onclick={() => go(step + 1)}>{step === STEPS.length - 1 ? t('tips.done') : t('tips.next')}</button>
    </div>
  </div>
{/if}

<style>
  .tip {
    position: fixed; z-index: 70; width: min(280px, calc(100vw - 24px)); padding: 12px 14px 10px; border-radius: 16px;
    background: var(--accent, #2a8a4a); color: var(--accent-ink, #fff); box-shadow: 0 8px 28px rgba(0, 0, 0, 0.25);
    translate: -50% -100%; animation: pop 0.25s ease-out;
  }
  .tip.below { translate: -50% 0; }
  .tip.side { translate: 0 -50%; }
  .tip.floating { left: 50%; bottom: calc(84px + env(safe-area-inset-bottom)); translate: -50% 0; }
  .tip::after { content: ''; position: absolute; width: 14px; height: 14px; background: inherit; rotate: 45deg; left: calc(50% - 7px); bottom: -6px; }
  .tip.below::after { bottom: auto; top: -6px; }
  .tip.side::after { left: -6px; top: calc(50% - 7px); bottom: auto; }
  .tip.floating::after { display: none; }
  /* Sur les bords de l'écran, la bulle reste visible */
  @media (max-width: 640px) { .tip:not(.floating):not(.side) { left: 50% !important; } .tip:not(.floating)::after { display: none; } }
  b { font-size: 1.05rem; }
  p { margin: 4px 0 8px; font-size: 0.92rem; line-height: 1.35; }
  .row { display: flex; align-items: center; gap: 8px; }
  .dots { display: flex; gap: 4px; margin-right: auto; }
  .dots i { width: 7px; height: 7px; border-radius: 50%; background: currentColor; opacity: 0.35; }
  .dots i.on { opacity: 1; }
  button { font: inherit; font-weight: 800; border: 0; border-radius: 10px; padding: 6px 12px; cursor: pointer; }
  .skip { background: none; color: inherit; text-decoration: underline; text-underline-offset: 3px; }
  .next { background: #fff; color: var(--accent-text, #1f5f33); }
  @keyframes pop { from { opacity: 0; scale: 0.9; } }
  @media (prefers-reduced-motion: reduce) { .tip { animation: none; } }
</style>
