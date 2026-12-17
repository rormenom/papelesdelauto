/* ============ Utilidades ============ */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const docId = (vid, k) => vid + '_' + k;
const MES3 = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
function fechaLarga(iso){ if(!iso) return ''; const [y,m,d] = iso.split('-'); return `${+d} ${MES3[+m-1]} ${y}`; }
function fechaCL(iso){ if(!iso) return ''; const [y,m,d] = iso.split('-'); return `${d}-${m}-${y}`; }
async function marcarBorrado(s, base){ await put(s, {...base, borrado:true, paginas:[], completas:[], mini:'', act:Date.now()}); }
async function del(s, id){
  if(!MEM){ try{ return await tx(s,'readwrite',st=>st.delete(id)); }catch(e){ console.warn(e); sinAlmacen(); } }
  MEM[s].delete(id);
}
let tToast;
function toast(m){ const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tToast); tToast = setTimeout(()=>t.classList.remove('on'), 3200); }
// Botón que pide un segundo toque para confirmar (confirm() no está disponible en todos lados)
function confirmar(btn, texto, accion){
  if(btn.dataset.armado){ accion(); return; }
  const orig = btn.textContent; btn.dataset.armado = '1'; btn.textContent = texto;
  setTimeout(()=>{ delete btn.dataset.armado; btn.textContent = orig; }, 3500);
}
function abrirH(id){ $(id).classList.add('on'); }
function cerrarH(id){ $(id).classList.remove('on'); if(id==='hCarga') finCarga(); }
document.querySelectorAll('.hoja-fondo').forEach(f=>f.addEventListener('click', e=>{
  if(e.target===f || e.target.closest('[data-cerrar]')) cerrarH(f.id);
}));

/* ============ Estado ============ */
let vehiculos = [], docs = {}, actual = ls.get('vehActual') || null;
async function cargar(){
  vehiculos = (await getAll('vehiculos')).filter(v=>!v.borrado).sort((a,b)=>a.creado-b.creado);
  docs = {}; (await getAll('docs')).forEach(d=>{ if(!d.borrado && (d.paginas?.length || d.mini)) docs[d.id] = d; });
  if(!vehiculos.find(v=>v.id===actual)) actual = vehiculos[0]?.id || null;
}
function setActual(id){ actual = id; ls.set('vehActual', id); }

function estado(t, d){
  if(!d) return {c:'none'};
  if(!t.vence) return {c:'ok', sin:true, frac:1};
  if(!d.vence) return {c:'nofecha', frac:0};
  const dias = Math.ceil((new Date(d.vence+'T23:59:59') - new Date())/864e5);
  const frac = Math.max(0, Math.min(1, dias/365));
  if(dias < 0) return {c:'bad', dias, frac:0};
  if(dias <= AVISO_DIAS) return {c:'warn', dias, frac};
  return {c:'ok', dias, frac};
}
const diasTxt = n => n===0 ? 'vence hoy' : n>0 ? `quedan ${n} día${n===1?'':'s'}` : `venció hace ${-n} día${n===-1?'':'s'}`;

/* ============ Placas ============ */
function placaNum(p){
  const s = esc(p);
  if(/^[A-Z]{4}\d{2}$/.test(p) || /^[A-Z]{2}\d{4}$/.test(p)) return `${s.slice(0,2)}<b>·</b>${s.slice(2,4)}<b>·</b>${s.slice(4)}`;
  return s;
}
function renderPlacas(){
  const el = $('placas');
  el.innerHTML = vehiculos.map(v=>`<button class="placa ${v.id===actual?'on':''}" data-v="${v.id}" aria-label="Auto ${esc(v.patente)}"><span class="pais"><i></i>CHILE<i></i></span><span class="num">${placaNum(v.patente)}</span></button>`).join('')
    + `<button class="placa nueva" data-nueva aria-label="Agregar auto">＋ Agregar auto</button>`;
  el.querySelectorAll('.placa').forEach(b=>b.onclick=()=>{
    if(b.dataset.nueva!==undefined) return abrirVeh(null);
    if(b.dataset.v===actual) return abrirVeh(vehiculos.find(v=>v.id===actual));
    b.scrollIntoView({behavior:'smooth', inline:'center', block:'nearest'});
  });
  const on = el.querySelector('.placa.on');
  if(on) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth)/2;
  el.classList.toggle('oculto', !vehiculos.length);
}
let tPlacas;
$('placas').addEventListener('scroll', ()=>{
  clearTimeout(tPlacas);
  tPlacas = setTimeout(()=>{
    const el = $('placas'), c = el.scrollLeft + el.clientWidth/2;
    let mejor = null, dist = 1e9;
    el.querySelectorAll('.placa[data-v]').forEach(p=>{ const d = Math.abs(p.offsetLeft + p.offsetWidth/2 - c); if(d<dist){dist=d; mejor=p;} });
    if(mejor && mejor.dataset.v!==actual){
      setActual(mejor.dataset.v);
      el.querySelectorAll('.placa').forEach(p=>p.classList.toggle('on', p===mejor));
      renderContenido();
    }
  }, 90);
});

