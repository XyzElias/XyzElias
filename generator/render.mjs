// Renders the profile artwork from my own commit history.
// Zero dependencies — needs Node 20+ and a GitHub token in GH_TOKEN.
//
//   GH_TOKEN=... node generator/render.mjs [outDir]
//
// With a token that can read my private repos, the artwork covers all of my
// work. Only aggregated numbers end up in the SVGs: no code, no commit
// messages, no private repo names.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const LOGIN = "XyzElias";
const TZ = "Europe/Berlin";
const OUT = process.argv[2] || "dist";
const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE = process.env.RENDER_CACHE; // local iteration: reuse fetched data

// Projects shown as cards. `repo` drives the activity line on each card.
const PROJECTS = [
  { name: "xyzelias-website", repo: "xyzelias-website", url: "open source", lang: "JavaScript", img: "site.webp", w: 440, h: 248, ih: 248,
    text: ["A block world you scroll through,", "with themes that follow the seasons."] },
  { name: "Prismatic", repo: "prismatic-claude-statusline", url: "open source", lang: "JavaScript",
    img: "prismatic.webp", w: 500, h: 118, ih: 67,
    text: ["Gradient status line for Claude Code,", "with a live config editor.", "One file, zero dependencies."] },
];

const STACK = [
  ["every day", ["TypeScript", "React", "Next.js", "Tailwind", "Node.js", "PostgreSQL", "Prisma"]],
  ["also", ["PHP", "MySQL", "Python", "Docker", "tRPC", "Figma"]],
  ["AI", ["Claude", "OpenAI", "prompt engineering", "agents", "MCP"]],
];

// ── palette ──────────────────────────────────────────────────────────────
// Same worlds as on my website. Light mode gets the sunset, dark mode the night,
// and the season follows the date.
const easter = (y) => {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1);
};
const SEASONS = {
  sunset: { day: ["#45306b", "#854a80", "#f28075", "#ffbd8f"], sun: ["#ffdb9e", "#ff8566"], land: ["#dba8db", "#b9a6ee"], nland: ["#4b46a0", "#6a5cc4"], side: ["#ec6870", "#963e80"], ramp: ["#ff7f6b", "#f7c95f", "#2fd3be"] },
  newyear: { day: ["#2c2760", "#5b4a86", "#9a6f9c", "#e8b08e"], sun: ["#ffe3a0", "#ff9a70"], land: ["#b79be0", "#9c93e4"], nland: ["#4a469c", "#6c5cc0"], side: ["#e29e3e", "#7a466e"], ramp: ["#ff8f6b", "#ffd25e", "#7fd8ff"] },
  valentine: { day: ["#6b3370", "#c75c8f", "#ff949e", "#ffccbd"], sun: ["#ffdbcc", "#ff7585"], land: ["#ffb3c7", "#d699d6"], nland: ["#7a3f86", "#a552a0"], side: ["#ee4870", "#8c286e"], ramp: ["#ff5f8a", "#ffb0a0", "#c08cff"] },
  easter: { day: ["#7594db", "#adb8e6", "#facdc2", "#ffeecc"], sun: ["#fff5cc", "#ffcc8f"], land: ["#ccdf9e", "#99d1a8"], nland: ["#3f7f72", "#5a9a7a"], side: ["#8e7ae2", "#4a54a0"], ramp: ["#ff9fc4", "#ffdc7a", "#7fdcae"] },
  halloween: { day: ["#211438", "#5c265c", "#cc4d3d", "#ff8f38"], sun: ["#ffbd5c", "#ff6b24"], land: ["#80578f", "#5c4d8f"], nland: ["#3f3270", "#5b4286"], side: ["#e45c1e", "#4e225c"], ramp: ["#ff7a2a", "#ffc04a", "#a6e05a"] },
  christmas: { day: ["#334080", "#7575b8", "#dba8c2", "#ffd6c2"], sun: ["#ffebc7", "#ff9e80"], land: ["#f0ebff", "#d1deff"], nland: ["#7f8fd0", "#a3b0ea"], side: ["#ce3e4c", "#463e7a"], ramp: ["#ff6b6b", "#ffd87a", "#4fc7a0"] },
};
function season(now) {
  const [y, m, d] = dayKey(now).split("-").map(Number), e = Math.round((Date.UTC(y, m - 1, d) - easter(y)) / 864e5);
  if ((m === 12 && d >= 28) || (m === 1 && d <= 6)) return "newyear";
  if (m === 12) return "christmas";
  if (m === 2 && d >= 12 && d <= 15) return "valentine";
  if ((m === 10 && d >= 24) || (m === 11 && d === 1)) return "halloween";
  return e >= -7 && e <= 1 ? "easter" : "sunset";
}
const themes = (C) => ({
  dark: { night: true, bg: "#2b2045", edge: "#4a3a7c", ink: "#fff6ea", soft: "#dccff2", mute: "#a99bd0", line: "#4a3b70", ember: C.ramp[0], rose: C.ramp[1], violet: C.ramp[2],
    sky: ["#0b0d25", "#1a1a42", "#30305f", "#4a4684"], land: C.nland, side: C.side, sun: C.sun },
  light: { night: false, bg: "#fbf5ff", edge: "#cdbfe8", ink: "#2a1c3a", soft: "#54456f", mute: "#7a6b98", line: "#ddd0ef", ember: mix(C.ramp[0], "#7a1f3a", 0.18), rose: mix(C.ramp[1], "#a04a10", 0.25), violet: mix(C.ramp[2], "#0a4a60", 0.3),
    sky: C.day, land: C.land, side: C.side, sun: C.sun },
});

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (c) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));
// t in [0,1] across ember → gold → teal
const ramp = (T, t) => (t < 0.5 ? mix(T.ember, T.rose, t * 2) : mix(T.rose, T.violet, (t - 0.5) * 2));

