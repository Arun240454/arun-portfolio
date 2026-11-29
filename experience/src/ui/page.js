import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { scrambleFrame } from '../../../src/lib/scramble.ts';
import { buildMailto, validateContact } from '../../../src/lib/validation.ts';
import { beatOpacity } from '../utils/journey.js';

/**
 * Page behaviour on top of the build-time HTML:
 *  - Lenis smooth scroll driven by GSAP's ticker, ScrollTrigger for reveals / nav / scene progress
 *  - Scramble-in headings (accessible: screen readers get the real text)
 *  - Case-study dialog, mobile menu, contact form (shared, tested validation from the main project)
 * Calls onJourney(0..1) as the three-beat journey scrolls by, so the WebGL scene can follow.
 */
export function initPage({ onJourney = () => {} } = {}) {
  const html = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  gsap.registerPlugin(ScrollTrigger);

  // ---- Smooth scroll ---------------------------------------------------------------------------
  let lenis = null;
  if (!reduced) {
    lenis = new Lenis({ lerp: 0.09, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    html.classList.add('js-motion');
  }

  // ---- Journey: scroll progress → WebGL camera path + beat text cross-fades -----------------------
  // The stage is pinned with CSS `position: sticky` (no JS layout work); here we only read progress and
  // set opacity/transform (compositor-only properties), so scrolling never forces layout.
  const journey = document.getElementById('journey');
  const beats = [...document.querySelectorAll('[data-beat]')];
  const applyBeats = (p) => {
    const o = beatOpacity(p);
    beats.forEach((el, i) => {
      const v = o[i] ?? 0;
      el.style.opacity = v.toFixed(3);
      el.style.transform = `translate3d(0, ${((1 - v) * 18).toFixed(1)}px, 0)`;
      el.style.pointerEvents = v > 0.5 ? 'auto' : 'none';
    });
  };
  if (!reduced && journey) {
    ScrollTrigger.create({
      trigger: journey,
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (st) => {
        onJourney(st.progress);
        applyBeats(st.progress);
      },
    });
    applyBeats(0);
    // Keyboard users: focusing something inside a faded beat scrolls the journey to that beat.
    journey.addEventListener('focusin', (e) => {
      const beat = e.target.closest('[data-beat]');
      if (!beat) return;
      const i = Number(beat.dataset.beat);
      const top = journey.getBoundingClientRect().top + scrollY;
      const span = journey.offsetHeight - innerHeight;
      const y = top + span * [0.05, 0.5, 0.82][i];
      if (lenis) lenis.scrollTo(y, { immediate: true });
      else scrollTo(0, y);
    });
  } else {
    // Reduced motion: no journey animation — the scene simply frosts once past the hero.
    ScrollTrigger.create({ trigger: '#hero', start: 'top top', end: 'bottom top', onUpdate: (st) => onJourney(st.progress) });
  }
  ScrollTrigger.create({ start: 8, onToggle: (st) => html.classList.toggle('is-scrolled', st.isActive) });

  // ---- Reveals ---------------------------------------------------------------------------------
  if (!reduced) {
    ScrollTrigger.batch('.reveal', {
      start: 'top 88%',
      once: true,
      onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, duration: 0.9, ease: 'power3.out', stagger: 0.07, overwrite: true }),
    });
    // Anything focused before it was revealed becomes visible immediately (keyboard users).
    document.addEventListener('focusin', (e) => {
      const r = e.target.closest?.('.reveal');
      if (r) gsap.to(r, { opacity: 1, y: 0, duration: 0.2 });
    });
  }

  // ---- Scramble headings ----------------------------------------------------------------------
  document.querySelectorAll('[data-scramble]').forEach((el) => {
    const text = el.textContent.trim();
    el.textContent = '';
    const sr = Object.assign(document.createElement('span'), { className: 'sr', textContent: text });
    const vis = Object.assign(document.createElement('span'), { textContent: text });
    vis.setAttribute('aria-hidden', 'true');
    el.append(sr, vis);
    if (reduced) return;
    const run = () => {
      const t0 = performance.now();
      const tick = (now) => {
        const p = (now - t0) / 900;
        vis.textContent = scrambleFrame(text, p);
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    ScrollTrigger.create({ trigger: el, start: 'top 90%', once: true, onEnter: run });
  });

  // ---- Nav: active section + mobile menu --------------------------------------------------------
  const links = [...document.querySelectorAll('[data-nav]')];
  links.forEach((a) => {
    const section = document.getElementById(a.dataset.nav);
    if (!section) return;
    ScrollTrigger.create({
      trigger: section,
      start: 'top 50%',
      end: 'bottom 50%',
      onToggle: (st) => {
        if (st.isActive) links.forEach((l) => (l === a ? l.setAttribute('aria-current', 'true') : l.removeAttribute('aria-current')));
        else a.removeAttribute('aria-current');
      },
    });
  });
  const toggle = document.querySelector('.nav__toggle');
  const setMenu = (open) => {
    toggle?.setAttribute('aria-expanded', String(open));
    html.classList.toggle('menu-open', open);
    if (open) lenis?.stop();
    else lenis?.start();
  };
  toggle?.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', (e) => e.key === 'Escape' && html.classList.contains('menu-open') && (setMenu(false), toggle.focus()));

  // In-page anchors: glide (or jump with reduced motion), then move focus for keyboard/screen-reader users.
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href').slice(1);
    const target = document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    setMenu(false);
    if (lenis) lenis.scrollTo(id === 'hero' ? 0 : target, { duration: 1.4 });
    else target.scrollIntoView();
    history.pushState(null, '', `#${id}`);
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  });

  // ---- Case-study dialog ------------------------------------------------------------------------
  const dialog = document.getElementById('project-dialog');
  const body = document.getElementById('dialog-body');
  let opener = null;
  document.querySelectorAll('[data-open-project]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const tpl = document.getElementById(`tpl-${btn.dataset.openProject}`);
      if (!tpl) return;
      opener = btn;
      body.replaceChildren(tpl.content.cloneNode(true));
      dialog.showModal();
      lenis?.stop();
      dialog.scrollTop = 0;
    }),
  );
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());
  dialog.addEventListener('close', () => {
    lenis?.start();
    opener?.focus();
  });

  // ---- Contact form -----------------------------------------------------------------------------
  const form = document.getElementById('contact-form');
  const status = document.getElementById('form-status');
  const say = (msg, kind) => {
    status.textContent = msg;
    status.dataset.kind = kind;
  };
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = (n) => form.elements.namedItem(n)?.value ?? '';
    const r = validateContact({ name: val('name'), email: val('email'), message: val('message'), company: val('company') });
    for (const f of ['name', 'email', 'message']) {
      const input = form.elements.namedItem(f);
      document.getElementById(`err-${f}`).textContent = r.errors[f] ?? '';
      if (r.errors[f]) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    }
    if (!r.valid) {
      form.elements.namedItem(['name', 'email', 'message'].find((f) => r.errors[f])).focus();
      return say('Please fix the highlighted fields.', 'error');
    }
    if (r.spam) {
      form.reset();
      return say('Thanks — message sent.', 'ok');
    }
    const mailto = buildMailto(form.dataset.mailto, r.data);
    if (form.dataset.configured !== 'true') {
      say('Opening your email app…', 'ok');
      location.href = mailto;
      return;
    }
    say('Sending…', 'ok');
    try {
      const payload = { ...r.data, subject: `Portfolio enquiry from ${r.data.name}` };
      const key = form.elements.namedItem('access_key')?.value;
      if (key) payload.access_key = key;
      const res = await fetch(form.dataset.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(String(res.status));
      form.reset();
      say("Thanks — I'll reply soon.", 'ok');
    } catch {
      say('', 'error');
      status.append('Could not send. ', Object.assign(document.createElement('a'), { href: mailto, textContent: 'Email me instead' }), '.');
    }
  });

  addEventListener('load', () => ScrollTrigger.refresh());
  return { lenis };
}
