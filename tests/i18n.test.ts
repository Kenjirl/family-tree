import { afterEach, describe, expect, it } from 'vitest';
import { DICTIONARIES, setLang, t } from '../src/i18n';
import { createEmptyTree, setTitle } from '../src/model/ops';

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('i18n dictionaries', () => {
  afterEach(() => setLang('id'));

  it('has every key in both languages, with the same placeholders and no empty text', () => {
    const { id, en } = DICTIONARIES;
    expect(Object.keys(en).sort()).toEqual(Object.keys(id).sort());
    for (const key of Object.keys(id) as (keyof typeof id)[]) {
      expect(id[key].trim(), key).not.toBe('');
      expect(en[key].trim(), key).not.toBe('');
      expect(placeholders(en[key]), key).toEqual(placeholders(id[key]));
    }
  });

  it('fills placeholders and follows the chosen language', () => {
    expect(t('person.added', { name: 'Ani' })).toBe('Ani ditambahkan.');
    setLang('en');
    expect(t('person.added', { name: 'Ani' })).toBe('Ani added.');
    const tree = createEmptyTree({ now: '2024-01-01T00:00:00Z', appVersion: 'test' });
    expect(() => setTitle(tree, ' ')).toThrow('The tree title cannot be empty.');
  });
});
