<script lang="ts">
  import { t } from '../lib/i18n/t.svelte';
  import { backTarget } from '../lib/backTarget';
  import WhereIsTool from '../ui/common/WhereIsTool.svelte';

  /** « Où est l'outil X ? » en page (lien des Préférences) ; dans l'atelier, c'est une fenêtre. */
  const back = backTarget();
</script>

<main>
  <h1 class="band">{t('where.title')}</h1>
  <section><WhereIsTool /></section>
  <a href={back.hash}>← {t('nav.back')}</a>
</main>

<style>
  main { max-width: 720px; margin: 0 auto; padding: 8px 16px 32px; }
  section { background: var(--surface); border: 2px solid var(--line); border-radius: var(--radius); padding: 16px; margin-bottom: 16px; }
</style>
