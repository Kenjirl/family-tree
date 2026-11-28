export function foldText(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

export function matchesQuery(value: string, query: string): boolean {
  const q = foldText(query);
  return q === '' || foldText(value).includes(q);
}

const collator = new Intl.Collator('id', { sensitivity: 'base', numeric: true });

export function compareNames(a: string, b: string): number {
  return collator.compare(a, b);
}