// ── fonts ────────────────────────────────────────────────────────────────
const font = (file) => readFileSync(join(HERE, "fonts", file)).toString("base64");
const FONTS = { name: font("name.woff2"), display: font("display.woff2"), text: font("text.woff2") };
const FAMILY = { name: "N", display: "S", text: "M" };
const fontFace = (which) => which.map((w) => `@font-face{font-family:${FAMILY[w]};src:url(data:font/woff2;base64,${FONTS[w]}) format("woff2")}`).join("");
const BASE_CSS = `.n{font-family:N,Arial Black,sans-serif}.s{font-family:S,Impact,sans-serif}.m{font-family:M,system-ui,sans-serif}`;
const image = (file) => `data:image/webp;base64,${readFileSync(join(HERE, "img", file)).toString("base64")}`;

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const k = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n));
const pad2 = (n) => String(n).padStart(2, "0");

// ── GitHub data ──────────────────────────────────────────────────────────
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function gh(path) {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: "application/vnd.github+json", "User-Agent": LOGIN },
  });
  if (res.status === 409 || res.status === 404) return null; // empty or hidden repo
  if (res.status === 202) return { pending: true };          // stats still being computed
  if (res.status === 403 && path.includes("/commits"))
    throw new Error(`403 on ${path}. The token can see this repo but not its commits: give it "Contents: Read-only" on all repositories.`);
  if (!res.ok) throw new Error(`${res.status} ${path}: ${await res.text()}`);
  return res.json();
}
async function paged(path, max = 20) {
  const all = [];
  for (let page = 1; page <= max; page++) {
    const sep = path.includes("?") ? "&" : "?";
    const batch = await gh(`${path}${sep}per_page=100&page=${page}`);
    if (!Array.isArray(batch) || !batch.length) break;
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}
// Weekly lines added/removed by me. GitHub computes these lazily (202).
async function churnOf(fullName) {
  for (let i = 0; i < 8; i++) {
    const stats = await gh(`/repos/${fullName}/stats/contributors`);
    if (Array.isArray(stats)) return stats.find((s) => s.author && s.author.login === LOGIN)?.weeks || [];
    if (!stats) return [];
    await sleep(3000);
  }
  return [];
}

async function collect(since) {
  // /user/repos includes private repos when the token belongs to me.
  let repos = await gh("/user").then((u) => u && u.login === LOGIN).catch(() => false)
    ? await paged("/user/repos?affiliation=owner")
    : await paged(`/users/${LOGIN}/repos?type=owner`);
  repos = repos.filter((r) => !r.fork && !r.archived && r.name !== LOGIN);

  const commits = [];
  const languages = {};
  const stars = {};
  const churn = {}; // week start (unix s) → { a, d }
  for (const r of repos) {
    stars[r.name] = r.stargazers_count;
    const langs = (await gh(`/repos/${r.full_name}/languages`)) || {};
    for (const [key, v] of Object.entries(langs)) languages[key] = (languages[key] || 0) + v;
    if (new Date(r.pushed_at) < since) continue;
    const list = await paged(`/repos/${r.full_name}/commits?author=${LOGIN}&since=${since.toISOString()}`);
    for (const c of list) commits.push({ repo: r.name, private: r.private, date: c.commit.author.date });
    for (const w of await churnOf(r.full_name)) {
      if (w.w * 1000 < since.getTime() - 7 * 864e5 || (!w.a && !w.d)) continue;
      churn[w.w] ||= { a: 0, d: 0 };
      churn[w.w].a += w.a; churn[w.w].d += w.d;
    }
  }
  return { commits, languages, stars, churn, repoCount: repos.length };
}

// ── time helpers (everything in local time) ──────────────────────────────
const parts = (d) => Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", weekday: "short",
}).formatToParts(d).map((p) => [p.type, p.value]));
const dayKey = (d) => { const p = parts(d); return `${p.year}-${p.month}-${p.day}`; };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const daysIn = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
const fmtDate = (d) => { const p = parts(d); return `${+p.day} ${MONTHS[+p.month - 1]} ${p.year}`; };
// 0..51, the last index being the current week
const weekIndex = (now, d) => 51 - Math.floor((now - d) / (7 * 864e5));

