import {features,predict} from './logic.mjs'
import {writeFileSync} from 'node:fs'
function experiment(seed,save=false){
 let state=seed
 const rand=()=> (state=state*16807%2147483647)/2147483647
 function sample(other){
   const p=rand()*.8+.2,h=Array.from({length:6},()=>+(rand()<p)),m=+(rand()<.5)
   const x=features(h,m)
   const y=+(rand()<(other?.12+.46*(1-m)+.1*(1-p):predict([.35,-3,2,.85],x)))
   return {h,m,y,x}
 }
 const data=Array.from({length:4000},()=>sample(false))
 for(let i=data.length-1;i;i--){
   const j=Math.floor(rand()*(i+1));[data[i],data[j]]=[data[j],data[i]]
 }
 const train=data.slice(0,2800),validation=data.slice(2800,3400),test=data.slice(3400)
 function metrics(rows,fn){
   let tp=0,fp=0,tn=0,fnCount=0
   for(const r of rows)if(fn(r)>=.5)r.y?tp++:fp++;else r.y?fnCount++:tn++
   return {tp,fp,tn,fn:fnCount,precision:tp/(tp+fp||1),recall:tp/(tp+fnCount||1),f1:2*tp/(2*tp+fp+fnCount||1)}
 }
 const runs=[5,60].map(epochs=>{
  const w=[0,0,0,0]
  for(let i=0;i<epochs;i++)for(const {x,y} of train){
    const d=.015*(y-predict(w,x))
    x.forEach((v,j)=>w[j]+=v*d)
  }
  return {epochs,w,validation:metrics(validation,r=>predict(w,r.x))}
 }).sort((a,b)=>b.validation.f1-a.validation.f1)
 const w=runs[0].w,score=r=>predict(w,r.x),result=metrics(test,score)
 if(save){
   const other=Array.from({length:600},()=>sample(true))
   writeFileSync('dataset.csv','history,morning,absent,split\n'+data.concat(other).map(({h,m,y},i)=>[h.join(''),m,y,i<2800?'train':i<3400?'validation':i<4000?'test':'other'].join(',')).join('\n'))
   writeFileSync('model.json',JSON.stringify({w,curve:Array.from({length:21},(_,i)=>metrics(validation,r=>+(score(r)>=i/20))) }))
   return {seed,absences:data.reduce((a,r)=>a+r.y,0),runs,result,baseline:metrics(test,r=>+(r.x[1]<.5)),other:metrics(other,score),errors:test.filter(r=>+(score(r)>=.5)!==r.y).slice(0,5).map(r=>({...r,score:score(r)}))}
 }
 return result
}
const report=experiment(42,true),results=[report.result,...[43,44,45,46].map(n=>experiment(n))]
for(const k of ['precision','recall','f1']){
 const mean=results.reduce((a,b)=>a+b[k],0)/5
 report[k]={mean,sd:Math.sqrt(results.reduce((a,b)=>a+(b[k]-mean)**2,0)/5)}
}
writeFileSync('metrics.json',JSON.stringify({...report,results},null,2))
