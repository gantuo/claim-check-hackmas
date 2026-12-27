const {execFileSync}=require('node:child_process')
const {readFileSync}=require('node:fs')
const {createServer}=require('node:http')
const {collect,analyse}=require('./collect')
const {discover}=require('./discovery')
const read=name=>readFileSync(__dirname+'/'+name,'utf8')
const snapshot=JSON.parse(read('snapshot.json'))

function gateway(){
  const result=JSON.parse(execFileSync('sprite-env',['connectors','find','github-claim-check'],{encoding:'utf8',timeout:5000}))
  if(result.match!=='connected')throw Error('GitHub connector unavailable')
  const url=new URL(result.connector.gateway_base_url)
  const internal=url.origin==='http://sprite.internal'&&url.pathname.startsWith('/v1/gateway/')
  if((url.protocol!=='https:'&&!internal)||url.username||url.password||url.search||url.hash)throw Error('Invalid gateway')
  return url.href.replace(/\/$/,'')
}
async function load(base=gateway(),request=fetch){
  const signal=AbortSignal.timeout(46000)
  const get=async path=>{
    const r=await request(base+path,{headers:{Accept:'application/vnd.github+json','User-Agent':'claim-check-hackmas'},signal,redirect:'error'})
    if(!r.ok)throw Error('Connector request failed '+r.status)
    return r.json()
  }
  return discover(get,await collect(get),analyse)
}
function render(data,mode){
  const safe=JSON.stringify({...data,mode}).replaceAll('<','\\u003c')
  return read('page.html').replace('/*ENGINE*/',()=>read('engine.js')).replace('/*DATA*/',()=> 'const DATA='+safe)
}
if(require.main===module){
  if(process.argv.includes('--export'))process.stdout.write(render(snapshot,'Snapshot'))
  else{
    let html=render(snapshot,'Snapshot')
    const live=process.argv.includes('--sprite')
    async function refresh(){
      try{const d=await load();html=render(d,'Sprite · GitHub');console.log('Connector sync OK',d.rows.length,new Date().toISOString())}
      catch(e){html=render(snapshot,'Sync failed • Snapshot');console.error('Check the GitHub connector and its read policy. Serving saved data.')}
      setTimeout(refresh,3600000).unref()
    }
    if(live)refresh()
    createServer((req,res)=>{
      if(req.method==='GET'&&req.url==='/source'){
        res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"})
        return res.end(read('README.md')+['server.js','collect.js','discovery.js','engine.js','page.html','snapshot.json','test.js'].map(f=>'\n## '+f+'\n\n````'+f.split('.').pop()+'\n'+read(f)+'\n````\n').join(''))
      }
      if(req.method!=='GET'||req.url!=='/')return res.writeHead(404).end()
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'","Referrer-Policy":"no-referrer"})
      res.end(html)
    }).listen(Number(process.env.PORT||8080),live?'0.0.0.0':'127.0.0.1')
  }
}
module.exports={render,load}
