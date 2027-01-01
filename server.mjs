import http from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes,randomInt,scryptSync,timingSafeEqual} from 'node:crypto'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {parse} from './vendor/sync.cjs'
import qr from './vendor/qrcode.mjs'
import {features,predict,phase,late} from './logic.mjs'
process.env.TZ='Africa/Casablanca'
const db=new DatabaseSync(process.env.DB||'presence.db')
const all=(q,...a)=>db.prepare(q).all(...a),one=(q,...a)=>db.prepare(q).get(...a),run=(q,...a)=>db.prepare(q).run(...a)
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT,email TEXT UNIQUE,role TEXT,grp TEXT,modules TEXT,active INTEGER,hash TEXT,initial INTEGER);
CREATE TABLE IF NOT EXISTS catalog(kind TEXT,name TEXT,PRIMARY KEY(kind,name));
CREATE TABLE IF NOT EXISTS lessons(id INTEGER PRIMARY KEY,owner INTEGER,module TEXT,grp TEXT,start INTEGER,end INTEGER,delay INTEGER,grace INTEGER,open INTEGER DEFAULT 0,closed INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS roster(sid INTEGER,uid INTEGER,arrival INTEGER,reason TEXT,decision TEXT,PRIMARY KEY(sid,uid));
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,at INTEGER,actor INTEGER,action TEXT,subject TEXT,before TEXT,after TEXT);
CREATE TRIGGER IF NOT EXISTS immutable BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TRIGGER IF NOT EXISTS permanent BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT,'immutable'); END;`)
const token=()=>randomBytes(24).toString('hex')
function hash(p,salt=token()){return salt+':'+scryptSync(p,salt,64).toString('hex')}
function add(name,email,role,grp,modules,p,initial=1){
 return run('INSERT INTO users VALUES(NULL,?,?,?,?,?,1,?,?)',name,email,role,grp,modules,hash(p),initial).lastInsertRowid
}
const demo=process.argv.includes('--demo')
if(!one('select id from users')){
 const p=process.env.ADMIN_PASSWORD||(demo?token().slice(0,16):'')
 if(p.length<12)throw Error('Définir ADMIN_PASSWORD (12 caractères minimum) ou lancer avec --demo')
 db.exec('BEGIN')
 add('Administration','admin@ecole.ma','admin','','',p,+!demo)
 if(demo){
   writeFileSync('acces-local.txt','Démo uniquement • mot de passe commun pour admin, prof et etudiant @ecole.ma\n'+p,{mode:0o600})
   run("insert into catalog values ('grp','GI2-G1'),('module','Développement web')")
   add('Salma Amrani','prof@ecole.ma','enseignant','','Développement web',p,0)
   for(const [i,n] of ['Yassine Idrissi','Inès Alaoui','Nora Bennani','Adam El Fassi','Aya Karim','Omar Saïdi'].entries())
     add(n,(i?'eleve'+i:'etudiant')+'@ecole.ma','etudiant','GI2-G1','',p,0)
   for(let i=6;i;i--){
     const t=Date.now()-i*86400000
     run("insert into lessons values(NULL,2,'Développement web','GI2-G1',?,?,10,0,1,1)",t,t+3600000)
     for(let j=3;j<=8;j++)run('insert into roster values(?,?,?,NULL,NULL)',7-i,j,(i+j)%4&&!(j===5&&i<=3)?t+j*90000:null)
   }
 }
 db.exec('COMMIT')
}
let model
try{model=JSON.parse(readFileSync('model.json'));if(model.w.length!==4||!model.curve)model=null}catch{model=null}
const auth=new Map(),codes=new Map(),limits=new Map()
function check(ok,msg='Accès refusé',status=403){if(!ok)throw {msg,status}}
function limit(key,max){
 let entry=limits.get(key)
 if(!entry||entry.until<=Date.now())limits.set(key,entry={until:Date.now()+60000,n:0})
 check(++entry.n<=max,'Trop de tentatives. Réessayez dans une minute.',429)
}
setInterval(()=>{for(const map of [limits,auth,codes])for(const [k,v] of map)if(v.until<=Date.now())map.delete(k)},60000).unref()
const revoke=id=>{for(const [k,v] of auth)if(v.id===id)auth.delete(k)}
const valid=(kind,name)=>!!one('SELECT 1 FROM catalog WHERE kind=? AND name=?',kind,name)
function assign(role,grp,modules){
 check(['admin','enseignant','etudiant'].includes(role),'Rôle incorrect')
 check(role==='etudiant'?valid('grp',grp):grp==='','Groupe incorrect')
 check(typeof modules==='string'&&(!modules||role==='enseignant'&&modules.split('|').every(m=>valid('module',m))),'Modules incorrects')
}
function password(p){check(typeof p==='string'&&p.length>=12&&p.length<=128,'Choisissez entre 12 et 128 caractères')}
const safe=({hash,...u})=>u
function api(a,b,req,res){
 const now=Date.now(),key=req.headers.cookie?.match(/(?:^|; *)pq=([a-f0-9]+)/)?.[1],session=auth.get(key)
 if(a==='register'){
   limit('registration'+req.socket.remoteAddress,10)
   check(Object.keys(b).every(k=>['name','email','password'].includes(k)))
   const name=String(b.name||'').trim(),email=String(b.email||'').trim().toLowerCase()
   check(name&&name.length<=100&&email.length<=254&&/^[^@\s]+@[^@\s]+[.][^@\s]+$/.test(email),'Vérifiez votre nom et votre e-mail.')
   password(b.password)
   check(run("INSERT OR IGNORE INTO users VALUES(NULL,?,?,'pending','','',0,?,0)",name,email,hash(b.password)).changes,'Adresse déjà utilisée. Contactez l’administration.')
   return {}
 }
 if(a==='login'){
   const email=String(b.email).trim().toLowerCase()
   limit('ip'+req.socket.remoteAddress,240);limit('email'+email,8)
   const u=one('SELECT * FROM users WHERE email=?',email)
   check(u&&typeof b.password==='string'&&timingSafeEqual(Buffer.from(u.hash),Buffer.from(hash(b.password,u.hash.split(':')[0]))),'Identifiants incorrects')
   check(u.active,u.role==='pending'?'Inscription en attente de validation par l’administration.':'Accès désactivé. Contactez l’administration.')
   const id=token()
   auth.delete(key);auth.set(id,{id:u.id,until:now+8*3600000})
   res.setHeader('Set-Cookie','pq='+id+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800')
   return {}
 }
 const u=session?.until>now&&one('SELECT * FROM users WHERE id=? AND active=1',session.id)
 check(u,'Connexion requise',401)
 if(a==='logout'){auth.delete(key);res.setHeader('Set-Cookie','pq=; Path=/; Max-Age=0');return {}}
 if(a==='password'){
   limit('pwd'+u.id,8)
   check(hash(String(b.old),u.hash.split(':')[0])===u.hash&&b.password!==b.old,'Vérifiez votre ancien et votre nouveau mot de passe')
   password(b.password);run('update users set hash=?,initial=0 where id=?',hash(b.password),u.id)
   revoke(u.id);auth.set(key,session);return {}
 }
 const data={me:safe(u),now}
 if(u.initial){check(a==='state','Changez le mot de passe initial');return data}
 const audit=(action,target,x,y)=>run('insert into audit values(NULL,?,?,?,?,?,?)',now,u.id,action,String(target),JSON.stringify(x),JSON.stringify(y))
 const catalog=all('select * from catalog order by name')
 if(u.role==='admin'){
   if(a==='state')return {...data,catalog,users:all('select * from users').map(safe),audit:all('select audit.*,users.name from audit join users on actor=users.id order by audit.id desc')}
   if(a==='catalog'){
     check(['grp','module'].includes(b.kind)&&typeof b.name==='string'&&/^[^|\r\n]{1,80}$/.test(b.name.trim()),'Nom invalide')
     check(run('insert or ignore into catalog values(?,?)',b.kind,b.name.trim()).changes,'Déjà enregistré');return {}
   }
   if(a==='import'){
     password(b.password)
     const report=[],lines=String(b.csv).replace(/^\uFEFF/,'').trim().split(/\r?\n/)
     check(lines.length<=501,'Maximum 500 comptes')
     const delimiter=lines[0].includes(';')?';':','
     lines.forEach((line,i)=>{
       if(!i&&/^nom[,;]/i.test(line))return
       try{
         const [name,emailRaw,grp='',r='',modules='',...extra]=parse(line,{delimiter,trim:true})[0]
         const role=(r||'etudiant').toLowerCase().replace('é','e').replace('administrateur','admin'),email=emailRaw?.toLowerCase()
         check(!extra.length&&name&&name.length<=100&&/^[^@\s]+@[^@\s]+$/.test(email),'Format ou e-mail invalide')
         assign(role,grp,modules);check(!one('select id from users where email=?',email),'Adresse déjà inscrite')
         add(name,email,role,grp,modules,b.password)
         report.push((i+1)+' • '+email+' créé')
       }catch(e){report.push((i+1)+' • '+(e.msg||'Ligne CSV invalide'))}
     })
     return {report}
   }
   const v=one('select * from users where id=?',b.uid??0)
   check(v&&v.id!==u.id)
   if(a==='reset'){password(b.password);run('update users set hash=?,initial=1 where id=?',hash(b.password),v.id)}
   else{
     check(a==='account'&&[0,1].includes(b.active))
     if(v.role==='pending')check((b.role==='etudiant'&&b.active===1)||(b.role==='rejected'&&b.active===0&&b.grp===''&&b.modules===''))
     if(b.role==='rejected')check(v.role==='pending')
     else assign(b.role,b.grp,b.modules)
     run('update users set role=?,grp=?,modules=?,active=? where id=?',b.role,b.grp,b.modules,b.active,v.id)
     audit('Compte',v.id,safe(v),safe(one('select * from users where id=?',v.id)))
   }
   revoke(v.id);return {}
 }
 const teacher=u.role==='enseignant'
 if(a==='create'){
   check(teacher&&u.modules.split('|').includes(b.module)&&valid('module',b.module)&&valid('grp',b.grp))
   check([b.start,b.end,b.delay,b.grace].every(Number.isSafeInteger)&&b.end>b.start&&b.end<8640000000000000&&b.end>now&&Math.min(b.delay,b.grace)>=0&&Math.max(b.delay,b.grace)<=1440,'Vérifiez les horaires et les délais')
   const id=run('insert into lessons(owner,module,grp,start,end,delay,grace) values(?,?,?,?,?,?,?)',u.id,b.module,b.grp,b.start,b.end,b.delay,b.grace).lastInsertRowid
   run("insert into roster(sid,uid) select ?,id from users where active=1 and role='etudiant' and grp=?",id,b.grp)
   return {id}
 }
 if(a==='state'){
   const lessons=teacher?all('select * from lessons where owner=? order by start desc',u.id):all('select l.*,arrival,reason,decision from lessons l join roster on sid=l.id where uid=? order by start desc',u.id)
   for(const s of lessons){
     s.phase=phase(s,now)
     if(!teacher){s.status=s.arrival?late(s,s.arrival):s.phase==='Close'?'Absent':'En attente';continue}
     s.rows=all('select r.*,name from roster r join users on uid=users.id where sid=? order by name',s.id)
     for(const r of s.rows)r.status=r.arrival?late(s,r.arrival):s.phase==='Close'?'Absent':'En attente'
     if(s.id!==b.sid)continue
     for(const r of s.rows){
       const h=lessons.filter(l=>l.start<s.start&&phase(l,now)==='Close').map(l=>one('select arrival from roster where sid=? and uid=?',l.id,r.uid)).filter(Boolean).slice(0,6).map(v=>+!!v.arrival)
       if(model&&h.length)r.risk=Math.round(100*predict(model.w,features(h,new Date(s.start).getHours()<12)))
     }
     if(s.phase==='Ouverte'){
       let c=codes.get(s.id)
       if(!c||c.until<=now){
         let short
         do{short=String(randomInt(100000,1000000))}while([...codes.values()].some(v=>v.short===short))
         c={short,secret:token(),until:Math.min(now+60000,s.end+s.grace*60000)}
         codes.set(s.id,c)
       }
       s.code=c.short;s.until=c.until
       const q=qr(0,'M');q.addData((process.env.BASE_URL||'http://'+req.headers.host)+'/#'+s.id+'/'+c.secret);q.make()
       s.image=q.createDataURL(6,24)
     }
   }
   return teacher?{...data,lessons,curve:model?.curve,groups:catalog.filter(c=>c.kind==='grp').map(c=>c.name)}:{...data,lessons}
 }
 if(a==='point'){
   limit('point'+u.id,10)
   check(!teacher&&Object.keys(b).every(k=>['sid','code'].includes(k))&&typeof b.code==='string')
   const sid=b.sid||[...codes].find(([id,c])=>c.short===b.code)?.[0]||0
   const s=one('select * from lessons where id=?',sid),c=codes.get(sid)
   check(s&&s.grp===u.grp,'Code invalide ou groupe incorrect')
   check(phase(s,now)==='Ouverte','Séance close ou hors horaire')
   check(c&&now<c.until&&[c.short,c.secret].includes(b.code),'Code expiré ou incorrect. Relisez le QR.')
   check(run('update roster set arrival=? where sid=? and uid=? and arrival is null',now,sid,u.id).changes,'Présence déjà enregistrée ou inscription absente')
   return {message:'Présence enregistrée • '+late(s,now)}
 }
 const s=one('select * from lessons where id=?',b.sid??0)
 check(s)
 if(a==='justify'){
   check(!teacher&&phase(s,now)==='Close'&&typeof b.text==='string'&&b.text.trim()&&b.text.length<=500)
   check(run('update roster set reason=? where sid=? and uid=? and arrival is null and reason is null',b.text,s.id,u.id).changes)
   return {}
 }
 check(teacher&&s.owner===u.id)
 if(a==='open'||a==='close'){
   check(a==='open'?phase(s,now)==='Prévue'&&now>=s.start:phase(s,now)==='Ouverte','Vérifiez la plage horaire')
   run(a==='open'?'update lessons set open=1 where id=?':'update lessons set closed=1 where id=?',s.id)
   return {}
 }
 const r=one('select * from roster where sid=? and uid=?',s.id,b.uid??0)
 check(r&&s.open)
 if(a==='manual'){
   run('update roster set arrival=?,reason=NULL,decision=NULL where sid=? and uid=?',r.arrival?null:now,s.id,r.uid)
 }else{
   check(a==='decide'&&r.reason&&!r.decision&&['Acceptée','Refusée'].includes(b.choice)&&typeof b.text==='string'&&b.text.trim()&&b.text.length<=500)
   run('update roster set decision=? where sid=? and uid=?',b.choice+' • '+b.text,s.id,r.uid)
 }
 audit(a,s.id+'/'+r.uid,r,one('select * from roster where sid=? and uid=?',s.id,r.uid))
 return {}
}
const files={'/':'index.html','/app.js':'app.js','/style.css':'style.css','/vue.js':'vendor/vue.js'}
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer')
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'")
 try{
   if(req.method==='GET'&&Object.hasOwn(files,req.url)){
     res.setHeader('Content-Type',(req.url==='/'?'text/html':req.url.endsWith('css')?'text/css':'text/javascript')+'; charset=utf-8')
     return res.end(readFileSync(files[req.url]))
   }
   check(req.method==='POST'&&req.url.startsWith('/api/')&&req.headers['content-type']==='application/json'&&(!req.headers.origin||req.headers.origin==='http://'+req.headers.host))
   let raw='';req.setEncoding('utf8')
   for await(const part of req){raw+=part;check(raw.length<=200000)}
   const body=JSON.parse(raw)
   db.exec('BEGIN IMMEDIATE')
   const out=api(req.url.slice(5),body,req,res)
   db.exec('COMMIT')
   res.setHeader('Content-Type','application/json');res.end(JSON.stringify(out))
 }catch(e){
   if(db.isTransaction)db.exec('ROLLBACK')
   res.statusCode=e.status||400;res.end(JSON.stringify({error:e.msg||'Requête invalide'}))
 }
}).listen(Number(process.env.PORT??8090),process.env.HOST||'127.0.0.1',function(){console.log('PrésenceQR • http://'+this.address().address+':'+this.address().port)})

