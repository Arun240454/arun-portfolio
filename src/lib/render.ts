/**
 * Build-time HTML renderer. Runs in Node (via the Vite plugin) so every word on the page ships as
 * static, crawlable, accessible HTML. Client JS only enhances this markup.
 */
import { formatDuration, formatRange, isFormConfigured } from './content';
import { layoutConstellation } from './constellation';
import { esc, jsonForScript } from './escape';
import { icons } from './icons';
import type { Content, Project } from './types';

export interface RenderOptions {
  /** Public base path, always ending in "/" (e.g. "/" or "/portfolio/"). */
  base: string;
  /** Build date — injectable for deterministic tests. */
  now?: Date;
}

const abs = (c: Content, path: string) => `${c.site.url}${path.startsWith('/') ? path : `/${path}`}`;
const asset = (o: RenderOptions, path: string) => `${o.base}${path.replace(/^\//, '')}`;
const extLink = (url: string) => (url.startsWith('mailto:') ? '' : ' target="_blank" rel="noopener noreferrer"');

export function personJsonLd(c: Content): Record<string, unknown> {
  const sameAs = c.person.links.filter((l) => l.url.startsWith('https://')).map((l) => l.url);
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: c.person.name,
    jobTitle: c.person.title,
    description: c.site.description,
    url: `${c.site.url}/`,
    image: abs(c, c.site.ogImage),
    email: `mailto:${c.person.email}`,
    sameAs,
    address: { '@type': 'PostalAddress', addressCountry: c.person.location },
    worksFor: { '@type': 'Organization', name: c.person.currentRole.company },
    alumniOf: c.education.map((e) => ({ '@type': 'CollegeOrUniversity', name: e.school })),
    knowsAbout: c.skills.groups.flatMap((g) => g.skills.map((s) => s.name)),
    hasCredential: c.certifications
      .filter((x) => !x.placeholder)
      .map((x) => ({
        '@type': 'EducationalOccupationalCredential',
        name: x.name,
        recognizedBy: { '@type': 'Organization', name: x.issuer },
        ...(x.url ? { url: x.url } : {}),
      })),
  };
}

export function renderHead(c: Content, o: RenderOptions, page: 'home' | '404'): string {
  const title = page === 'home' ? c.site.title : `Page not found · ${c.person.name}`;
  const desc = page === 'home' ? c.site.description : `This trail went cold. Head back to ${c.person.name}'s portfolio.`;
  const url = `${c.site.url}/`;
  const tags = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    `<meta name="author" content="${esc(c.person.name)}">`,
    `<meta name="theme-color" content="${esc(c.site.themeColor)}">`,
    `<meta name="color-scheme" content="dark light">`,
    `<meta name="referrer" content="strict-origin-when-cross-origin">`,
    page === 'home' ? `<link rel="canonical" href="${esc(url)}">` : `<meta name="robots" content="noindex">`,
    `<link rel="icon" href="${asset(o, 'favicon.svg')}" type="image/svg+xml">`,
    `<link rel="icon" href="${asset(o, 'favicon-32.png')}" sizes="32x32" type="image/png">`,
    `<link rel="apple-touch-icon" href="${asset(o, 'apple-touch-icon.png')}">`,
    `<link rel="manifest" href="${asset(o, 'site.webmanifest')}">`,
    `<meta property="og:type" content="profile">`,
    `<meta property="og:site_name" content="${esc(c.person.name)}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:image" content="${esc(abs(c, c.site.ogImage))}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${esc(c.site.ogImageAlt)}">`,
    `<meta property="og:locale" content="en_IN">`,
    `<meta property="profile:first_name" content="${esc(c.person.name.split(' ')[0])}">`,
    `<meta property="profile:last_name" content="${esc(c.person.name.split(' ').slice(-1)[0])}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(title)}">`,
    `<meta name="twitter:description" content="${esc(desc)}">`,
    `<meta name="twitter:image" content="${esc(abs(c, c.site.ogImage))}">`,
    `<meta name="twitter:image:alt" content="${esc(c.site.ogImageAlt)}">`,
  ];
  if (c.site.twitterHandle) tags.push(`<meta name="twitter:creator" content="${esc(c.site.twitterHandle)}">`);
  if (page === 'home') {
    tags.push(`<link rel="preload" href="${asset(o, 'hero-fallback.svg')}" as="image" type="image/svg+xml" fetchpriority="high">`);
    tags.push(`<script type="application/ld+json">${jsonForScript(personJsonLd(c))}</script>`);
  }
  return tags.join('\n    ');
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** One camera shot. The content panel stays pinned while its step scrolls past. */
const step = (shot: string, align: 'left' | 'right' | 'center' | 'wide', inner: string, tag: 'div' | 'li' = 'div') =>
  `<${tag} class="step" data-shot="${shot}" data-align="${align}"><div class="step__content">${inner}</div></${tag}>`;

