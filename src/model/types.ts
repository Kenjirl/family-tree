export type Gender = 'L' | 'P' | 'X';

export interface Person {
  id: string;
  name: string;
  // Marga: shown as a badge, never part of the name.
  clan?: string;
  gender: Gender;
  birthDate?: string;
  deathDate?: string;
  notes?: string;
}

export type RelationType = 'parent' | 'spouse' | 'sibling';
export type ParentKind = 'biological' | 'adopted' | 'step';
export type SpouseStatus = 'married' | 'divorced' | 'widowed';

export interface Relation {
  id: string;
  type: RelationType;
  from: string;
  to: string;
  kind?: ParentKind;
  status?: SpouseStatus;
}

export interface Position {
  x: number;
  y: number;
}

export interface FamilyTree {
  format: 'silsilah';
  formatVersion: 2;
  meta: {
    title: string;
    createdAt: string;
    updatedAt: string;
    appVersion: string;
  };
  persons: Person[];
  relations: Relation[];
  positions?: Record<string, Position>;
}
