/** Interactive skills constellation: filtering, star positioning and an accessible detail panel. */
export function initSkills(): void {
  const root = document.getElementById('constellation');
  const detail = document.getElementById('skill-detail');
  if (!root || !detail) return;

  // Position stars from data attributes via CSS custom properties (CSSOM → allowed by strict CSP).
  root.querySelectorAll<HTMLElement>('.constellation__label').forEach((label) => {
    label.style.setProperty('--x', `${label.dataset.x}%`);
    label.style.setProperty('--y', `${label.dataset.y}%`);
  });
  root.querySelectorAll<HTMLElement>('.star').forEach((star) => {
    star.style.setProperty('--x', `${star.dataset.x}%`);
    star.style.setProperty('--y', `${star.dataset.y}%`);
    star.style.setProperty('--size', `${6 + Number(star.dataset.level ?? 3) * 2}px`);
  });
  root.classList.add('is-sky');

  const show = (btn: HTMLButtonElement) => {
    const { name = '', note = '', level = '0', groupLabel = '' } = btn.dataset;
    const n = Number(level);
    detail.replaceChildren();
    const h = document.createElement('h3');
    h.className = 'skill-detail__name';
    h.textContent = name;
    const meta = document.createElement('p');
    meta.className = 'skill-detail__meta';
    meta.textContent = `${groupLabel} · proficiency ${n} of 5`;
    const meter = document.createElement('span');
    meter.className = 'meter';
    meter.setAttribute('aria-hidden', 'true');
    for (let i = 1; i <= 5; i++) {
      const pip = document.createElement('i');
      if (i <= n) pip.className = 'on';
      meter.appendChild(pip);
    }
    const p = document.createElement('p');
    p.textContent = note;
    detail.append(h, meta, meter, p);
    root.querySelectorAll('.star.is-active').forEach((s) => s.classList.remove('is-active'));
    btn.closest('.star')?.classList.add('is-active');
  };

  root.addEventListener('mouseover', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.star__btn');
    if (btn) show(btn);
  });
  root.addEventListener('focusin', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.star__btn');
    if (btn) show(btn);
  });
  root.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.star__btn');
    if (btn) show(btn);
  });

  const filters = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-filter]'));
  filters.forEach((f) =>
    f.addEventListener('click', () => {
      const group = f.dataset.filter ?? 'all';
      filters.forEach((x) => x.setAttribute('aria-pressed', String(x === f)));
      root.dataset.filter = group;
      root.querySelectorAll<HTMLElement>('[data-group]').forEach((el) => {
        const dim = group !== 'all' && el.dataset.group !== group;
        el.classList.toggle('is-dimmed', dim);
      });
    }),
  );
}
