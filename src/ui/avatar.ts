import type { Person } from '../model/types';
import { h } from './dom';
import { theme } from './theme';
import { t } from '../i18n';

export function clanBadge(clan: string, size: 'sm' | 'md' = 'sm'): HTMLElement {
  return h(
    'span',
    {
      class: `inline-flex shrink-0 items-center rounded-full bg-brand-50 font-medium text-brand-800 ring-1 ring-brand-200 ring-inset ${
        size === 'md' ? 'px-2 py-0.5 text-xs' : 'px-1.5 py-px text-[10px]'
      }`,
      attrs: { title: t('clan.badgeTitle', { clan }) },
    },
    clan,
  );
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return (words[0]![0]! + words[words.length - 1]![0]!).toUpperCase();
}

export function avatar(person: Pick<Person, 'name' | 'gender' | 'deathDate'>, size: 'sm' | 'lg' = 'sm'): HTMLElement {
  const colors = theme.gender[person.gender];
  const el = h(
    'span',
    {
      class: `inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-1 ${
        size === 'lg' ? 'size-12 text-base' : 'size-7 text-[11px]'
      }`,
      attrs: { 'aria-hidden': 'true' },
    },
    initials(person.name),
  );
  el.style.backgroundColor = person.deathDate ? theme.deceasedFill : colors.fill;
  el.style.color = person.deathDate ? theme.textMuted : colors.ink;
  el.style.setProperty('--tw-ring-color', person.deathDate ? theme.deceasedBorder : colors.border);
  return el;
}
