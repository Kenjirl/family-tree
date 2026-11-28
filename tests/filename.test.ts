import { describe, expect, it } from 'vitest';
import { exportFileName, slugify } from '../src/io/filename';

describe('export file names (§9)', () => {
  it('slug of the title + local date', () => {
    expect(exportFileName('Keluarga Ahmad', new Date(2026, 10, 26), 'xlsx')).toBe('keluarga-ahmad-2026-11-26.xlsx');
  });

  it('strips accents and symbols, falls back when empty', () => {
    expect(slugify('  Silsilah Bani Élias (1900–2000)! ')).toBe('silsilah-bani-elias-1900-2000');
    expect(slugify('???')).toBe('silsilah');
  });
});
