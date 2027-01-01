const fs=require('fs')
let js=fs.readFileSync('../app.js','utf8')
js="import {api} from './backend.mjs'\nlet stream,frame\n"+js.slice(0,js.indexOf('  async call'))+`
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
`+js.slice(js.indexOf('  async refresh'))
js=js.replace('d:{},email','camera:false,d:{},email').replace('s.id===+this.scan','s.id===this.scan').replace('go(t){','go(t){this.stopCamera();').replace("if(e.message!=='Connexion requise')this.online=false","if(e.message!=='Connexion requise'){this.error=e.message;this.d={};this.tab=''}").replace("&&!this.admin)this.refresh()},2500)",")this.refresh()},2000)").replace("this.refresh()\n   setInterval","this.refresh()\n   window.addEventListener('pagehide',()=>this.stopCamera())\n   setInterval")
fs.writeFileSync('public/main.mjs',js)
let html=fs.readFileSync('../index.html','utf8').replace('<script defer src="/app.js"></script>','<script defer src="/jsqr.js"></script><script type="module" src="/main.mjs"></script>').replace('ENSA SAFI &nbsp; / &nbsp; PORTAIL D’ASSIDUITÉ','DÉMO FIREBASE · DONNÉES FICTIVES').replace('ÉCOLE NATIONALE DES SCIENCES APPLIQUÉES','DÉMONSTRATION · PRÉSENCEQR').replace('Utilisez le compte fourni par votre établissement.','Connectez-vous avec votre compte de démonstration Firebase.').replace('Ouvrir l’appel','Ouvrir l’appel et afficher le QR').replace('Mes séances</h1>','Mes séances</h1>').replace('<div class="panel"><p v-if="!d.lessons.length">Créez','<p>Pour afficher le QR code, créez une séance puis ouvrez l’appel à l’heure prévue.</p><div class="panel"><p v-if="!d.lessons.length">Créez')
html=html.replace('<form v-else @submit.prevent="act(\'point\',{code})">','<form v-else @submit.prevent="act(\'point\',{code})"><button class="scan" type="button" @click="camera?stopCamera():cameraStart()">{{camera?"Fermer la caméra":"Scanner le QR code"}}</button><video v-if="camera" ref="preview" playsinline muted autoplay></video><p>Visez le QR projeté par votre enseignant ou entrez le code à six chiffres.</p>').replace(/<label>Nouveau mot de passe temporaire.*?Réinitialiser<\/button>/,'<button type="button" class="ghost" @click="act(\'reset\',{uid:edit.id})">Envoyer un e-mail de réinitialisation</button>').replace('Accès oublié ? Contactez l’administration.','Démo uniquement · Utilisez des données fictives.')
fs.writeFileSync('public/index.html',html)
fs.writeFileSync('public/style.css',fs.readFileSync('../style.css','utf8')+'video,.scan{display:block;width:100%;margin:18px 0;border-radius:15px}.scan{padding:18px;font-size:18px}video{background:#102f49;max-height:55vh} .center h2{letter-spacing:5px}')

