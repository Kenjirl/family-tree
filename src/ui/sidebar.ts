import { lifespan } from '../graph/toCytoscape';
import { compareNames, matchesQuery } from '../model/text';
import { avatar, clanBadge } from './avatar';
import { focusPerson, type AppContext } from './context';
import { clear, h } from './dom';
import { cls } from './forms';
import { icon } from './icons';
import { openAddPersonModal } from './modals/addPerson';
import { t } from '../i18n';

export function createSidebar(ctx: AppContext): HTMLElement {
  const search = h('input', {
    class: `${cls.input} pl-9`,
    attrs: { type: 'search', placeholder: t('sidebar.search'), 'aria-label': t('sidebar.searchLabel') },
    on: { input: () => render() },
  });
  const searchBox = h(
    'div',
    { class: 'relative' },
    h('span', { class: 'pointer-events-none absolute inset-y-0 left-3 flex items-center text-stone-400' }, icon('search', 16)),
    search,
  );
  const count = h('span', { class: 'rounded-full bg-stone-200/70 px-2 py-0.5 text-[11px] font-medium text-stone-600 tabular-nums' });
  const list = h('ul', {
    class: 'scroll-thin -mx-1.5 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-1.5 pb-2',
    attrs: { 'aria-label': t('sidebar.listLabel') },
  });

  const emptyNote = (text: string) => h('li', { class: 'px-2 py-6 text-center text-sm text-stone-400' }, text);

  const SELECTED = ['bg-white', 'font-medium', 'text-stone-900', 'ring-1', 'ring-brand-600/30'];
  const UNSELECTED = ['text-stone-700', 'hover:bg-white/70', 'hover:text-stone-900'];
  const rows = new Map<string, HTMLButtonElement>();
  let shownSelected: string | null = null;
  const styleRow = (id: string | null, selected: boolean) => {
    const row = id ? rows.get(id) : undefined;
    if (!row) return;
    row.classList.remove(...(selected ? UNSELECTED : SELECTED));
    row.classList.add(...(selected ? SELECTED : UNSELECTED));
    if (selected) row.setAttribute('aria-current', 'true');
    else row.removeAttribute('aria-current');
  };
  const renderSelection = () => {
    styleRow(shownSelected, false);
    shownSelected = ctx.selection.id;
    styleRow(shownSelected, true);
  };

  const render = () => {
    const tree = ctx.store.tree;
    rows.clear();
    const persons = tree.persons
      .filter((p) => matchesQuery(p.name, search.value) || (!!p.clan && matchesQuery(p.clan, search.value)))
      .sort((a, b) => compareNames(a.name, b.name));
    count.textContent = search.value.trim() ? `${persons.length}/${tree.persons.length}` : String(tree.persons.length);
    clear(list);
    if (tree.persons.length === 0) {
      list.appendChild(emptyNote(t('sidebar.empty')));
      return;
    }
    if (persons.length === 0) {
      list.appendChild(emptyNote(t('sidebar.noMatch')));
      return;
    }
    const fragment = document.createDocumentFragment();
    for (const person of persons) {
      const years = lifespan(person);
      const row = h(
            'button',
            {
              class: 'flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition-colors',
              attrs: { type: 'button' },
              on: {
                click: () => {
                  focusPerson(ctx, person.id);
                  if (ctx.drawer.value === 'left') ctx.drawer.set(null);
                },
              },
            },
            avatar(person),
            h(
              'span',
              { class: 'flex min-w-0 flex-1 items-center gap-1.5' },
              h('span', { class: 'truncate' }, person.name),
              person.clan && clanBadge(person.clan),
            ),
            years && h('span', { class: 'shrink-0 text-xs text-stone-400 tabular-nums' }, years),
          );
      rows.set(person.id, row);
      styleRow(person.id, false);
      fragment.appendChild(h('li', {}, row));
    }
    list.appendChild(fragment);
    shownSelected = null;
    renderSelection();
  };

  let renderedPersons = ctx.store.tree.persons;
  ctx.store.subscribe((tree) => {
    if (tree.persons === renderedPersons) return;
    renderedPersons = tree.persons;
    render();
  });
  ctx.selection.subscribe(renderSelection);
  render();

  return h(
    'aside',
    {
      class: 'w-[85vw] max-w-xs shrink-0 flex-col gap-3 border-r border-stone-200 bg-stone-50 px-3 pt-3 md:w-72 md:max-w-none',
      attrs: { 'aria-label': t('sidebar.label') },
    },
    h(
      'button',
      { class: `${cls.primary} w-full`, attrs: { type: 'button' }, on: { click: () => openAddPersonModal(ctx) } },
      icon('plus', 16),
      t('sidebar.add'),
    ),
    searchBox,
    h('div', { class: 'flex items-center justify-between px-1 pt-1' }, h('h2', { class: cls.sectionTitle }, t('pane.members')), count),
    list,
  );
}
