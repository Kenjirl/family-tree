import { lifespan } from '../graph/toCytoscape';
import { clanChoices, groupByClan } from '../model/clans';
import type { Candidate } from '../model/relatives';
import type { FamilyTree } from '../model/types';
import { createCombobox, type ComboGroup, type ComboOption, type Combobox } from './combobox';
import { t } from '../i18n';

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
    label: t('clan.label'),
    placeholder: t('clan.placeholder'),
    value: value ?? null,
    allowCustom: !options.filter,
    customLabel: (text) => t('clan.addNew', { text }),
    emptyText: t(options.filter ? 'clan.noMatch' : 'clan.none'),
    onChange: options.onChange,
    getGroups: () => {
      const { recent, others } = clanChoices(tree(), options.pending?.() ?? []);
      const option = (clan: string): ComboOption => ({ value: clan, label: clan });
      const groups: ComboGroup[] = [];
      if (recent) groups.push({ label: t('clan.recent'), recommended: true, options: [option(recent)] });
      if (others.length > 0) groups.push({ label: t('clan.all'), options: others.map(option) });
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
    label: t('person.pick'),
    placeholder: t('person.pickPlaceholder'),
    emptyText: t('person.noMatch'),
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
      if (same.length > 0) groups.push({ label: t('clan.badgeTitle', { clan: selectedClan ?? '' }), recommended: true, options: same.map(option) });
      groups.push({ label: t(same.length > 0 ? 'person.groupOthers' : 'person.groupAll'), options: others.map(option) });
      return groups;
    },
  });
}
