// Enregistre la commande /dessin auprès de Discord (une fois, ou après un changement de la commande).
// Usage : DISCORD_APP_ID=… DISCORD_BOT_TOKEN=… node scripts/discord-register.mjs
const app = process.env.DISCORD_APP_ID;
const token = process.env.DISCORD_BOT_TOKEN;
if (!app || !token) {
  console.error('Donner DISCORD_APP_ID et DISCORD_BOT_TOKEN (Discord Developer Portal → ton application).');
  process.exit(1);
}
const COMMAND = {
  name: 'dessin',
  description: 'Start a DrawingTogether drawing game',
  description_localizations: { fr: 'Lancer une partie de dessin DrawingTogether' },
  type: 1,
  integration_types: [0, 1],
  contexts: [0, 1, 2],
};
const r = await fetch(`https://discord.com/api/v10/applications/${app}/commands`, {
  method: 'PUT',
  headers: { authorization: `Bot ${token}`, 'content-type': 'application/json' },
  body: JSON.stringify([COMMAND]),
});
console.log(r.status, await r.text());
