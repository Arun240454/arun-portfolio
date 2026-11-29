/**
 * Build-time page renderer (runs in Node inside the Vite plugin). Turns the portfolio's single source
 * of truth — ../src/content.json — into real, crawlable, accessible HTML. Client JS only enhances it.
 * Shared, already-tested helpers are imported straight from the main project (Vite transpiles the TS).
 */
import { formatDuration, formatRange, isFormConfigured } from '../../../src/lib/content.ts';
import { esc, jsonForScript } from '../../../src/lib/escape.ts';

const pad = (n) => String(n).padStart(2, '0');
const ext = (url) => (url.startsWith('mailto:') ? '' : ' target="_blank" rel="noopener noreferrer"');
const arrow =
  '<svg class="i" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14M13 5l7 7-7 7"/></svg>';
const download =
  '<svg class="i" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>';

const sectionHead = (i, label, title, id) =>
  `<p class="kicker"><span>${pad(i)}</span>${esc(label)}</p><h2 class="h2" id="${id}" data-scramble>${esc(title)}</h2>`;

function header(c) {
  const links = c.nav.map((n, i) => `<li><a href="#${esc(n.id)}" data-nav="${esc(n.id)}"><span>${pad(i + 1)}</span>${esc(n.label)}</a></li>`).join('');
  return `
  <a class="skip" href="#main">Skip to content</a>
  <header class="topbar">
    <a class="brand" href="#hero" aria-label="${esc(c.person.name)} — home">
      <span class="brand__name">${esc(c.person.name)}</span><span class="brand__role">${esc(c.person.title)}</span>
    </a>
    <nav class="nav" aria-label="Sections">
      <button class="nav__toggle" type="button" aria-expanded="false" aria-controls="nav-list"><span class="sr">Menu</span><i></i><i></i></button>
      <ol class="nav__list" id="nav-list">${links}</ol>
    </nav>
  </header>`;
}

function hero(c, base) {
  const r = c.person.currentRole;
  // The hero is beat 1 of a three-beat pinned journey (camera path + particle constellation in WebGL).
  const beats = (c.journey ?? [])
    .slice(0, 2)
    .map(
      (b, i) => `
      <div class="beat beat--${i + 2}" data-beat="${i + 1}">
        <p class="kicker"><span>${pad(i + 1)}</span>${esc(b.kicker)}</p>
        <h2 class="beat__title">${esc(b.title)}</h2>
        <p class="beat__text">${esc(b.text)}</p>
      </div>`,
    )
    .join('');
  return `
  <div class="journey" id="journey">
   <div class="journey__stage">
  <section class="hero" id="hero" data-beat="0" aria-labelledby="hero-title">
    <div class="hero__inner">
      <p class="kicker"><span>00</span>${esc(r.title)} · ${esc(r.company)} — ${esc(r.clientRole)}</p>
      <h1 class="hero__title" id="hero-title">
        <span class="hero__name" data-scramble>${esc(c.person.name)}</span>
        <span class="hero__role">${esc(c.person.title)}</span>
      </h1>
      <p class="hero__tagline">${esc(c.person.tagline)}</p>
      <div class="ctas">
        <a class="btn btn--solid" href="#projects">View work ${arrow}</a>
        <a class="btn" href="${base}resume/${esc(c.person.resumeFileName)}" download="${esc(c.person.resumeFileName)}">${download} Resume<span class="sr"> (PDF)</span></a>
      </div>
    </div>
    <a class="scroll-hint" href="#about"><span aria-hidden="true"></span>Scroll</a>
  </section>${beats}
   </div>
  </div>`;
}

/** ASCII preloader shown while the WebGL scene loads (decorative; the HTML content is already there). */
const preloader = () => `
  <div class="preloader" id="preloader" aria-hidden="true">
    <pre class="preloader__bar" id="preloader-bar">[░░░░░░░░░░░░░░░░░░░░░░░░]   0%</pre>
    <p class="preloader__label">SNOW WOLF · INITIALISING</p>
  </div>`;

function about(c) {
  return `
  <section class="section" id="about" aria-labelledby="about-title">
    <div class="panel reveal">
      ${sectionHead(1, 'About', c.about.heading, 'about-title')}
      ${c.about.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}
      <dl class="stats">${c.about.stats.map((s) => `<div><dt>${esc(s.label)}</dt><dd>${esc(s.value)}</dd></div>`).join('')}</dl>
      <ul class="ticks">${c.achievements.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
    </div>
  </section>`;
}