/* ============ Contenido ============ */
function render(){ renderPlacas(); renderContenido(); }
function renderContenido(){
  const v = vehiculos.find(x=>x.id===actual);
  const main = $('main');
  if(!v){
    $('vehnom').innerHTML = ''; $('resumen').innerHTML = ''; $('barMostrar').classList.add('oculto');
    main.innerHTML = `<div class="vacio">
      <h1>Tus papeles del auto, siempre a mano</h1>
      <p>Sube los PDF o fotos de tus documentos. La app reconoce cuál es cada uno, lee la patente y la vigencia, y arma la guantera sola.</p>
      <button class="zona" id="zona0"><b>Subir documentos</b><span>o arrástralos sobre esta página</span></button>
      <div class="chips">${TIPOS.map(t=>`<span>${esc(t.s && !t.opcional ? t.s : t.n)}</span>`).join('')}</div>
      <button class="manual" id="manual0">Agregar un auto a mano</button>
    </div>`;
    $('zona0').onclick = ()=>elegir({});
    $('manual0').onclick = ()=>abrirVeh(null);
    return;
  }
  $('vehnom').innerHTML = `${v.nombre ? esc(v.nombre)+' · ' : ''}<button id="edVeh">Editar auto</button>`;
  $('edVeh').onclick = ()=>abrirVeh(v);

  // Resumen
  const est = TIPOS.map(t=>({t, d:docs[docId(v.id,t.k)], e:estado(t, docs[docId(v.id,t.k)])}));
  const vencidos = est.filter(x=>x.e.c==='bad'), porVencer = est.filter(x=>x.e.c==='warn'), faltan = est.filter(x=>x.e.c==='none' && !x.t.opcional);
  let cls = '', tit = '', det = '';
  if(vencidos.length){ cls='bad'; tit = vencidos.length===1 ? `${vencidos[0].t.n}: vencido` : `${vencidos.length} documentos vencidos`; det = vencidos.map(x=>`${x.t.n} venció el ${fechaLarga(x.d.vence)}`).join(' · '); }
  else if(porVencer.length){ cls='warn'; tit = `${porVencer[0].t.n}: ${diasTxt(porVencer[0].e.dias)}`; det = `Vence el ${fechaLarga(porVencer[0].d.vence)}`; }
  else if(faltan.length){ cls='warn'; tit = faltan.length===1 ? `Falta: ${faltan[0].t.n}` : `Faltan ${faltan.length} documentos`; det = 'Súbelos para tener todo listo en un control'; }
  else {
    const prox = est.filter(x=>x.e.dias!==undefined).sort((a,b)=>a.e.dias-b.e.dias)[0];
    tit = 'Todo al día'; det = prox ? `Próximo vencimiento: ${prox.t.n}, ${fechaLarga(prox.d.vence)}` : '';
  }
  if(vencidos.length && (porVencer.length || faltan.length)) det += faltan.length ? ` · faltan ${faltan.length}` : '';
  $('resumen').innerHTML = `<div class="estado ${cls}"><i class="pto"></i><div>${esc(tit)}<span>${esc(det)}</span></div></div>`;

  // Tarjetas
  const tarjeta = ({t,d,e}) => {
    if(e.c==='none') return `<button class="doc falta" data-falta="${t.k}"><div><div class="et">${esc(t.n)}</div><div class="fe">${t.opcional?'No cargado':'Falta subirlo'}</div></div><span class="mas" aria-hidden="true">+</span></button>`;
    let fe;
    if(e.sin) fe = `Al día<small>sin vencimiento</small>`;
    else if(e.c==='nofecha') fe = `Sin fecha<small>toca para agregarla</small>`;
    else fe = `${e.c==='bad'?'Venció ':'Hasta '}${fechaLarga(d.vence)}<small>${diasTxt(e.dias)}</small>`;
    return `<button class="doc ${e.c}" data-k="${t.k}"><div><div class="et">${esc(t.n)}</div><div class="fe">${fe}</div><div class="barra"><i style="width:${Math.round(e.frac*100)}%"></i></div></div><div class="mini" style="background-image:url('${d.mini || d.paginas[0]}')"></div></button>`;
  };
  main.innerHTML = est.filter(x=>!x.t.opcional).map(tarjeta).join('')
    + `<div class="opc">Opcional</div>` + est.filter(x=>x.t.opcional).map(tarjeta).join('');
  main.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>abrirVisor(b.dataset.k));
  main.querySelectorAll('[data-falta]').forEach(b=>b.onclick=()=>elegir({tipo:b.dataset.falta, vid:v.id}));

  const hay = est.some(x=>x.d);
  $('barMostrar').classList.toggle('oculto', !hay);
  $('mostrarPat').textContent = v.patente;
}
$('btnMostrar').onclick = ()=>abrirVisor(null);
$('btnAgregar').onclick = ()=>elegir({});