function analyse(data, now) {
  const p = parts(now);
  const y = +p.year, m = +p.month - 1;
  // Twelve whole months, the current one last.
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - i, 1));
    months.push({ y: d.getUTCFullYear(), m: d.getUTCMonth(), days: new Array(daysIn(d.getUTCFullYear(), d.getUTCMonth())).fill(0) });
  }
  const perDay = {};
  const weekdays = {};
  const perRepoWeek = {};
  const weeks = new Array(52).fill(0);
  for (const c of data.commits) {
    const d = new Date(c.date);
    const q = parts(d);
    const mo = months.find((x) => x.y === +q.year && x.m === +q.month - 1);
    if (!mo) continue;
    const key = `${q.year}-${q.month}-${q.day}`;
    mo.days[+q.day - 1]++;
    perDay[key] = (perDay[key] || 0) + 1;
    weekdays[q.weekday] = (weekdays[q.weekday] || 0) + 1;
    const w = weekIndex(now, d);
    if (w >= 0) {
      (perRepoWeek[c.repo] ||= new Array(52).fill(0))[w]++;
      weeks[w]++;
    }
  }

  // Streaks over the window, day by day in local time.
  const start = new Date(Date.UTC(months[0].y, months[0].m, 1, 12));
  let longest = 0, run = 0, current = 0;
  const today = dayKey(now);
  for (let t = start; dayKey(t) <= today; t = new Date(t.getTime() + 864e5)) {
    run = perDay[dayKey(t)] ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  // Current streak may start today or yesterday (today isn't over yet).
  for (let t = new Date(now), first = true; ; t = new Date(t.getTime() - 864e5), first = false) {
    if (perDay[dayKey(t)]) current++;
    else if (!first) break;
  }

  // Last 60 days, oldest first.
  const recent = [];
  for (let i = 59; i >= 0; i--) {
    const t = new Date(now.getTime() - i * 864e5);
    recent.push({ date: t, n: perDay[dayKey(t)] || 0 });
  }

  const churn = { a: new Array(52).fill(0), d: new Array(52).fill(0) };
  for (const [w, v] of Object.entries(data.churn || {})) {
    const i = weekIndex(now, new Date(+w * 1000 + 3.5 * 864e5));
    if (i >= 0 && i < 52) { churn.a[i] += v.a; churn.d[i] += v.d; }
  }

  const last = data.commits.map((c) => c.date).sort().pop();
  return {
    months, weekdays, perRepoWeek, weeks, recent, churn,
    total: Object.values(perDay).reduce((a, b) => a + b, 0),
    activeDays: Object.keys(perDay).length,
    longest, current,
    lastCommit: data.commits.find((c) => c.date === last),
  };
}

// ── drawing helpers ──────────────────────────────────────────────────────
// Gaussian smoothing so single-day spikes become hills rather than needles.
function smooth(values, sigma = 1.3) {
  const r = Math.ceil(sigma * 3);
  return values.map((_, i) => {
    let s = 0, w = 0;
    for (let j = -r; j <= r; j++) {
      const v = values[i + j] ?? 0;
      const g = Math.exp(-(j * j) / (2 * sigma * sigma));
      s += v * g; w += g;
    }
    return s / w;
  });
}
const f1 = (n) => n.toFixed(1);
// Catmull-Rom through points → cubic Béziers (segments only, no initial M).
function segments(pts) {
  let d = "";
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d += `C${f1(p1[0] + (p2[0] - p0[0]) / 6)},${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)},${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${f1(p2[0])},${f1(p2[1])}`;
  }
  return d;
}
const curve = (pts) => `M${f1(pts[0][0])},${f1(pts[0][1])}` + segments(pts);

const svg = (w, h, body, fonts, title) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(title)}"><title>${esc(title)}</title><style>${fontFace(fonts)}${BASE_CSS}${body.css || ""}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>${body.svg}</svg>`;

// No cards: everything floats on the page like the islands in my block world.
const noise = (n) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
// The underside of an island: columns of earth that get thinner towards the ends, and a few blocks that broke loose.
function crumble(T, x, y, w, depth, seed = 1, size = 20) {
  const n = Math.round(w / size), s = w / n, top = mix(T.land[0], T.land[1], 0.5), low = T.night ? "#2a2358" : mix(T.side[1], T.land[1], 0.45);
  let o = "";
  for (let i = 0; i < n; i++) {
    const c = 1 - Math.abs((i + 0.5) / n - 0.5) * 2;
    const rows = Math.max(1, Math.round((depth / s) * (0.2 + 1.1 * Math.sqrt(c)) * (0.3 + 0.35 * noise(Math.floor(i / 3) * 5.3 + seed) + 0.45 * noise(i * 3.7 + seed))));
    for (let j = 0; j < rows; j++) {
      const col = mix(mix(top, low, Math.min(1, 0.35 + j / (depth / s))), "#ffffff", noise(i * 5.1 + j * 9.3 + seed) * 0.07);
      o += `<rect x="${f1(x + i * s)}" y="${f1(y + j * s)}" width="${f1(s + 0.4)}" height="${f1(s + 0.4)}" fill="${col}"/>`;
    }
    if (noise(i * 7.7 + seed) > 0.62) {
      const q = s * (0.3 + 0.35 * noise(i + seed * 3)), yy = y + (rows + 0.8 + noise(i * 2.3 + seed) * 1.6) * s;
      o += `<rect class="f" style="animation-delay:${(-noise(i + seed) * 6).toFixed(1)}s" x="${f1(x + (i + 0.3) * s)}" y="${f1(yy)}" width="${f1(q)}" height="${f1(q)}" fill="${mix(top, low, 0.6)}"/>`;
    }
  }
  return o;
}
const FLOAT = `.f{animation:bob 6s ease-in-out infinite}@keyframes bob{50%{transform:translateY(-6px)}}`;
const head = (T, x, title, sub, size = 32) =>
  `<text x="${x}" y="58" class="s" font-size="${size}" fill="${T.ink}">${esc(title)}</text>` +
  (sub ? `<text x="${x}" y="84" class="m" font-size="14" fill="${T.soft}">${esc(sub)}</text>` : "");

