<script lang="ts" module>
  /**
   * Icônes du menu : une tache de couleur un peu décalée sous un trait d'encre, comme une impression mal calée.
   * Grille 24 × 24 ; `f` : tache, `d` : trait, `c` : couleur.
   */
  const NAV = {
    home: { c: '#ffb48f', f: 'M4.5 11L12 4.4L19.5 11V20H4.5Z', d: 'M2.6 11.6L12 3.4L21.4 11.6M5 9.8V20H19V9.8M9.8 20V14.4Q12 12.4 14.2 14.4V20' },
    feed: { c: '#9ad4f2', f: 'M3.6 7.4L10.6 6.8L11.4 17L4.4 17.6ZM13.2 7L20.2 7.6L19.4 17.8L12.8 17.2Z', d: 'M1.8 4.2Q12 8.6 22.2 4.2M4 7.6L10.4 7.2L11 17L4.6 17.4ZM13.6 7.2L20 7.8L19.4 17.6L13 17ZM7.2 4.6V8.4M16.8 4.6V8.6' },
    communities: { c: '#c9b8ff', f: 'M3 5.6Q3 3.6 5 3.6H14Q16 3.6 16 5.6V11Q16 13 14 13H8L4.6 16V13Q3 12.6 3 11Z', d: 'M5 3.4H14.2Q16.2 3.4 16.2 5.4V10.8Q16.2 12.8 14.2 12.8H8.4L4.8 16V12.8Q3 12.6 3 10.8V5.4Q3 3.4 5 3.4ZM18.4 9H19Q21 9 21 11V15.8Q21 17.4 19.4 17.7V20.8L15.8 17.8H11.4Q10 17.8 9.4 16.6M7 8.2V8.21M9.7 8.2V8.21M12.4 8.2V8.21' },
    friends: { c: '#ffd97a', f: 'M8.8 4.4A4 4 0 1 1 8.8 12.4A4 4 0 0 1 8.8 4.4ZM2.4 20.4Q2.6 14 8.8 14T15.2 20.4Z', d: 'M8.8 4A3.9 3.9 0 1 1 8.8 11.8A3.9 3.9 0 0 1 8.8 4ZM2.2 20.2Q2.4 14.4 8.8 14.4T15.4 20.2ZM15.4 4.6A3.7 3.7 0 0 1 15.4 11.4M17.8 14.8Q21.6 15.8 21.8 20.2' },
    messages: { c: '#a8e0a0', f: 'M3 6H21V19H3Z', d: 'M4.4 5H19.6Q21 5 21 6.4V17.6Q21 19 19.6 19H4.4Q3 19 3 17.6V6.4Q3 5 4.4 5ZM3.4 6.2L10.6 12.6Q12 13.8 13.4 12.6L20.6 6.2' },
    notifications: { c: '#ffc94a', f: 'M6 17Q7 15 7 10.6Q7 5.4 12 5.4T17 10.6Q17 15 19.4 17Z', d: 'M4.6 16.8Q6.6 15 6.6 10.6Q6.6 5 12 5T17.4 10.6Q17.4 15 19.4 16.8ZM12 5V3.2M9.8 19.2Q12 22 14.2 19.2' },
    gallery: { c: '#ffa9c6', f: 'M4 5.4H21V20H4Z', d: 'M3.4 4.6H20.6V19.4H3.4ZM3.8 16.4L8.8 11L12.6 15L15.4 12.6L20.4 17M15.8 8.4V8.41' },
    settings: { c: '#b9d3dd', f: 'M12 4.2A8 8 0 1 1 12 20.2A8 8 0 0 1 12 4.2Z', d: 'M10.3 3.2H13.7L14.3 5.9L16.3 7L18.9 6.1L20.6 9L18.6 10.9V13.1L20.6 15L18.9 17.9L16.3 17L14.3 18.1L13.7 20.8H10.3L9.7 18.1L7.7 17L5.1 17.9L3.4 15L5.4 13.1V10.9L3.4 9L5.1 6.1L7.7 7L9.7 5.9ZM12 9.2A2.8 2.8 0 1 1 12 14.8A2.8 2.8 0 0 1 12 9.2Z' },
    shared: { c: '#9ad4f2', f: 'M3.4 4.4H20.6V16.4H3.4Z', d: 'M3.2 3.8H20.8V16H3.2ZM8.4 16L6.6 21M15.6 16L17.4 21M6.4 11.8Q8.6 6.6 10.6 10T14.4 11T17.6 7.6' },
    games: { c: '#c9b8ff', f: 'M4 4.4H20V20H4Z', d: 'M5.8 3.8H18.2Q20.2 3.8 20.2 5.8V18.2Q20.2 20.2 18.2 20.2H5.8Q3.8 20.2 3.8 18.2V5.8Q3.8 3.8 5.8 3.8ZM8.4 8.4V8.41M15.6 8.4V8.41M12 12V12.01M8.4 15.6V15.61M15.6 15.6V15.61' },
    moderation: { c: '#a8e0a0', f: 'M12 3.4L20 6.4V12Q19.6 18.6 12 21.4Q4.4 18.6 4 12V6.4Z', d: 'M12 2.8L20 5.8V11.8Q19.6 18.4 12 21.2Q4.4 18.4 4 11.8V5.8ZM8.6 11.8L11.2 14.4L15.6 9.4' },
    back: { c: 'transparent', f: '', d: 'M8.8 14.4L4 9.6L8.8 4.8M4.4 9.6H14.4A5.2 5.2 0 0 1 14.4 20H11' },
    draw: { c: '#ffd257', f: 'M4 20L5.2 14.8L15.6 4.4L19.6 8.4L9.2 18.8Z', d: 'M3.6 20.4L5 14.8L15.6 4.2Q17 3 18.4 4.4L19.6 5.6Q21 7 19.8 8.4L9.2 19ZM13.4 6.6L17.4 10.6M5 14.8L9.2 19' },
    more: { c: 'transparent', f: '', d: 'M5 12V12.01M12 12V12.01M19 12V12.01' },
  };
  export type NavIconName = keyof typeof NAV;
</script>

<script lang="ts">
  let { name, size = 28 }: { name: NavIconName; size?: number } = $props();
  const i = $derived(NAV[name]);
</script>

<svg class="navicon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
  {#if i.f}<path class="fill" d={i.f} fill={i.c} transform="translate(1.1 1)" />{/if}
  <path d={i.d} fill="none" stroke="currentColor" stroke-width={name === 'more' ? 3 : 1.9} stroke-linecap="round" stroke-linejoin="round" />
</svg>

<style>
  .navicon { display: block; overflow: visible; transition: transform 0.15s; }
  /* La nuit, les taches sont moins vives sous le trait clair */
  :global(:root[data-theme='dark']) .fill { opacity: 0.55; }
  @media (prefers-color-scheme: dark) { :global(:root:not([data-theme='light'])) .fill { opacity: 0.55; } }
</style>
