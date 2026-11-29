/** Case-study modal built on the native <dialog> element (focus trapping, Esc, inert background). */
export function initProjects(onOpenChange?: (open: boolean) => void): void {
  const dialog = document.getElementById('project-dialog') as HTMLDialogElement | null;
  const body = document.getElementById('project-dialog-body');
  if (!dialog || !body) return;
  let opener: HTMLElement | null = null;

  document.querySelectorAll<HTMLButtonElement>('[data-open-project]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const tpl = document.getElementById(`project-tpl-${btn.dataset.openProject}`) as HTMLTemplateElement | null;
      if (!tpl) return;
      opener = btn;
      body.replaceChildren(tpl.content.cloneNode(true));
      dialog.showModal();
      document.documentElement.classList.add('modal-open');
      dialog.scrollTop = 0;
      body.querySelector<HTMLElement>('h2')?.setAttribute('tabindex', '-1');
      body.querySelector<HTMLElement>('h2')?.focus();
      onOpenChange?.(true);
    }),
  );

  dialog.querySelector('[data-close-dialog]')?.addEventListener('click', () => dialog.close());
  // Click on the backdrop closes the dialog.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    document.documentElement.classList.remove('modal-open');
    onOpenChange?.(false);
    opener?.focus();
  });
}
