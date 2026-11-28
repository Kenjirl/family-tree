import { h } from '../dom';
import { cls } from '../forms';
import { openModal } from './modal';

export type UnsavedChoice = 'export' | 'continue' | 'cancel';

export interface UnsavedOptions {
  action: string;
  canExport: boolean;
}

export function unsavedDialog(options: UnsavedOptions): Promise<UnsavedChoice> {
  return new Promise((resolve) => {
    let choice: UnsavedChoice = 'cancel';
    const pick = (value: UnsavedChoice) => () => {
      choice = value;
      modal.close();
    };
    const modal = openModal({
      title: 'Pohon belum diekspor',
      onClose: () => resolve(choice),
      body: h(
        'p',
        { class: 'text-sm text-stone-600' },
        `Pohon saat ini belum diekspor. Perubahan yang belum diekspor akan hilang jika Anda lanjut ${options.action}.`,
      ),
      actions: [
        h('button', { class: cls.secondary, attrs: { type: 'button' }, on: { click: pick('cancel') } }, 'Batal'),
        h(
          'button',
          { class: cls.danger, attrs: { type: 'button' }, on: { click: pick('continue') } },
          'Lanjutkan tanpa ekspor',
        ),
        h(
          'button',
          {
            class: cls.primary,
            attrs: {
              type: 'button',
              'data-autofocus': options.canExport,
              disabled: !options.canExport,
              title: options.canExport ? undefined : 'Ekspor data belum tersedia di versi ini',
            },
            on: { click: pick('export') },
          },
          'Ekspor dulu',
        ),
      ],
    });
  });
}
