import { h } from '../dom';
import { cls } from '../forms';
import { openModal } from './modal';
import { t } from '../../i18n';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const confirmClass = options.danger ? cls.dangerSolid : cls.primary;

    const modal = openModal({
      title: options.title,
      onClose: () => resolve(false),
      body: h('p', { class: 'text-sm text-stone-600' }, options.message),
      actions: [
        h(
          'button',
          {
            class: cls.secondary,
            attrs: { type: 'button' },
            on: { click: () => modal.close() },
          },
          options.cancelLabel ?? t('common.cancel'),
        ),
        h(
          'button',
          {
            class: confirmClass,
            attrs: { type: 'button', 'data-autofocus': true },
            on: {
              click: () => {
                resolve(true);
                modal.close();
              },
            },
          },
          options.confirmLabel ?? t('common.continue'),
        ),
      ],
    });
  });
}
