<script lang="ts">
  import { friendState, profilesWithBouille, type ProfileWithBouille } from '../../social/api';
  import { auth } from '../../social/auth.svelte';
  import { dayKey, daysLeft, hoursLeft, themeName, themeOf, weekKey } from '../../social/challenges';
  import { settings } from '../../lib/settings.svelte';
  import { href } from '../../lib/router.svelte';
  import { t } from '../../lib/i18n/t.svelte';
  import PlayerAvatar from '../../components/PlayerAvatar.svelte';

  /**
   * Colonne de droite des pages sociales sur grand écran : défi de la semaine, mes amis, raccourcis pour dessiner.
   * Masquée sous 1100 px (le contenu principal garde toute la largeur).
   */
  const theme = themeOf(weekKey());
  const daily = themeOf(dayKey());
  let friends = $state<ProfileWithBouille[] | null>(null);
  $effect(() => {
    if (!auth.userId) return;
    friendState()
      .then((fs) => profilesWithBouille(fs.friends.slice(0, 8).map((f) => f.id)))
      .then((list) => (friends = list.sort((a, b) => a.username.localeCompare(b.username))))
      .catch(() => (friends = []));
  });
  const shortcuts = [
    { href: href('draw'), label: 'home.draw.title', icon: '✏️' },
    { href: href('shared'), label: 'home.shared.title', icon: '🖼️' },
    { href: href('games'), label: 'home.games.title', icon: '🎲' },
  ] as const;
</script>

<aside class="aside" aria-label={t('aside.label')}>
  <a class="card challenge" href="#/c/defis">
    <small>{t('ch.thisWeek')}</small>
    <b>{theme.icon} {themeName(theme, settings.locale)}</b>
    <span class="muted">{t('ch.left', { n: String(daysLeft()) })}</span>
    <span class="go">{t('ch.participate')} →</span>
  </a>
  <a class="card challenge day" href="#/c/defis">
    <small>⚡ {t('ch.today')}</small>
    <b>{daily.icon} {themeName(daily, settings.locale)}</b>
    <span class="muted">{t('ch.todayHint', { n: String(hoursLeft()) })}</span>
  </a>

  {#if auth.userId}
    <section class="card">
      <h2>{t('nav.friends')}</h2>
      {#if friends === null}<p class="muted">…</p>
      {:else if !friends.length}<p class="muted">{t('aside.noFriends')}</p>
      {:else}
        <ul class="friends">
          {#each friends as f (f.id)}
            <li><a href="#/u/{f.username}">
              <PlayerAvatar seed={f.id} url={f.avatar_url} bouille={f.bouille} size={36} />
              <span>{f.display_name || f.username}</span></a></li>
          {/each}
        </ul>
      {/if}
      <a class="more" href={href('friends')}>{t('aside.allFriends')}</a>
    </section>
  {/if}

  <section class="card">
    <h2>{t('aside.draw')}</h2>
    <div class="shortcuts">
      {#each shortcuts as s (s.href)}<a href={s.href}><span aria-hidden="true">{s.icon}</span>{t(s.label)}</a>{/each}
    </div>
  </section>
</aside>

<style>
  .aside { display: none; }
  @media (min-width: 1100px) {
    /* Colonnes bornées : un ami au nom très long ne doit pas élargir la colonne (ni la page) */
    .aside { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; align-content: start; position: sticky; top: 12px; }
  }
  .card { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; padding: 14px; border-radius: var(--radius); background: var(--surface); border: 1px solid var(--line); box-shadow: var(--shadow); color: inherit; text-decoration: none; }
  h2 { margin: 0 0 4px; font-size: 1rem; }
  .muted { margin: 0; color: var(--ink-soft); font-size: 0.85rem; }
  .challenge { background: #fff4cc; border-color: #f2d27a; color: #6b4a00; }
  .challenge small { font-weight: 700; }
  .challenge b { font-size: 1.1rem; }
  .challenge .muted { color: #7a5a10; }
  .challenge.day { background: #e3f1ff; border-color: #a9cdf5; color: #1d3f6b; }
  .challenge.day .muted { color: #2e5480; }
  .go { font-weight: 800; }
  .friends { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; }
  .friends a { display: flex; align-items: center; gap: 10px; padding: 4px 6px; border-radius: 10px; color: inherit; text-decoration: none; font-weight: 700; }
  .friends a:hover { background: var(--surface-2); }
  .friends span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .more { font-size: 0.85rem; color: var(--blue-text); }
  .shortcuts { display: grid; gap: 6px; }
  .shortcuts a { display: flex; gap: 10px; align-items: center; padding: 8px 10px; border-radius: 10px; background: var(--surface-2); color: inherit; text-decoration: none; font-weight: 700; }
</style>
