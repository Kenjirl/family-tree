import type { ImportReport } from '../../io/import';
import { formatIssue, type Issue } from '../../model/validate';
import { h } from '../dom';
import { cls } from '../forms';
import { openModal } from './modal';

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
      issues.length > MAX_SHOWN && h('li', { class: 'list-none italic' }, `… dan ${issues.length - MAX_SHOWN} lainnya`),
    ),
  );
}

export function importReportDialog(report: ImportReport): Promise<boolean> {
  return new Promise((resolve) => {
    let confirmed = false;
    const hasErrors = report.errors.length > 0;
    const summary = hasErrors
      ? `${report.sourceName} tidak dapat diimpor. Perbaiki kesalahan berikut di file, lalu impor ulang.`
      : `${report.sourceName}: ${report.stats.persons} orang, ${report.stats.relations} relasi siap diimpor. Pohon yang sedang dibuka akan diganti.`;

    const modal = openModal({
      title: hasErrors ? 'Impor gagal' : 'Laporan impor',
      wide: true,
      onClose: () => resolve(confirmed),
      body: h(
        'div',
        { class: 'flex flex-col gap-4' },
        h('p', { class: 'text-sm text-stone-600' }, summary),
        issueList('Kesalahan', report.errors, 'error'),
        issueList(hasErrors ? 'Peringatan' : 'Peringatan (impor tetap bisa dilanjutkan)', report.warnings, 'warning'),
      ),
      actions: hasErrors
        ? [h('button', { class: cls.primary, attrs: { type: 'button', 'data-autofocus': true }, on: { click: () => modal.close() } }, 'Tutup')]
        : [
            h('button', { class: cls.secondary, attrs: { type: 'button' }, on: { click: () => modal.close() } }, 'Batal'),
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
              'Impor',
            ),
          ],
    });
  });
}
