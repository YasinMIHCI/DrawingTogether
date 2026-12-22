<script lang="ts">
  import { untrack } from 'svelte';
  import { settings } from '../lib/settings.svelte';
  import { t } from '../lib/i18n/t.svelte';
  import Avatar from './Avatar.svelte';
  import PlayerAvatar from './PlayerAvatar.svelte';

  /**
   * « Tu joues en tant que … » en une ligne : la Bouille sert d'avatar, le pseudo se modifie sur place.
   * Sans Bouille, un visage rapide reste possible (replié) en attendant d'en créer une.
   * `invalid` : le pseudo manque au moment de rejoindre / créer (le champ est mis en avant).
   */
  let { invalid = false }: { invalid?: boolean } = $props();
  let input = $state<HTMLInputElement>();
  const hasNick = $derived(settings.nickname.trim().length > 0);
  // Le champ reste ouvert pendant la saisie : il ne se replie qu'avec Entrée ou en le quittant
  let editing = $state(untrack(() => settings.nickname.trim().length === 0));
  const open = $derived(editing || !hasNick);

  $effect(() => {
    if (!invalid) return;
    editing = true;
    queueMicrotask(() => input?.focus());
  });
  function done() {
    if (settings.nickname.trim()) editing = false;
  }
</script>

<section class="identity" class:invalid class:closed={!open}>
  <a class="face" href="#/bouille" aria-label={settings.bouille ? t('bou.edit') : t('bou.create')}>
    <PlayerAvatar avatar={settings.avatar} url={settings.avatarUrl} bouille={settings.bouille} size={48} />
  </a>
  {#if open}
    <label class="nick">
      <span>{t('id.nickname')}</span>
      <input id="nickname" bind:this={input} type="text" maxlength="20" autocomplete="nickname" placeholder={t('profile.nicknamePlaceholder')}
        bind:value={settings.nickname} aria-invalid={invalid && !hasNick} onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), done())} onblur={done} />
    </label>
  {:else}
    <p class="who">{t('id.playingAs')} <b>{settings.nickname}</b></p>
    <button type="button" class="link" onclick={() => ((editing = true), queueMicrotask(() => input?.focus()))}>{t('id.change')}</button>
  {/if}
  <a class="bq" href="#/bouille">{settings.bouille ? t('bou.edit') : t('bou.create')}</a>
  {#if !settings.bouille}
    <details class="quick">
      <summary>{t('id.quickFace')}</summary>
      <div class="avatars">
        {#each Array.from({ length: 12 }, (_, i) => i) as i (i)}
          <button type="button" class:selected={settings.avatar === i} aria-pressed={settings.avatar === i} aria-label="{t('profile.avatar')} {i + 1}"
            onclick={() => (settings.avatar = i)}><Avatar id={i} size={36} /></button>
        {/each}
      </div>
    </details>
  {/if}
</section>

<style>
  .identity {
    display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 4px 12px;
    padding: 10px 14px; border-radius: var(--radius); background: var(--surface); border: 1px solid var(--line); box-shadow: var(--shadow);
  }
  .identity.invalid { border-color: var(--danger); box-shadow: 0 0 0 3px rgba(180, 47, 34, 0.15); }
  .face { display: block; line-height: 0; }
  .closed .face { grid-row: 1 / span 2; }
  .nick { display: grid; gap: 2px; min-width: 0; }
  .nick span { font-size: 0.8rem; font-weight: 700; color: var(--ink-soft); }
  input { font: inherit; color: var(--ink); padding: 8px 10px; border: 2px solid var(--line); border-radius: 10px; background: var(--surface-2); min-width: 0; }
  .invalid input { border-color: var(--danger); }
  .who { margin: 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .who b { font-weight: 800; }
  .link { justify-self: start; grid-column: 2; min-height: 32px; padding: 0 8px 0 0; border: 0; background: none; font: inherit; font-size: 0.85rem; color: var(--blue-text); text-decoration: underline; cursor: pointer; }
  .bq { display: inline-flex; align-items: center; min-height: 40px; grid-column: 3; grid-row: 1 / span 2; font-size: 0.85rem; font-weight: 700; color: var(--accent-text); text-decoration: none; padding: 8px 10px; border-radius: 10px; background: var(--green-soft); white-space: nowrap; }
  .quick { grid-column: 1 / -1; font-size: 0.85rem; color: var(--ink-soft); }
  .quick summary { cursor: pointer; min-height: 40px; align-content: center; }
  .avatars { display: grid; grid-template-columns: repeat(auto-fill, minmax(44px, 1fr)); gap: 4px; margin-top: 6px; }
  .avatars button { display: grid; place-items: center; padding: 3px; border: 2px solid transparent; border-radius: 10px; background: none; cursor: pointer; min-width: 0; }
  .avatars button.selected { border-color: var(--accent); background: var(--surface-2); }
  @media (max-width: 420px) {
    .identity { grid-template-columns: auto minmax(0, 1fr); }
    .bq { grid-column: 2; grid-row: auto; justify-self: start; padding: 0 12px; }
  }
</style>