/* ============ Auto: agregar / editar ============ */
let vehEdit = null;
function abrirVeh(v){
  vehEdit = v;
  $('hVehT').textContent = v ? 'Editar auto' : 'Agregar auto';
  $('vPat').value = v?.patente || ''; $('vNom').value = v?.nombre || '';
  $('vBorrar').classList.toggle('oculto', !v);
  abrirH('hVeh'); setTimeout(()=>$('vPat').focus(), 150);
}
$('vGuardar').onclick = async ()=>{
  const patente = $('vPat').value.toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(patente.length<5) return toast('Escribe la patente completa');
  if(vehiculos.some(x=>x.patente===patente && x.id!==vehEdit?.id)) return toast('Ya tienes un auto con esa patente');
  const v = vehEdit ? {...vehEdit} : {id:uid(), creado:Date.now()};
  Object.assign(v, {patente, nombre:$('vNom').value.trim(), act:Date.now()});
  await put('vehiculos', v); setActual(v.id);
  cerrarH('hVeh'); await cargar(); render(); programarSync();
};
$('vBorrar').onclick = e => confirmar(e.currentTarget, 'Toca de nuevo para eliminar', async ()=>{
  for(const t of TIPOS){ const d = docs[docId(vehEdit.id, t.k)]; if(d) await marcarBorrado('docs', {id:d.id, vid:d.vid, tipo:d.tipo}); }
  await marcarBorrado('vehiculos', {id:vehEdit.id, patente:vehEdit.patente, creado:vehEdit.creado});
  cerrarH('hVeh'); setActual(null); await cargar(); render(); programarSync(); toast(`Auto ${vehEdit.patente} eliminado`);
});

/* ============ Subir documentos ============ */
let opcionesCarga = {}, sesion = null;
function elegir(op){ opcionesCarga = op; $('archivos').click(); }
$('archivos').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if(f.length) procesarArchivos(f, opcionesCarga); };

