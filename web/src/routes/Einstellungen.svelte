<script lang="ts">
  import { tr } from '@mrt/shared';
  import { SPRACHEN, sprache, type Sprache } from '@mrt/shared';
  import { spracheWaehlen } from '../lib/sprache.ts';
  import { istApp, geraeteStore } from '../lib/app.ts';
  import { einstellungen } from '../lib/einstellungen.ts';
  import type { SyncErgebnis } from '../lib/storage/device-store.ts';
  import { hochladen } from '../lib/foto-warteschlange.svelte.ts';
  import { vorratLaden } from '../lib/vorrat.svelte.ts';
  import { sammlungenLaden } from '../lib/sammlung.svelte.ts';
  import { appVersion, updatePruefen } from '../lib/app-update.svelte.ts';

  void updatePruefen();

  let serverUrl = $state(einstellungen.serverUrl);
  let passwort = $state(einstellungen.passwort);
  let laeuft = $state(false);
  let ergebnis = $state<SyncErgebnis | null>(null);
  let fehler = $state('');
  let ausstehend = $state(geraeteStore?.ausstehend ?? 0);
  let gespeichert = $state(false);

  function speichern() {
    einstellungen.serverUrl = serverUrl;
    einstellungen.passwort = passwort;
    serverUrl = einstellungen.serverUrl;
    gespeichert = true;
    setTimeout(() => (gespeichert = false), 1500);
  }

  async function sync() {
    speichern();
    if (!geraeteStore || !serverUrl) return;
    laeuft = true;
    fehler = '';
    ergebnis = null;
    try {
      ergebnis = await geraeteStore.synchronisieren(einstellungen.serverUrl, passwort);
      void hochladen();
      void vorratLaden();
      void sammlungenLaden();
      window.dispatchEvent(new Event('sync-fertig'));
    } catch (e) {
      fehler = tr('Server nicht erreichbar oder Fehler: {0}', (e as Error).message);
    } finally {
      laeuft = false;
      ausstehend = geraeteStore.ausstehend;
    }
  }
</script>

<div class="seite-rand inhalt">
  <section class="karte">
    <label>{tr('Sprache')}
      <select value={sprache()} onchange={(e) => spracheWaehlen(e.currentTarget.value as Sprache)}>
        {#each Object.entries(SPRACHEN) as [wert, name] (wert)}<option value={wert}>{name}</option>{/each}
      </select>
    </label>
  </section>
  {#if istApp}
    <h1>{tr('Synchronisieren')}</h1>
    <p class="leise">{tr('Alle Rezepte liegen offline auf diesem Handy. Im Heimnetz gleichst du sie mit dem Server ab, und zwar in beide Richtungen.')}</p>
    <section class="karte">
      <label>{tr('Server-Adresse')} <input type="url" bind:value={serverUrl} placeholder="http://192.168.1.10:8080" /></label>
      <label>{tr('Passwort (falls am Server gesetzt)')} <input type="password" bind:value={passwort} /></label>
      <div class="zeile">
        <button class="knopf primaer" onclick={sync} disabled={laeuft || !serverUrl}>{laeuft ? tr('Synchronisiere …') : `⇅ ${tr('Jetzt synchronisieren')}`}</button>
        <button class="knopf" onclick={speichern}>{tr('Speichern')}</button>
        {#if gespeichert}<span class="ok">✓ {tr('gespeichert')}</span>{/if}
      </div>
      <p class="leise">{tr('Lokale Änderungen, die noch nicht übertragen sind')}: <strong>{ausstehend}</strong> · {tr('Letzter Serverstand: Rev.')} {geraeteStore?.letzteServerRev ?? 0}</p>
      {#if ergebnis}
        <p class="ok">✓ {tr('{0} empfangen, {1} gesendet, {2} Vorrats- und {3} Listenänderungen', ergebnis.geladen, ergebnis.hochgeladen, ergebnis.vorrat, ergebnis.sammlungen)}{#if ergebnis.konflikte}, <span class="warn">{tr('{0} Konflikt(e): als „(Konflikt Handy)“ gespeichert', ergebnis.konflikte)}</span>{/if}</p>
        {#if ergebnis.fehler.length}<div class="fehlerbox"><ul>{#each ergebnis.fehler as f (f)}<li>{f}</li>{/each}</ul></div>{/if}
      {/if}
      {#if fehler}<div class="fehlerbox">{fehler}</div>{/if}
    </section>
    <section class="karte">
      <h2>App</h2>
      <p>Version <strong>{appVersion.name || '…'}</strong>{#if appVersion.code} ({appVersion.code}){/if}</p>
      {#if appVersion.update}
        <div class="zeile">
          <a class="knopf primaer" href={appVersion.update.url}>⤓ {tr('Version {0} installieren', appVersion.update.name)}</a>
        </div>
        <p class="leise">{tr('Der Browser lädt die Datei, danach fragt Android, ob die App aktualisiert werden soll. Deine Rezepte bleiben erhalten.')}</p>
      {:else if appVersion.geprueft}
        <p class="leise">{tr('Aktuell, der Server hat keine neuere Version.')}</p>
      {/if}
    </section>
    <p class="leise">{tr('Die Dateien liegen lesbar unter')} <code>Android/data/io.github.leostumpf.rezepttabellen/files/MyRecipetables/rezepte/</code> {tr('und sind z. B. per USB erreichbar.')}</p>
  {:else}
    <h1>{tr('Einstellungen')}</h1>
    <section class="karte">
      <h2>{tr('Sicherung')}</h2>
      <p>{tr('Alle Rezepte liegen als lesbare Dateien im Datenordner unter rezepte/ (je Rezept ein Ordner mit rezept.yaml, notizen.md und Bildern).')}</p>
      <p class="leise">{tr('Der Vorrat liegt in vorrat.sqlite, eine lesbare Kopie in vorrat-backup.json. Im ZIP-Export ist er als vorrat.json enthalten.')}</p>
      <a class="knopf" href="/api/export.zip">⤓ {tr('Alle Rezepte + Vorrat als ZIP herunterladen')}</a>
    </section>
    <section class="karte">
      <h2>{tr('Schreibschutz')}</h2>
      <p class="leise">{tr('Wenn am Server APP_PASSWORT gesetzt ist, wird es zum Speichern und Löschen benötigt.')}</p>
      <label>{tr('Passwort')} <input type="password" bind:value={passwort} /></label>
      <div class="zeile"><button class="knopf" onclick={speichern}>{tr('Speichern')}</button>{#if gespeichert}<span class="ok">✓ {tr('gespeichert')}</span>{/if}</div>
    </section>
  {/if}
</div>

<style>
  .inhalt {
    padding-bottom: 3rem;
    max-width: 700px;
  }
  h1 {
    font-family: var(--serif);
    margin: 1.2rem 0 0.4rem;
  }
  h2 {
    font-family: var(--serif);
    font-size: 1.15rem;
    margin: 0 0 0.5rem;
  }
  .karte {
    background: var(--flaeche);
    border-radius: 12px;
    box-shadow: var(--schatten);
    padding: 1rem;
    margin: 1rem 0;
    display: grid;
    gap: 0.8rem;
  }
  .leise {
    color: var(--text-leise);
    font-size: 0.9rem;
  }
  .zeile {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .ok {
    color: var(--ok);
  }
  .warn {
    color: var(--warn);
  }
  code {
    word-break: break-all;
  }
</style>