function experience(c, now) {
  const items = c.experience
    .map((e) => {
      const dur = e.end ? ` · ${formatDuration(e.start, e.end, now)}` : '';
      return `
        <li class="job reveal${e.end ? '' : ' job--now'}">
          <p class="job__when"><time datetime="${esc(e.start)}">${esc(formatRange(e.start, e.end))}</time>${esc(dur)}</p>
          <h3 class="job__role">${esc(e.role)} <span>· ${esc(e.company)}</span></h3>
          ${e.clientRole ? `<p class="job__client">${esc(e.clientRole)}</p>` : ''}
          <ul class="job__points">${e.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>
          <ul class="tags" aria-label="Technologies">${e.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        </li>`;
    })
    .join('');
  return `
  <section class="section" id="experience" aria-labelledby="experience-title">
    <div class="panel panel--wide">
      <div class="reveal">${sectionHead(2, 'Experience', 'Tracks in the snow', 'experience-title')}</div>
      <ol class="jobs">${items}</ol>
    </div>
  </section>`;
}

function skills(c) {
  const groups = c.skills.groups
    .map(
      (g) => `
      <li class="skillgroup reveal">
        <h3>${esc(g.label)}</h3>
        <ul>${g.skills.map((s) => `<li title="${esc(s.note)}"><span>${esc(s.name)}</span><i class="lvl" data-level="${s.level}" aria-label="Proficiency ${s.level} of 5"></i></li>`).join('')}</ul>
      </li>`,
    )
    .join('');
  return `
  <section class="section" id="skills" aria-labelledby="skills-title">
    <div class="panel panel--wide">
      <div class="reveal">${sectionHead(3, 'Skills', 'Tools of the trade', 'skills-title')}</div>
      <ul class="skillgroups">${groups}</ul>
    </div>
  </section>`;
}

const flow = (nodes, label) =>
  `<ol class="flow" aria-label="${esc(label)}">${nodes.map((n, i) => `<li><span aria-hidden="true">${i + 1}</span>${esc(n)}</li>`).join('')}</ol>`;

function projects(c) {
  const cards = c.projects
    .map(
      (p, i) => `
      <li class="project reveal">
        <p class="project__n">${pad(i + 1)} / ${pad(c.projects.length)}</p>
        <h3 class="project__title">${esc(p.title)}</h3>
        <p class="project__summary">${esc(p.summary)}</p>
        <p class="project__metric">${p.metrics.map((m) => `<strong>${esc(m.value)}</strong> ${esc(m.label)}`).join(' · ')}</p>
        <ul class="tags">${p.stack.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
        <button class="btn btn--line" type="button" data-open-project="${esc(p.id)}" aria-haspopup="dialog">Case study<span class="sr">: ${esc(p.title)}</span> ${arrow}</button>
      </li>`,
    )
    .join('');
  const templates = c.projects
    .map(
      (p) => `
    <template id="tpl-${esc(p.id)}">
      <p class="kicker"><span>CASE</span>Study</p>
      <h2 class="h2" id="dialog-title">${esc(p.title)}</h2>
      <p class="lead">${esc(p.summary)}</p>
      <h3>Problem</h3><p>${esc(p.problem)}</p>
      <h3>Approach</h3><p>${esc(p.approach)}</p>
      <h3>Architecture</h3>${flow(p.architecture.nodes, `${p.title} architecture`)}<p class="muted">${esc(p.architecture.caption)}</p>
      <h3>Stack</h3><ul class="tags">${p.stack.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
      <h3>Outcome</h3><p class="outcome">${esc(p.outcome)}</p>
    </template>`,
    )
    .join('');
  return `
  <section class="section" id="projects" aria-labelledby="projects-title">
    <div class="panel panel--wide">
      <div class="reveal">${sectionHead(4, 'Projects', 'Selected work', 'projects-title')}</div>
      <ul class="projects">${cards}</ul>
    </div>
    ${templates}
  </section>`;
}