// ── hero: my website's world, built from commits ─────────────────────────
// Every stack of blocks is one week. Four rows of thirteen, newest in front.
function hero(T, A) {
  const W = 860, H = 560, cut = 430, stage = 344, cols = 13, cw = W / cols;
  const max = Math.max(1, ...A.weeks);
  let land = "";
  for (let row = 0; row < 4; row++) {
    const near = row / 3, base = 258 + row * 26;
    let stacks = "";
    for (let c = 0; c < cols; c++) {
      const n = A.weeks[row * cols + c], h = Math.round((n ? 10 + (Math.log1p(n) / Math.log1p(max)) ** 1.5 * (112 - row * 14) : 3) / 6) * 6;
      const col = mix(mix(T.land[0], T.land[1], noise(row * 31 + c)), T.sky[3], 0.62 - near * 0.52);
      const x = c * cw, y = base - h, side = mix(col, T.night ? "#140f33" : "#6b4a8c", 0.24);
      stacks += `<rect x="${f1(x)}" y="${y}" width="${f1(cw + 0.4)}" height="${cut - y}" fill="${side}"/>` +
        `<rect x="${f1(x)}" y="${y}" width="${f1(cw + 0.4)}" height="${7 + row * 2}" fill="${col}"/>` +
        `<rect x="${f1(x)}" y="${y}" width="1.2" height="${cut - y}" fill="${mix(col, "#ffffff", 0.35)}" opacity=".35"/>`;
    }
    land += `<g class="r" style="animation-delay:${(row * 0.12).toFixed(2)}s">${stacks}</g>`;
  }
  // flat stage in front, with a grid that runs towards the horizon
  const floor = mix(T.land[0], T.land[1], 0.5), grid = mix(floor, "#ffffff", 0.45);
  let lines = "";
  for (let i = -14; i <= 14; i++) lines += `<path d="M${430 + i * 58},${stage}L${430 + i * 118},${cut}" stroke="${grid}" stroke-width="1.2" opacity=".5"/>`;
  for (const y of [stage + 9, stage + 25, stage + 50]) lines += `<path d="M0,${y}H${W}" stroke="${grid}" stroke-width="1.2" opacity=".5"/>`;

  let stars = "";
  if (T.night) for (let i = 0; i < 70; i++) stars += `<circle cx="${f1(noise(i + 3) * W)}" cy="${f1(noise(i + 91) * 215)}" r="${f1(0.6 + noise(i + 7) * 0.9)}" fill="#dfe4ff" opacity="${f1(0.35 + noise(i + 17) * 0.6)}"/>`;
  const orb = T.night
    ? `<circle cx="650" cy="112" r="34" fill="#eeeeff"/><circle cx="650" cy="112" r="120" fill="url(#halo)"/>`
    : `<circle cx="640" cy="190" r="190" fill="url(#halo)"/><circle cx="640" cy="190" r="98" fill="url(#sun)"/>`;
  // floating blocks
  const floats = [[470, 176, 13, T.violet], [784, 92, 20, T.rose], [742, 196, 11, T.ember], [548, 214, 9, T.rose], [820, 172, 9, T.violet]]
    .map(([x, y, s, c], i) => `<g class="f" style="animation-delay:${-i * 1.3}s"><rect x="${x}" y="${y}" width="${s}" height="${s}" rx="1.5" fill="${mix(c, "#2a1c4a", 0.3)}"/><rect x="${x}" y="${y}" width="${s}" height="${f1(s * 0.3)}" rx="1.5" fill="${c}"/></g>`).join("");

  // the name as flat blocks with a coloured edge
  let name = "";
  for (let d = 8; d > 0; d--) name += `<text x="${34 + d}" y="${100 + d}" class="n" font-size="76" fill="${mix(T.side[0], T.side[1], d / 8)}">XyzElias</text>`;
  name += `<text x="34" y="100" class="n" font-size="76" fill="url(#name)">XyzElias</text>`;

  const last = A.lastCommit;
  const lastText = last ? `last commit ${fmtDate(new Date(last.date))}${last.private ? "" : ` in ${last.repo}`}` : "no commits yet this year";
  const pw = lastText.length * 6.9 + 48;
  return svg(W, H, {
    css: `.r{animation:rise 1s cubic-bezier(.22,1,.36,1) both}@keyframes rise{from{transform:translateY(60px)}}` +
      `.f{animation:bob 6s ease-in-out infinite}@keyframes bob{50%{transform:translateY(-7px)}}` +
      `.pulse{animation:p 2.4s ease-in-out infinite}@keyframes p{50%{opacity:.35}}`,
    svg: `<defs><clipPath id="c"><path d="M0,${cut}V18A18,18 0 0 1 18,0H${W - 18}A18,18 0 0 1 ${W},18V${cut}Z"/></clipPath>` +
      `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${T.sky.map((c, i) => `<stop offset="${[0, 0.25, 0.5, 0.68][i]}" stop-color="${c}"/>`).join("")}</linearGradient>` +
      `<linearGradient id="sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.sun[0]}"/><stop offset="1" stop-color="${T.sun[1]}"/></linearGradient>` +
      `<linearGradient id="name" x1="0" y1="0" x2="0" y2="1"><stop offset=".2" stop-color="#ffffff"/><stop offset="1" stop-color="#ffdcb4"/></linearGradient>` +
      `<radialGradient id="halo"><stop offset=".25" stop-color="${T.night ? "#aab0ff" : T.sun[0]}" stop-opacity=".34"/><stop offset="1" stop-color="${T.night ? "#aab0ff" : T.sun[0]}" stop-opacity="0"/></radialGradient>` + `</defs>` +
      `<g clip-path="url(#c)"><rect width="${W}" height="${H}" fill="url(#sky)"/>${stars}${orb}${land}` +
      `<rect y="${stage}" width="${W}" height="${cut - stage}" fill="${floor}"/>${lines}${floats}` +
      `</g>` + crumble(T, 0, cut, W, 104, 4) +
      name +
      `<text x="38" y="143" class="m" font-size="20" fill="${T.sky[0] === SEASONS.easter.day[0] ? "#2c2360" : "#fff6ea"}">I build things and put them online.</text>` +
      `<rect x="34" y="379" width="${f1(pw)}" height="32" rx="10" fill="#171029"/><rect x="34" y="374" width="${f1(pw)}" height="32" rx="10" fill="#2b2045"/>` +
      `<rect x="47" y="385.5" width="9" height="9" rx="2.200" fill="${T.rose}" class="pulse"/><text x="66" y="394.5" class="m" font-size="13" fill="#fff6ea">${esc(lastText)}</text>`,
  }, ["name", "text"], `XyzElias. A block world built from ${A.total} commits, one stack per week.`);
}