const kicker = (idx: number, label: string) =>
  `<p class="kicker"><span class="kicker__idx">${pad2(idx)}</span><span class="kicker__rule" aria-hidden="true"></span>${esc(label)}</p>`;

function renderHeader(c: Content, o: RenderOptions, page: 'home' | '404'): string {
  const prefix = page === 'home' ? '' : o.base;
  const items = c.nav
    .map(
      (n, i) =>
        `<li><a class="nav__link" href="${prefix}#${esc(n.id)}" data-nav="${esc(n.id)}"><span class="nav__idx">${pad2(i + 1)}</span><span class="nav__label">${esc(n.label)}</span></a></li>`,
    )
    .join('');
  return `
  <a class="skip-link" href="#main">Skip to main content</a>
  <header class="hud-top" id="top">
    <a class="brand" href="${prefix}#hero" aria-label="${esc(c.person.name)} — home">${icons.wolf}<span class="brand__text"><span class="brand__name">${esc(c.person.name)}</span><span class="brand__role">${esc(c.person.title)}</span></span></a>
    <div class="hud-actions">
      <button class="icon-btn" type="button" id="sound-toggle" aria-pressed="false" title="Sound">
        <span class="sound-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="visually-hidden">Sound</span>
      </button>
      <button class="icon-btn" type="button" id="theme-toggle" aria-pressed="false" title="Daylight theme">
        <span class="theme-icon theme-icon--sun">${icons.sun}</span><span class="theme-icon theme-icon--moon">${icons.moon}</span>
        <span class="visually-hidden">Daylight theme</span>
      </button>
      <button class="icon-btn nav__toggle" type="button" aria-expanded="false" aria-controls="nav-menu">
        <span class="nav__toggle-open">${icons.menu}</span><span class="nav__toggle-close">${icons.close}</span>
        <span class="visually-hidden">Menu</span>
      </button>
    </div>
  </header>
  <nav class="chapter-nav" aria-label="Chapters">
    <ol class="nav__menu" id="nav-menu">${items}</ol>
  </nav>`;
}

function renderLoader(): string {
  return `
  <div class="loader" id="loader" role="progressbar" aria-label="Loading the frozen world" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
    <div class="loader__inner">
      <p class="loader__pct" id="loader-pct" aria-hidden="true">0%</p>
      <div class="loader__bar" aria-hidden="true"><span class="loader__fill" id="loader-fill"></span></div>
      <p class="loader__text">Freezing the world<span aria-hidden="true">…</span></p>
    </div>
  </div>`;
}

function renderSnow(count = 48): string {
  // CSS-only snow for the fallback. Flakes are spread via nth-child rules (no inline styles → CSP-safe).
  return `<div class="css-snow" aria-hidden="true">${'<i></i>'.repeat(count)}</div>`;
}

function renderHud(c: Content): string {
  return `
  <div class="hud-frame" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
  <div class="hud-bottom" aria-hidden="true">
    <p class="hud-chapter"><span id="hud-index">00</span><span class="hud-sep">/</span>${pad2(c.nav.length)}<span class="hud-label" id="hud-label">Intro</span></p>
    <div class="hud-progress"><span class="hud-progress__fill" id="hud-progress"></span></div>
    <p class="hud-readout"><span id="hud-temp">−18°C</span><span class="hud-sep">·</span><span id="hud-pct">000</span></p>
  </div>
  <div class="cursor" id="cursor" aria-hidden="true"><span class="cursor__ring"></span><span class="cursor__dot"></span><span class="cursor__label" id="cursor-label"></span></div>`;
}

