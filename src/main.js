import { createApp } from 'vue';
import App from './App.vue';
import './app.css';

createApp(App).mount('#app');

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  import('virtual:pwa-register').then(({ registerSW }) => {
    registerSW({ immediate: true });
  }).catch((error) => {
    console.warn('Offline app-shell registration unavailable:', error);
  });
}