// ── rhythm: when I code + what I code in ─────────────────────────────────
function rhythm(T, A, langs, now) {
  const W = 860, H = 400;
  const cx = 200, cy = 200, r0 = 56, r1 = 160;
  const weeks = A.weeks;
  const max = Math.max(1, ...weeks);
  const ang = (w) => ((w / 52) * 360 - 90) * (Math.PI / 180);
  const P = (rad, a) => `${f1(cx + rad * Math.cos(a))},${f1(cy + rad * Math.sin(a))}`;
  let bars = "";
  weeks.forEach((n, w) => {
    const a0 = ang(w) + 0.012, a1 = ang(w + 1) - 0.012;
    if (!n) { bars += `<circle cx="${P(r0 + 9, (a0 + a1) / 2).split(",")[0]}" cy="${P(r0 + 9, (a0 + a1) / 2).split(",")[1]}" r="1.1" fill="${T.line}"/>`; return; }
    const r = r0 + 4 + Math.sqrt(n / max) * (r1 - r0 - 4);
    // older weeks teal, recent weeks ember, like the ridges up top
    bars += `<path class="b" style="animation-delay:${(0.2 + w * 0.012).toFixed(3)}s" d="M${P(r0 + 4, a0)}L${P(r, a0)}A${r},${r} 0 0 1 ${P(r, a1)}L${P(r0 + 4, a1)}A${r0 + 4},${r0 + 4} 0 0 0 ${P(r0 + 4, a0)}Z" fill="${ramp(T, 1 - w / 51)}"/>`;
  });
  // month labels every quarter, placed where that month starts
  let ticks = "";
  const p = parts(now);
  for (let i = 11; i >= 0; i -= 3) {
    const d = new Date(Date.UTC(+p.year, +p.month - 1 - i, 1));
    const w = Math.max(0, weekIndex(now, d));
    const a = ang(w);
    ticks += `<text x="${f1(cx + (r1 + 16) * Math.cos(a))}" y="${f1(cy + (r1 + 16) * Math.sin(a) + 3.5)}" text-anchor="middle" class="m" font-size="12" fill="${T.mute}">${MONTHS[d.getUTCMonth()]}</text>`;
  }

  const best = weeks.indexOf(max);
  const bestStart = new Date(now.getTime() - (51 - best) * 7 * 864e5);
  const order = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const names = { Mon: "Mondays", Tue: "Tuesdays", Wed: "Wednesdays", Thu: "Thursdays", Fri: "Fridays", Sat: "Saturdays", Sun: "Sundays" };
  const peakDay = order.reduce((a, b) => ((A.weekdays[b] || 0) > (A.weekdays[a] || 0) ? b : a), "Mon");
  // Headline from the trend: last quarter against the nine months before.
  const recentRate = weeks.slice(39).reduce((a, b) => a + b, 0) / 13;
  const earlierRate = weeks.slice(0, 39).reduce((a, b) => a + b, 0) / 39;
  const verdict = recentRate > earlierRate * 1.5 ? "Picking up speed." : recentRate < earlierRate / 1.5 ? "Taking it a bit slower lately." : "Steady as it goes.";
  const activeWeeks = weeks.filter(Boolean).length;
  const bp = parts(bestStart);

  const X = 396;
  const stat = (x, n, label) =>
    `<text x="${x}" y="214" class="s" font-size="50" fill="${T.ink}">${n}</text><text x="${x + 1}" y="234" class="m" font-size="13" fill="${T.mute}">${label}</text>`;

  // languages: one bar, colours stepped through the palette
  const totalBytes = Object.values(langs).reduce((a, b) => a + b, 0) || 1;
  const sorted = Object.entries(langs).sort((a, b) => b[1] - a[1]);
  const shown = sorted.slice(0, 4);
  const rest = sorted.slice(4).reduce((a, [, v]) => a + v, 0);
  if (rest) shown.push(["Other", rest]);
  const barW = W - 36 - X;
  let bx = X, bar = "", legend = "", lx = X;
  shown.forEach(([name, bytes], i) => {
    const w = (bytes / totalBytes) * barW;
    const col = name === "Other" ? T.line : ramp(T, i / Math.max(1, shown.length - 2));
    bar += `<rect x="${f1(bx)}" y="290" width="${f1(Math.max(0, w - 2))}" height="12" rx="3" fill="${col}"/>`;
    bx += w;
    const pct = Math.round((bytes / totalBytes) * 100);
    const label = `${name} ${pct < 1 ? "<1" : pct}%`;
    legend += `<circle cx="${lx + 4}" cy="323" r="4.5" fill="${col}"/><text x="${lx + 12}" y="327.5" class="m" font-size="12" fill="${T.soft}">${esc(label)}</text>`;
    lx += 19 + label.length * 6.2;
  });

  return svg(W, H, {
    css: `.b{transform-origin:${cx}px ${cy}px;animation:grow .9s cubic-bezier(.2,.7,.2,1) both}@keyframes grow{from{transform:scale(.35);opacity:0}}`,
    svg: `<circle cx="${cx}" cy="${cy}" r="${r1}" fill="none" stroke="${T.line}" stroke-dasharray="1 5"/>` +
      `<defs><radialGradient id="ha"><stop offset=".3" stop-color="${T.night ? "#aab0ff" : T.sun[0]}" stop-opacity=".38"/><stop offset="1" stop-color="${T.night ? "#aab0ff" : T.sun[0]}" stop-opacity="0"/></radialGradient>` +
      `<linearGradient id="su" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.night ? "#ffffff" : T.sun[0]}"/><stop offset="1" stop-color="${T.night ? "#cfd0ff" : T.sun[1]}"/></linearGradient></defs>` +
      `<circle cx="${cx}" cy="${cy}" r="175" fill="url(#ha)"/><circle cx="${cx}" cy="${cy}" r="${r0 - 4}" fill="url(#su)"/>` +
      bars + ticks +
      `<text x="${cx}" y="${cy + 6}" text-anchor="middle" class="s" font-size="30" fill="#2a1c3a">${max}</text>` +
      `<text x="${cx}" y="${cy + 21}" text-anchor="middle" class="m" font-size="12" fill="#4a3560">best week</text>` +
      `<text x="${X}" y="68" class="s" font-size="42" fill="${T.ink}">${esc(verdict)}</text>` +
      `<text x="${X}" y="98" class="m" font-size="14" fill="${T.soft}">The ring is my year, one bar per week, clockwise.</text>` +
      `<text x="${X}" y="116" class="m" font-size="14" fill="${T.soft}">Best week: ${max} commits, starting ${+bp.day} ${MONTHS[+bp.month - 1]}. Busiest on ${names[peakDay]}.</text>` +
      `<text x="${X}" y="134" class="m" font-size="14" fill="${T.violet}">Committed something in ${activeWeeks} of the last 52 weeks.</text>` +
      stat(X, A.total, "commits, last 12 months") +
      stat(X + 168, A.activeDays, "days with commits") +
      stat(X + 310, A.longest, "day best streak") +
      `<text x="${X}" y="282" class="m" font-size="13" fill="${T.mute}">what my repos are written in, by size</text>` +
      bar + legend,
  }, ["display", "text"], `My year in commits: ${verdict} ${A.total} commits in twelve months, best week ${max}.`);
}

