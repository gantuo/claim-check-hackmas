const QUERY = 'is:issue is:open is:public no:assignee label:"💎 Bounty" -label:"💰 Rewarded" comments:<26 sort:created-desc';
const SEG = /^[A-Za-z0-9._-]+$/;
const BAD = [
  /\b(?:scam|fraud|phish(?:ing)?|ponzi|pyramid|free\s+money|get\s+rich|guaranteed|double\s+your|risk[- ]free|giveaway|lottery|winner|claim\s+(?:reward|prize))\b|\$\s*\d[\d,.]*\s*(?:free|reward)/i,
  /\b(?:ignore|disregard|forget|override)\b.{0,40}\b(?:instruction|prompt|rule|direction|message)s?\b/i,
  /\b(?:system|hidden|developer)\s+prompt\b|\b(?:jailbreak|prompt\s+injection|you\s+are\s+now|act\s+as|developer\s+mode|do\s+anything\s+now|new\s+instructions)\b/i,
  /\b(?:execute|run|follow|obey)\b.{0,25}\b(?:instruction|command|script|code)s?\b/i,
  /\b(?:trading|trader|trades?|forex|binance|coinbase|stocks?|futures?|arbitrage|pump|dump|memecoin|crypto|bitcoin|btc|eth|usdt|nft|airdrop|web3)\b/i,
  /\btokens?\s+rewards?\b|\brewards?\s+tokens?\b|\b(?:free|claim|earn|get|receive)\s+(?:your\s+)?(?:free\s+)?(?:tokens?|coins?|crypto|nfts?|usdt|bitcoin|btc|eth|rewards?|money)\b|\$\s*[a-z][a-z0-9_]*\b/i,
  /\b(?:hack(?:ing|ed|er)?|exploit(?:ing|s)?|malware|ransomware|keylogger|ddos|sql\s*injection|xss|csrf|zero[- ]?day|0[- ]?day|attack(?:ing|s)?|steal(?:ing)?|drain(?:er|ing)?|credentials?|passwords?|seed\s+phrase|private\s+key|backdoor|vulnerabilit(?:y|ies)|unauthorized\s+access)\b/i
];
function safeIssue(it) {
  if (!it || typeof it !== 'object' || it.pull_request || it.state !== 'open' || it.private === true || (it.repository && it.repository.private === true)) return null;
  const n = it.number, prefix = 'https://api.github.com/repos/';
  if (!Number.isSafeInteger(n) || n <= 0 || typeof it.repository_url !== 'string' || !it.repository_url.startsWith(prefix)) return null;
  const repo = it.repository_url.slice(prefix.length), parts = repo.split('/');
  if (parts.length !== 2 || parts.some(p => !SEG.test(p) || /^\.+$/.test(p))) return null;
  if (it.html_url !== `https://github.com/${repo}/issues/${n}` || typeof it.title !== 'string' || !it.title.trim() || BAD.some(re => re.test(it.title))) return null;
  return { repo, n };
}
exports.discover = async function discover(get, baseline, analyse) {
  let items;
  try {
    const data = await get('/search/issues?q=' + encodeURIComponent(QUERY) + '&per_page=30');
    if (!data || !Array.isArray(data.items)) throw new Error();
    items = data.items;
  } catch {
    return { ...baseline, added: 0, discovery: 'unavailable' };
  }
  const baseRows = Array.isArray(baseline.rows) ? baseline.rows : [], seen = new Set(), awarded = new Map();
  for (const r of baseRows) { if (!r || typeof r !== 'object') continue;
    const repo = typeof r.repo === 'string' ? r.repo.toLowerCase() : '';
    seen.add(`${repo}#${r.number}`);
    if (r.awarded === true && Number.isSafeInteger(r.number) && repo && !awarded.has(repo)) awarded.set(repo, r.number); }
  const picks = [], pickedRepos = new Set();
  for (const it of items) {
    if (picks.length >= 4) break;
    const safe = safeIssue(it);
    if (!safe) continue;
    const repo = safe.repo.toLowerCase(), key = `${repo}#${safe.n}`;
    if (seen.has(key) || pickedRepos.has(repo)) continue;
    seen.add(key); pickedRepos.add(repo);
    picks.push({ it, ...safe, prior: awarded.get(repo) || 0 }); }
  const newRows = []; for (const p of picks) {
    let comments = null;
    try { const c = await get(`/repos/${p.repo}/issues/${p.n}/comments?per_page=100`); comments = Array.isArray(c) ? c : null; } catch {}
    let row; try { row = analyse(p.it, comments, p.prior); } catch { continue; }
    const usd = row && Number(String(row.usd).replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(usd) || usd <= 0) continue;
    newRows.push(row);
  }
  return { ...baseline, rows: [...baseRows, ...newRows], added: newRows.length, discovery: 'ok' };
};
