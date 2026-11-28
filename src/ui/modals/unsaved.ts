import { h } from '../dom';
import { cls } from '../forms';
import { openModal } from './modal';
import { t } from '../../i18n';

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
      title: t('unsaved.title'),
      onClose: () => resolve(choice),
      body: h(
        'p',
        { class: 'text-sm text-stone-600' },
        t('unsaved.text', { action: options.action }),
      ),
      actions: [
        h('button', { class: cls.secondary, attrs: { type: 'button' }, on: { click: pick('cancel') } }, t('common.cancel')),
        h(
          'button',
          { class: cls.danger, attrs: { type: 'button' }, on: { click: pick('continue') } },
          t('unsaved.discard'),
        ),
        h(
          'button',
          {
            class: cls.primary,
            attrs: {
              type: 'button',
              'data-autofocus': options.canExport,
              disabled: !options.canExport,
              title: options.canExport ? undefined : t('unsaved.exportUnavailable'),
            },
            on: { click: pick('export') },
          },
          t('unsaved.exportFirst'),
        ),
      ],
    });
  });
}