// ── lines added and removed per week: a skyline and its reflection ───────
function lines(T, A) {
  const W = 860, H = 330;
  const mid = 226, up = 128, bw = W / 52, q = 8;
  const peak = Math.max(1, ...A.churn.a, ...A.churn.d);
  const tall = (v) => (v ? Math.max(1, Math.round((Math.sqrt(v / peak) * up) / q)) * q : 0);
  let city = "", water = "";
  for (let i = 0; i < 52; i++) {
    const x = i * bw, ha = tall(A.churn.a[i]), hd = Math.min(tall(A.churn.d[i]), 88);
    const col = ramp(T, 1 - i / 51), dark = mix(col, T.night ? "#140f33" : "#6b2a5c", 0.3);
    if (ha) {
      city += `<g class="u" style="animation-delay:${(i * 0.012).toFixed(2)}s"><rect x="${f1(x)}" y="${mid - ha}" width="${f1(bw + 0.3)}" height="${ha}" fill="${dark}"/><rect x="${f1(x)}" y="${mid - ha}" width="${f1(bw + 0.3)}" height="6" fill="${col}"/>`;
      // a lit window here and there
      for (let j = 2; j < ha / q - 1; j += 2) if (noise(i * 3.1 + j * 1.7) > 0.6) city += `<rect x="${f1(x + bw / 2 - 2)}" y="${mid - ha + j * q}" width="4" height="4" fill="${T.night ? "#ffd98a" : "#fff3d6"}" opacity=".85"/>`;
      city += `</g>`;
    }
    for (let j = 0; j < hd / q; j++) water += `<rect x="${f1(x + 1)}" y="${mid + 5 + j * q}" width="${f1(bw - 2)}" height="4" rx="2" fill="${col}" opacity="${f1(Math.max(0.12, 0.75 - j * 0.07))}"/>`;
  }
  const add = A.churn.a.reduce((a, b) => a + b, 0), del = A.churn.d.reduce((a, b) => a + b, 0);
  return svg(W, H, {
    css: `.u{transform-box:fill-box;transform-origin:bottom;animation:up .8s cubic-bezier(.2,.7,.2,1) both}@keyframes up{from{transform:scaleY(0)}}`,
    svg: head(T, 4, "Lines of code", "a year of building, one tower per week, and what I deleted mirrored below", 42) +
      `<text x="4" y="124" class="s" font-size="30" fill="${T.ember}">+${k(add)}</text><text x="${20 + `+${k(add)}`.length * 14}" y="124" class="s" font-size="30" fill="${T.violet}">−${k(del)}</text>` +
      city + `<rect y="${mid}" width="${W}" height="2.5" rx="1" fill="${mix(T.land[0], T.land[1], 0.5)}"/>` + water,
  }, ["display", "text"], `Lines of code: ${add} added and ${del} deleted in twelve months.`);
}

