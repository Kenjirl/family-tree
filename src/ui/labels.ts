import { biologicalParentsOf, type SiblingInfo } from '../graph/queries';
import type { FamilyTree, Gender, ParentKind, SpouseStatus } from '../model/types';

export const GENDER_LABELS: Record<Gender, string> = {
  L: 'Laki-laki',
  P: 'Perempuan',
  X: 'Tidak diketahui',
};

export const PARENT_KIND_LABELS: Record<ParentKind, string> = {
  biological: 'kandung',
  adopted: 'angkat',
  step: 'tiri',
};

export const SPOUSE_STATUS_LABELS: Record<SpouseStatus, string> = {
  married: 'menikah',
  divorced: 'bercerai',
  widowed: 'cerai mati',
};

export function siblingTags(tree: FamilyTree, personId: string, sibling: SiblingInfo): string[] {
  const tags: string[] = [];
  if (sibling.type === 'half') {
    const own = new Set(biologicalParentsOf(tree, personId));
    const shared = biologicalParentsOf(tree, sibling.id).filter((p) => own.has(p));
    const gender = shared.length === 1 ? tree.persons.find((p) => p.id === shared[0])?.gender : undefined;
    tags.push(gender === 'L' ? 'seayah' : gender === 'P' ? 'seibu' : 'tiri');
  }
  if (sibling.manual) tags.push('manual');
  return tags;
}