async function procesarArchivos(files, op){
  const antes = {}; Object.values(docs).forEach(d=>antes[d.id] = d);
  sesion = {filas: files.map(f=>({id:uid(), nombre:f.name, f, lee:true})), antes, escritos:new Set(), creados:new Set(), leyendo:true};
  pintarCarga(); abrirH('hCarga');
  for(const fila of sesion.filas){
    try{
      const res = await procesarArchivo(fila.f, op.tipo || null);
      const lec = leerDatos(res, op.tipo || res.tipoDet) || {tipo:res.tipoDet, patente:'', vence:'', nota:''};
      fila.res = res;
      fila.tipo = op.tipo || lec.tipo || res.tipoDet || '';
      fila.vence = lec.vence || ''; fila.nota = lec.nota || ''; fila.patLeida = lec.patente || '';
      if(op.vid) fila.vid = op.vid;
      else if(fila.patLeida) fila.vid = await autoPorPatente(fila.patLeida);
      else fila.vid = actual || '';
      if(op.vid && fila.patLeida && vehiculos.find(v=>v.id===op.vid)?.patente !== fila.patLeida) fila.aviso = `El documento dice patente ${fila.patLeida}`;
    }catch(err){ console.error(err); fila.err = err.message || 'No se pudo leer el archivo'; }
    fila.lee = false;
    await aplicar(); pintarCarga();
  }
  sesion.leyendo = false; pintarCarga();
  if(!$('hCarga').classList.contains('on')) finCarga();
}
async function autoPorPatente(p){
  const ex = vehiculos.find(v=>v.patente===p);
  if(ex) return ex.id;
  const v = {id:uid(), patente:p, nombre:'', creado:Date.now(), act:Date.now()};
  await put('vehiculos', v); vehiculos.push(v); sesion.creados.add(v.id);
  return v.id;
}
// Escribe lo que corresponde según las filas actuales; deshace lo escrito antes si se corrigió algo
async function aplicar(){
  const grupos = {};
  for(const f of sesion.filas){
    if(f.lee || f.err || !f.tipo || f.tipo==='x' || !f.vid) continue;
    const k = docId(f.vid, f.tipo), g = grupos[k] ||= {id:k, vid:f.vid, tipo:f.tipo, paginas:[], completas:[], vence:''};
    g.paginas.push(...f.res.paginas); g.completas.push(...f.res.completas);
    if(!g.vence && TIPOS.find(t=>t.k===f.tipo).vence) g.vence = f.vence || '';
  }
  for(const k of sesion.escritos) if(!grupos[k]){
    const a0 = sesion.antes[k];
    if(a0) await put('docs', {...a0, act:Date.now()});
    else { const c = k.lastIndexOf('_'); await marcarBorrado('docs', {id:k, vid:k.slice(0,c), tipo:k.slice(c+1)}); }
  }
  for(const g of Object.values(grupos)){ const ahora = Date.now(); await put('docs', {...g, mini: await miniatura(g.paginas[0]), pv:ahora, act:ahora}); }
  programarSync();
  sesion.escritos = new Set(Object.keys(grupos));
  const primero = sesion.filas.find(f=>f.vid && f.tipo && f.tipo!=='x' && !f.err);
  if(primero) setActual(primero.vid);
  await cargar(); render();
}
async function finCarga(){
  if(!sesion || sesion.leyendo) return;
  // autos creados que quedaron sin documentos
  for(const id of sesion.creados) if(!TIPOS.some(t=>docs[docId(id,t.k)])){ const v = vehiculos.find(x=>x.id===id); await marcarBorrado('vehiculos', {id, patente:v?.patente||'', creado:v?.creado||0}); }
  programarSync();
  const n = sesion.escritos.size; sesion = null;
  await cargar(); render();
  if(n) toast(n===1 ? 'Documento guardado' : `${n} documentos guardados`);
}
function pintarCarga(){
  const fs = sesion.filas, listos = fs.filter(f=>!f.lee).length;
  const ayuda = fs.filter(f=>!f.lee && !f.err && (!f.tipo || !f.vid)).length;
  const guard = fs.filter(f=>!f.lee && !f.err && f.tipo && f.tipo!=='x' && f.vid).length;
  $('hCargaT').textContent = sesion.leyendo ? 'Leyendo documentos' : ayuda ? 'Casi listo' : 'Documentos listos';
  $('cargaSub').textContent = sesion.leyendo ? `Leyendo ${Math.min(listos+1, fs.length)} de ${fs.length}…`
    : `${guard} guardado${guard===1?'':'s'}${ayuda ? ` · ${ayuda} necesita${ayuda===1?'':'n'} tu ayuda` : ''}`;
  $('cargaListo').textContent = sesion.leyendo ? 'Seguir en segundo plano' : 'Listo';
  $('cargaLista').innerHTML = fs.map(f=>{
    if(f.lee) return `<div class="fila"><div class="th lee"></div><div><div class="nom">${esc(f.nombre)}</div><div class="res">Leyendo…</div></div></div>`;
    if(f.err) return `<div class="fila"><div class="th"></div><div><div class="nom">${esc(f.nombre)}</div><div class="res mal">No se pudo leer</div><div class="det">${esc(f.err)}</div></div></div>`;
    const t = TIPOS.find(x=>x.k===f.tipo), v = vehiculos.find(x=>x.id===f.vid);
    const chips = `<div class="tipos">${TIPOS.map(x=>`<button data-tipo="${x.k}" class="${f.tipo===x.k?'on':''}">${esc(x.s && !x.opcional ? x.s : x.n)}</button>`).join('')}<button data-tipo="x" class="${f.tipo==='x'?'on':''}">No guardar</button></div>`;
    let cuerpo;
    if(!f.tipo) cuerpo = `<div class="res mal">¿Qué documento es?</div>${chips}`;
    else if(f.tipo==='x') cuerpo = `<div class="res">No se guardará</div>${chips}`;
    else if(!f.vid) cuerpo = `<div class="res">${esc(t.n)}</div><div class="det mal">No encontré la patente: ¿de qué auto es?</div><input data-pat placeholder="Patente, ej. ABCD12" maxlength="8" autocapitalize="characters" aria-label="Patente">`;
    else {
      const det = [v?.patente, t.vence ? (f.vence ? `hasta ${fechaLarga(f.vence)}` : 'sin fecha de vigencia') : 'sin vencimiento'].filter(Boolean).join(' · ');
      cuerpo = `<div class="res ok">✓ ${esc(t.n)}</div><div class="det">${esc(det)}</div>${f.aviso?`<div class="det mal">${esc(f.aviso)}</div>`:''}`
        + (f.abierto ? `${chips}<select data-veh aria-label="Auto">${vehiculos.map(x=>`<option value="${x.id}" ${x.id===f.vid?'selected':''}>${esc(x.patente)}</option>`).join('')}<option value="">Otro auto…</option></select>${t.vence?`<input type="date" data-vence value="${esc(f.vence)}" aria-label="Vigente hasta">`:''}`
          : `<button class="cambiar" data-abrir>Corregir</button>`);
    }
    return `<div class="fila" data-id="${f.id}"><div class="th" style="background-image:url('${f.res.paginas[0]}')"></div><div><div class="nom">${esc(f.nombre)}</div>${cuerpo}</div></div>`;
  }).join('');
  const fila = el => sesion.filas.find(f=>f.id===el.closest('[data-id]').dataset.id);
  const L = $('cargaLista');
  L.querySelectorAll('[data-tipo]').forEach(b=>b.onclick=async()=>{
    const f = fila(b); f.tipo = b.dataset.tipo;
    if(f.tipo!=='x'){ const l = leerDatos(f.res, f.tipo); f.vence = l?.vence || ''; }
    await aplicar(); pintarCarga();
  });
  L.querySelectorAll('[data-abrir]').forEach(b=>b.onclick=()=>{ fila(b).abierto = true; pintarCarga(); });
  L.querySelectorAll('[data-veh]').forEach(s=>s.onchange=async()=>{ const f = fila(s); f.vid = s.value; f.aviso = ''; await aplicar(); pintarCarga(); });
  L.querySelectorAll('[data-vence]').forEach(i=>i.onchange=async()=>{ fila(i).vence = i.value; await aplicar(); pintarCarga(); });
  L.querySelectorAll('[data-pat]').forEach(i=>i.onkeydown=async e=>{
    if(e.key!=='Enter') return;
    const p = i.value.toUpperCase().replace(/[^A-Z0-9]/g,''); if(p.length<5) return toast('Patente incompleta');
    const f = fila(i); f.vid = await autoPorPatente(p); await aplicar(); pintarCarga();
  });
  L.querySelectorAll('[data-pat]').forEach(i=>i.onblur=()=>{ if(i.value.trim().length>=5) i.onkeydown({key:'Enter'}); });
}

