function openInventory() {
  return new Promise((resolve,reject)=>{
    const request = indexedDB.open('vaani-inventory',1);
    request.onupgradeneeded = ()=>request.result.createObjectStore('assets',{keyPath:'id'}).createIndex('ip','ip',{unique:true});
    request.onsuccess = ()=>resolve(request.result);
    request.onerror = ()=>reject(request.error);
  });
}

export async function readAssets() {
  const db = await openInventory();
  return new Promise((resolve,reject)=>{
    const transaction = db.transaction('assets');
    const request = transaction.objectStore('assets').getAll();
    transaction.oncomplete = ()=>{ db.close(); resolve(request.result); };
    transaction.onabort = ()=>{ db.close(); reject(transaction.error); };
  });
}

export async function saveAsset(asset) {
  const db = await openInventory();
  return new Promise((resolve,reject)=>{
    const transaction = db.transaction('assets','readwrite');
    transaction.objectStore('assets').add(asset);
    transaction.oncomplete = ()=>{ db.close(); resolve(); };
    transaction.onabort = ()=>{ db.close(); reject(transaction.error); };
  });
}
