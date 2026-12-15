const DB='sign_seal_db';const STORES=['envelopes','document_assets','signer_sessions','audit_events','sync_queue'];
export function openVault(){
  return new Promise((resolve,reject)=>{if(!('indexedDB'in globalThis)){reject(new Error('IndexedDB is unavailable in this browser'));return;}
    const request=indexedDB.open(DB,1);request.onupgradeneeded=()=>{const db=request.result;for(const s of STORES)if(!db.objectStoreNames.contains(s))db.createObjectStore(s,{keyPath:({signer_sessions:'sessionId',audit_events:'eventId',sync_queue:'operationId'})[s]||'id'});};
    request.onsuccess=()=>{const db=request.result;const unexpected=[...db.objectStoreNames].filter(s=>!STORES.includes(s));if(unexpected.length){db.close();reject(new Error('Vault schema contains unexpected stores: '+unexpected.join(', ')));return;}resolve(db);};request.onerror=()=>reject(request.error||new Error('Unable to open local vault'));});
}
export async function putRecord(store,value){const db=await openVault();return new Promise((resolve,reject)=>{const tx=db.transaction(store,'readwrite');tx.objectStore(store).put(value);tx.oncomplete=()=>{db.close();resolve(value);};tx.onerror=()=>{db.close();reject(tx.error);};});}
export async function listRecords(store){const db=await openVault();return new Promise((resolve,reject)=>{const tx=db.transaction(store,'readonly');const req=tx.objectStore(store).getAll();req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);tx.oncomplete=()=>db.close();});}
export async function deleteRecord(store,id){const db=await openVault();return new Promise((resolve,reject)=>{const tx=db.transaction(store,'readwrite');tx.objectStore(store).delete(id);tx.oncomplete=()=>{db.close();resolve(true);};tx.onerror=()=>reject(tx.error);});}
export const STORE_NAMES=STORES;