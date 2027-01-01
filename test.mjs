import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {phase,late,features,rate,predict} from './logic.mjs'
const s={start:0,end:100,open:1,delay:1,grace:1}
for(const [name,x,y] of [
 ['avant début',phase(s,-1),'Prévue'],['ouverture',phase(s,0),'Ouverte'],['grâce',phase(s,60099),'Ouverte'],['expiration',phase(s,60100),'Close'],['clôture',phase({...s,closed:1},1),'Close'],['retard',late(s,60001),'En retard'],['à temps',late(s,60000),'Présent'],['taux',rate(2,3),67],['groupe vide',rate(0,0),0],['historique',features([0,0,1],true),[1,1/3,1/3,1]],['probabilité',predict([0],[1]),.5]
])test(name,()=>assert.deepEqual(x,y))
test('Recette HTTP sur base vierge',async t=>{
 const p=randomUUID(),password=randomUUID()
 const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,DB:':memory:',PORT:'0',HOST:'127.0.0.1',ADMIN_PASSWORD:p},stdio:['ignore','pipe','inherit']})
 t.after(()=>child.kill())
 const url=String((await once(child.stdout,'data'))[0]).split('http://')[1].trim()
 const client=()=>{
  let cookie=''
  return async(a,b={},status=200)=>{
   const r=await fetch('http://'+url+'/api/'+a,{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(b)})
   cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie
   const v=await r.json();assert.equal(r.status,status,a+' '+v.error);return v
  }
 }
 const admin=client(),prof=client(),other=client(),student=client(),second=client()
 await admin('state',{},401);await admin('login',{email:'admin@ecole.ma',password:p})
 await admin('catalog',{},403)
 await admin('password',{old:p,password})
 for(const [kind,name] of [['grp','A'],['grp','B'],['module','Web']])await admin('catalog',{kind,name})
 const csv='P,p@x,,enseignant,Web\nQ,q@x,,enseignant,Web\nS,s@x,A\nT,t@x,A\nX,x@x,B\ninvalid'
 const result=await admin('import',{csv,password:p})
 assert.equal(result.report.filter(l=>l.includes('créé')).length,5)
 async function connect(c,name){
  await c('login',{email:name+'@x',password:p});await c('password',{old:p,password})
 }
 await connect(prof,'p');await connect(other,'q');await connect(student,'s');await connect(second,'t')
 const wrong=client();await connect(wrong,'x')
 const form={module:'Web',grp:'A',start:Date.now()-1000,end:Date.now()+60000,delay:5,grace:0}
 await student('create',form,403);await prof('create',{...form,module:'X'},403)
 const {id:sid}=await prof('create',form)
 await other('open',{sid},403);await prof('open',{sid})
 const {code,image}= (await prof('state',{sid})).lessons[0]
 assert.match(image,/^data:image/);assert.equal((await other('state')).lessons.length,0)
 for(const a of ['account','catalog','manual','import','reset','close','delete','update'])await student(a,{sid,uid:4,role:'admin'},403)
 await wrong('point',{sid,code},403)
 await student('point',{sid,code:'expired'},403)
 await student('point',{sid,code,arrival:1},403);await student('point',{sid,code,uid:5},403)
 await Promise.all([student('point',{code}),second('point',{sid,code})])
 await student('point',{code},403)
 const state=await student('state',{sid})
 assert(!state.lessons[0].rows&&!state.curve&&!state.lessons[0].code&&state.lessons[0].arrival>form.start)
 await other('manual',{sid,uid:5},403)
 await prof('manual',{sid,uid:5});await prof('close',{sid})
 await second('point',{code,sid},403)
 await second('justify',{sid,text:'Train'});await prof('decide',{sid,uid:5,text:'OK',choice:'Acceptée'})
 assert.match((await second('state')).lessons[0].decision,/Acceptée/)
 assert.equal((await student('state')).lessons[0].reason,null)
 assert.equal((await admin('state')).audit.length,2)
 await admin('audit',{uid:2},403)
 await admin('account',{uid:4,role:'etudiant',grp:'A',modules:'',active:0})
 await student('state',{},401)
 await admin('reset',{uid:5,password:p});await second('state',{},401)
 await second('login',{email:'t@x',password},403)
 await second('login',{email:'t@x',password:p})
 await admin('account',{uid:4,role:'etudiant',grp:'A',modules:'',active:1})
 await student('login',{email:'s@x',password})
 await student('state')
 for(let i=0;i<5;i++)await wrong('point',{code:'000000'},403)
 for(let i=0;i<4;i++)await wrong('point',{code:'000000'},403)
 await wrong('point',{code:'000000'},429)
 const visitor=client(),details={email:'nouveau@example.org',name:'Nouvel étudiant',password:randomUUID().slice(0,8)}
 await visitor('register',{...details,role:'admin'},403)
 await visitor('register',{...details,password:randomUUID().slice(0,7)},403)
 await visitor('register',details)
 await visitor('register',details,403)
 await visitor('login',details,403)
 const pending=(await admin('state')).users.find(x=>x.email===details.email)
 assert.equal(pending.active,0)
 assert.equal(pending.role,'pending')
 const approve={uid:pending.id,role:'etudiant',grp:'A',modules:'',active:1}
 await prof('account',approve,403)
 await admin('account',{...approve,role:'admin',grp:''},403)
 await admin('account',approve)
 await visitor('login',details)
 assert.equal((await visitor('state')).me.grp,'A')
 await prof('logout');await prof('state',{},401)
})
if(process.env.LOAD)test('Charge de pointage',async t=>{
 const p=randomUUID(),password=randomUUID()
 const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,DB:':memory:',PORT:'0',HOST:'127.0.0.1',ADMIN_PASSWORD:p},stdio:['ignore','pipe','inherit']})
 t.after(()=>child.kill())
 const url=String((await once(child.stdout,'data'))[0]).split('http://')[1].trim()
 const client=()=>{
  let cookie=''
  return async(a,b={})=>{
   const r=await fetch('http://'+url+'/api/'+a,{method:'POST',headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(b)})
   cookie=r.headers.get('set-cookie')?.split(';')[0]||cookie
   const v=await r.json();assert.ok(r.ok,v.error);return v
  }
 }
 const admin=client(),prof=client()
 await admin('login',{email:'admin@ecole.ma',password:p})
 await admin('password',{old:p,password})
 await admin('catalog',{kind:'module',name:'Web'})
 await admin('import',{csv:'Prof,p@x,,enseignant,Web',password:p})
 await prof('login',{email:'p@x',password:p});await prof('password',{old:p,password})
 for(const n of [40,120]){
  const grp='G'+n
  await admin('catalog',{kind:'grp',name:grp})
  const users=Array.from({length:n},(_,i)=>({call:client(),email:grp+i+'@x'}))
  await admin('import',{csv:users.map(({email})=>[email,email,grp].join(',')).join('\n'),password:p})
  for(const {call,email} of users){await call('login',{email,password:p});await call('password',{old:p,password})}
  const {id:sid}=await prof('create',{grp,module:'Web',start:Date.now()-1,end:Date.now()+120000,delay:10,grace:1})
  await prof('open',{sid})
  const {code}=(await prof('state',{sid})).lessons[0]
  const start=performance.now()
  const times=await Promise.all(users.map(async({call})=>{const t=performance.now();await call('point',{sid,code});return performance.now()-t}))
  console.log(n,'total ms',performance.now()-start,'p95',times.sort((a,b)=>a-b)[Math.ceil(n*.95)-1])
  assert.equal((await prof('state',{sid})).lessons[0].rows.filter(r=>r.arrival).length,n)
 }
})

