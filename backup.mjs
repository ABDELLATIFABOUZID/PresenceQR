import {DatabaseSync,backup} from 'node:sqlite'
import {existsSync} from 'node:fs'
const source=process.env.DB||'presence.db',dest=process.argv[2]
if(!dest||existsSync(dest))throw Error('Fournir un nouveau chemin de sauvegarde')
const db=new DatabaseSync(source,{readOnly:true})
await backup(db,dest)
db.close()
const copy=new DatabaseSync(dest,{readOnly:true})
if(copy.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Sauvegarde invalide')
console.log('Intégrité vérifiée')
copy.close()
