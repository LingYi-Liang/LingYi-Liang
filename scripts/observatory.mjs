// Builds the profile from live GitHub data, refreshed daily by .github/workflows/observatory.yml:
//   assets/live/icons/<owner>.svg      crisp rounded-square org marks (works on GitHub light & dark)
//   assets/live/en/deck.svg            the past year of contributions as a starfield, swept by a black hole
//   README.md                          generated — edit scripts/content.mjs instead
// Nothing is written unless every truth guard passes, so a failed run leaves yesterday's page in place.
// Local run (no token needed, uses public data):  node scripts/observatory.mjs
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { esc, clean } from './theme.mjs';
import { LOGIN as DEFAULT_LOGIN, SITE, EMAIL, LINE, SYNCED_MERGES, MARKS, DIARY, BANNED } from './content.mjs';
import { deckSvg } from './deck.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LOGIN = process.env.GH_LOGIN || DEFAULT_LOGIN;
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
const HEADERS = {
  'User-Agent': `${LOGIN}-profile`,
  Accept: 'application/vnd.github+json',
  ...(TOKEN && { Authorization: `Bearer ${TOKEN}` }),
};

async function rest(path) {
  const r = await fetch('https://api.github.com' + path, { headers: HEADERS });
  if (!r.ok) throw new Error(`GET ${path} -> ${r.status}`);
  return r.json();
}

async function graphql(query, variables) {
  const r = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { ...HEADERS, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json();
  if (!r.ok || j.errors) throw new Error('GraphQL: ' + JSON.stringify(j.errors || r.status));
  return j.data;
}

async function calendar() {
  if (TOKEN) {
    const data = await graphql(`query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{
      weeks{contributionDays{date contributionCount weekday}}}}}}`, { login: LOGIN });
    return data.user.contributionsCollection.contributionCalendar.weeks.flatMap((w, week) =>
      w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount, weekday: d.weekday, week })),
    );
  }
  const r = await fetch(`https://github.com/users/${LOGIN}/contributions`, { headers: { 'User-Agent': HEADERS['User-Agent'] } });
  if (!r.ok) throw new Error(`contributions page -> ${r.status}`);
  const html = await r.text();
  const counts = {};
  for (const m of html.matchAll(/<tool-tip[^>]*\bfor="(contribution-day-component-\d+-\d+)"[^>]*>([^<]*)<\/tool-tip>/g))
    counts[m[1]] = /^[\d,]+/.test(m[2]) ? parseInt(m[2].replace(/,/g, ''), 10) : 0;
  const days = [];
  for (const m of html.matchAll(/data-date="(\d{4}-\d{2}-\d{2})"\s+id="(contribution-day-component-(\d+)-(\d+))"/g))
    days.push({ date: m[1], count: counts[m[2]] ?? 0, weekday: +m[3], week: +m[4] });
  if (!days.length) throw new Error('could not parse the contributions calendar');
  return days;
}

async function searchAll(q) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const byUrl = new Map();
    let incomplete = false, capped = true;
    for (let page = 1; page <= 10; page++) {
      const j = await rest(`/search/issues?q=${encodeURIComponent(q)}&per_page=100&page=${page}&sort=created&order=desc${attempt > 1 ? `&attempt=${attempt}` : ''}`);
      incomplete ||= j.incomplete_results;
      for (const i of j.items) byUrl.set(i.html_url, i);
      if (j.items.length < 100) { capped = false; break; }
    }
    if (capped) throw new Error(`search "${q}" has more than 1000 results`);
    if (!incomplete) return [...byUrl.values()];
    await new Promise((r) => setTimeout(r, 4000 * attempt));
  }
  throw new Error(`search "${q}" kept returning incomplete results`);
}

async function pullRequestRepos() {
  if (TOKEN) {
    const prs = [];
    let after = null;
    do {
      const { user } = await graphql(`query($login:String!,$after:String){user(login:$login){
        pullRequests(first:100,after:$after,states:[MERGED]){pageInfo{hasNextPage endCursor}nodes{repository{nameWithOwner}}}}}`,
      { login: LOGIN, after });
      prs.push(...user.pullRequests.nodes);
      after = user.pullRequests.pageInfo.hasNextPage ? user.pullRequests.pageInfo.endCursor : null;
    } while (after);
    return prs.map((p) => p.repository.nameWithOwner);
  }
  return (await searchAll(`author:${LOGIN} type:pr is:merged`)).map((i) => i.repository_url.split('/repos/')[1]);
}

async function pullRequests() {
  const upstream = (repo) => repo.split('/')[0].toLowerCase() !== LOGIN.toLowerCase();
  const merged = (await pullRequestRepos()).filter(upstream);

  const credited = new Set();
  for (const repo of new Set(SYNCED_MERGES.map((u) => u.split('/').slice(3, 5).join('/'))))
    if ((await rest(`/repos/${repo}/commits?author=${LOGIN}&per_page=1`)).length) credited.add(repo);

  return { mergedRepos: new Set([...merged, ...credited]) };
}

