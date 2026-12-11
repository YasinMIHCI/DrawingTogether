/**
 * Quelle image montrer pour un membre (module léger : utilisé aussi hors des pages sociales, sans charger Supabase).
 * L'adresse de l'avatar porte sa nature : « k=custom » (photo ou dessin importé) ou « k=bouille »
 * (simple capture de la Bouille, prise à l'enregistrement : jamais affichée quand les données de la Bouille sont là).
 */
export function customAvatar(url: string | null | undefined, hasBouille: boolean): string | null {
  if (!url) return null;
  if (url.includes('k=custom')) return url;
  if (url.includes('k=bouille')) return null;
  // Anciennes adresses (sans marque) : la Bouille si elle existe, sinon l'image
  return hasBouille ? null : url;
}