function renderHero(c: Content, o: RenderOptions): string {
  const r = c.person.currentRole;
  return `
    <section class="chapter chapter--hero" id="hero" aria-labelledby="hero-title">
      ${step(
        'hero',
        'left',
        `
        <p class="kicker"><span class="kicker__idx">00</span><span class="kicker__rule" aria-hidden="true"></span>${esc(r.title)} · ${esc(r.company)} — ${esc(r.clientRole)}</p>
        <h1 class="hero__title" id="hero-title">
          <span class="hero__name" data-scramble>${esc(c.person.name)}</span>
          <span class="hero__role" data-scramble>${esc(c.person.title)}</span>
        </h1>
        <p class="hero__tagline">${esc(c.person.tagline)}</p>
        <div class="hero__ctas">
          <a class="btn btn--primary" href="#projects">View Work ${icons.arrowRight}</a>
          <a class="btn btn--ghost" href="${asset(o, c.person.resume)}" download="${esc(c.person.resumeFileName)}" type="application/pdf">${icons.download} Download Resume<span class="visually-hidden"> (PDF)</span></a>
        </div>`,
      )}
      <a class="scroll-cue" href="#about"><span class="scroll-cue__line" aria-hidden="true"></span>Scroll to explore</a>
    </section>`;
}

function renderAbout(c: Content): string {
  return `
    <section class="chapter" id="about" aria-labelledby="about-title">
      <div class="steps">
      ${step(
        'about',
        'right',
        `
        ${kicker(1, 'About')}
        <h2 class="chapter__title" id="about-title" data-scramble>${esc(c.about.heading)}</h2>
        <div class="about__text">${c.about.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}</div>`,
      )}
      ${step(
        'about-2',
        'right',
        `
        <dl class="stats">${c.about.stats
          .map((s) => `<div class="stat"><dt class="stat__label">${esc(s.label)}</dt><dd class="stat__value">${esc(s.value)}</dd></div>`)
          .join('')}</dl>
        <h3 class="subhead">Highlights</h3>
        <ul class="achievements">${c.achievements.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>`,
      )}
      </div>
    </section>`;
}

function renderExperience(c: Content, o: RenderOptions): string {
  const roles = c.experience
    .map((e, i) => {
      const range = formatRange(e.start, e.end);
      const duration = e.end ? ` · ${formatDuration(e.start, e.end, o.now)}` : '';
      const header =
        i === 0 ? `${kicker(2, 'Experience')}<h2 class="chapter__title" id="experience-title" data-scramble>Tracks in the snow</h2>` : '';
      return step(
        `exp-${i}`,
        'left',
        `${header}
          <article class="role${e.end ? '' : ' role--current'}">
            <p class="role__when"><span class="role__n">${pad2(i + 1)}/${pad2(c.experience.length)}</span><time datetime="${esc(e.start)}">${esc(range)}</time>${esc(duration)}</p>
            <h3 class="role__title">${esc(e.role)} <span class="role__company">· ${esc(e.company)}</span></h3>
            ${e.clientRole ? `<p class="role__client">${esc(e.clientRole)}</p>` : ''}
            <p class="role__meta">${esc(e.location)}</p>
            <ul class="role__highlights">${e.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>
            <ul class="tags" aria-label="Technologies">${e.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
          </article>`,
        'li',
      );
    })
    .join('');
  return `
    <section class="chapter" id="experience" aria-labelledby="experience-title">
      <ol class="steps">${roles}</ol>
    </section>`;
}

function renderSkills(c: Content): string {
  const layout = layoutConstellation(c.skills.groups);
  const lines = layout
    .flatMap((g) =>
      g.lines.map(
        ([x1, y1, x2, y2]) =>
          `<line data-group="${esc(g.id)}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" vector-effect="non-scaling-stroke"/>`,
      ),
    )
    .join('');
  const groups = layout
    .map((g) => {
      const src = c.skills.groups.find((x) => x.id === g.id)!;
      const stars = g.stars
        .map((s, i) => {
          const skill = src.skills[i]!;
          return `<li class="star" data-group="${esc(g.id)}" data-x="${s.x}" data-y="${s.y}" data-level="${s.level}">
              <button class="star__btn" type="button" aria-describedby="skill-detail" data-name="${esc(skill.name)}" data-note="${esc(skill.note)}" data-level="${skill.level}" data-group-label="${esc(g.label)}">
                <span class="star__dot" aria-hidden="true"></span><span class="star__name">${esc(skill.name)}</span>
              </button>
            </li>`;
        })
        .join('');
      return `<li class="constellation__group" data-group="${esc(g.id)}"><h3 class="constellation__label" data-x="${g.cx}" data-y="${g.cy}">${esc(g.label)}</h3><ul class="constellation__stars">${stars}</ul></li>`;
    })
    .join('');
  const filters = [`<button type="button" class="chip" data-filter="all" aria-pressed="true">All</button>`]
    .concat(
      c.skills.groups.map(
        (g) => `<button type="button" class="chip" data-filter="${esc(g.id)}" aria-pressed="false">${esc(g.label)}</button>`,
      ),
    )
    .join('');
  return `
    <section class="chapter" id="skills" aria-labelledby="skills-title">
      ${step(
        'skills',
        'center',
        `
        ${kicker(3, 'Skills')}
        <h2 class="chapter__title" id="skills-title" data-scramble>A sky full of tools</h2>
        <p class="chapter__lead">${esc(c.skills.intro)}</p>
        <div class="filters" role="group" aria-label="Filter skills by group">${filters}</div>
        <div class="constellation" id="constellation">
          <svg class="constellation__lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">${lines}</svg>
          <ul class="constellation__groups">${groups}</ul>
        </div>
        <div class="skill-detail" id="skill-detail" aria-live="polite"><p class="skill-detail__hint">Select a star to learn more.</p></div>`,
      )}
    </section>`;
}

export function renderFlow(nodes: string[], label: string, size: 'sm' | 'lg' = 'sm'): string {
  return `<ol class="flow flow--${size}" aria-label="${esc(label)}">${nodes
    .map((n, i) => `<li class="flow__node"><span class="flow__step" aria-hidden="true">${i + 1}</span>${esc(n)}</li>`)
    .join('')}</ol>`;
}

function renderProjectTemplate(p: Project): string {
  return `<template id="project-tpl-${esc(p.id)}">
        <p class="kicker"><span class="kicker__idx">CASE</span><span class="kicker__rule" aria-hidden="true"></span>Case study</p>
        <h2 class="modal__title" id="project-dialog-title">${esc(p.title)}</h2>
        <p class="modal__summary">${esc(p.summary)}</p>
        <div class="metrics">${p.metrics.map((m) => `<div class="metric"><span class="metric__value">${esc(m.value)}</span><span class="metric__label">${esc(m.label)}</span></div>`).join('')}</div>
        <h3>Problem</h3><p>${esc(p.problem)}</p>
        <h3>Approach</h3><p>${esc(p.approach)}</p>
        <h3>Architecture</h3>${renderFlow(p.architecture.nodes, `${p.title} architecture flow`, 'lg')}
        <p class="flow__caption">${esc(p.architecture.caption)}</p>
        <h3>Stack</h3><ul class="tags">${p.stack.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
        <h3>Outcome</h3><p class="outcome">${esc(p.outcome)}</p>
      </template>`;
}

function renderProjects(c: Content): string {
  const items = c.projects
    .map((p, i) => {
      const header =
        i === 0 ? `${kicker(4, 'Projects')}<h2 class="chapter__title" id="projects-title" data-scramble>Frozen in the field</h2>` : '';
      return step(
        `proj-${i}`,
        'left',
        `${header}
          <article class="project" data-project="${esc(p.id)}" aria-labelledby="project-${esc(p.id)}-title">
            <p class="project__n">${pad2(i + 1)}/${pad2(c.projects.length)}</p>
            <h3 class="project__title" id="project-${esc(p.id)}-title">${esc(p.title)}</h3>
            <p class="project__summary">${esc(p.summary)}</p>
            <dl class="project__facts">
              <div><dt>Problem</dt><dd>${esc(p.problem)}</dd></div>
              <div><dt>Architecture</dt><dd>${renderFlow(p.architecture.nodes, `${p.title} architecture flow`)}</dd></div>
              <div><dt>Stack</dt><dd><ul class="tags">${p.stack.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></dd></div>
              <div><dt>Outcome</dt><dd class="outcome">${esc(p.outcome)}</dd></div>
            </dl>
            <button class="btn btn--ghost" type="button" data-open-project="${esc(p.id)}" aria-haspopup="dialog">
              Read case study<span class="visually-hidden">: ${esc(p.title)}</span> ${icons.arrowRight}
            </button>
          </article>`,
        'li',
      );
    })
    .join('');
  return `
    <section class="chapter" id="projects" aria-labelledby="projects-title">
      <ol class="steps">${items}</ol>
      ${c.projects.map(renderProjectTemplate).join('\n      ')}
    </section>`;
}

function renderCertifications(c: Content): string {
  const certs = c.certifications
    .map((x, i) => {
      const dates = [x.date && !/TODO/.test(x.date) ? `Issued ${x.date}` : '', x.expires ? `Valid until ${x.expires}` : '']
        .filter(Boolean)
        .join(' · ');
      const verify = x.url
        ? `<a class="cert__link" href="${esc(x.url)}"${extLink(x.url)}>Verify<span class="visually-hidden"> ${esc(x.name)} (opens in a new tab)</span> ${icons.external}</a>`
        : '';
      const issuer = x.issuer.toLowerCase().includes('amazon')
        ? 'aws'
        : x.issuer.toLowerCase().includes('anthropic')
          ? 'anthropic'
          : 'other';
      return `<li class="cert" data-issuer="${issuer}">
            <span class="cert__n" aria-hidden="true">${pad2(i + 1)}</span>
            <div><h3 class="cert__name">${esc(x.name)}</h3><p class="cert__meta">${esc(/TODO/.test(x.issuer) ? 'Issuer to be confirmed' : x.issuer)}${dates ? ` · ${esc(dates)}` : ''}</p>${verify}</div>
          </li>`;
    })
    .join('');
  const edu = c.education
    .map((e) => `<li><strong>${esc(e.degree)}</strong> — ${esc(e.school)} <span class="muted">· ${esc(e.years)}</span></li>`)
    .join('');
  return `
    <section class="chapter" id="certifications" aria-labelledby="certifications-title">
      ${step(
        'certs',
        'right',
        `
        ${kicker(5, 'Certifications')}
        <h2 class="chapter__title" id="certifications-title" data-scramble>Proven on the ice</h2>
        <ul class="certs">${certs}</ul>
        <h3 class="subhead">Education</h3>
        <ul class="education">${edu}</ul>`,
      )}
    </section>`;
}

function renderContact(c: Content): string {
  const f = c.contact.form;
  const configured = isFormConfigured(f);
  const action = configured ? f.endpoint : `mailto:${c.person.email}`;
  const links = c.person.links
    .map(
      (l) =>
        `<li><a class="social" href="${esc(l.url)}"${extLink(l.url)}>${icons[l.icon] ?? ''}<span>${esc(l.label)}${l.url.startsWith('mailto:') ? '' : '<span class="visually-hidden"> (opens in a new tab)</span>'}</span></a></li>`,
    )
    .join('');
  return `
    <section class="chapter" id="contact" aria-labelledby="contact-title">
      ${step(
        'contact',
        'wide',
        `
        <div class="contact">
          <div class="contact__intro">
            ${kicker(6, 'Contact')}
            <h2 class="chapter__title" id="contact-title" data-scramble>${esc(c.contact.heading)}</h2>
            <p>${esc(c.contact.text)}</p>
            <p>Prefer email? <a href="mailto:${esc(c.person.email)}">${esc(c.person.email)}</a></p>
            <ul class="socials">${links}</ul>
          </div>
          <form class="form" id="contact-form" action="${esc(action)}" method="post" ${configured ? '' : 'enctype="text/plain" '}novalidate
            data-provider="${esc(f.provider)}" data-endpoint="${esc(f.endpoint)}" data-configured="${configured}" data-mailto="${esc(c.person.email)}">
            ${f.provider === 'web3forms' && configured ? `<input type="hidden" name="access_key" value="${esc(f.accessKey)}">` : ''}
            <input type="hidden" name="subject" value="New portfolio enquiry">
            <div class="field">
              <label for="cf-name">Name</label>
              <input id="cf-name" name="name" type="text" autocomplete="name" required maxlength="100" aria-describedby="cf-name-error">
              <p class="field__error" id="cf-name-error"></p>
            </div>
            <div class="field">
              <label for="cf-email">Email</label>
              <input id="cf-email" name="email" type="email" autocomplete="email" required maxlength="254" aria-describedby="cf-email-error">
              <p class="field__error" id="cf-email-error"></p>
            </div>
            <div class="field">
              <label for="cf-message">Message</label>
              <textarea id="cf-message" name="message" rows="4" required minlength="10" maxlength="5000" aria-describedby="cf-message-error"></textarea>
              <p class="field__error" id="cf-message-error"></p>
            </div>
            <div class="hp" aria-hidden="true">
              <label for="cf-company">Company (leave this empty)</label>
              <input id="cf-company" name="company" type="text" tabindex="-1" autocomplete="off">
            </div>
            <button class="btn btn--primary" type="submit">Send message ${icons.arrowRight}</button>
            <p class="form__status" id="form-status" role="status" aria-live="polite"></p>
          </form>
        </div>`,
      )}
    </section>`;
}

function renderFooter(c: Content, o: RenderOptions, page: 'home' | '404'): string {
  const year = (o.now ?? new Date()).getFullYear();
  return `
  <footer class="site-footer">
    <p>© ${year} ${esc(c.person.name)} <span class="hud-sep">·</span> ${esc(c.footer.text)}</p>
    <a class="to-top" href="${page === 'home' ? '#top' : o.base}" id="to-top">${icons.arrowUp}<span>${page === 'home' ? 'Back to top' : 'Home'}</span></a>
  </footer>`;
}

const SCENE_ROOT = `<div class="scene" id="scene-root" aria-hidden="true"></div>`;

function renderFallback(o: RenderOptions, alt: string): string {
  return `<div class="hero__fallback">
    <img class="hero__img" src="${asset(o, 'hero-fallback.svg')}" width="1600" height="900" fetchpriority="high" decoding="async" alt="${esc(alt)}">
    ${renderSnow()}
  </div>`;
}

export function renderHome(c: Content, o: RenderOptions): string {
  return `${renderLoader()}
  ${SCENE_ROOT}
  ${renderFallback(o, 'Illustration of a silver-white snow wolf standing on a snowy ridge under green and cyan aurora lights')}
  ${renderHeader(c, o, 'home')}
  ${renderHud(c)}
  <main id="main" tabindex="-1">
    ${renderHero(c, o)}
    ${renderAbout(c)}
    ${renderExperience(c, o)}
    ${renderSkills(c)}
    ${renderProjects(c)}
    ${renderCertifications(c)}
    ${renderContact(c)}
  </main>
  ${renderFooter(c, o, 'home')}
  <dialog class="modal" id="project-dialog" aria-labelledby="project-dialog-title">
    <div class="modal__body" id="project-dialog-body"></div>
    <button class="icon-btn modal__close" type="button" data-close-dialog>${icons.close}<span class="visually-hidden">Close case study</span></button>
  </dialog>`;
}

export function render404(c: Content, o: RenderOptions): string {
  return `${renderFallback(o, 'Illustration of a snow wolf on a ridge under the aurora, looking out over empty snow')}
  ${renderHeader(c, o, '404')}
  <main id="main" tabindex="-1">
    <section class="chapter chapter--hero chapter--404" aria-labelledby="nf-title">
      <div class="step" data-align="left"><div class="step__content">
        <p class="kicker"><span class="kicker__idx">404</span><span class="kicker__rule" aria-hidden="true"></span>Signal lost</p>
        <h1 class="hero__title" id="nf-title"><span class="hero__name">Lost in the snow</span></h1>
        <p class="hero__tagline">The page you were tracking doesn't exist — the trail may have been covered by fresh snowfall.</p>
        <div class="hero__ctas">
          <a class="btn btn--primary" href="${o.base}">Back to the den</a>
          <a class="btn btn--ghost" href="${o.base}#contact">Contact ${esc(c.person.shortName)}</a>
        </div>
      </div></div>
    </section>
  </main>
  ${renderFooter(c, o, '404')}`;
}

export function renderSitemap(c: Content, now = new Date()): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${esc(c.site.url)}/</loc><lastmod>${now.toISOString().slice(0, 10)}</lastmod><changefreq>monthly</changefreq><priority>1.0</priority></url>
</urlset>
`;
}

export function renderRobots(c: Content): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${c.site.url}/sitemap.xml\n`;
}

export function renderManifest(c: Content, base: string): string {
  return JSON.stringify(
    {
      name: c.person.name,
      short_name: c.person.shortName,
      description: c.site.description,
      start_url: base,
      scope: base,
      display: 'standalone',
      background_color: c.site.themeColor,
      theme_color: c.site.themeColor,
      icons: [
        { src: `${base}icon-192.png`, sizes: '192x192', type: 'image/png' },
        { src: `${base}icon-512.png`, sizes: '512x512', type: 'image/png' },
        { src: `${base}icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    null,
    2,
  );
}
