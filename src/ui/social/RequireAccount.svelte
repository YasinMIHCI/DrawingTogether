<script lang="ts">
  import type { Snippet } from 'svelte';
  import { auth } from '../../social/auth.svelte';
  import { href } from '../../lib/router.svelte';
  import { t } from '../../lib/i18n/t.svelte';
  import type { Key } from '../../lib/i18n/i18n.svelte';
  import { settings } from '../../lib/settings.svelte';
  import { parseBouille, randomBouille, seeded } from '../../bouille/model';
  import ServerDown from './ServerDown.svelte';
  import BouilleImg from '../../components/BouilleImg.svelte';

  type Topic = 'feed' | 'communities' | 'friends' | 'messages' | 'notifications';

  /**
   * Affiche le contenu seulement si l'on est connecté. Sinon, plutôt qu'une impasse : ce que l'écran apporte,
   * comment créer un compte (gratuit, sans e-mail) et un chemin pour continuer sans compte.
   * `heading` : titre de page (h1) quand la page n'en a pas en dehors de ce bloc.
   */
  let { children, topic, heading }: { children: Snippet; topic?: Topic; heading?: string } = $props();

  const title = $derived<Key>(topic ? `guest.${topic}.title` : 'guest.title');
  const text = $derived<Key>(topic ? `guest.${topic}.text` : 'social.needAccount');
  // Ma Bouille entourée de deux passants : on se voit déjà avec des amis
  const mine = $derived(parseBouille(settings.bouille));
  const trio = $derived([randomBouille(seeded(1002)), mine ?? randomBouille(seeded(1000)), randomBouille(seeded(1005))]);
</script>

{#if !auth.ready}
  <p class="muted">…</p>
{:else if auth.down && !auth.profile}
  {#if heading}<h1 class="band">{heading}</h1>{/if}
  <ServerDown />
{:else if !auth.userId}
  {#if heading}<h1 class="band">{heading}</h1>{/if}
  <section class="guest card">
    <div class="trio" aria-hidden="true">
      {#each trio as b, i (i)}<span class="head" class:mid={i === 1}><BouilleImg bouille={b} view="head" expr={i === 1 ? 'happy' : 'neutral'} yaw={(1 - i) * 0.35} w={72} h={72} /></span>{/each}
    </div>
    <h2>{t(title)}</h2>
    <p class="muted">{t(text)}</p>
    <p class="free">{t('guest.free')}</p>
    <div class="actions">
      <a class="btn primary" href="#/account/signup">{t('guest.signup')}</a>
      <a class="btn" href={href('account')}>{t('acc.signin')}</a>
    </div>
    <a class="without" href={href('shared')}>{t('guest.without')}</a>
  </section>
{:else}
  {@render children()}
{/if}

<style>
  .guest { display: grid; justify-items: center; gap: 10px; text-align: center; padding: 22px 18px; }
  .trio { display: flex; align-items: flex-end; justify-content: center; margin-bottom: 2px; }
  .head { width: 64px; height: 64px; margin: 0 -6px; }
  .head.mid { width: 84px; height: 84px; z-index: 1; }
  .head :global(img), .head :global(svg) { width: 100%; height: 100%; }
  h2 { margin: 0; font-size: 1.25rem; }
  .guest .muted { max-width: 42ch; }
  .free { margin: 0; font-size: 0.85rem; font-weight: 700; color: var(--accent-text); }
  .actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 4px; }
  .without { display: inline-flex; align-items: center; min-height: 44px; font-size: 0.9rem; color: var(--ink-soft); }
</style>
