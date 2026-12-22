<script lang="ts">
  // 12 avatars dessinés (6 animaux × 2 expressions), ou l'avatar importé du compte (photo / dessin).
  let { id, size = 56, url = null }: { id: number; size?: number; url?: string | null } = $props();
  const INK = '#2a1a14';
  /** Couleur, ombre, reflet ; ce qui dépasse de la tête (dessous) ; détails du visage (dessus). Grille 64 × 64. */
  const ANIMALS = [
    // Renard
    { c: '#ff8a5c', s: '#e2643a', behind: '<path d="M9 30L10 6Q22 9 29 18ZM55 30L54 6Q42 9 35 18Z"/><path d="M14 20L14.6 12Q20 14 23 17ZM50 20L49.4 12Q44 14 41 17Z" fill="#5b3021" stroke="none"/>', over: '<path d="M8.4 39Q22 36 32 47Q42 36 55.6 39Q53 58 32 58.6Q11 58 8.4 39Z" fill="#fff3e4" stroke="none"/>', nose: '<path d="M28.6 42.4H35.4L32 46.4Z" fill="#2a1a14"/>' },
    // Grenouille
    { c: '#5ccbb5', s: '#36a08d', behind: '<circle cx="18" cy="16" r="10"/><circle cx="46" cy="16" r="10"/>', over: '', nose: '' },
    // Poussin
    { c: '#ffd257', s: '#eda92c', behind: '<path d="M27 14Q21 3 30 5Q31 1 35 6Q43 3 37 14Z"/>', over: '', nose: '<path d="M25.6 42Q32 36.4 38.4 42Q32 48 25.6 42Z" fill="#ff8a3d" stroke-width="2.2"/>' },
    // Chat
    { c: '#93a4ff', s: '#6b7ce0', behind: '<path d="M10 30L9 8L26 16ZM54 30L55 8L38 16Z"/><path d="M14.6 22L14 14L21 18ZM49.4 22L50 14L43 18Z" fill="#ffc4da" stroke="none"/>', over: '<path d="M27 14L28.6 20M32 12.6V19.4M37 14L35.4 20M5 38L12 39.4M5 45L12 44M59 38L52 39.4M59 45L52 44" fill="none" stroke-width="2.2"/>', nose: '<path d="M29.4 41H34.6L32 44Z" fill="#ff8fb4" stroke-width="1.8"/>' },
    // Lapin
    { c: '#ffb0cf', s: '#ec7fac', behind: '<path d="M20 26Q8 4 18 2T29 20ZM44 26Q56 4 46 2T35 20Z"/><path d="M20.6 18Q15 7 18.6 6.4T25 18ZM43.4 18Q49 7 45.4 6.4T39 18Z" fill="#fff0f5" stroke="none"/>', over: '', nose: '<path d="M29.4 41H34.6L32 44Z" fill="#e8568c" stroke-width="1.8"/>' },
    // Dragon
    { c: '#86cf6c', s: '#5aa945', behind: '<path d="M14 24L10 8L25 15ZM50 24L54 8L39 15Z" fill="#fff1c9"/><path d="M26 15L32 3L38 15Z" fill="#ffd257"/>', over: '<path d="M22 56Q32 44 42 56Q32 61 22 56Z" fill="#d9f2b8" stroke="none"/>', nose: '<path d="M29.6 41.6V41.7M34.4 41.6V41.7" stroke-width="3"/>' },
  ];
  const a = $derived(ANIMALS[id % ANIMALS.length]);
  const frog = $derived(id % ANIMALS.length === 1);
  const happy = $derived(Math.floor(id / ANIMALS.length) % 2 === 0);
  let broken = $state(false);
</script>

{#if url && !broken}
  <img src={url} alt="" width={size} height={size} style:width="{size}px" style:height="{size}px" onerror={() => (broken = true)} />
{:else}
  {@const ex = frog ? 14 : 11}
  {@const ey = frog ? 17 : 33}
  <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" fill={a.c} stroke={INK} stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">
    {@html a.behind}
    <path d="M32 12Q57 12 57 37Q57 60 32 60Q7 60 7 37Q7 12 32 12Z" />
    <path d="M55.6 32Q58 58.6 32 58.6Q17 58.6 11 50Q28 57 42 50Q53 44 55.6 32Z" fill={a.s} stroke="none" />
    {@html a.over}
    <path d="M14 30Q16 20 25 17" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="3" />
    {#if frog}<circle cx="18" cy="16" r="6.4" fill="#fff" stroke="none" /><circle cx="46" cy="16" r="6.4" fill="#fff" stroke="none" />{/if}
    <ellipse cx="14.6" cy="43" rx="4" ry="2.6" fill="#ff5f6d" fill-opacity=".45" stroke="none" /><ellipse cx="49.4" cy="43" rx="4" ry="2.6" fill="#ff5f6d" fill-opacity=".45" stroke="none" />
    <g stroke="none" fill={INK}><ellipse cx={32 - ex} cy={ey} rx="4" ry="4.8" /><ellipse cx={32 + ex} cy={ey} rx="4" ry="4.8" /></g>
    <g stroke="none" fill="#fff"><circle cx={33.4 - ex} cy={ey - 1.9} r="1.6" /><circle cx={33.4 + ex} cy={ey - 1.9} r="1.6" /></g>
    {@html a.nose}
    {#if happy}
      <path d={frog ? 'M20 41Q32 52 44 41' : 'M26 47.4Q32 53 38 47.4'} fill="none" />
    {:else}
      <path d={frog ? 'M24 42H40Q40 53 32 53T24 42Z' : 'M27.4 48H36.6Q36.6 55.6 32 55.6T27.4 48Z'} fill="#8e2f35" stroke-width="2.2" />
    {/if}
  </svg>
{/if}

<style>
  img { border-radius: 50%; object-fit: cover; display: block; background: #fff; }
</style>
