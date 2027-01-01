import {initializeApp} from './app.mjs'
import {getAuth,signInWithEmailAndPassword,signOut,updatePassword,reauthenticateWithCredential,EmailAuthProvider,createUserWithEmailAndPassword,sendPasswordResetEmail,inMemoryPersistence,setPersistence} from './auth.mjs'
import {getFirestore,collection,doc,getDoc,onSnapshot,setDoc,addDoc,updateDoc,serverTimestamp,query,where,writeBatch} from './firestore.mjs'
import qr from './qrcode.mjs'
import {late,phase,features,predict} from './logic.mjs'
const cfg=await (await fetch('/config.json')).json(),app=initializeApp(cfg),auth=getAuth(app),db=getFirestore(app)
const model=await fetch('/model.json').then(r=>r.json()).catch(()=>null)
const ref=(c,id)=>doc(db,c,String(id)),list=c=>collection(db,c)
const now=serverTimestamp
const cache=new Map(),tokens=new Map()
function clear(){
 for(const v of cache.values())v.stop()
 cache.clear();tokens.clear()
}
function watch(c,field,value){
 const key=JSON.stringify([c,field,value])
 if(!cache.has(key)){
   const obj={}
   obj.ready=new Promise((resolve,reject)=>{
     obj.stop=onSnapshot(field?query(list(c),where(field,'==',value)):list(c),snap=>{
       obj.rows=snap.docs.map(d=>({...d.data(),id:d.id}));resolve()
     },err=>{obj.error=err;reject(err)})
   })
   cache.set(key,obj)
 }
 const item=cache.get(key)
 return item.ready.then(()=>{if(item.error)throw item.error;return item.rows})
}
let profile,unsubscribe
async function me(){
 await auth.authStateReady()
 const uid=auth.currentUser?.uid
 if(!uid)throw Error('Connexion requise')
 if(profile?.id!==uid){
   unsubscribe?.()
   await new Promise((resolve,reject)=>{
     unsubscribe=onSnapshot(ref('users',uid),snap=>{
       profile={...snap.data(),id:uid}
       if(!profile.active)clear()
       resolve()
     },reject)
   })
 }
 if(!profile.active){
   const pending=profile.role==='pending'
   unsubscribe?.();profile=null;clear();await signOut(auth)
   throw Error(pending?'Inscription en attente de validation par l’administration.':'Compte absent de la liste ou désactivé.')
 }
 return profile
}
async function display(s){
 let c=tokens.get(s.id)
 if(!c||Date.now()>=c.until){
  const code=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000),secret=crypto.randomUUID()
  const until=Date.now()+59000
  await setDoc(ref('codes',s.id),{code,secret,at:now()})
  const q=qr(0,'M');q.addData(location.origin+'/#'+s.id+'/'+secret);q.make()
  c={code,image:q.createDataURL(6,24),until}
  tokens.set(s.id,c)
 }
 Object.assign(s,c)
}
function writeLog(batch,u,action,subject,before,after){
 batch.set(doc(list('audit')),{actor:u.id,name:u.name,action,subject,at:now(),before:JSON.stringify(before),after:JSON.stringify(after)})
}
async function run(a,b){
 if(['register','password','import'].includes(a)&&(b.password.length<8||b.password.length>128))throw Error('Choisissez entre 8 et 128 caractères.')
 if(a==='register'){
  await auth.authStateReady()
  if(auth.currentUser)throw Error('Déconnectez-vous avant de créer un compte.')
  try{
   const {user}=await createUserWithEmailAndPassword(auth,b.email,b.password)
   await setDoc(ref('users',user.uid),{email:user.email,name:b.name,role:'pending',grp:'',modules:'',active:0})
   return {}
  }finally{if(auth.currentUser)await signOut(auth)}
 }
 if(a==='login'){
  await signInWithEmailAndPassword(auth,b.email.trim(),b.password)
  await me()
  return {}
 }
 if(a==='logout'){clear();unsubscribe?.();profile=null;await signOut(auth);return {}}
 const u=await me(),teacher=u.role==='enseignant',admin=u.role==='admin'
 if(a==='password'){
  await reauthenticateWithCredential(auth.currentUser,EmailAuthProvider.credential(u.email,b.old))
  await updatePassword(auth.currentUser,b.password);return {}
 }
 if(a==='state'){
   const d={me:u,now:Date.now()}
   if(admin){
    const [catalog,users,audit]=await Promise.all(['catalog','users','audit'].map(c=>watch(c)))
    return {...d,catalog,users,audit:audit.map(r=>({...r,at:r.at?.toMillis()||Date.now()})).sort((a,b)=>b.at-a.at)}
   }
   const [sessions,marks,students,catalog]=await Promise.all([
    teacher?watch('lessons','owner',u.id):watch('lessons','grp',u.grp),
    watch('marks',teacher?'owner':'uid',u.id),
    teacher?watch('users','role','etudiant'):[],teacher?watch('catalog'):[]
   ])
   const index=new Map(marks.map(r=>[r.id,r]))
   d.lessons=sessions.map(s=>{
     const stage=phase(s,d.now)
     function row(v){
       const m=index.get(s.id+'_'+v.id),arrival=m?.arrival?.toMillis()
       return {name:v.name,uid:v.id,arrival,reason:m?.reason,decision:m?.decision,status:arrival?late(s,arrival):stage==='Close'?'Absent':'En attente'}
     }
     return {...s,phase:stage,...(teacher?{rows:students.filter(v=>v.grp===s.grp&&v.active).map(row)}:row(u))}
   }).sort((a,b)=>b.start-a.start)
   if(teacher){
    d.groups=catalog.filter(c=>c.kind==='grp').map(c=>c.name)
    d.curve=model?.curve
    const s=d.lessons.find(l=>l.id===b.sid)
    if(s?.phase==='Ouverte')await display(s)
    if(s&&model)for(const r of s.rows){
      const h=d.lessons.filter(l=>l.start<s.start&&l.phase==='Close'&&l.grp===s.grp).slice(0,6).map(l=>+!!index.get(l.id+'_'+r.uid)?.arrival)
      if(h.length)r.risk=Math.round(100*predict(model.w,features(h,new Date(s.start).getHours()<12)))
    }
   }
   return d
 }
 if(a==='catalog'){await addDoc(list('catalog'),{name:b.name.trim(),kind:b.kind});return {}}
 if(a==='account'){
   const batch=writeBatch(db),target=ref('users',b.uid),before=(await getDoc(target)).data()
   const {role,grp,modules,active}=b,after={role,grp,modules,active}
   batch.update(target,after);writeLog(batch,u,a,b.uid,before,after);await batch.commit();return {}
 }
 if(a==='reset'){
   const target=(await getDoc(ref('users',b.uid))).data()
   await sendPasswordResetEmail(auth,target.email)
   return {message:'Demande de réinitialisation envoyée. Une adresse réelle est nécessaire.'}
 }
 if(a==='import'){
  const secondary=getAuth(initializeApp(cfg,crypto.randomUUID()))
  await setPersistence(secondary,inMemoryPersistence)
  const report=[]
  for(const line of b.csv.trim().split(/\r?\n/)){
   if(/^nom[,;]/i.test(line))continue
   const [name,email,grp='',role='etudiant',modules='']=line.split(/[,;]/).map(v=>v.trim())
   try{
    if(!name||!email||!['etudiant','enseignant','admin'].includes(role||'etudiant')||(!role||role==='etudiant')&&!(await watch('catalog')).some(c=>c.kind==='grp'&&c.name===grp))throw Error()
    const {user}=await createUserWithEmailAndPassword(secondary,email,b.password)
    await setDoc(ref('users',user.uid),{name,email,grp,role:role||'etudiant',modules,active:1})
    await signOut(secondary);report.push(email+' créé')
   }catch(e){report.push((email||'Ligne')+' • '+(e.code||'données invalides'))}
  }
  return {report}
 }
 if(a==='create'){
   if(!(b.end>b.start&&b.end>Date.now()))throw Error('Vérifiez les horaires.')
   const groupId=(await watch('catalog')).find(c=>c.kind==='grp'&&c.name===b.grp)?.id
   const s=await addDoc(list('lessons'),{...b,groupId,owner:u.id,open:false,closed:false})
   return {id:s.id}
 }
 if(a==='open'||a==='close'){
   await updateDoc(ref('lessons',b.sid),a==='open'?{open:true}:{closed:true});return {}
 }
 if(a==='point'||a==='justify'){
   const candidates=(await watch('lessons','grp',u.grp)).filter(s=>b.sid?s.id===b.sid:phase(s,Date.now())==='Ouverte')
   if(!candidates.length)throw Error('Aucune séance ouverte pour votre groupe.')
   for(const s of candidates){
     const target=ref('marks',s.id+'_'+u.id)
     try{
      await setDoc(target,{sid:s.id,uid:u.id,owner:s.owner,...(a==='point'?{proof:b.code,arrival:now()}:{reason:b.text})})
      return {message:a==='point'?'Présence enregistrée':'Justification déposée'}
     }catch(e){if(e.code!=='permission-denied')throw e}
   }
   throw Error('Code expiré, séance close ou présence déjà enregistrée.')
 }
 if(a==='manual'||a==='decide'){
   const id=b.sid+'_'+b.uid,target=ref('marks',id),batch=writeBatch(db)
   const before=(await watch('marks','owner',u.id)).find(m=>m.id===id)
   if(a==='decide')batch.update(target,{decision:b.choice+' • '+b.text})
   else if(before)batch.update(target,{arrival:before.arrival?null:now(),reason:null,decision:null})
   else batch.set(target,{owner:u.id,uid:b.uid,sid:b.sid,arrival:now()})
   writeLog(batch,u,a,id,before?.arrival?.toMillis()||null,b.choice||(!before?.arrival?'Présent':'Retiré'))
   await batch.commit();return {}
 }
 throw Error('Action indisponible')
}
export async function api(a,b){
 try{return await run(a,b)}catch(e){
  if(e.code==='auth/email-already-in-use')throw Error('Adresse déjà utilisée. Contactez l’administration.')
  if(e.code?.startsWith('auth/'))throw Error('Vérifiez votre adresse et votre mot de passe. '+e.code)
  if(e.code==='permission-denied')throw Error('Action refusée. Vérifiez votre rôle et les horaires.')
  throw e
 }
}
