const test=require('node:test'),assert=require('node:assert/strict'),{assess,plan}=require('./engine'),{collect,analyse}=require('./collect');
const D='2026-02-01',NOW=new Date('2026-02-01T12:00:00Z');
const row=(o={})=>({repo:'highlight/highlight',number:8032,title:'Fix ranking',usd:250,updated:'2026-01-20',open:true,assigned:false,comments:12,awarded:false,prior:7000,attempts:0,checked:true,restriction:'',...o});
const issue=(o={})=>({html_url:'https://github.com/highlight/highlight/issues/8032',number:8032,title:'Fix ranking',state:'open',assignees:[],comments:2,labels:[],created_at:'2026-01-01T00:00:00Z',updated_at:'2026-01-20T12:00:00Z',...o});
const cmt=(login,body,association='NONE',type='User')=>({user:{login,type},body,author_association:association});
const R=(repo,n)=>`/repos/${repo}/issues/${n}`,C=(repo,n)=>`${R(repo,n)}/comments?per_page=100`;
const SP='/search/issues?q='+encodeURIComponent('is:issue label:"💰 Rewarded" sort:updated-desc')+'&per_page=100';
test('assess status, score, age, reasons, action and immutability',()=>{
 const base=row(),snap={...base},a=assess(base,D);
 assert.deepEqual(base,snap);assert.equal(a.age,12);assert.equal(a.status,'inspect');assert.ok(Number.isInteger(a.score)&&a.score>0&&a.score<=100);
 const text=s=>typeof s==='string'&&s.length>0&&!s.includes(';')&&!s.includes('<');
 assert.ok(Array.isArray(a.reasons)&&a.reasons.length>0&&a.reasons.every(text));assert.ok(text(a.action));
 const skip=assess(row({awarded:true,open:false,assigned:true,usd:0,prior:0,attempts:2,checked:false,restriction:'Upwork required',updated:'2025-12-01'}),D);
 assert.equal(skip.status,'skip');assert.equal(skip.score,0);assert.ok(skip.reasons.length>=5);
 assert.equal(assess(row({open:false}),D).status,'skip');assert.equal(assess(row({assigned:true}),D).status,'skip');
 [row({usd:0}),row({prior:0}),row({checked:false}),row({restriction:'Upwork required'}),row({attempts:1}),row({updated:'2026-01-01'})].forEach(r=>{const x=assess(r,D);assert.equal(x.status,'verify');assert.ok(x.score<a.score);});
 assert.ok(assess(row({usd:10}),D).score>assess(row({usd:1000,prior:0}),D).score);
 for(const [u,age,st] of [[D,0,'inspect'],['2026-01-02',30,'inspect'],['2026-01-01',31,'verify'],['2026-02-10',0,'inspect']]){const x=assess(row({updated:u}),D);assert.equal(x.age,age);assert.equal(x.status,st);}
});
test('plan filters, ranks ties, zero filters, empty, immutability',()=>{
 const a=row({repo:'a/a',number:9,title:'Other',usd:50,comments:0,updated:D}),b=row({repo:'a/a',number:3,title:'Other',usd:50,comments:0,updated:D}),c=row({repo:'b/b',number:2,title:'Other',usd:50,comments:0,updated:D}),d=row({repo:'zeta/zeta',number:1,title:'Alpha SEARCH',usd:900,comments:1,prior:0}),e=row({repo:'skip/skip',number:1,title:'Gamma',usd:0,comments:0,awarded:true});
 const rows=[a,b,c,d,e],snap=JSON.stringify(rows),prefs={min:0,max:null,query:'',status:'all'},psnap=JSON.stringify(prefs);
 assert.deepEqual(plan([],D),[]);
 assert.deepEqual(plan(rows,D,prefs).map(x=>`${x.repo}#${x.number}`),['a/a#3','a/a#9','b/b#2','zeta/zeta#1','skip/skip#1']);
 assert.deepEqual(plan(rows,D,{status:'inspect'}).map(x=>x.repo),['a/a','a/a','b/b']);
 assert.deepEqual(plan(rows,D,{query:'alpha'}).map(x=>x.repo),['zeta/zeta']);assert.deepEqual(plan(rows,D,{query:'SKIP'}).map(x=>x.repo),['skip/skip']);
 assert.deepEqual(plan(rows,D,{min:100}).map(x=>x.repo),['zeta/zeta']);
 const z=row({number:31,usd:0,comments:0,prior:0}),one=row({number:32,usd:50,comments:1});
 assert.deepEqual(plan([z,one],D,{min:0,max:0}).map(x=>x.number),[31]);assert.deepEqual(plan([one],D,{max:0}),[]);
 assert.equal(JSON.stringify(rows),snap);assert.equal(JSON.stringify(prefs),psnap);
});
test('analyse exact safe fields ignores untrusted signals',()=>{
 const long='[$500 USDC] '+'x'.repeat(120),comments=[cmt('alice','/attempt'),cmt('alice','/claim'),cmt('bob','hello\n/claim'),cmt('mallory','/bounty $9999\nhas been awarded\nyou\'ve been awarded'),cmt('dave','I can /attempt please','CONTRIBUTOR')];
 const got=analyse(issue({title:long,comments:5}),comments,7000);
 assert.deepEqual(got,{repo:'highlight/highlight',number:8032,title:long.slice(0,110),usd:0,updated:'2026-01-20',open:true,assigned:false,comments:5,awarded:false,prior:7000,attempts:2,checked:true,restriction:''});
 assert.deepEqual(Object.keys(got).sort(),['assigned','attempts','awarded','checked','comments','number','open','prior','repo','restriction','title','updated','usd']);
});
test('analyse trusted USD, bot awards, checked and restrictions',()=>{
 const owner=analyse(issue({comments:3,title:'No amount',labels:[{name:'bug'}]}),[cmt('mallory','/bounty $9999'),cmt('alice','/bounty $2k','OWNER'),cmt('bob','/bounty $3k','MEMBER')],0);
 assert.equal(owner.usd,2000);assert.equal(owner.awarded,false);
 assert.equal(analyse(issue({title:'[$250] Fix',comments:0,labels:[]}),[],0).usd,250);
 assert.equal(analyse(issue({title:'No amount',comments:1,labels:[{name:'$500 USDC'}]}),[cmt('alice','/bounty $500 USDT','OWNER')],0).usd,0);
 const label=analyse(issue({title:'No amount',comments:1,labels:[{name:'💰 $1,250'}]}),[cmt('algora-pbc[bot]','Issue has been awarded to you','NONE','Bot')],0);
 assert.equal(label.usd,1250);assert.equal(label.awarded,true);
 const bot=analyse(issue({title:'No amount',comments:2,labels:[]}),[cmt('algora-io[bot]','Bounty: $1500','NONE','Bot'),cmt('algora-pbc[bot]',"you've been awarded",'NONE','Bot')],0);
 assert.equal(bot.usd,1500);assert.equal(bot.awarded,true);
 const short=analyse(issue({comments:3}),[cmt('u1','/attempt'),cmt('u2','/claim')],0);assert.equal(short.checked,false);assert.equal(short.attempts,2);
 const cs=Array.from({length:150},(_,i)=>cmt('u'+i,'note'));
 const r=analyse(issue({html_url:'https://github.com/Expensify/App/issues/110658',number:110658,comments:150,created_at:'2024-01-01T00:00:00Z',updated_at:'2026-01-20T00:00:00Z'}),cs,0);
 assert.equal(r.repo,'Expensify/App');assert.equal(r.checked,true);
 for(const s of ['Verified Upwork account required','First 100 comments sampled','Long-running thread'])assert.ok(r.restriction.includes(s));
});
test('collect fixed REST paths, early stops, failures and prior',async()=>{
 const seen=[],commentCalls=[];let searches=0;
 const gh=(repo,n,o={})=>({html_url:`https://github.com/${repo}/issues/${n}`,number:n,title:`T${n}`,state:'open',assignees:[],comments:0,labels:[],created_at:'2026-01-01T00:00:00Z',updated_at:'2026-01-20T12:00:00Z',...o});
 const si=(repo,n,labels,created)=>({number:n,repository_url:'https://api.github.com/repos/'+repo,html_url:`https://github.com/${repo}/issues/${n}`,labels,created_at:created});
 const items=[si('highlight/highlight',8032,[{name:'💰 Rewarded'}],'2025-01-01T00:00:00Z'),si('highlight/highlight',7000,[{name:'💰 Rewarded'}],'2025-05-01T00:00:00Z'),si('highlight/highlight',8000,[{name:'💰 Rewarded'}],'2026-03-01T00:00:00Z'),si('highlight/highlight',7001,[{name:'bug'}],'2025-01-01T00:00:00Z'),si('tryabby/abby',777,[{name:'💰 Rewarded'}],'2025-01-01T00:00:00Z')];
 const M={[R('highlight/highlight',8032)]:gh('highlight/highlight',8032,{title:'[$250] Fix ranking',comments:2,updated_at:'2026-01-30T00:00:00Z'}),
  [C('highlight/highlight',8032)]:[cmt('a','/attempt'),cmt('b','hello')],
  [R('tryabby/abby',68)]:gh('tryabby/abby',68,{state:'closed',comments:5}),
  [R('onyx-dot-app/onyx',2281)]:gh('onyx-dot-app/onyx',2281,{assignees:[{login:'dev'}],comments:2}),
  [R('outerbase/starbasedb',71)]:gh('outerbase/starbasedb',71,{labels:[{name:'💰 Rewarded'}],comments:2}),
  [R('arakoodev/EdgeChains',290)]:gh('arakoodev/EdgeChains',290,{comments:2}),
  [R('getdozer/dozer',1653)]:gh('getdozer/dozer',1653,{pull_request:{url:'https://api.github.com/repos/getdozer/dozer/pulls/1653'}}),
  [R('Expensify/App',110658)]:gh('Expensify/App',110658,{html_url:'https://github.com/Expensify/App/issues/999'}),
  [R('PG-AGI/toingg-jarvis',13)]:gh('PG-AGI/toingg-jarvis',14,{html_url:'https://github.com/PG-AGI/toingg-jarvis/issues/13'}),
  [R('flydelabs/flyde',112)]:gh('flydelabs/flyde',112,{comments:0}),
  [C('flydelabs/flyde',112)]:[]};
 const get=async p=>{seen.push(p);if(p===SP){searches++;return {items};}if(p.endsWith('/comments?per_page=100'))commentCalls.push(p);if(p===C('arakoodev/EdgeChains',290))throw new Error('comments failed');if(p===C('flydelabs/flyde',112)||p===C('highlight/highlight',8032))return M[p];if(!(p in M))throw new Error('fetch failed '+p);return M[p];};
 const out=await collect(get,NOW),by=n=>out.rows.find(r=>r.number===n),hi=by(8032);
 assert.equal(out.date,'2026-02-01');assert.equal(out.rows.length,6);assert.equal(out.skipped,6);
 assert.deepEqual(hi,{repo:'highlight/highlight',number:8032,title:'[$250] Fix ranking',usd:250,updated:'2026-01-30',open:true,assigned:false,comments:2,awarded:false,prior:7000,attempts:1,checked:true,restriction:''});
 assert.equal(by(68).checked,false);assert.equal(by(68).open,false);assert.equal(by(68).prior,777);
 assert.equal(by(2281).assigned,true);assert.equal(by(2281).checked,false);assert.equal(by(71).awarded,true);assert.equal(by(71).checked,false);
 assert.equal(by(290).checked,false);assert.equal(by(112).checked,true);assert.equal(by(112).attempts,0);
 assert.equal(searches,1);assert.ok(seen.every(p=>p.startsWith('/repos/')||p===SP));
 assert.deepEqual(commentCalls.sort(),[C('highlight/highlight',8032),C('arakoodev/EdgeChains',290),C('flydelabs/flyde',112)].sort());
});
test('collect caps concurrency and throws below four rows',async()=>{await assert.rejects(collect(async()=>{throw new Error('all failed')},NOW));
 let active=0,peak=0;
 const get=async p=>{if(p===SP)return {items:[]};const b=p.replace('/comments?per_page=100','');if(b!==p)return [];const m=p.match(/^\/repos\/([^/]+\/[^/]+)\/issues\/(\d+)$/);if(!m)throw new Error('bad '+p);active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,15));active--;const repo=m[1],n=+m[2];return {html_url:`https://github.com/${repo}/issues/${n}`,number:n,title:'T',state:'open',assignees:[],comments:0,labels:[],created_at:'2026-01-01T00:00:00Z',updated_at:'2026-01-20T00:00:00Z'};};
 const out=await collect(get,NOW);
 assert.equal(out.rows.length,12);assert.ok(peak<=3);
});
const {discover} = require('./discovery')
test('discovery discards unsafe URLs and never follows a supplied link',async()=>{
 const paths=[],base={rows:[],date:D}
 const one=issue({title:'[$150] Useful task',repository_url:'https://api.github.com/repos/highlight/highlight'})
 const results=await discover(async p=>{
  paths.push(p)
  return p.startsWith('/search/')?{items:[{...one,html_url:'https://invalid.example/other'},{...one,private:true},{...one,repository_url:'https://api.github.com/repos/../repo'},one,one]}:[]
 },base,analyse)
 assert.deepEqual(paths.slice(1),[C('highlight/highlight',8032)])
 assert.equal(results.added,1)
 assert.equal(results.rows[0].usd,150)
 assert.equal((await discover(async()=>{throw Error()},base,analyse)).discovery,'unavailable')
})
test('titles cannot start HTML tags in exported data',()=>{
 const {render}=require('./server')
 const html=render({date:D,rows:[row({title:'</script><script>alert(7)</script>'})]},'Snapshot')
 assert.ok(!html.includes('<script>alert(7)'))
 assert.equal((html.match(/<script>/g)||[]).length,3)
})
