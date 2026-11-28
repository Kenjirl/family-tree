import type { GraphView } from '../graph/render';
import { ValidationError } from '../model/errors';
import type { Op } from '../model/ops';
import type { Store } from '../model/store';
import type { Observable } from './observable';
import type { Selection } from './selection';

export type Drawer = 'left' | 'right' | null;

export interface AppContext {
  store: Store;
  selection: Selection;
  includeSpouses: Observable<boolean>;
  showSidebar: Observable<boolean>;
  showPanel: Observable<boolean>;
  drawer: Observable<Drawer>;
  view?: GraphView;
}

export function tryApply(store: Store, op: Op): string | null {
  try {
    store.apply(op);
    return null;
  } catch (error) {
    if (error instanceof ValidationError) return error.message;
    throw error;
  }
}

export function focusPerson(ctx: AppContext, id: string): void {
  ctx.selection.set(id);
  ctx.view?.center(id);
}
