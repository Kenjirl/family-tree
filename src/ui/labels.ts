import { biologicalParentsOf, type SiblingInfo } from '../graph/queries';
import type { FamilyTree, Gender, ParentKind, SpouseStatus } from '../model/types';
import { t } from '../i18n';

export const GENDER_LABELS: Record<Gender, string> = {
  L: t('gender.L'),
  P: t('gender.P'),
  X: t('gender.X'),
};

export const PARENT_KIND_LABELS: Record<ParentKind, string> = {
  biological: t('parentKind.biological'),
  adopted: t('parentKind.adopted'),
  step: t('parentKind.step'),
};

export const SPOUSE_STATUS_LABELS: Record<SpouseStatus, string> = {
  married: t('spouseStatus.married'),
  divorced: t('spouseStatus.divorced'),
  widowed: t('spouseStatus.widowed'),
};

export function siblingTags(tree: FamilyTree, personId: string, sibling: SiblingInfo): string[] {
  const tags: string[] = [];
  if (sibling.type === 'half') {
    const own = new Set(biologicalParentsOf(tree, personId));
    const shared = biologicalParentsOf(tree, sibling.id).filter((p) => own.has(p));
    const gender = shared.length === 1 ? tree.persons.find((p) => p.id === shared[0])?.gender : undefined;
    tags.push(t(gender === 'L' ? 'sibling.paternal' : gender === 'P' ? 'sibling.maternal' : 'sibling.half'));
  }
  if (sibling.manual) tags.push(t('sibling.manual'));
  return tags;
}
