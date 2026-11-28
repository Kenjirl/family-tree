import { compareNames, foldText } from './text';
import type { FamilyTree, Person } from './types';

export function sameClan(a: string | undefined, b: string | undefined): boolean {
  return !!a && !!b && foldText(a) === foldText(b);
}

/** Distinct marga, A–Z; spelling variants differing only in case/accents count once. */
export function listClans(tree: FamilyTree): string[] {
  const seen = new Map<string, string>();
  for (const p of tree.persons) {
    if (p.clan && !seen.has(foldText(p.clan))) seen.set(foldText(p.clan), p.clan);
  }
  return [...seen.values()].sort(compareNames);
}

/** Marga of the most recently added person that has one. */
export function lastUsedClan(tree: FamilyTree): string | null {
  for (let i = tree.persons.length - 1; i >= 0; i--) {
    const clan = tree.persons[i]!.clan;
    if (clan) return clan;
  }
  return null;
}

export interface ClanChoices {
  recent: string | null;
  others: string[];
}

/** `pending`: marga typed in the open form but not saved yet; offered too, without duplicates. */
export function clanChoices(tree: FamilyTree, pending: (string | null)[] = []): ClanChoices {
  const recent = lastUsedClan(tree);
  const all = listClans(tree);
  for (const clan of pending) if (clan && !all.some((c) => sameClan(c, clan))) all.push(clan);
  return { recent, others: all.sort(compareNames).filter((c) => !sameClan(c, recent ?? undefined)) };
}

/** Split persons into those with `clan` and the rest, both A–Z by name. */
export function groupByClan<T extends Pick<Person, 'name' | 'clan'>>(
  items: T[],
  clan: string | undefined,
): { same: T[]; others: T[] } {
  const byName = (a: T, b: T) => compareNames(a.name, b.name);
  const same = clan ? items.filter((p) => sameClan(p.clan, clan)) : [];
  const others = clan ? items.filter((p) => !sameClan(p.clan, clan)) : items.slice();
  return { same: same.sort(byName), others: others.sort(byName) };
}