// ── the last 30 days as stacks of blocks ─────────────────────────────────
function recent(T, A) {
  const W = 860, H = 248;
  const x0 = 300, base = 176, q = 13, bw = (W - x0) / 30;
  const now30 = A.recent.slice(30), prev30 = A.recent.slice(0, 30);
  const sum = (a) => a.reduce((s, d) => s + d.n, 0);
  const cur = sum(now30), prev = sum(prev30);
  const peak = Math.max(1, ...now30.map((d) => d.n));
  let bars = "";
  now30.forEach((d, i) => {
    const x = x0 + i * bw, n = d.n ? Math.max(1, Math.round(Math.sqrt(d.n / peak) * 10)) : 0, col = ramp(T, 1 - i / 29);
    if (!n) bars += `<rect x="${f1(x + 5)}" y="${base - 5}" width="5" height="5" rx="1" fill="${T.line}"/>`;
    for (let j = 0; j < n; j++) {
      const c = mix(col, "#ffffff", noise(i * 2.9 + j) * 0.12), y = base - (j + 1) * q;
      bars += `<g class="d" style="animation-delay:${(i * 0.018 + j * 0.03).toFixed(2)}s"><rect x="${f1(x)}" y="${y}" width="${f1(bw - 3)}" height="${q - 1}" rx="2" fill="${mix(c, "#2a1250", 0.35)}"/><rect x="${f1(x)}" y="${y}" width="${f1(bw - 3)}" height="${q - 4}" rx="2" fill="${c}"/></g>`;
    }
    if (d.n === peak && d.n > 0) bars += `<text x="${f1(x + (bw - 3) / 2)}" y="${base - n * q - 8}" text-anchor="middle" class="m" font-size="13" fill="${T.soft}">${d.n}</text>`;
  });
  const delta = prev ? Math.round(((cur - prev) / prev) * 100) : 0;
  const trend = !prev ? "nothing to compare with yet" : delta >= 0 ? `up ${delta}% on the 30 before` : `down ${-delta}% on the 30 before`;
  const d0 = parts(now30[0].date);
  return svg(W, H, {
    css: `.d{animation:drop .5s cubic-bezier(.3,1.3,.5,1) both}@keyframes drop{from{transform:translateY(-26px);opacity:0}}${FLOAT}`,
    svg: `<text x="4" y="70" class="s" font-size="42" fill="${T.ink}">Last 30 days</text>` +
      `<text x="4" y="126" class="s" font-size="50" fill="${T.ember}">${cur}</text><text x="${14 + String(cur).length * 23}" y="126" class="m" font-size="14" fill="${T.mute}">commits</text>` +
      `<text x="4" y="152" class="m" font-size="14" fill="${T.soft}">${trend}</text>` +
      bars + `<rect x="${x0 - 8}" y="${base}" width="${W - x0 + 8}" height="7" fill="${mix(T.land[0], T.land[1], 0.5)}"/>` + crumble(T, x0 - 8, base + 7, W - x0 + 8, 34, 11, 11) +
      `<text x="4" y="176" class="m" font-size="13" fill="${T.mute}">since ${+d0.day} ${MONTHS[+d0.month - 1]}</text>`,
  }, ["display", "text"], `Last 30 days: ${cur} commits, ${trend}.`);
}

