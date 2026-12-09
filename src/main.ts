import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';
import { native } from './lib/platform';
import { listenNotificationClicks } from './lib/notify';
import { registerServiceWorker } from './lib/update.svelte';
// Tôt : l'invite d'installation du navigateur n'arrive qu'une fois
import './lib/install.svelte';

const app = mount(App, { target: document.getElementById('app')! });

listenNotificationClicks();

// Hors ligne et mises à jour : service worker (seulement sur le site publié ; l'appli embarque déjà ses fichiers)
if (import.meta.env.PROD && !native && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => registerServiceWorker());
}

export default app;
