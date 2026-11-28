import type { FamilyTree, Gender, Person, Relation } from '../model/types';

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildBigTree(size = 500, seed = 42): FamilyTree {
  const random = rng(seed);
  const persons: Person[] = [];
  const relations: Relation[] = [];
  let relationCounter = 0;
  const rel = (r: Omit<Relation, 'id'>) => relations.push({ id: `r_${++relationCounter}`, ...r });
  const person = (gender: Gender, year: number): string => {
    const id = `p_${String(persons.length + 1).padStart(4, '0')}`;
    const p: Person = { id, name: `Orang ${persons.length + 1}`, gender, birthDate: String(year) };
    if (year < 1960 && random() < 0.6) p.deathDate = String(year + 50 + Math.floor(random() * 30));
    persons.push(p);
    return id;
  };

  const founderA = person('L', 1900);
  const founderB = person('P', 1903);
  rel({ type: 'spouse', from: founderA, to: founderB });
  const rootManual = person('L', 1898);
  rel({ type: 'sibling', from: rootManual, to: founderA });

  let couples: [string, string, number][] = [[founderA, founderB, 1900]];
  while (persons.length < size && couples.length > 0) {
    const next: [string, string, number][] = [];
    for (const [a, b, year] of couples) {
      const children = 1 + Math.floor(random() * 4);
      for (let i = 0; i < children && persons.length < size; i++) {
        const childYear = year + 22 + Math.floor(random() * 15);
        const child = person(random() < 0.5 ? 'L' : 'P', childYear);
        const adopted = random() < 0.05;
        rel({ type: 'parent', from: a, to: child, ...(adopted ? { kind: 'adopted' as const } : {}) });
        rel({ type: 'parent', from: b, to: child, ...(adopted ? { kind: 'adopted' as const } : {}) });
        if (persons.length < size && random() < 0.85) {
          const spouseGender: Gender = persons[persons.length - 1]!.gender === 'L' ? 'P' : 'L';
          const spouse = person(spouseGender, childYear + Math.floor(random() * 6) - 3);
          rel({ type: 'spouse', from: child, to: spouse, ...(random() < 0.08 ? { status: 'divorced' as const } : {}) });
          next.push([child, spouse, childYear]);
        }
      }
    }
    couples = next;
  }

  const now = '2026-01-01T00:00:00Z';
  return {
    format: 'silsilah',
    formatVersion: 2,
    meta: { title: `Pohon uji ${persons.length} orang`, createdAt: now, updatedAt: now, appVersion: 'dev' },
    persons,
    relations,
  };
}