// ── project: a picture on its own floating island, text next to it ───────
function card(T, P, A, stars, i) {
  const pw = P.w, ph = P.h, W = 860, py = Math.max(0, Math.round(80 - ph / 2)), H = Math.max(214, py + ph + 92);
  const flip = i % 2, px = flip ? W - pw : 0, X = flip ? 4 : pw + 40, wide = W - pw - 44;
  const weeks = A.perRepoWeek[P.repo] || new Array(52).fill(0);
  const sm = smooth(weeks, 1.1), peak = Math.max(1, ...sm);
  const cy = py + Math.round((ph + 14) / 2), base = cy + 78, amp = 28;
  const line = curve(sm.map((v, j) => [X + (wide * j) / 51, base - Math.sqrt(v / peak) * amp]));
  const total = weeks.reduce((a, b) => a + b, 0);
  const facts = [P.lang, stars ? `★ ${stars}` : "", total ? `${total} commit${total === 1 ? "" : "s"} in 12 months` : "brand new"].filter(Boolean).join("  ·  ");
  return svg(W, H, {
    css: FLOAT,
    svg: `<defs><linearGradient id="h" x1="0" x2="1"><stop offset="0" stop-color="${T.violet}"/><stop offset=".5" stop-color="${T.rose}"/><stop offset="1" stop-color="${T.ember}"/></linearGradient>` +
      `<clipPath id="pc"><path d="M${px},${ph}V12a12,12 0 0 1 12,-12H${px + pw - 12}a12,12 0 0 1 12,12V${ph}Z"/></clipPath></defs>` +
      `<g transform="translate(0,${py})"><g clip-path="url(#pc)"><rect x="${px}" width="${pw}" height="${ph}" fill="#0d0b16"/><image x="${px}" y="${(ph - P.ih) / 2}" width="${pw}" height="${P.ih}" href="${image(P.img)}"/></g>` +
      `<rect x="${px - 0}" y="${ph}" width="${pw}" height="9" fill="${mix(T.land[0], T.land[1], 0.5)}"/>` + crumble(T, px, ph + 9, pw, 52, 20 + i * 7, 16) + `</g>` +
      `<text x="${X}" y="${cy - 44}" class="s" font-size="42" fill="${T.ink}">${esc(P.name)}</text>` +
      P.text.map((t, j) => `<text x="${X}" y="${cy - 14 + j * 21}" class="m" font-size="15" fill="${T.soft}">${esc(t)}</text>`).join("") +
      `<path d="${line}" fill="none" stroke="url(#h)" stroke-width="2.5" stroke-linecap="round"/>` +
      `<text x="${X}" y="${base + 26}" class="m" font-size="13" fill="${T.mute}">${esc(facts)}</text>` +
      `<text x="${X + wide}" y="${base + 26}" text-anchor="end" class="m" font-size="13" fill="${T.ember}">open ↗</text>`,
  }, ["display", "text"], `${P.name}: ${P.text.join(" ")}`);
}

// ── stack: a wall, laid brick by brick ───────────────────────────────────
function stack(T) {
  const W = 860, H = 278, h = 38, gap = 4;
  let rows = "", n = 0;
  STACK.forEach(([label, items], r) => {
    const y = 88 + r * (h + gap), start = 118 + [0, 26, 8][r % 3];
    rows += `<text x="4" y="${y + 24}" class="m" font-size="16" fill="${T.soft}">${esc(label)}</text>`;
    let x = start;
    items.forEach((item, j) => {
      const w = item.length * 8 + 34, col = ramp(T, Math.min(1, x / 760));
      rows += `<g class="k" style="animation-delay:${(n++ * 0.045).toFixed(2)}s"><rect x="${f1(x)}" y="${y}" width="${f1(w)}" height="${h}" rx="4" fill="${mix(col, "#1a1033", 0.42)}"/><rect x="${f1(x)}" y="${y}" width="${f1(w)}" height="${h - 6}" rx="4" fill="${col}"/><rect x="${f1(x + 4)}" y="${y + 2}" width="${f1(w - 8)}" height="2" rx="1" fill="#ffffff" opacity=".35"/>` +
        `<text x="${f1(x + w / 2)}" y="${y + 21}" text-anchor="middle" class="m" font-size="15" fill="#1d1233">${esc(item)}</text></g>`;
      x += w + gap;
    });
  });
  const y = 88 + STACK.length * (h + gap);
  return svg(W, H, {
    css: `.k{animation:lay .5s cubic-bezier(.3,1.3,.5,1) both}@keyframes lay{from{transform:translateY(-30px);opacity:0}}${FLOAT}`,
    svg: `<text x="4" y="54" class="s" font-size="42" fill="${T.ink}">What I reach for</text>` + rows +
      `<rect x="110" y="${y}" width="712" height="7" fill="${mix(T.land[0], T.land[1], 0.5)}"/>` + crumble(T, 110, y + 7, 712, 38, 31, 11),
  }, ["display", "text"], `Stack: ${STACK.map(([l, i]) => `${l}: ${i.join(", ")}`).join(". ")}.`);
}

// ── main ─────────────────────────────────────────────────────────────────
const now = new Date();
const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1) - 864e5);
let data;
if (CACHE && existsSync(CACHE)) data = JSON.parse(readFileSync(CACHE, "utf8"));
else {
  if (!TOKEN) throw new Error("Set GH_TOKEN");
  data = await collect(since);
  if (CACHE) writeFileSync(CACHE, JSON.stringify(data));
}
const A = analyse(data, now);
mkdirSync(OUT, { recursive: true });
// Some air above and below, so the sections breathe.
const GAP = 16;
function frame(svgText) {
  const [, w, h] = svgText.match(/viewBox="0 0 (\d+) (\d+)"/).map(Number);
  const W = w, H = h + 2 * GAP;
  return svgText
    .replace(/viewBox="[^"]*" width="\d+" height="\d+"/, `viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"`)
    .replace("</style>", `</style><g transform="translate(0,${GAP})">`)
    .replace(/<\/svg>$/, "</g></svg>");
}
const pick = process.env.SEASON || season(now); // SEASON=halloween to preview another one
for (const [name, T] of Object.entries(themes(SEASONS[pick]))) {
  const out = (file, body) => writeFileSync(join(OUT, `${file}-${name}.svg`), file === "hero" ? body : frame(body));
  out("hero", hero(T, A));
  out("rhythm", rhythm(T, A, data.languages, now));
  out("lines", lines(T, A));
  out("recent", recent(T, A));
  out("stack", stack(T));
  PROJECTS.forEach((P, i) => out(`project-${i + 1}`, card(T, P, A, data.stars[P.repo], i)));
}
console.log(`${A.total} commits, ${A.activeDays} active days, ${data.repoCount} repos → ${OUT}/`);
