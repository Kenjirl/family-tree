import { lifespan } from '../graph/toCytoscape';
import { clanChoices, groupByClan } from '../model/clans';
import type { Candidate } from '../model/relatives';
import type { FamilyTree } from '../model/types';
import { createCombobox, type ComboGroup, type ComboOption, type Combobox } from './combobox';

export interface ClanFieldOptions {
  onChange?: (clan: string | null) => void;
  /** Marga typed elsewhere in the same form, not saved yet. */
  pending?: () => (string | null)[];
  /** Search filter: only existing marga, no "Tambah marga baru". */
  filter?: boolean;
}

/** Marga input: last used marga first (green), the rest A–Z, or type a new one. */
export function clanField(tree: () => FamilyTree, value: string | undefined, options: ClanFieldOptions = {}): Combobox {
  return createCombobox({
    label: 'Marga',
    placeholder: 'Pilih atau ketik marga',
    value: value ?? null,
    allowCustom: !options.filter,
    customLabel: (text) => `Tambah marga baru “${text}”`,
    emptyText: options.filter ? 'Tidak ada marga yang cocok.' : 'Belum ada marga. Ketik untuk menambah.',
    onChange: options.onChange,
    getGroups: () => {
      const { recent, others } = clanChoices(tree(), options.pending?.() ?? []);
      const option = (clan: string): ComboOption => ({ value: clan, label: clan });
      const groups: ComboGroup[] = [];
      if (recent) groups.push({ label: 'Terakhir dipakai', recommended: true, options: [option(recent)] });
      if (others.length > 0) groups.push({ label: 'Semua marga', options: others.map(option) });
      return groups;
    },
  });
}

/** Person picker: same marga first (green), everyone else after, both A–Z; invalid choices disabled. */
export function personField(
  tree: () => FamilyTree,
  candidates: () => Candidate[],
  clan: () => string | null,
  onChange?: (id: string | null) => void,
): Combobox {
  return createCombobox({
    label: 'Pilih orang',
    placeholder: 'Ketik nama untuk mencari',
    emptyText: 'Tidak ada orang yang cocok.',
    onChange,
    getGroups: () => {
      const byId = new Map(tree().persons.map((p) => [p.id, p]));
      const items = candidates().map((c) => ({ ...c, clan: byId.get(c.id)?.clan }));
      const option = (c: (typeof items)[number]): ComboOption => {
        const person = byId.get(c.id);
        return {
          value: c.id,
          label: c.name,
          badge: c.clan,
          hint: person ? lifespan(person) || undefined : undefined,
          disabledReason: c.reason,
        };
      };
      const selectedClan = clan() ?? undefined;
      const { same, others } = groupByClan(items, selectedClan);
      const groups: ComboGroup[] = [];
      if (same.length > 0) groups.push({ label: `Marga ${selectedClan}`, recommended: true, options: same.map(option) });
      groups.push({ label: same.length > 0 ? 'Lainnya' : 'Semua orang', options: others.map(option) });
      return groups;
    },
  });
}
