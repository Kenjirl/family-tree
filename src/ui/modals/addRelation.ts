import { parentsOf, spousesOf } from '../../graph/queries';
import { personName } from '../../model/rules';
import {
  addRelativesOp,
  relativeCandidates,
  type PersonRef,
  type RelativeOptions,
  type RelativeRole,
} from '../../model/relatives';
import type { Gender, ParentKind, SpouseStatus } from '../../model/types';
import { tryApply, type AppContext } from '../context';
import type { Combobox } from '../combobox';
import { h } from '../dom';
import { cls, errorBox, field, genderSelect, selectInput, textInput } from '../forms';
import { PARENT_KIND_LABELS, SPOUSE_STATUS_LABELS } from '../labels';
import { clanField, personField } from '../pickers';
import { toast } from '../toast';
import { openModal } from './modal';
import { t } from '../../i18n';


const MULTI: ReadonlySet<RelativeRole> = new Set(['child', 'sibling']);

const NO_CO_PARENT = '';

export function openAddRelationModal(ctx: AppContext, personId: string, role: RelativeRole): void {
  const tree = ctx.store.tree;
  const name = (id: string) => personName(tree, id);
  const self = tree.persons.find((p) => p.id === personId);
  if (!self) return;

  const optionControls: HTMLElement[] = [];
  let readOptions: () => RelativeOptions = () => ({});

  if (role === 'spouse') {
    const status = selectInput<SpouseStatus>(SPOUSE_STATUS_LABELS, 'married');
    optionControls.push(field(t('relation.status'), status));
    readOptions = () => ({ status: status.value as SpouseStatus });
  } else if (role === 'child' || role === 'parent') {
    const kind = selectInput<ParentKind>(PARENT_KIND_LABELS, 'biological');
    optionControls.push(field(t(role === 'child' ? 'relation.childKind' : 'relation.parentKind'), kind));
    const readKind = () => kind.value as ParentKind;

    if (role === 'child') {
      const spouses = spousesOf(tree, personId);
      let readCoParent: () => string | undefined = () => undefined;
      if (spouses.length === 1) {
        const only = spouses[0]!;
        const box = h('input', { class: 'size-4 accent-brand-600', attrs: { type: 'checkbox', checked: true } });
        optionControls.push(
          h('label', { class: 'flex items-center gap-2 text-sm text-stone-700' }, box, t('relation.alsoParent', { name: name(only) })),
        );
        readCoParent = () => (box.checked ? only : undefined);
      } else if (spouses.length > 1) {
        const choices: Record<string, string> = { [NO_CO_PARENT]: t('relation.noCoParent') };
        for (const s of spouses) choices[s] = name(s);
        const select = selectInput(choices, spouses[0]!);
        optionControls.push(field(t('relation.coParent'), select));
        readCoParent = () => select.value || undefined;
      }
      readOptions = () => ({ parentKind: readKind(), coParentId: readCoParent() });
    } else {
      const parents = parentsOf(tree, personId);
      let readSpouse = () => false;
      if (parents.length === 1) {
        const box = h('input', { class: 'size-4 accent-brand-600', attrs: { type: 'checkbox', checked: true } });
        optionControls.push(
          h('label', { class: 'flex items-center gap-2 text-sm text-stone-700' }, box, t('relation.spouseOfParent', { name: name(parents[0]!) })),
        );
        readSpouse = () => box.checked;
      }
      readOptions = () => ({ parentKind: readKind(), spouseOfExistingParent: readSpouse() });
    }
  } else {
    const parents = parentsOf(tree, personId);
    const hint =
      parents.length > 0
        ? t('relation.siblingViaParents', { parents: parents.map(name).join(` ${t('common.and')} `) })
        : t('relation.siblingManual', { name: self.name });
    optionControls.push(h('p', { class: 'text-xs text-stone-500' }, hint));
  }

  const defaultGender = (): Gender => {
    if (role === 'spouse') return self.gender === 'L' ? 'P' : self.gender === 'P' ? 'L' : 'X';
    if (role === 'parent') {
      const [p] = parentsOf(tree, personId);
      const g = p ? tree.persons.find((x) => x.id === p)?.gender : undefined;
      return g === 'L' ? 'P' : g === 'P' ? 'L' : 'X';
    }
    return 'X';
  };

  // Children and siblings usually share the marga; offer it as the default.
  const defaultClan = role === 'child' || role === 'sibling' ? self.clan : undefined;

  interface Row {
    element: HTMLElement;
    name: HTMLInputElement;
    clan: Combobox;
    gender: HTMLSelectElement;
    birth: HTMLInputElement;
  }
  const rows: Row[] = [];
  const rowList = h('div', { class: 'flex flex-col gap-3' });

  const addRow = (focus: boolean) => {
    const row: Row = {
      name: textInput({ placeholder: t('field.fullName'), 'aria-label': t('field.name') }),
      clan: clanField(() => ctx.store.tree, defaultClan, { pending: () => rows.map((r) => r.clan.value) }),
      gender: genderSelect(defaultGender(), { 'aria-label': t('field.gender') }),
      birth: textInput({ placeholder: t('field.birthYear'), 'aria-label': t('field.birthYear'), inputmode: 'numeric' }),
      element: h('div'),
    };
    row.element = h(
      'div',
      { class: `flex flex-col gap-2 ${rows.length > 0 ? 'border-t border-stone-100 pt-3' : ''}` },
      row.name,
      h('div', { class: 'grid grid-cols-2 gap-2 sm:grid-cols-[1fr_9rem_6.5rem]' }, h('div', { class: 'col-span-2 sm:col-span-1' }, row.clan.element), row.gender, row.birth),
    );
    rows.push(row);
    rowList.appendChild(row.element);
    if (focus) row.name.focus();
  };
  addRow(false);
  rows[0]!.name.setAttribute('data-autofocus', '');

  const newTab = h(
    'div',
    { class: 'flex flex-col gap-2' },
    rowList,
    MULTI.has(role) &&
      h(
        'button',
        { class: `${cls.outline} self-start`, attrs: { type: 'button' }, on: { click: () => addRow(true) } },
        t(role === 'child' ? 'relation.anotherChild' : 'relation.anotherSibling'),
      ),
  );

  // "Pilih yang sudah ada": persons with the chosen marga are offered first.
  let pickedId: string | null = null;
  const filterClan = clanField(() => ctx.store.tree, self.clan, { filter: true });
  filterClan.input.placeholder = t('relation.clanFilter');
  const picker = personField(
    () => ctx.store.tree,
    () => relativeCandidates(ctx.store.tree, personId, role, readOptions()),
    () => filterClan.value,
    (id) => (pickedId = id),
  );
  const revalidatePick = () => {
    if (!pickedId) return;
    const ok = relativeCandidates(ctx.store.tree, personId, role, readOptions()).some((c) => c.id === pickedId && c.reason === null);
    if (!ok) {
      pickedId = null;
      picker.setValue(null);
    }
  };
  for (const control of optionControls) control.addEventListener('change', revalidatePick);

  const existingTab = h(
    'div',
    { class: 'flex flex-col gap-3' },
    field(t('clan.label'), filterClan.element),
    field(capitalize(t(`role.${role}`)), picker.element),
  );

  let active: 'new' | 'existing' = 'new';
  const tabButton = (key: 'new' | 'existing', label: string) =>
    h('button', {
      class: 'flex-1 rounded-md px-3 py-1.5 text-sm font-medium',
      attrs: { type: 'button', role: 'tab' },
      on: { click: () => setTab(key) },
    }, label);
  const tabNew = tabButton('new', t('relation.tabNew'));
  const tabExisting = tabButton('existing', t('relation.tabExisting'));
  const setTab = (key: 'new' | 'existing') => {
    active = key;
    for (const [button, k] of [[tabNew, 'new'], [tabExisting, 'existing']] as const) {
      const on = k === key;
      button.setAttribute('aria-selected', String(on));
      button.className = `flex-1 rounded-md px-3 py-1.5 text-sm font-medium ${on ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'}`;
    }
    newTab.classList.toggle('hidden', key !== 'new');
    existingTab.classList.toggle('hidden', key !== 'existing');
    error.show(null);
    if (key === 'existing') {
      picker.input.focus();
    } else {
      rows[0]?.name.focus();
    }
  };

  const error = errorBox();

  const readRefs = (): PersonRef[] | string => {
    if (active === 'existing') {
      return pickedId ? [{ kind: 'existing', id: pickedId }] : t('relation.pickOne');
    }
    const filled = rows.filter((r) => r.name.value.trim() || r.birth.value.trim());
    const clanOf = (r: Row) => (r.clan.value ?? r.clan.input.value).trim() || undefined;
    if (filled.length === 0) return t('relation.fillName');
    return filled.map((r) => ({
      kind: 'new',
      person: { name: r.name.value, clan: clanOf(r), gender: r.gender.value as Gender, birthDate: r.birth.value.trim() || undefined },
    }));
  };

  const save = () => {
    const refs = readRefs();
    if (typeof refs === 'string') {
      error.show(refs);
      return;
    }
    const before = new Set(ctx.store.tree.persons.map((p) => p.id));
    const message = tryApply(ctx.store, addRelativesOp(personId, role, refs, readOptions()));
    error.show(message);
    if (message) return;
    modal.close();
    const added = ctx.store.tree.persons.filter((p) => !before.has(p.id)).map((p) => p.id);
    ctx.view?.reveal([personId, ...added, ...(pickedId && active === 'existing' ? [pickedId] : [])]);
    toast(
      refs.length > 1 && (role === 'child' || role === 'sibling')
        ? t('relation.addedMany', { n: refs.length, role: t(`rolePlural.${role}`) })
        : t('relation.addedOne', { role: capitalize(t(`role.${role}`)) }),
    );
  };

  const body = h(
    'form',
    {
      class: 'flex flex-col gap-4',
      on: {
        submit: (event) => {
          event.preventDefault();
          save();
        },
      },
    },
    h('div', { class: 'flex gap-1 rounded-lg bg-stone-100 p-1', attrs: { role: 'tablist' } }, tabNew, tabExisting),
    newTab,
    existingTab,
    optionControls.length > 0 && h('div', { class: 'flex flex-col gap-3 border-t border-stone-100 pt-3' }, ...optionControls),
    error.element,
    h('button', { class: 'hidden', attrs: { type: 'submit', tabindex: -1, 'aria-hidden': 'true' } }),
  );

  const modal = openModal({
    title: t('relation.addFor', { role: t(`role.${role}`), name: self.name }),
    body,
    wide: true,
    actions: [
      h('button', { class: cls.secondary, attrs: { type: 'button' }, on: { click: () => modal.close() } }, t('common.cancel')),
      h('button', { class: cls.primary, attrs: { type: 'button' }, on: { click: save } }, t('common.save')),
    ],
  });
  setTab('new');
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
