import './lib/sprache.ts';
import { mount } from 'svelte';
import './app.css';
import { tr } from '@mrt/shared';
import App from './App.svelte';
import { zurueckTasteEinrichten } from './lib/zurueck.ts';
import { autoSyncEinrichten } from './lib/auto-sync.svelte.ts';
import { sammlungenLaden } from './lib/sammlung.svelte.ts';
import { teilenEmpfangEinrichten } from './lib/import.svelte.ts';

zurueckTasteEinrichten();
autoSyncEinrichten();
void sammlungenLaden();
teilenEmpfangEinrichten();
document.title = tr('Rezepttabellen');
mount(App, { target: document.getElementById('app')! });
