<script lang="ts">
  import { locale, tr, einheitName } from '@mrt/shared';
  import { sprache } from '@mrt/shared';
  import { faktorAusMenge, formatMenge, skaliereMenge, type Zutat } from '@mrt/shared';
  import { zurueckSchliesst } from '../zurueck.ts';

  /** „Ich habe nur 250 g Nudeln“ → alle Mengen auf diese Zutat umrechnen. */
  let { zutat, faktor, onfaktor, onclose }: { zutat: Zutat; faktor: number; onfaktor: (f: number) => void; onclose: () => void } = $props();

  $effect(() => zurueckSchliesst(() => onclose()));

  const original = $derived(zutat.menge ?? 0);
  let eingabe = $state(String(skaliereMenge(zutat.menge, zutat.einheit, faktor) ?? '').replace('.', sprache() === 'en' ? '.' : ','));
  const wert = $derived(Number(eingabe.replace(',', '.')));
  const neuerFaktor = $derived(faktorAusMenge(wert, original));

  function uebernehmen(e: Event) {
    e.preventDefault();
    if (neuerFaktor) onfaktor(neuerFaktor);
    onclose();
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

<div class="hintergrund" role="presentation" onclick={onclose}></div>
<div class="dialog" role="dialog" aria-modal="true" aria-label={tr('Umrechnen auf {0}', zutat.name)}>
  <form onsubmit={uebernehmen}>
    <header>
      <div>
        <strong>{tr('Umrechnen auf {0}', zutat.name)}</strong>
        <p class="leise">{tr('Im Rezept: {0}. Alle anderen Mengen werden im gleichen Verhältnis angepasst.', formatMenge(zutat.menge, zutat.einheit))}</p>
      </div>
      <button type="button" class="zu" onclick={onclose} aria-label={tr('Schließen')}>✕</button>
    </header>
    <label class="zeile">
      <span>{tr('Ich habe')}</span>
      <!-- svelte-ignore a11y_autofocus -->
      <input type="text" inputmode="decimal" bind:value={eingabe} autofocus onfocus={(e) => e.currentTarget.select()} />
      <span>{einheitName(zutat.einheit ?? 'Stück', 2)}</span>
    </label>
    {#if neuerFaktor}
      <p class="leise">= {neuerFaktor.toLocaleString(locale(), { maximumFractionDigits: 2 })} × {tr('Rezept')}</p>
    {/if}
    <div class="knoepfe">
      {#if faktor !== 1}
        <button type="button" class="knopf" onclick={() => { onfaktor(1); onclose(); }}>{tr('Original')}</button>
      {/if}
      <button type="submit" class="knopf primaer" disabled={!neuerFaktor}>{tr('Umrechnen')}</button>
    </div>
  </form>
</div>

<style>
  .hintergrund {
    position: fixed;
    inset: 0;
    background: rgb(0 0 0 / 0.35);
    z-index: 40;
  }
  .dialog {
    position: fixed;
    z-index: 41;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: min(420px, calc(100vw - 32px));
    background: var(--flaeche);
    border-radius: 14px;
    box-shadow: 0 10px 40px rgb(0 0 0 / 0.3);
    padding: 1rem;
  }
  form {
    display: grid;
    gap: 0.8rem;
  }
  header {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
  }
  header p {
    margin: 0.2rem 0 0;
  }
  .zu {
    border: 0;
    background: none;
    font-size: 1.1rem;
    cursor: pointer;
    align-self: flex-start;
  }
  .leise {
    margin: 0;
    color: var(--text-leise);
    font-size: 0.85rem;
  }
  .zeile {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    font-size: 1rem;
    color: var(--text);
  }
  .zeile input {
    width: 7em;
    font-size: 1.1rem;
    text-align: right;
  }
  .knoepfe {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }
</style>
