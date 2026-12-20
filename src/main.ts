import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { store } from './lib/store.svelte';

store.init();

export default mount(App, { target: document.getElementById('app')! });
