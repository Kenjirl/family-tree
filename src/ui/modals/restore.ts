import { h } from '../dom';
import { cls } from '../forms';
import { openModal } from './modal';
import { locale, t } from '../../i18n';

export interface RestoreInfo {
  title: string;
  changedAt: string;
  personCount: number;
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function restoreDialog(info: RestoreInfo): Promise<boolean> {
  return new Promise((resolve) => {
    let choice = true;
    const modal = openModal({
      title: t('restore.title'),
      onClose: () => resolve(choice),
      body: h(
        'div',
        { class: 'flex flex-col gap-2 text-sm text-stone-600' },
        h(
          'p',
          {},
          t('restore.text'),
          h('strong', { class: 'text-stone-900' }, info.title),
          t('restore.meta', { n: info.personCount, date: formatDateTime(info.changedAt) }),
        ),
        h(
          'p',
          { class: 'text-xs text-stone-500' },
          t('restore.note'),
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
          t('restore.startNew'),
        ),
        h(
          'button',
          { class: cls.primary, attrs: { type: 'button', 'data-autofocus': true }, on: { click: () => modal.close() } },
          t('common.continue'),
        ),
      ],
    });
  });
}
