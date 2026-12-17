const TIPOS = [
  {k:'padron',         n:'Certificado de inscripción', s:'Padrón',          vence:false},
  {k:'permiso',        n:'Permiso de circulación',                           vence:true},
  {k:'revision',       n:'Revisión técnica',                                 vence:true},
  {k:'soap',           n:'Seguro obligatorio (SOAP)',                        vence:true},
  {k:'complementario', n:'Seguro complementario',      s:'Opcional',        vence:true, opcional:true}
];
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
const AVISO_DIAS = 30;

/* ============ IndexedDB ============ */
let dbp;
function idb(){
  if(!dbp) dbp = new Promise((res,rej)=>{
    const r = indexedDB.open('papeles-auto',1);
    r.onupgradeneeded = ()=>{const d=r.result; d.createObjectStore('vehiculos',{keyPath:'id'}); d.createObjectStore('docs',{keyPath:'id'});};
    r.onsuccess = ()=>res(r.result); r.onerror = ()=>rej(r.error);
  });
  return dbp;
}
async function tx(store,mode,fn){
  const d = await idb();
  return new Promise((res,rej)=>{
    const t = d.transaction(store,mode); let out; const r = fn(t.objectStore(store));
    if(r) r.onsuccess = ()=>out=r.result;
    t.oncomplete = ()=>res(out); t.onerror = ()=>rej(t.error);
  });
}
// Si el navegador no permite IndexedDB (modo privado estricto, etc.), se usa memoria y se avisa
let MEM = null;
async function getAll(s){
  if(!MEM){ try{ return await tx(s,'readonly',st=>st.getAll()); }catch(e){ console.warn(e); sinAlmacen(); } }
  return [...MEM[s].values()];
}
async function put(s,v){
  if(!MEM){ try{ return await tx(s,'readwrite',st=>st.put(v)); }catch(e){ console.warn(e); sinAlmacen(); } }
  MEM[s].set(v.id,v);
}
function sinAlmacen(){
  MEM = {vehiculos:new Map(), docs:new Map()};
  setTimeout(()=>toast('Este navegador no permite guardar: lo que subas se perderá al cerrar'), 500);
}
const ls = {get:k=>{try{return localStorage.getItem(k)}catch(e){return null}}, set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}}};