// Arrastrar y soltar en cualquier parte
let arr = 0;
const conArchivos = e => [...(e.dataTransfer?.types||[])].includes('Files');
addEventListener('dragenter', e=>{ if(!conArchivos(e)) return; e.preventDefault(); arr++; $('soltar').classList.add('on'); });
addEventListener('dragover', e=>{ if(!conArchivos(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
addEventListener('dragleave', e=>{ if(!conArchivos(e)) return; if(--arr<=0){ arr = 0; $('soltar').classList.remove('on'); } });
addEventListener('drop', e=>{
  if(!conArchivos(e)) return; e.preventDefault(); arr = 0; $('soltar').classList.remove('on');
  const f = [...e.dataTransfer.files].filter(x=>/^image\//.test(x.type) || x.type==='application/pdf' || /\.pdf$/i.test(x.name));
  if(!f.length) return toast('Solo se aceptan PDF o fotos');
  if(sesion?.leyendo) return toast('Espera a que termine la carga anterior');
  cerrarVisor(); cerrarH('hVeh'); procesarArchivos(f, {});
});

/* ============ Visor ============ */
let wake = null, visorDocs = [];
async function abrirVisor(k){
  const v = vehiculos.find(x=>x.id===actual); if(!v) return;
  visorDocs = TIPOS.map(t=>({t, d:docs[docId(v.id,t.k)]})).filter(x=>x.d);
  if(!visorDocs.length) return;
  const sinBajar = visorDocs.filter(x=>!x.d.paginas?.length);
  if(sinBajar.length && user && navigator.onLine){
    toast('Descargando documentos…');
    for(const x of sinBajar) await descargarDoc(x.d.id);
    visorDocs = TIPOS.map(t=>({t, d:docs[docId(v.id,t.k)]})).filter(x=>x.d);
    renderContenido(); pintarCuenta();
  }
  $('vPatente').textContent = v.patente;
  $('vTabs').innerHTML = visorDocs.map((x,i)=>`<button data-i="${i}">${esc(x.t.s && !x.t.opcional ? x.t.s : x.t.n)}</button>`).join('');
  $('vPags').innerHTML = visorDocs.map(({t,d},i)=>{
    const e = estado(t,d);
    const vig = e.sin ? 'Sin vencimiento' : e.c==='nofecha' ? 'Sin fecha de vigencia' : `${e.c==='bad'?'Venció el':'Vigente hasta el'} <b class="${e.c}">${fechaLarga(d.vence)}</b> · ${diasTxt(e.dias)}`;
    return `<section class="vpag" data-i="${i}">
      <h3>${esc(t.n)}</h3><p class="vig">${vig}</p>
      ${d.paginas?.length ? d.paginas.map(p=>`<img src="${p}" alt="${esc(t.n)}">`).join('') : `<div class="nodesc"><b>No está descargado en este ${ES_APP?'teléfono':'equipo'}</b>Conéctate a internet para verlo. Para tenerlo siempre a mano, abre tu cuenta y toca "Descargar al teléfono".${d.mini?`<img src="${d.mini}" alt="">`:''}</div>`}
      ${d.completas?.length ? `<button class="hojac" data-hoja>Ver hoja completa</button><div class="oculto" data-completa>${d.completas.map(p=>`<img src="${p}" alt="${esc(t.n)}, hoja completa">`).join('')}</div>` : ''}
      <div class="edit">${t.vence ? `Vigente hasta <input type="date" value="${esc(d.vence||'')}" data-fecha="${t.k}" aria-label="Vigente hasta">` : ''}<button data-reemp="${t.k}">Reemplazar</button><button class="q" data-quitar="${t.k}">Quitar</button></div>
    </section>`;
  }).join('');
  const P = $('vPags');
  $('vTabs').querySelectorAll('button').forEach(b=>b.onclick=()=>P.scrollTo({left:P.clientWidth*+b.dataset.i, behavior:'smooth'}));
  P.querySelectorAll('[data-hoja]').forEach(b=>b.onclick=()=>{ const c = b.nextElementSibling; c.classList.toggle('oculto'); b.textContent = c.classList.contains('oculto') ? 'Ver hoja completa' : 'Ocultar hoja completa'; });
  P.querySelectorAll('[data-fecha]').forEach(i=>i.onchange=async()=>{ const d = docs[docId(v.id,i.dataset.fecha)]; await put('docs', {...d, vence:i.value, act:Date.now()}); await cargar(); renderContenido(); programarSync(); toast('Fecha actualizada'); });
  P.querySelectorAll('[data-reemp]').forEach(b=>b.onclick=()=>{ cerrarVisor(); elegir({tipo:b.dataset.reemp, vid:v.id}); });
  P.querySelectorAll('[data-quitar]').forEach(b=>b.onclick=()=>confirmar(b, '¿Seguro? Toca de nuevo', async()=>{ await marcarBorrado('docs', {id:docId(v.id,b.dataset.quitar), vid:v.id, tipo:b.dataset.quitar}); await cargar(); render(); cerrarVisor(); programarSync(); toast('Documento quitado'); }));
  $('visor').classList.add('on');
  const i0 = Math.max(0, visorDocs.findIndex(x=>x.t.k===k));
  requestAnimationFrame(()=>{ P.scrollLeft = P.clientWidth*i0; marcarTab(i0); });
  try{ wake = await navigator.wakeLock?.request('screen'); }catch(e){}
}
function marcarTab(i){
  const x = visorDocs[i]; if(!x) return;
  $('vTabs').querySelectorAll('button').forEach((b,j)=>{ b.classList.toggle('on', j===i); if(j===i) b.scrollIntoView({inline:'nearest', block:'nearest'}); });
  $('vTitulo').innerHTML = `${esc(x.t.n)}<small>${i+1} de ${visorDocs.length}</small>`;
}
let tV;
$('vPags').addEventListener('scroll', ()=>{ clearTimeout(tV); tV = setTimeout(()=>{ const P = $('vPags'); marcarTab(Math.round(P.scrollLeft/P.clientWidth)); }, 60); });
$('vPags').addEventListener('dblclick', e=>{
  const img = e.target.closest('img'); if(!img) return;
  const pag = img.closest('.vpag'), r = img.getBoundingClientRect();
  const fx = (e.clientX-r.left)/r.width, fy = (e.clientY-r.top)/r.height;
  if(img.classList.toggle('zoom')){ pag.scrollLeft = img.offsetWidth*fx - pag.clientWidth/2; pag.scrollTop = img.offsetTop + img.offsetHeight*fy - pag.clientHeight/2; }
  else { pag.scrollLeft = 0; img.scrollIntoView({block:'center'}); }
});
function cerrarVisor(){ $('visor').classList.remove('on'); try{ wake?.release(); }catch(e){} wake = null; }
$('vCerrar').onclick = cerrarVisor;
addEventListener('keydown', e=>{
  if(!$('visor').classList.contains('on')) return;
  const P = $('vPags');
  if(e.key==='Escape') cerrarVisor();
  if(e.key==='ArrowRight') P.scrollBy({left:P.clientWidth, behavior:'smooth'});
  if(e.key==='ArrowLeft') P.scrollBy({left:-P.clientWidth, behavior:'smooth'});
});

/* ============ Botón atrás de Android ============ */
const AppNativa = window.Capacitor?.Plugins?.App;
AppNativa?.addListener?.('backButton', ()=>{
  if($('visor').classList.contains('on')) return cerrarVisor();
  const h = document.querySelector('.hoja-fondo.on'); if(h) return cerrarH(h.id);
  AppNativa.exitApp();
});

/* ============ Inicio ============ */
(async()=>{
  await cargar(); render(); initNube();
  try{ navigator.storage?.persist?.(); }catch(e){}
})();
