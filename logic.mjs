export const rate=(n,total)=>total?Math.round(100*n/total):0
export const late=(s,t)=>t>s.start+s.delay*60000?'En retard':'Présent'
export const phase=(s,t)=>s.closed||t>=s.end+s.grace*60000?'Close':s.open&&t>=s.start?'Ouverte':'Prévue'
export function features(history,morning){
 let streak=0
 while(history[streak]===0)streak++
 return [1,history.reduce((a,b)=>a+b,0)/history.length,streak/6,+morning]
}
export const predict=(w,x)=>1/(1+Math.exp(-w.reduce((a,b,i)=>a+b*x[i],0)))