async function avatars(owners) {
  const dir = join(ROOT, 'assets', 'orgs');
  mkdirSync(dir, { recursive: true });
  const out = {};
  for (const owner of owners) {
    const file = join(dir, `${owner}.png`);
    if (!existsSync(file)) {
      const r = await fetch(`https://github.com/${owner}.png?size=96`, { headers: { 'User-Agent': HEADERS['User-Agent'] } });
      if (!r.ok) continue;
      writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    }
    const buf = readFileSync(file);
    const mime = buf[0] === 0xff && buf[1] === 0xd8 ? 'image/jpeg' : 'image/png';
    out[owner] = `data:${mime};base64,` + buf.toString('base64');
  }
  return out;
}

function orgIconSvg(dataUri, label) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44" role="img" aria-label="${esc(label)}">
  <defs><clipPath id="r"><rect x="1.5" y="1.5" width="41" height="41" rx="9.5"/></clipPath></defs>
  <rect x="1.5" y="1.5" width="41" height="41" rx="9.5" fill="#ffffff"/>
  <image href="${dataUri}" x="1.5" y="1.5" width="41" height="41" clip-path="url(#r)" preserveAspectRatio="xMidYMid slice"/>
  <rect x="1" y="1" width="42" height="42" rx="10" fill="none" stroke="#d0d7de" stroke-width="1.4"/>
</svg>`;
}

const search = (q) => `https://github.com/search?q=${encodeURIComponent(`author:${LOGIN} type:pr ${q}`.trim())}&type=pullrequests`;

const DECK_TEXT = {
  quiet: 'quiet',
  bright: 'bright',
  alt: 'The past year of contributions as a starfield, swept by a small black hole.',
};

function markUrl(m) {
  if (m.url) return m.url;
  if (m.commitsLink) return `https://github.com/${m.repo}/commits/main?author=${LOGIN}`;
  return search(`is:merged repo:${m.repo}`);
}

function formatBeijingTime(date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  const hh = parts.hour === '24' ? '00' : parts.hour;
  return `${parts.year}-${parts.month}-${parts.day} · ${hh}:${parts.minute}`;
}

function diaryStamp() {
  try {
    const dirty = execFileSync('git', ['-C', ROOT, 'status', '--porcelain', '--', DIARY.file], {
      encoding: 'utf8',
    }).trim();
    if (!dirty) {
      const iso = execFileSync('git', ['-C', ROOT, 'log', '-1', '--format=%cI', '--', DIARY.file], {
        encoding: 'utf8',
      }).trim();
      if (iso) return formatBeijingTime(new Date(iso));
    }
  } catch {
    // Fallback to current Beijing time if git metadata is unavailable.
  }
  return formatBeijingTime(new Date());
}

