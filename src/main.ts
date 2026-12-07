import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';
import { native } from './lib/platform';
import { listenNotificationClicks } from './lib/notify';
// Tôt : l'invite d'installation du navigateur n'arrive qu'une fois
import './lib/install.svelte';

const app = mount(App, { target: document.getElementById('app')! });

listenNotificationClicks();

// Hors ligne : service worker (seulement sur le site publié ; l'appli embarque déjà ses fichiers)
if (import.meta.env.PROD && !native && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

export default app;
