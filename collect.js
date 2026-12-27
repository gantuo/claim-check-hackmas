'use strict';

const WATCH = [['highlight/highlight', 8032], ['tryabby/abby', 68], ['onyx-dot-app/onyx', 2281], ['outerbase/starbasedb', 71], ['arakoodev/EdgeChains', 290], ['getdozer/dozer', 1653], ['Expensify/App', 110658], ['PG-AGI/toingg-jarvis', 13], ['flydelabs/flyde', 112], ['coollabsio/coolify', 7743], ['tscircuit/tscircuit', 1076], ['speakers-in-tech/conference-data', 11]];
const BOTS = new Set(['algora-pbc[bot]', 'algora-io[bot]']);
const SEARCH = '/search/issues?q=' + encodeURIComponent('is:issue label:"💰 Rewarded" sort:updated-desc') + '&per_page=100';

function parseIssueUrl(u) { const m = typeof u === 'string' && /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/issues\/(\d+)\/?$/.exec(u); return m ? { repo: m[1] + '/' + m[2], number: +m[3] } : null; }
const names = x => Array.isArray(x) ? x.map(l => typeof l === 'string' ? l : l && typeof l.name === 'string' ? l.name : '').filter(Boolean) : [];
const rewarded = x => names(x).some(n => n.includes('Rewarded'));
const assigned = i => Array.isArray(i.assignees) && i.assignees.length > 0;
const bot = c => { const l = c && c.user && c.user.login; return typeof l === 'string' && BOTS.has(l.toLowerCase()); };

