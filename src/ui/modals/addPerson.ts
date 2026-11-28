import { newPersonId } from '../../model/ids';
import { addPerson } from '../../model/ops';
import { focusPerson, tryApply, type AppContext } from '../context';
import { h } from '../dom';
import { cls, DATE_PLACEHOLDER, errorBox, field, genderSelect, textInput } from '../forms';
import { clanField } from '../pickers';
import { toast } from '../toast';
import { openModal } from './modal';
import { t } from '../../i18n';

export function openAddPersonModal(ctx: AppContext): void {
  const name = textInput({ placeholder: t('field.fullName'), 'data-autofocus': true });
  const clan = clanField(() => ctx.store.tree, undefined);
  const gender = genderSelect();
  const birth = textInput({ placeholder: DATE_PLACEHOLDER });
  const death = textInput({ placeholder: DATE_PLACEHOLDER });
  const notes = h('textarea', { class: cls.input, attrs: { rows: 2 } });
  const error = errorBox();

  const save = () => {
    const tree = ctx.store.tree;
    const id = newPersonId(new Set(tree.persons.map((p) => p.id)));
    const message = tryApply(ctx.store, (tree) =>
      addPerson(tree, {
        id,
        name: name.value,
        clan: clan.value ?? clan.input.value,
        gender: gender.value as 'L' | 'P' | 'X',
        birthDate: birth.value,
        deathDate: death.value,
        notes: notes.value,
      }),
    );
    error.show(message);
    if (message) return;
    modal.close();
    focusPerson(ctx, id);
    toast(t('person.added', { name: name.value.trim() }));
  };

  const form = h(
    'form',
    {
      class: 'flex flex-col gap-3',
      on: {
        submit: (event) => {
          event.preventDefault();
          save();
        },
      },
    },
    field(t('field.name'), name),
    field(t('clan.label'), clan.element),
    field(t('field.gender'), gender),
    h('div', { class: 'grid grid-cols-2 gap-3' }, field(t('field.birthDate'), birth), field(t('field.deathDate'), death)),
    field(t('field.notes'), notes),
    error.element,
    h('button', { class: 'hidden', attrs: { type: 'submit', tabindex: -1, 'aria-hidden': 'true' } }),
  );

  const modal = openModal({
    title: t('sidebar.add'),
    body: form,
    actions: [
      h('button', { class: cls.secondary, attrs: { type: 'button' }, on: { click: () => modal.close() } }, t('common.cancel')),
      h('button', { class: cls.primary, attrs: { type: 'button' }, on: { click: save } }, t('common.save')),
    ],
  });
}