function certifications(c) {
  const items = c.certifications
    .map((x) => {
      const date = x.date && !/TODO/.test(x.date) ? x.date : '';
      const meta = [/TODO/.test(x.issuer) ? 'Issuer to be confirmed' : x.issuer, date, x.expires ? `valid to ${x.expires}` : ''].filter(Boolean).join(' · ');
      const verify = x.url ? ` <a href="${esc(x.url)}"${ext(x.url)}>Verify<span class="sr"> ${esc(x.name)} (opens in a new tab)</span></a>` : '';
      return `<li class="reveal"><h3>${esc(x.name)}</h3><p>${esc(meta)}${verify}</p></li>`;
    })
    .join('');
  const edu = c.education.map((e) => `<li><strong>${esc(e.degree)}</strong> — ${esc(e.school)} <span class="muted">· ${esc(e.years)}</span></li>`).join('');
  return `
  <section class="section" id="certifications" aria-labelledby="certifications-title">
    <div class="panel">
      <div class="reveal">${sectionHead(5, 'Certifications', 'Credentials', 'certifications-title')}</div>
      <ul class="certs">${items}</ul>
      <h3 class="sub reveal">Education</h3>
      <ul class="edu reveal">${edu}</ul>
    </div>
  </section>`;
}

function contact(c) {
  const f = c.contact.form;
  const ok = isFormConfigured(f);
  const links = c.person.links.map((l) => `<li><a href="${esc(l.url)}"${ext(l.url)}>${esc(l.label)}${l.url.startsWith('mailto:') ? '' : '<span class="sr"> (opens in a new tab)</span>'}</a></li>`).join('');
  return `
  <section class="section" id="contact" aria-labelledby="contact-title">
    <div class="panel panel--wide contact reveal">
      <div>
        ${sectionHead(6, 'Contact', c.contact.heading, 'contact-title')}
        <p>${esc(c.contact.text)}</p>
        <p><a href="mailto:${esc(c.person.email)}">${esc(c.person.email)}</a></p>
        <ul class="links">${links}</ul>
      </div>
      <form class="form" id="contact-form" action="${esc(ok ? f.endpoint : `mailto:${c.person.email}`)}" method="post" novalidate
        data-configured="${ok}" data-endpoint="${esc(f.endpoint)}" data-mailto="${esc(c.person.email)}">
        ${f.provider === 'web3forms' && ok ? `<input type="hidden" name="access_key" value="${esc(f.accessKey)}">` : ''}
        <label>Name<input name="name" autocomplete="name" required maxlength="100" aria-describedby="err-name"></label>
        <p class="err" id="err-name"></p>
        <label>Email<input name="email" type="email" autocomplete="email" required maxlength="254" aria-describedby="err-email"></label>
        <p class="err" id="err-email"></p>
        <label>Message<textarea name="message" rows="4" required maxlength="5000" aria-describedby="err-message"></textarea></label>
        <p class="err" id="err-message"></p>
        <div class="hp" aria-hidden="true"><label>Company<input name="company" tabindex="-1" autocomplete="off"></label></div>
        <button class="btn btn--solid" type="submit">Send ${arrow}</button>
        <p class="status" id="form-status" role="status" aria-live="polite"></p>
      </form>
    </div>
  </section>`;
}

function personJsonLd(c) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: c.person.name,
    jobTitle: c.person.title,
    email: `mailto:${c.person.email}`,
    sameAs: c.person.links.filter((l) => l.url.startsWith('https://')).map((l) => l.url),
    worksFor: { '@type': 'Organization', name: c.person.currentRole.company },
    knowsAbout: c.skills.groups.flatMap((g) => g.skills.map((s) => s.name)),
  };
}

export function renderHead(c) {
  return `<title>${esc(c.site.title)}</title>
    <meta name="description" content="${esc(c.site.description)}" />
    <meta property="og:title" content="${esc(c.site.title)}" />
    <meta property="og:description" content="${esc(c.site.description)}" />
    <meta property="og:type" content="profile" />
    <meta name="twitter:card" content="summary_large_image" />
    <script type="application/ld+json">${jsonForScript(personJsonLd(c))}</script>`;
}

export function renderBody(c, { base = '/', now = new Date() } = {}) {
  return `${preloader()}${header(c)}
  <main id="main" tabindex="-1">
    ${hero(c, base)}
    ${about(c)}
    ${experience(c, now)}
    ${skills(c)}
    ${projects(c)}
    ${certifications(c)}
    ${contact(c)}
  </main>
  <footer class="footer"><p>© ${now.getFullYear()} ${esc(c.person.name)}</p><a href="#hero">Back to top ↑</a></footer>
  <dialog class="dialog" id="project-dialog" aria-labelledby="dialog-title">
    <div class="dialog__body" id="dialog-body"></div>
    <button class="dialog__close" type="button" data-close>Close<span class="sr"> case study</span></button>
  </dialog>`;
}
