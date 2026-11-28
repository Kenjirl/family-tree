import { h } from '../dom';
import { cls } from '../forms';
import { openModal } from './modal';

export interface RestoreInfo {
  title: string;
  changedAt: string;
  personCount: number;
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function restoreDialog(info: RestoreInfo): Promise<boolean> {
  return new Promise((resolve) => {
    let choice = true;
    const modal = openModal({
      title: 'Lanjutkan pohon terakhir?',
      onClose: () => resolve(choice),
      body: h(
        'div',
        { class: 'flex flex-col gap-2 text-sm text-stone-600' },
        h(
          'p',
          {},
          'Ada pohon yang tersimpan otomatis di browser ini: ',
          h('strong', { class: 'text-stone-900' }, info.title),
          ` (${info.personCount} orang, diubah ${formatDateTime(info.changedAt)}).`,
        ),
        h(
          'p',
          { class: 'text-xs text-stone-500' },
          'Jika memilih "Mulai baru", simpanan lama baru tertimpa setelah Anda mengubah pohon baru.',
        ),
      ),
      actions: [
        h(
          'button',
          {
            class: cls.secondary,
            attrs: { type: 'button' },
            on: {
              click: () => {
                choice = false;
                modal.close();
              },
            },
          },
          'Mulai baru',
        ),
        h(
          'button',
          { class: cls.primary, attrs: { type: 'button', 'data-autofocus': true }, on: { click: () => modal.close() } },
          'Lanjutkan',
        ),
      ],
    });
  });
}
