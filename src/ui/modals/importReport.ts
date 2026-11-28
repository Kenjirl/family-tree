import type { ImportReport } from '../../io/import';
import { formatIssue, type Issue } from '../../model/validate';
import { h } from '../dom';
import { cls } from '../forms';
import { openModal } from './modal';
import { t } from '../../i18n';

const MAX_SHOWN = 100;

function issueList(title: string, issues: Issue[], tone: 'error' | 'warning'): HTMLElement | null {
  if (issues.length === 0) return null;
  const color = tone === 'error' ? 'border-red-200 bg-red-50 text-red-800' : 'border-amber-200 bg-amber-50 text-amber-900';
  const shown = issues.slice(0, MAX_SHOWN);
  return h(
    'section',
    { class: 'flex flex-col gap-1', attrs: { 'aria-label': title } },
    h('h3', { class: 'text-sm font-semibold text-stone-800' }, `${title} (${issues.length})`),
    h(
      'ul',
      { class: `max-h-56 list-disc overflow-y-auto rounded-md border py-2 pr-3 pl-7 text-sm ${color}` },
      ...shown.map((issue) => h('li', { class: 'py-0.5' }, formatIssue(issue))),
      issues.length > MAX_SHOWN && h('li', { class: 'list-none italic' }, t('report.more', { n: issues.length - MAX_SHOWN })),
    ),
  );
}

export function importReportDialog(report: ImportReport): Promise<boolean> {
  return new Promise((resolve) => {
    let confirmed = false;
    const hasErrors = report.errors.length > 0;
    const summary = hasErrors
      ? t('report.cannotImport', { source: report.sourceName })
      : t('report.ready', { source: report.sourceName, persons: report.stats.persons, relations: report.stats.relations });

    const modal = openModal({
      title: t(hasErrors ? 'report.failedTitle' : 'report.title'),
      wide: true,
      onClose: () => resolve(confirmed),
      body: h(
        'div',
        { class: 'flex flex-col gap-4' },
        h('p', { class: 'text-sm text-stone-600' }, summary),
        issueList(t('report.errors'), report.errors, 'error'),
        issueList(t(hasErrors ? 'report.warnings' : 'report.warningsOk'), report.warnings, 'warning'),
      ),
      actions: hasErrors
        ? [h('button', { class: cls.primary, attrs: { type: 'button', 'data-autofocus': true }, on: { click: () => modal.close() } }, t('common.close'))]
        : [
            h('button', { class: cls.secondary, attrs: { type: 'button' }, on: { click: () => modal.close() } }, t('common.cancel')),
            h(
              'button',
              {
                class: cls.primary,
                attrs: { type: 'button', 'data-autofocus': true },
                on: {
                  click: () => {
                    confirmed = true;
                    modal.close();
                  },
                },
              },
              t('report.import'),
            ),
          ],
    });
  });
}