function firstDollar(t) {
  if (typeof t !== 'string') return null;
  const re = /\$\s*(\d[\d,]*(?:\.\d+)?)\s*([kK])?/g; let m;
  while ((m = re.exec(t))) {
    const e = t.indexOf('\n', re.lastIndex), line = t.slice(t.lastIndexOf('\n', m.index - 1) + 1, e < 0 ? t.length : e);
    if (/\b(?:USDC|USDT)\b/i.test(line)) continue;
    let v = +m[1].replace(/,/g, ''); if (m[2]) v *= 1000;
    if (Number.isFinite(v)) return Math.round(v);
  }
  return null;
}
function labelUsd(x) { for (const n of names(x)) { if (/\b(?:USDC|USDT)\b/i.test(n)) continue; const a = firstDollar(n); if (a != null) return a; } return null; }
function titleUsd(t) { if (typeof t !== 'string') return null; const m = /^\s*\[([^\]]*)\]/.exec(t); return m && /^\s*\$/.test(m[1]) && !/\b(?:USDC|USDT)\b/i.test(m[1]) ? firstDollar(m[1]) : null; }
function trusted(c, o) { const a = typeof (c && c.author_association) === 'string' ? c.author_association.toUpperCase() : ''; const l = c && c.user && c.user.login; return a === 'OWNER' || a === 'MEMBER' || a === 'COLLABORATOR' || (typeof l === 'string' && l.toLowerCase() === o.toLowerCase()); }
function commands(b) {
  if (typeof b !== 'string') return [];
  const re = /\/bounty\b[ \t]*\$\s*/gi, out = []; let m;
  while ((m = re.exec(b))) {
    const le = b.indexOf('\n', m.index), line = b.slice(b.lastIndexOf('\n', m.index - 1) + 1, le < 0 ? b.length : le);
    if (/\b(?:USDC|USDT)\b/i.test(line)) continue;
    const r = b.slice(re.lastIndex), a = /^(\d[\d,]*(?:\.\d+)?)\s*([kK])?/.exec(r);
    if (!a) continue;
    let v = +a[1].replace(/,/g, ''); if (a[2]) v *= 1000;
    if (Number.isFinite(v)) out.push(Math.round(v));
  }
  return out;
}
function trustedBounty(cs, o) { if (!Array.isArray(cs)) return null; for (const c of cs) { if (!trusted(c, o)) continue; const v = commands(c.body); if (v.length) return v[0]; } return null; }
function botBounty(cs) {
  if (!Array.isArray(cs)) return null;
  for (const c of cs) { if (!bot(c) || typeof c.body !== 'string' || !/\bbounty\b/i.test(c.body)) continue; const p = c.body.search(/\bbounty\b/i); const v = firstDollar(c.body.slice(p)) ?? firstDollar(c.body); if (v != null) return v; }
  return null;
}
function awarded(cs) { return Array.isArray(cs) && cs.some(c => bot(c) && typeof c.body === 'string' && /has been awarded|you(?:'|’|&#39;)?ve been awarded/i.test(c.body)); }
function attempts(cs) {
  if (!Array.isArray(cs)) return 0;
  const u = new Set(); for (const c of cs) { const l = c && c.user && c.user.login; if (typeof l === 'string' && typeof c.body === 'string' && /^\/(?:attempt|claim)(?=\s|$)/m.test(c.body)) u.add(l.toLowerCase()); }
  return u.size;
}
function restriction(repo, count, i) {
  const r = [];
  if (repo.toLowerCase() === 'expensify/app') r.push('Verified Upwork account required');
  if (count > 100) r.push('First 100 comments sampled');
  const c = Date.parse(i.created_at), u = Date.parse(i.updated_at);
  if (Number.isFinite(c) && Number.isFinite(u)) { const y = new Date(c); y.setUTCFullYear(y.getUTCFullYear() + 1); if (u > y.getTime()) r.push('Long-running thread'); }
  return r.join('; ');
}
function analyse(issue, comments, prior) {
  const u = parseIssueUrl(issue && issue.html_url); if (!u) throw new Error('Invalid issue URL');
  const number = +issue.number; if (u.number !== number) throw new Error('Issue number mismatch');
  const repo = u.repo, owner = repo.split('/')[0];
  const count = Math.max(0, Math.trunc(+issue.comments || 0));
  const list = Array.isArray(comments) ? comments : [];
  const title = String(issue.title ?? '').slice(0, 110);
  const usd = labelUsd(issue.labels) ?? titleUsd(issue.title) ?? trustedBounty(list, owner) ?? botBounty(list) ?? 0;
  return { repo, number, title, usd, updated: typeof issue.updated_at === 'string' ? issue.updated_at.slice(0, 10) : '', open: issue.state === 'open', assigned: assigned(issue), comments: count, awarded: rewarded(issue.labels) || awarded(list), prior: Number.isFinite(+prior) ? Math.trunc(+prior) : 0, attempts: attempts(list), checked: Array.isArray(comments) && comments.length >= count, restriction: restriction(repo, count, issue) };
}
function searchRef(it) {
  if (!it || typeof it !== 'object') return null;
  let repo = '', num = +it.number;
  if (typeof it.html_url === 'string') { const p = parseIssueUrl(it.html_url); if (!p) return null; if (!Number.isInteger(num) || num <= 0) num = p.number; if (p.number !== num) return null; repo = p.repo; }
  if (typeof it.repository_url === 'string') { const m = /^https:\/\/api\.github\.com\/repos\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/?$/.exec(it.repository_url); if (!m) return null; const r = m[1] + '/' + m[2]; if (repo && repo !== r) return null; repo = r; }
  if (it.repository && typeof it.repository.full_name === 'string') { const r = it.repository.full_name; if (repo && repo !== r) return null; repo = r; }
  return repo && Number.isInteger(num) && num > 0 ? { repo, number: num } : null;
}
async function collect(get, now = new Date()) {
  const date = now.toISOString().slice(0, 10), dayStart = Date.parse(date + 'T00:00:00.000Z');
  const tasks = [async () => { try { return await get(SEARCH); } catch { return null; } }];
  for (const [repo, n] of WATCH) {
    tasks.push(async () => {
      try {
        const issue = await get(`/repos/${repo}/issues/${n}`), u = parseIssueUrl(issue && issue.html_url);
        if (!issue || issue.number !== n || issue.pull_request || !u || u.repo !== repo || u.number !== n) return null;
        let comments = null;
        if (issue.state === 'open' && !assigned(issue) && !rewarded(issue.labels)) { try { const d = await get(`/repos/${repo}/issues/${n}/comments?per_page=100`); if (Array.isArray(d)) comments = d; } catch { comments = null; } }
        return analyse(issue, comments, 0);
      } catch { return null; }
    });
  }
  const out = new Array(tasks.length); let next = 0;
  async function worker() { while (next < tasks.length) { const i = next++; out[i] = await tasks[i](); } }
  await Promise.all([worker(), worker(), worker()]);
  const rows = out.slice(1).filter(Boolean), items = out[0] && Array.isArray(out[0].items) ? out[0].items : [];
  for (const row of rows) { for (const it of items) { const r = searchRef(it); if (r && r.repo === row.repo && r.number !== row.number && !it.pull_request && rewarded(it.labels) && typeof it.created_at === 'string' && Date.parse(it.created_at) < dayStart) { row.prior = r.number; break; } } }
  if (rows.length < 4) throw new Error('Insufficient valid rows');
  return { rows, date, skipped: WATCH.length - rows.length };
}
module.exports = { collect, analyse };
