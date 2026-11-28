import { h } from './dom';

export function installDropZone(target: HTMLElement, onFiles: (files: File[]) => void): void {
  const hint = h(
    'div',
    {
      class:
        'pointer-events-none absolute inset-2 z-30 hidden items-center justify-center rounded-lg border-2 border-dashed border-brand-400 bg-brand-50/80 text-sm font-medium text-brand-800',
    },
    'Lepaskan file untuk mengimpor (.xlsx, .zip, .csv, .json, .png)',
  );
  target.appendChild(hint);

  let depth = 0;
  // Ignore drops while a dialog is open, so modals never stack.
  const modalOpen = () => document.querySelector('[aria-modal="true"]') !== null;
  const hasFiles = (event: DragEvent) =>
    !modalOpen() && [...(event.dataTransfer?.types ?? [])].includes('Files');
  const setVisible = (visible: boolean) => {
    hint.classList.toggle('hidden', !visible);
    hint.classList.toggle('flex', visible);
  };

  target.addEventListener('dragenter', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    depth++;
    setVisible(true);
  });
  target.addEventListener('dragover', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  });
  target.addEventListener('dragleave', () => {
    depth = Math.max(0, depth - 1);
    if (depth === 0) setVisible(false);
  });
  target.addEventListener('drop', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    depth = 0;
    setVisible(false);
    onFiles([...(event.dataTransfer?.files ?? [])]);
  });

  window.addEventListener('dragover', (event) => event.preventDefault());
  window.addEventListener('drop', (event) => event.preventDefault());
}
