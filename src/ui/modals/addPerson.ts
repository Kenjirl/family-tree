import { newPersonId } from '../../model/ids';
import { addPerson } from '../../model/ops';
import { focusPerson, tryApply, type AppContext } from '../context';
import { h } from '../dom';
import { cls, DATE_PLACEHOLDER, errorBox, field, genderSelect, textInput } from '../forms';
import { clanField } from '../pickers';
import { toast } from '../toast';
import { openModal } from './modal';

export function openAddPersonModal(ctx: AppContext): void {
  const name = textInput({ placeholder: 'Nama lengkap', 'data-autofocus': true });
  const clan = clanField(() => ctx.store.tree, undefined);
  const gender = genderSelect();
  const birth = textInput({ placeholder: DATE_PLACEHOLDER });
  const death = textInput({ placeholder: DATE_PLACEHOLDER });
  const notes = h('textarea', { class: cls.input, attrs: { rows: 2 } });
  const error = errorBox();

  const save = () => {
    const tree = ctx.store.tree;
    const id = newPersonId(new Set(tree.persons.map((p) => p.id)));
    const message = tryApply(ctx.store, (t) =>
      addPerson(t, {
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
    toast(`${name.value.trim()} ditambahkan.`);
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
    field('Nama', name),
    field('Marga', clan.element),
    field('Jenis kelamin', gender),
    h('div', { class: 'grid grid-cols-2 gap-3' }, field('Tanggal lahir', birth), field('Tanggal wafat', death)),
    field('Catatan', notes),
    error.element,
    h('button', { class: 'hidden', attrs: { type: 'submit', tabindex: -1, 'aria-hidden': 'true' } }),
  );

  const modal = openModal({
    title: 'Tambah orang',
    body: form,
    actions: [
      h('button', { class: cls.secondary, attrs: { type: 'button' }, on: { click: () => modal.close() } }, 'Batal'),
      h('button', { class: cls.primary, attrs: { type: 'button' }, on: { click: save } }, 'Simpan'),
    ],
  });
}
