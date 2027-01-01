import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ernaehrungVon, findeZeiten, formatMenge, kuehlschrankTreffer, leseRezeptYaml, normalisiere, rateKategorie, rezeptZuYaml, setzeSprache, skaliereHinweis, skaliereMenge, tr, zutatAusZeile } from './index.ts';

describe('Englisch', () => {
  beforeEach(() => setzeSprache('en'));
  afterEach(() => setzeSprache('de'));

  it('Einheiten', () => {
    expect(formatMenge(0.25, 'TL')).toBe('¼ tsp');
    expect(formatMenge(2, 'EL')).toBe('2 tbsp');
    expect(formatMenge(0.375, 'TL')).toBe('⅜ tsp');
    expect(formatMenge(0.3333, 'Tasse')).toBe('⅓ cup');
    expect(formatMenge(1.5, 'Tasse')).toBe('1 ½ cups');
    expect(formatMenge(1, 'Tasse')).toBe('1 cup');
    expect(formatMenge(3, 'Zehe')).toBe('3 cloves');
    expect(formatMenge(2.25, 'kg')).toBe('2.25 kg');
    expect(formatMenge(null, 'nach Geschmack')).toBe('to taste');
  });
  it('Tassen skalieren auf Messbecher-Stufen', () => {
    expect(formatMenge(skaliereMenge(1 / 3, 'Tasse', 2), 'Tasse')).toBe('⅔ cup');
    expect(formatMenge(skaliereMenge(0.75, 'Tasse', 2), 'Tasse')).toBe('1 ½ cups');
    expect(skaliereMenge(0.9999, 'Tasse', 1.0001)).toBe(1);
    expect(formatMenge(skaliereMenge(0.25, 'TL', 0.5), 'TL')).toBe('⅛ tsp');
  });
  it('Zeitangaben', () => {
    const sek = (t: string) => findeZeiten(t).filter((x) => x.sekunden).map((x) => x.sekunden);
    expect(sek('bake at 350°F, 30 to 40 min')).toEqual([2400]);
    expect(sek('rest 10 minutes, then chill 2 hours')).toEqual([600, 7200]);
    expect(sek('simmer half an hour')).toEqual([1800]);
    expect(sek('sear 45 seconds per side')).toEqual([45]);
    expect(sek('add a handful of mint')).toEqual([]);
  });
  it('Zutatenzeilen', () => {
    expect(zutatAusZeile('1 1/2 cups all-purpose flour, sifted')).toMatchObject({ menge: 1.5, einheit: 'Tasse', name: 'All-purpose flour', hinweis: 'sifted' });
    expect(zutatAusZeile('8 ounces cream cheese')).toMatchObject({ menge: 8, einheit: 'oz', name: 'Cream cheese' });
    // früher ×10, weil „c…“ als Zentiliter galt
    expect(zutatAusZeile('2 cloves garlic')).toMatchObject({ menge: 2, einheit: 'Zehe' });
    expect(zutatAusZeile('2 cans tomatoes')).toMatchObject({ menge: 2, einheit: 'Dose' });
    expect(zutatAusZeile('20 cl cream')).toMatchObject({ menge: 200, einheit: 'ml' });
    expect(zutatAusZeile('2 tablespoons olive oil')).toMatchObject({ menge: 2, einheit: 'EL' });
  });
  it('Einzahl und Mehrzahl sind derselbe Artikel', () => {
    for (const [a, b] of [['onions', 'large onion'], ['tomatoes', 'ripe tomato'], ['berries', 'berry'], ['eggs', 'large egg'], ['fresh basil leaves', 'basil leaf']])
      expect(normalisiere(a), `${a} / ${b}`).toBe(normalisiere(b));
  });
  it('Kategorien', () => {
    const erwartet: Record<string, string> = {
      'black pepper': 'Gewürze', 'bell pepper': 'Frisch', 'peanut butter': 'Vorratsschrank', 'unsalted butter': 'Kühlschrank', 'coconut milk': 'Vorratsschrank',
      'large eggs': 'Kühlschrank', 'olive oil': 'Öl & Essig', 'baking soda': 'Vorratsschrank', 'chicken stock': 'Vorratsschrank', 'chicken thighs': 'Kühlschrank',
      'yellow onion': 'Frisch', 'all-purpose flour': 'Vorratsschrank', 'frozen peas': 'Tiefkühl', 'table salt': 'Gewürze', eggplant: 'Frisch', 'red wine': 'Getränke',
    };
    expect(Object.fromEntries(Object.keys(erwartet).map((k) => [k, rateKategorie(k)]))).toEqual(erwartet);
  });
  it('Ernährung und Kühlschrank', () => {
    expect(ernaehrungVon(['Vegetarian'])).toBe('Vegetarisch');
    expect(ernaehrungVon(['Dinner', 'Chicken'])).toBe('Fleisch');
    expect(kuehlschrankTreffer(['scallions', 'eggplant'], ['green onion', 'egg']).map((t) => t.begriff)).toEqual(['green onion']);
  });
  it('unbekannte Texte bleiben lesbar', () => expect(tr('Gibt es nicht {0}', 3)).toBe('Gibt es nicht 3'));
});

describe('Vorbereitung', () => {
  it('bleibt beim Speichern erhalten und ist optional', () => {
    const yaml = `id: 7d5b6a52-8a0c-4f0e-9c3e-5b1f6a7c1e01\ntitel: T\nportionen: 1\nvorbereitung:\n  - Preheat oven to 350°F\nzutaten:\n  - { id: a, menge: 1, einheit: oz, name: butter }\nschritte:\n  - { id: s1, text: melt, nimmt: [ a ] }\n`;
    const r = leseRezeptYaml(yaml);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.rezept.vorbereitung).toEqual(['Preheat oven to 350°F']);
    const zurueck = leseRezeptYaml(rezeptZuYaml(r.rezept));
    expect(zurueck.ok && zurueck.rezept.vorbereitung).toEqual(['Preheat oven to 350°F']);
    const ohne = leseRezeptYaml(yaml.replace(/vorbereitung:\n.*\n/, ''));
    expect(ohne.ok && ohne.rezept.vorbereitung).toBeUndefined();
  });
});

describe('Hinweis umrechnen', () => {
  it('Gewichte wachsen mit, Gebinde, Stückangaben und Maße nicht', () => {
    expect(skaliereHinweis('250 g', undefined, 2)).toBe('500 g');
    expect(skaliereHinweis('1 shot; 60 mL', 'EL', 0.5)).toBe('1 shot; 30 mL');
    expect(skaliereHinweis('2,5 ml', 'TL', 3)).toBe('7,5 ml');
    expect(skaliereHinweis('400 g', 'Dose', 2)).toBe('400 g');
    expect(skaliereHinweis('150 g each', undefined, 2)).toBe('150 g each');
    expect(skaliereHinweis('in 2 cm Würfeln', 'g', 2)).toBe('in 2 cm Würfeln');
  });
});
