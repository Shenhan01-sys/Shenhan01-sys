// Builds assets/stats.svg and assets/langs.svg from the GitHub API.
// Runs daily in .github/workflows/profile.yml. Needs GITHUB_TOKEN (read-only use).
import { writeFileSync } from "node:fs";

const USER = process.env.PROFILE_USER || "Shenhan01-sys";
const TOKEN = process.env.GITHUB_TOKEN;
if (!TOKEN) throw new Error("GITHUB_TOKEN is required");

const C = { bg: "#040008", plate: "#0D0019", line: "#3C096C", violet: "#7F00FF", hi: "#B373FD", arrive: "#C49DFF", ink: "#FCFAFF", ink2: "#B4B3C5", ink3: "#878594" };
// Build output and generated bindings, not hand-written code.
const IGNORE_LANGS = new Set(["LLVM", "Assembly", "Makefile", "Batchfile", "Procfile", "Dockerfile"]);
const IGNORE_REPOS = new Set(["ToDoList_PemrogramanMobile", "UTS_ManajemenCourse_ProgMobile"]);
const LANG = ["#B373FD", "#7F00FF", "#E4D4FF", "#5B0FB0", "#C49DFF", "#8A4DE0"];

async function gql(query, variables) {
  const r = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json", "User-Agent": "profile-stats" },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json();
  if (j.errors) throw new Error(JSON.stringify(j.errors));
  return j.data;
}

const user = (await gql(
  `query($login:String!){ user(login:$login){
     followers{totalCount}
     contributionsCollection{ contributionCalendar{ totalContributions } totalCommitContributions totalPullRequestContributions }
     repositoriesContributedTo(contributionTypes:[COMMIT,PULL_REQUEST], includeUserRepositories:false){ totalCount }
     repositories(ownerAffiliations:OWNER, privacy:PUBLIC){ totalCount }
   } }`,
  { login: USER },
)).user;

let stars = 0, cursor = null;
const bytes = {};
do {
  const page = (await gql(
    `query($login:String!,$after:String){ user(login:$login){ repositories(first:100, after:$after, ownerAffiliations:OWNER, privacy:PUBLIC, isFork:false){
       pageInfo{hasNextPage endCursor}
       nodes{ name stargazerCount languages(first:10, orderBy:{field:SIZE,direction:DESC}){ edges{ size node{ name } } } }
     } } }`,
    { login: USER, after: cursor },
  )).user.repositories;
  for (const r of page.nodes) {
    stars += r.stargazerCount;
    if (IGNORE_REPOS.has(r.name)) continue;
    for (const e of r.languages.edges) if (!IGNORE_LANGS.has(e.node.name)) bytes[e.node.name] = (bytes[e.node.name] || 0) + e.size;
  }
  cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
} while (cursor);

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const fmt = (n) => n.toLocaleString("en-US");
const updated = new Date().toISOString().slice(0, 10);
const font = `font-family="'Geist Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace"`;

const head = (w, h, title) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
  <style>.in{opacity:0;animation:in .6s ease forwards}@keyframes in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){.in{animation:none;opacity:1}}</style>
  <rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="14" fill="${C.bg}" stroke="${C.line}"/>
  <rect x="1" y="1" width="${w - 2}" height="3" rx="1.5" fill="${C.violet}" opacity=".8"/>`;

// stats card
const cal = user.contributionsCollection;
const items = [
  ["Contributions, last year", cal.contributionCalendar.totalContributions],
  ["Commits, last year", cal.totalCommitContributions],
  ["Public repositories", user.repositories.totalCount],
  ["Stars earned", stars],
  ["Contributed to", user.repositoriesContributedTo.totalCount],
  ["Followers", user.followers.totalCount],
];
const W = 440, H = 252;
let s = head(W, H, "GitHub stats") + `
  <text x="28" y="44" ${font} font-size="13" letter-spacing="2" fill="${C.hi}">// GITHUB STATS</text>`;
items.forEach(([k, v], i) => {
  const col = i % 2, row = Math.floor(i / 2);
  const x = 28 + col * 206, y = 78 + row * 50;
  s += `
  <g class="in" style="animation-delay:${0.1 + i * 0.08}s">
    <text x="${x}" y="${y + 18}" ${font} font-size="24" font-weight="700" fill="${C.ink}">${fmt(v)}</text>
    <text x="${x}" y="${y + 36}" ${font} font-size="11" fill="${C.ink3}">${esc(k)}</text>
  </g>`;
});
s += `
  <text x="${W - 24}" y="${H - 14}" text-anchor="end" ${font} font-size="9.5" fill="${C.ink3}">public repos · updated ${updated}</text>
</svg>
`;
writeFileSync(new URL("../assets/stats.svg", import.meta.url), s);

// languages card
const total = Object.values(bytes).reduce((a, b) => a + b, 0) || 1;
const langs = Object.entries(bytes).sort((a, b) => b[1] - a[1]).slice(0, 6);
const topTotal = langs.reduce((a, [, b]) => a + b, 0) || 1;
let l = head(W, 252, "Top languages") + `
  <text x="28" y="44" ${font} font-size="13" letter-spacing="2" fill="${C.hi}">// TOP LANGUAGES</text>`;
let x0 = 28;
const barW = W - 56;
l += `\n  <rect x="28" y="62" width="${barW}" height="10" rx="5" fill="${C.plate}"/>`;
langs.forEach(([, b], i) => {
  const w = Math.max(2, (b / topTotal) * barW);
  l += `\n  <rect x="${x0.toFixed(1)}" y="62" width="${w.toFixed(1)}" height="10" fill="${LANG[i]}"/>`;
  x0 += w;
});
l += `\n  <rect x="28" y="62" width="${barW}" height="10" rx="5" fill="none" stroke="${C.bg}" stroke-width="2"/>`;
langs.forEach(([name, b], i) => {
  const col = i % 2, row = Math.floor(i / 2);
  const x = 28 + col * 206, y = 104 + row * 38;
  l += `
  <g class="in" style="animation-delay:${0.1 + i * 0.08}s">
    <circle cx="${x + 6}" cy="${y}" r="6" fill="${LANG[i]}"/>
    <text x="${x + 20}" y="${y + 4.5}" ${font} font-size="13" fill="${C.ink}">${esc(name)}</text>
    <text x="${x + 186}" y="${y + 4.5}" text-anchor="end" ${font} font-size="12" fill="${C.ink3}">${((b / total) * 100).toFixed(1)}%</text>
  </g>`;
});
l += `
  <text x="${W - 24}" y="${252 - 14}" text-anchor="end" ${font} font-size="9.5" fill="${C.ink3}">by code size, public repos · updated ${updated}</text>
</svg>
`;
writeFileSync(new URL("../assets/langs.svg", import.meta.url), l);
console.log("stats", items, "langs", langs.map(([n]) => n));
