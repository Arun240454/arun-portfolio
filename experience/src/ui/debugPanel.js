/** Live readout of loop + pointer state. Toggle with "D". Shown by default with ?debug. */
export function createDebugPanel({ loop, pointer, size }) {
  const el = document.createElement('pre');
  el.className = 'debug';
  el.setAttribute('aria-hidden', 'true');
  el.hidden = !new URLSearchParams(location.search).has('debug');
  document.body.appendChild(el);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'd' || e.key === 'D') el.hidden = !el.hidden;
  });

  const f = (n, d = 3) => (n >= 0 ? ' ' : '') + n.toFixed(d);
  let t = 0;
  function update(dt) {
    t += dt;
    if (el.hidden || t < 0.1) return; // 10 Hz text updates are plenty
    t = 0;
    const { stats } = loop;
    el.innerHTML =
      `<b>STAGE A</b>  loop + pointer\n` +
      `fps      ${stats.fps.toFixed(0)}   dt ${(stats.dt * 1000).toFixed(1)} ms\n` +
      `dpr      ${size.dpr}  (cap 2)   ${size.width}×${size.height}\n` +
      `type     ${pointer.type}   active ${pointer.active}   hover ${pointer.hover}\n` +
      `ndc      ${f(pointer.ndc.x)} ${f(pointer.ndc.y)}\n` +
      `raw      ${f(pointer.raw.x)} ${f(pointer.raw.y)}\n` +
      `velocity ${f(pointer.velocity.x, 4)} ${f(pointer.velocity.y, 4)}\n` +
      `world    ${f(pointer.world.x, 2)} ${f(pointer.world.y, 2)} ${f(pointer.world.z, 2)}\n` +
      `frames   ${stats.frames}`;
  }
  return { el, update, dispose: () => el.remove() };
}
