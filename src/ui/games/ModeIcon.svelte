<script lang="ts">
  import type { ModeId } from '../../games/modes';
  import { STICKER_INK as INK } from '../common/stickers';
  /** Illustrations des modes de jeu, dans le style des autocollants (trait d'encre, aplat, une ombre). Grille 64 × 64. */
  let { mode, size = 64 }: { mode: ModeId; size?: number } = $props();
</script>

{#snippet pencil(x: number, y: number, r: number, c: string, dark: string)}
  <g transform="translate({x} {y}) rotate({r})">
    <path d="M-4.6 -8.4L0 0L4.6 -8.4Z" fill="#f6d9ab" /><path d="M-1.6 -2.9L0 0L1.6 -2.9Z" fill={INK} />
    <path d="M-4.6 -25H4.6V-8.4H-4.6Z" fill={c} /><path d="M1.6 -24H3.6V-9.4H1.6Z" fill={dark} stroke="none" />
    <path d="M-4.6 -25V-28Q-4.6 -30.6 0 -30.6T4.6 -28V-25Z" fill="#ff93a4" />
  </g>
{/snippet}

<svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke={INK} stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
  {#if mode === 'classic'}
    <path d="M9 9H40Q46 9 46 15V29Q46 35 40 35H23L14 43V35H9Q3 35 3 29V15Q3 9 9 9Z" fill="#fffdf7" />
    <path d="M4.3 26Q5 33.6 9 33.7H40Q44.8 33.6 44.7 27Q42 30.6 38 30.6H11Q6 30.6 4.3 26Z" fill="#e6ddcb" stroke="none" />
    <path d="M12 18H36M12 25H27" stroke="#8a6df0" stroke-width="3.4" />
    {@render pencil(33, 58, 42, '#ffc94a', '#e39d21')}
  {:else if mode === 'story'}
    <path d="M4 14L32 18L60 14V54L32 59L4 54Z" fill="#ff7a59" /><path d="M8 11Q22 7 32 15V54Q22 46 8 50Z" fill="#fffdf7" /><path d="M56 11Q42 7 32 15V54Q42 46 56 50Z" fill="#fff1d2" />
    <path d="M32 17V52Q38 46.6 45 46.6V10.6Q37 11 32 17Z" fill="#ead9b4" stroke="none" />
    <path d="M13 20Q20 18 27 22M13 27Q20 25 27 29M13 34Q18 32.6 22 34.4" stroke="#8b7d72" stroke-width="2.6" />
    <path d="M47 20L49 25L54 25.6L50.4 29L51.4 34L47 31.4L42.6 34L43.6 29L40 25.6L45 25Z" fill="#ffd257" stroke-width="2" />
  {:else if mode === 'flipbook'}
    <path d="M17 13L55 8L58 45L20 50Z" fill="#c9d4ff" /><path d="M12 16L51 12L54 49L14 53Z" fill="#e8edff" /><path d="M7 18H47V56H7Z" fill="#fffdf7" /><path d="M8.3 50H45.7V54.7H8.3Z" fill="#e6ddcb" stroke="none" />
    <path d="M12 26V26.1M12 34V34.1M12 42V42.1M12 50V50.1" stroke-width="3.6" />
    <circle cx="32" cy="33" r="8" fill="#ff7a59" /><path d="M39.4 34A7 7 0 0 1 27 38.4Q34 40 39.4 34Z" fill="#dd5438" stroke="none" />
    <path d="M18 28H21M17 34H20M18 40H21" stroke="#ff7a59" />
  {:else if mode === 'corpse'}
    <path d="M14 4H50V22L46 21L42 23L38 21L34 23L30 21L26 23L22 21L18 23L14 22Z" fill="#fffdf7" /><path d="M14 25L18 26L22 24L26 26L30 24L34 26L38 24L42 26L46 24L50 25V41L46 40L42 42L38 40L34 42L30 40L26 42L22 40L18 42L14 41Z" fill="#ffe08a" /><path d="M14 44L18 45L22 43L26 45L30 43L34 45L38 43L42 45L46 43L50 44V60H14Z" fill="#a9e3da" />
    <path d="M24 22Q22 9 32 9T40 22" fill="#ffb48f" /><path d="M29 15V15.1M35 15V15.1" stroke-width="3" />
    <path d="M25 25V41M39 25V41M25 30L18 35M39 30L46 35" stroke="#8a6df0" stroke-width="3.4" /><path d="M27 45V52Q21 52 21 56H28M37 45V52Q43 52 43 56H36" stroke="#1d8b7c" stroke-width="3.2" />
  {:else if mode === 'scribble'}
    <path d="M5 9H55V55H5Z" fill="#fffdf7" /><path d="M6.3 49H53.7V53.7H6.3Z" fill="#e6ddcb" stroke="none" />
    <path d="M12 40C18 20 26 20 24 32S34 46 38 30S50 20 48 34" stroke="#8a6df0" stroke-width="5" />
    <path d="M52 2L54.6 8.6L61.4 9.4L56.4 14L57.6 20.8L52 17.4L46.4 20.8L47.6 14L42.6 9.4L49.4 8.6Z" fill="#ffd257" />
  {:else if mode === 'atelier'}
    <path d="M22 44L13 60M42 44L51 60M32 44V56" stroke-width="6.4" /><path d="M22 44L13 60M42 44L51 60M32 44V56" stroke="#c98d55" stroke-width="2.4" />
    <path d="M7 8H57V42H7Z" fill="#fffdf7" /><path d="M11 12H53V38H11Z" fill="#a9dcf5" stroke-width="1.8" /><circle cx="43" cy="19" r="3.8" fill="#ffd257" stroke="none" />
    <path d="M12 31L23 21L32 29L38 25L52 33V37H12Z" fill="#5ac3b4" stroke="none" /><path d="M12 35Q30 28 52 35V37H12Z" fill="#2f9c8d" stroke="none" />
    <path d="M5 42H59V48H5Z" fill="#dba56c" />
  {:else if mode === 'guess'}
    <path d="M5 16H45V54H5Z" fill="#fffdf7" /><path d="M6.3 48.6H43.7V52.7H6.3Z" fill="#e6ddcb" stroke="none" />
    <path d="M12 41Q14 27 22 29T32 25" stroke="#3fa7e0" stroke-width="4.6" />
    {@render pencil(33, 39, 34, '#4fb53a', '#35902a')}
    <path d="M37 3H54Q61 3 61 10V20Q61 27 54 27H52L45 34V27H37Q30 27 30 20V10Q30 3 37 3Z" fill="#ffd257" />
    <path d="M41.4 12Q41.6 7.6 45.8 7.6T50 11.6Q49.8 14.4 45.8 15.6V17.4M45.8 21.6V21.7" stroke-width="3.2" />
  {:else if mode === 'fusion'}
    <circle cx="22" cy="25" r="17" fill="#ffd257" /><path d="M42 8A17 17 0 1 1 42 42A17 17 0 0 1 32 38.8A17 17 0 0 0 32 11.2A17 17 0 0 1 42 8Z" fill="#7fd8ea" /><path d="M32 11.2A17 17 0 0 1 32 38.8A17 17 0 0 1 32 11.2Z" fill="#8fd36f" />
    <path d="M16 22V22.1M48 22V22.1" stroke-width="4.4" /><path d="M14 30Q18 34 22 31M50 30Q46 34 42 31" />
    <path d="M29 43H35V50H40L32 60L24 50H29Z" fill="#ff7a59" />
  {:else}
    <path d="M5 8H59V48H5Z" fill="#fffdf7" /><path d="M6.3 42.4H57.7V46.7H6.3Z" fill="#e6ddcb" stroke="none" />
    <path d="M11 34Q19 12 29 28" stroke="#ff7a59" stroke-width="5" /><path d="M29 28Q37 42 45 18" stroke="#3fa7e0" stroke-width="5" />
    {@render pencil(20, 60, -34, '#ff7a59', '#dd5438')}{@render pencil(45, 60, 30, '#3fa7e0', '#2479b0')}
  {/if}
</svg>
