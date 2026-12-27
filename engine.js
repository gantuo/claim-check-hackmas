const ClaimCheck = (() => {
  const DAY = 86400000;
  const count = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
  const when = age => age === 0 ? 'today' : count(age, 'day') + ' ago';
  const clean = text => String(text).replace(/</g, '(').replace(/>/g, ')').replace(/;/g, ',').replace(/\s+/g, ' ').trim();
  function daysSince(today, updated) {
    const ms = Date.parse(today + 'T00:00:00Z') - Date.parse(updated + 'T00:00:00Z');
    return Number.isFinite(ms) ? Math.max(0, Math.round(ms / DAY)) : 0;
  }
  function evidencePoints(row) {
    return (row.prior > 0 ? 18 : 0) + (row.checked ? 12 : 0) + (row.usd > 0 ? 6 : 0) + (row.restriction ? 0 : 4);
  }
  const recencyPoints = age => age <= 3 ? 18 : age <= 7 ? 15 : age <= 14 ? 11 : age <= 30 ? 7 : 0;
  function competitionPoints(row) {
    const attempts = Math.max(0, row.attempts);
    const comments = Math.max(0, row.comments);
    const attemptPoints = attempts === 0 ? 8 : attempts === 1 ? 4 : attempts === 2 ? 2 : 0;
    const commentPoints = comments === 0 ? 8 : comments <= 2 ? 6 : comments <= 5 ? 4 : comments <= 10 ? 2 : 0;
    return attemptPoints + commentPoints;
  }
  const amountPoints = usd => usd <= 0 ? 0 : usd >= 1000 ? 2 : 1;
  function scoreFor(row, age, status) {
    if (status === 'skip') return 0;
    const raw = evidencePoints(row) + recencyPoints(age) + competitionPoints(row) + amountPoints(row.usd);
    if (status === 'inspect') return Math.min(100, 50 + Math.round(((raw - 56) / 20) * 50));
    return Math.min(49, 1 + Math.round((raw / 72) * 48));
  }
  function buildReasons(row, age) {
    const reasons = [];
    if (row.awarded) reasons.push('awarded');
    if (!row.open) reasons.push('closed');
    if (row.assigned) reasons.push('assigned');
    reasons.push(row.usd > 0 ? '$' + row.usd + ' posted' : 'no reliable USD quote');
    reasons.push(row.prior > 0 ? 'reward label on #' + row.prior : 'no other reward label found in sample');
    reasons.push(row.checked ? 'comments checked' : 'thread not fully scanned');
    reasons.push(row.restriction ? clean(row.restriction) : row.checked ? 'no restriction noted' : 'verify restrictions in the original issue');
    if (row.attempts > 0) reasons.push(count(row.attempts, 'account') + ' used /attempt or /claim');
    else if (row.checked) reasons.push('no claim commands found');
    reasons.push(count(Math.max(0, row.comments), 'comment'));
    reasons.push(age > 30 ? 'last update ' + when(age) : 'updated ' + when(age));
    return reasons;
  }
  function buildAction(row, age, status) {
    if (status === 'skip') {
      const blockers = [];
      if (row.awarded) blockers.push('awarded');
      if (!row.open) blockers.push('closed');
      if (row.assigned) blockers.push('assigned');
      return 'Skip this row because it is ' + blockers.join(', ') + '. Look for another open, unassigned issue with a clear reward reference.';
    }
    if (status === 'verify') {
      const steps = [];
      if (row.restriction) steps.push('Check the conditions (' + clean(row.restriction) + ').');
      if (row.usd <= 0) steps.push('Look for a reliable USD quote.');
      if (row.prior <= 0) steps.push('Ask for a past payout example.');
      if (!row.checked) steps.push('Check the rest of the discussion.');
      if (row.attempts > 0) steps.push('Ask if new submissions are still welcome.');
      if (age > 30) steps.push('Check for newer activity since the last update ' + when(age) + '.');
      return '' + steps.join(' ');
    }
    return 'This issue has ' + count(Math.max(0, row.comments), 'comment') + ' and was updated ' + when(age) + '. Review reward reference #' + row.prior + ' and the listed USD amount before deciding whether to start.';
  }
  function assess(row, today) {
    const age = daysSince(today, row.updated);
    let status = 'inspect';
    if (row.awarded || !row.open || row.assigned) status = 'skip';
    else if (row.usd <= 0 || row.prior <= 0 || !row.checked || row.restriction || row.attempts > 0 || age > 30) status = 'verify';
    return { ...row, age, status, reasons: buildReasons(row, age), action: buildAction(row, age, status), score: scoreFor(row, age, status) };
  }
  function plan(rows, today, prefs = {}) {
    if (!Array.isArray(rows) || rows.length === 0) return [];
    const options = prefs || {};
    const min = options.min == null ? -Infinity : options.min;
    const max = options.max == null ? Infinity : options.max;
    const query = options.query == null ? '' : String(options.query).toLowerCase();
    const status = options.status == null ? 'all' : String(options.status);
    return rows
      .map(row => assess(row, today))
      .filter(item => {
        if (item.usd < min || item.comments > max) return false;
        if (status !== 'all' && item.status !== status) return false;
        if (!query) return true;
        return String(item.title).toLowerCase().includes(query) || String(item.repo).toLowerCase().includes(query) || ('#'+item.number).includes(query);
      })
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.usd !== a.usd) return b.usd - a.usd;
        if (a.repo !== b.repo) return a.repo < b.repo ? -1 : 1;
        return a.number - b.number;
      });
  }
  return { assess, plan };
})();
if (typeof module !== 'undefined') module.exports = ClaimCheck;