function readDiary() {
  const path = join(ROOT, DIARY.file);
  if (!existsSync(path)) return { entries: [], total: 0, rewritten: null };
  const norm = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
  const preMatch = norm.match(/^(?:\s*#\s+[^\n]*\n)?(?:\s*<!--[\s\S]*?-->\s*\n)?/);
  const preamble = preMatch ? preMatch[0].trimEnd() : '';
  const rest = norm.slice(preMatch ? preMatch[0].length : 0);

  const stamp = diaryStamp();
  const rawEntries = [];
  let current = null;
  let preambleBuf = [];
  let stamped = false;
  let inFence = false;

  for (const line of rest.split('\n')) {
    if (/^```/.test(line.trim())) inFence = !inFence;
    const h = !inFence && line.match(/^#{2,4}(?:\s+(.*))?$/);
    if (h) {
      if (!current && preambleBuf.join('\n').trim()) {
        rawEntries.push({ date: stamp, lines: preambleBuf });
        stamped = true;
      } else if (current) {
        rawEntries.push(current);
      }
      const label = (h[1] || '').trim();
      if (!label || /^(?:now|auto|today)$/i.test(label)) {
        current = { date: stamp, lines: [] };
        stamped = true;
      } else {
        current = { date: label, lines: [] };
      }
      preambleBuf = [];
    } else if (current) {
      current.lines.push(line);
    } else {
      preambleBuf.push(line);
    }
  }
  if (current) {
    rawEntries.push(current);
  } else if (preambleBuf.join('\n').trim()) {
    rawEntries.push({ date: stamp, lines: preambleBuf });
    stamped = true;
  }

  const entries = rawEntries
    .map((e) => ({ date: e.date, body: e.lines.join('\n').trim() }))
    .filter((e) => e.body.length > 0);

  let rewritten = null;
  if (stamped) {
    const sections = entries.map((e) => `#### ${e.date}\n\n${e.body}`);
    rewritten = (preamble ? preamble + '\n\n' : '') + sections.join('\n\n') + '\n';
  }
  return { entries: entries.slice(0, DIARY.previewCount), total: entries.length, rewritten };
}

function renderDiary(diary) {
  const blocks = diary.entries.map((e) => {
    const bodyLines = e.body.split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n');
    return `> <sub><code>${esc(e.date)}</code></sub><br>\n${bodyLines}`;
  });
  const linkText = diary.total > diary.entries.length ? `all ${diary.total} entries → ${DIARY.file}` : DIARY.file;
  const inner = blocks.length
    ? `${blocks.join('\n>\n')}\n>\n> <sub><a href="${DIARY.file}">${esc(linkText)}</a></sub>`
    : `> <sub><a href="${DIARY.file}">${esc(DIARY.file)}</a></sub>`;
  return `<details>\n<summary><small>${esc(DIARY.label)}</small></summary>\n\n${inner}\n\n</details>`;
}

function readme(diary) {
  const icon = (m) => {
    const owner = m.repo.split('/')[0];
    return `<img src="assets/live/icons/${owner}.svg" width="14" height="14" alt="${esc(m.label)}">`;
  };
  const featured = MARKS.filter((m) => !m.compact).map(
    (m) => `${icon(m)}&nbsp;&nbsp;<a href="${markUrl(m)}">${esc(m.display)}</a>${m.note ? ` — ${esc(m.note)}` : ''}`,
  );
  const compact = MARKS.filter((m) => m.compact).map(
    (m) => `${icon(m)}&nbsp;&nbsp;<a href="${markUrl(m)}">${esc(m.display)}</a>`,
  );
  if (compact.length) featured.push(compact.join('&nbsp;&nbsp;·&nbsp;&nbsp;'));

  const chrome = `<!-- Generated by scripts/observatory.mjs from live GitHub data. Edit scripts/content.mjs or ${DIARY.file}, not this file. -->
${LINE}

<p><img src="assets/live/en/deck.svg" width="100%" alt="${esc(DECK_TEXT.alt)}"></p>

<p>
${featured.join('<br>\n')}
</p>

<sub><a href="${SITE}">${SITE.replace('https://', '')}</a> · <a href="mailto:${EMAIL}">${EMAIL}</a></sub>`;

  return { chrome, full: `${chrome}\n\n${renderDiary(diary)}\n` };
}

function guard(F, pages, { assets }) {
  const problems = [];
  for (const m of MARKS) {
    if (!F.mergedRepos.has(m.repo)) problems.push(`mark repo "${m.repo}" has no merged code upstream`);
  }
  for (const [name, body] of pages) for (const phrase of BANNED) if (body.includes(phrase)) problems.push(`${name} contains "${phrase}"`);
  if (assets) for (const [name, body] of pages.filter(([n]) => n.endsWith('.md')))
    for (const m of body.matchAll(/(?:src|srcset)="(assets\/[^"]+)"/g))
      if (!existsSync(join(ROOT, m[1]))) problems.push(`${name} references missing ${m[1]}`);
  if (problems.length) throw new Error('truth guard failed:\n  ' + problems.join('\n  '));
}

const [F, days] = await Promise.all([pullRequests(), calendar()]);
const diary = readDiary();
const owners = [...new Set(MARKS.map((m) => m.repo.split('/')[0]))];
const logos = await avatars(owners);

const out = new Map();
for (const owner of owners) {
  if (!logos[owner]) throw new Error(`missing avatar for org "${owner}"`);
  out.set(`assets/live/icons/${owner}.svg`, orgIconSvg(logos[owner], owner));
}
out.set('assets/live/en/deck.svg', deckSvg(days, DECK_TEXT, 'en'));
const md = readme(diary);
out.set('README.md', md.full);

// Check BANNED only on generated profile chrome (not personal diary text).
const pages = [...out].map(([p, body]) => [p, (p === 'README.md' ? md.chrome : body).replace(/data:[^"]+/g, '')]);
guard(F, pages, { assets: false });
rmSync(join(ROOT, 'assets', 'live'), { recursive: true, force: true });
for (const [p, body] of out) if (p.endsWith('.svg')) {
  mkdirSync(dirname(join(ROOT, p)), { recursive: true });
  writeFileSync(join(ROOT, p), clean(body));
}
guard(F, pages, { assets: true });
if (diary.rewritten !== null) writeFileSync(join(ROOT, DIARY.file), diary.rewritten);
for (const [p, body] of out) if (p.endsWith('.md')) writeFileSync(join(ROOT, p), body);
console.log(`marks: ${MARKS.length} verified · calendar: ${days.length} days · diary: ${diary.total} entries${diary.rewritten ? ' (stamped)' : ''}`);
