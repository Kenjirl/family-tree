import './styles.css';
import './i18n/init';
import { createGraphView } from './graph/render';
import { clearPositions, createEmptyTree } from './model/ops';
import { createStore } from './model/store';
import { migrate } from './io/migrate';
import { loadAutosave, startAutosave, type Autosave, type StorageLike } from './persist/autosave';
import { installUnloadGuard } from './persist/unloadGuard';
import type { FamilyTree } from './model/types';
import { validateTree } from './model/validate';
import { createStorageBanner } from './ui/banner';
import type { AppContext, Drawer } from './ui/context';
import { createCanvasControls } from './ui/canvasControls';
import { createEmptyState } from './ui/emptyState';
import { createLayout } from './ui/layout';
import { confirmDialog } from './ui/modals/confirm';
import { restoreDialog } from './ui/modals/restore';
import { confirmReplace, exportData, importFromFiles, pickAndImport } from './ui/dataFiles';
import { installDropZone } from './ui/dropZone';
import { createPanel } from './ui/panel';
import { createObservable } from './ui/observable';
import { createSelection } from './ui/selection';
import { createSidebar } from './ui/sidebar';
import { toast } from './ui/toast';
import { createToolbar } from './ui/toolbar';
import { loadUiPrefs, saveUiPrefs } from './ui/uiPrefs';
import { getLang, t } from './i18n';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('#app element not found');

function browserStorage(): StorageLike | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}
const storage = browserStorage();

const emptyTree = () => createEmptyTree({ now: new Date().toISOString(), appVersion: __APP_VERSION__ });

const uiPrefs = loadUiPrefs(storage);
const ctx: AppContext = {
  store: createStore(emptyTree()),
  selection: createSelection(),
  includeSpouses: createObservable(true),
  showSidebar: createObservable(uiPrefs.sidebar),
  showPanel: createObservable(uiPrefs.panel),
  drawer: createObservable<Drawer>(null),
};
const savePrefs = (lang = getLang()) =>
  saveUiPrefs(storage, { sidebar: ctx.showSidebar.value, panel: ctx.showPanel.value, lang });
ctx.showSidebar.subscribe(() => savePrefs());
ctx.showPanel.subscribe(() => savePrefs());

async function newTree(): Promise<void> {
  if (!(await confirmReplace(ctx, t('action.newTree')))) return;
  ctx.selection.set(null);
  ctx.store.replace(emptyTree());
}

async function tidy(): Promise<void> {
  if (!ctx.view) return;
  const positions = ctx.store.tree.positions;
  if (positions && Object.keys(positions).length > 0) {
    const ok = await confirmDialog({
      title: t('tidy.title'),
      message: t('tidy.text'),
      confirmLabel: t('toolbar.tidy'),
    });
    if (!ok) return;
    ctx.store.apply(clearPositions);
  }
  await ctx.view.tidy();
}

async function loadSample(): Promise<void> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}samples/contoh-keluarga.json`);
    const tree = migrate(await response.json()) as unknown as FamilyTree;
    const { errors } = validateTree(tree);
    if (errors.length > 0) throw new Error(errors[0]!.message);
    ctx.selection.set(null);
    ctx.store.replace(tree);
  } catch (error) {
    console.error(error);
    toast(t('sample.failed'), 'error');
  }
}

// Switching language reloads the page; the tree comes back from autosave without the restore dialog.
const RESUME_KEY = 'silsilah:resume';
let autosave: Autosave | undefined;
let autosaveOk = !!storage;
let removeUnloadGuard: (() => void) | undefined;

function switchLanguage(): void {
  autosave?.flush();
  const hasData = ctx.store.tree.persons.length > 0;
  if (hasData && !autosaveOk) {
    toast(t('lang.needsStorage'), 'error', 5000);
    return;
  }
  savePrefs(getLang() === 'id' ? 'en' : 'id');
  try {
    if (hasData) sessionStorage.setItem(RESUME_KEY, '1');
  } catch {
    // Without sessionStorage the restore dialog simply shows again.
  }
  removeUnloadGuard?.();
  location.reload();
}

function takeResumeFlag(): boolean {
  try {
    const set = sessionStorage.getItem(RESUME_KEY) !== null;
    sessionStorage.removeItem(RESUME_KEY);
    return set;
  } catch {
    return false;
  }
}

const banner = createStorageBanner();
const layout = createLayout({
  toolbar: createToolbar(ctx, {
    onNew: () => void newTree(),
    onImport: () => void pickAndImport(ctx),
    onExport: (format) => void exportData(ctx, format),
    onTidy: () => void tidy(),
    onLanguage: switchLanguage,
  }),
  banner: banner.element,
  showSidebar: ctx.showSidebar,
  showPanel: ctx.showPanel,
  drawer: ctx.drawer,
  sidebar: createSidebar(ctx),
  panel: createPanel(ctx),
  controls: createCanvasControls(ctx),
  overlay: createEmptyState(ctx, { onLoadSample: () => void loadSample(), onImport: () => void pickAndImport(ctx) }),
});
app.replaceChildren(layout.root);
installDropZone(layout.main, (files) => void importFromFiles(ctx, files));

const view = createGraphView(ctx.store, {
  container: layout.canvas,
  onTap: (id) => ctx.selection.set(id),
});
ctx.view = view;
const syncHighlight = () => view.select(ctx.selection.id, { includeSpouses: ctx.includeSpouses.value });
ctx.selection.subscribe(syncHighlight);
ctx.includeSpouses.subscribe(syncHighlight);

document.addEventListener('keydown', (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
  const key = event.key.toLowerCase();
  const redo = (key === 'z' && event.shiftKey) || (key === 'y' && !event.metaKey);
  if (key !== 'z' && !redo) return;
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
  if (document.querySelector('[aria-modal="true"]')) return;
  event.preventDefault();
  if (redo) ctx.store.redo();
  else ctx.store.undo();
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  const target = event.target instanceof Element ? event.target : null;
  const textEntry =
    'textarea, select, [contenteditable="true"], input:not([type="checkbox"]):not([type="radio"]):not([type="button"])';
  if (target?.closest(textEntry)) return;
  if (ctx.drawer.value) ctx.drawer.set(null);
  else ctx.selection.set(null);
});

async function start(): Promise<void> {
  // Dev only: ?contoh, ?lanjut, ?besar=N (see CLAUDE.md).
  const dev = import.meta.env.DEV ? new URLSearchParams(location.search) : null;
  const saved = loadAutosave(storage);
  const resumeAfterReload = takeResumeFlag();
  if (dev?.has('contoh')) {
    await loadSample();
  } else if (dev?.has('besar')) {
    const { buildBigTree } = await import('./dev/bigTree');
    ctx.store.replace(buildBigTree(Number(dev.get('besar')) || 500));
  } else if (saved && saved.tree.persons.length > 0) {
    const resume = resumeAfterReload || dev?.has('lanjut') || (await restoreDialog({
      title: saved.tree.meta.title,
      changedAt: saved.tree.meta.updatedAt || saved.savedAt,
      personCount: saved.tree.persons.length,
    }));
    if (resume) ctx.store.replace(saved.tree, { dirty: saved.dirtySinceExport });
  }

  autosave = startAutosave(ctx.store, {
    storage,
    onStatus: (ok) => {
      autosaveOk = ok;
      banner.show(!ok);
    },
  });
  if (!storage) banner.show(true);
  window.addEventListener('pagehide', () => autosave?.flush());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') autosave?.flush();
  });
  removeUnloadGuard = installUnloadGuard(ctx.store, window);
}
void start();
