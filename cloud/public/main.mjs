import {api} from './backend.mjs'
let stream,frame
const local=t=>new Date(t-new Date(t).getTimezoneOffset()*60000).toISOString().slice(0,16)
const scan=()=>location.hash.slice(1).split('/')
const count=s=>s.rows.filter(r=>r.arrival).length
const pct=(a,b)=>b?Math.round(a/b*100):0
Vue.createApp({
 data:()=>({registering:false,fullName:'',confirmation:'',camera:false,d:{},email:'',password:'',old:'',error:'',info:'',tab:'',sid:0,code:'',scan:scan(),busy:false,online:true,
 form:{start:local(Date.now()),end:local(Date.now()+5400000),delay:10,grace:0},kind:'grp',name:'',csv:'',initial:'',report:[],edit:null,mod:'',threshold:50,min:75,reset:''}),
 computed:{
  me(){return this.d.me},
  teacher(){return this.me?.role==='enseignant'},
  admin(){return this.me?.role==='admin'},
  menus(){return this.admin?['Comptes','Référentiel','Journal']:this.teacher?['Séances','Bilans']:['Pointage','Historique']},
  current(){return this.d.lessons?.find(s=>s.id===this.sid)},
  target(){return this.d.lessons?.find(s=>s.id===this.scan[0])},
  modules(){return this.me?.modules.split('|').filter(Boolean)||[]},
  history(){return this.d.lessons.filter(s=>s.module===this.mod&&s.phase==='Close').reverse()},
  summary(){
   const rows={}
   for(const s of this.history)for(const r of s.rows){
    const v=rows[r.uid]??={name:r.name,n:0,p:0}
    v.n++;v.p+=+!!r.arrival;v.rate=pct(v.p,v.n)
   }
   return Object.values(rows)
  }
 },
 methods:{
  localTime:local,count,pct,print:()=>window.print(),
  date:t=>new Date(t).toLocaleDateString('fr-FR',{day:'numeric',month:'short',year:'numeric'}),
  time:t=>t?new Date(t).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}):'—',
  switchForm(){
   this.registering=!this.registering
   this.password=this.confirmation=this.info=this.error=''
  },
  submitAccess(){
   if(!this.registering)return this.act('login',{email:this.email,password:this.password})
   if(this.password!==this.confirmation){this.error='Les mots de passe ne correspondent pas.';return}
   if(!this.fullName.trim()){this.error='Indiquez votre nom complet.';return}
   return this.act('register',{name:this.fullName.trim(),email:this.email.trim().toLowerCase(),password:this.password})
  },
  go(t){this.stopCamera();this.tab=t;this.sid=0;this.info=this.error='';this.edit=null;this.reset=''},

  async call(a,b){return api(a,b)},
  stopCamera(){
   cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());stream=null;this.camera=false
  },
  async cameraStart(){
   this.error='';this.camera=true
   try{
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})
    await this.$nextTick()
    const v=this.$refs.preview,c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true})
    v.srcObject=stream;await v.play()
    let last=0
    const read=t=>{
     if(!this.camera)return
     if(v.videoWidth&&t-last>140){
      last=t;c.width=600;c.height=Math.round(600*v.videoHeight/v.videoWidth)
      ctx.drawImage(v,0,0,c.width,c.height)
      const data=jsQR(ctx.getImageData(0,0,c.width,c.height).data,c.width,c.height)
      if(data){
       try{
        const url=new URL(data.data)
        if(url.origin===location.origin&&/^#[a-zA-Z0-9]+[/][a-f0-9-]{36}$/.test(url.hash)){
         this.stopCamera();location.hash=url.hash;this.scan=scan();return
        }
       }catch{}
       this.error='Scannez le QR de la séance PrésenceQR en ligne.'
      }
     }
     frame=requestAnimationFrame(read)
    }
    frame=requestAnimationFrame(read)
   }catch{this.stopCamera();this.error='Caméra inaccessible. Autorisez la caméra ou saisissez le code à six chiffres.'}
  },
  async refresh(){
   const seq=this.seq=(this.seq||0)+1
   try{
    const d=await this.call('state',{sid:this.sid})
    if(seq!==this.seq)return
    this.online=true;this.d=d
    if(!this.tab)this.tab=this.menus[0]
    if(this.teacher&&!this.mod)this.mod=this.modules[0]
   }catch(e){if(e.message!=='Connexion requise'){this.error=e.message;this.d={};this.tab=''}}
  },
  async act(a,b={}){
    if(this.busy)return
    this.busy=true;this.error=this.info=''
    try{
      const out=await this.call(a,b)
      if(a==='register'){
        this.switchForm();this.fullName=''
        this.info='Demande envoyée. L’administration doit valider votre compte et choisir votre groupe avant votre première connexion.'
        return
      }
      if(a==='logout'){location.replace('/');return}
      if(a==='create'){this.tab='Séances';this.sid=out.id}
      if(a==='point'){this.clearScan();this.code=''}
      if(a==='password')this.go('')
      if(a==='import'){this.report=out.report;this.initial=''}
      if(a==='catalog')this.name=''
      if(['reset','account'].includes(a)){this.edit=null;this.reset=''}
      this.info=out.message||(['login','open','close','create'].includes(a)?'':'Modification enregistrée')
      await this.refresh()
    }catch(e){this.error=e.message}
    finally{this.confirmation=this.password=this.old='';this.busy=false}
  },
  clearScan(){history.replaceState(null,'','/');this.scan=['']},
  select(id){this.sid=id;this.info=this.error='';this.refresh()},
  create(){const f=this.form;this.act('create',{...f,start:+new Date(f.start),end:+new Date(f.end)})},
  reason(a,s,uid,choice){const text=prompt(a==='justify'?'Motif de votre absence':'Commentaire de la décision');if(text)this.act(a,{sid:s.id,uid,choice,text})},
  async file(e){this.csv=await e.target.files[0].text()},
  changeRole(){this.edit.grp='';this.edit.modules=''},
  manual(r){if(confirm((r.arrival?'Retirer':'Ajouter')+' la présence de '+r.name+' ? Les éventuels justificatifs seront archivés dans le journal.'))this.act('manual',{sid:this.sid,uid:r.uid})}
 },
 mounted(){
   window.onhashchange=()=>{this.scan=scan();if(this.me?.role==='etudiant')this.go('Pointage')}
   this.refresh()
   window.addEventListener('pagehide',()=>this.stopCamera())
   setInterval(()=>{if(!this.busy&&(this.me||!this.online))this.refresh()},2000)
 }
}).mount('#app')

