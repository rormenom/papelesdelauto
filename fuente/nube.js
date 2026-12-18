/* ============ Cuenta y sincronización (Firebase) ============ */
// Pega aquí la configuración de Firebase (Configuración del proyecto → Tus apps → Web)
const FIREBASE_CONFIG = %%FIREBASE%%;
const FB_URLS = [
  'https://cdn.jsdelivr.net/npm/firebase@10.12.2/firebase-app-compat.js',
  'https://cdn.jsdelivr.net/npm/firebase@10.12.2/firebase-auth-compat.js',
  'https://cdn.jsdelivr.net/npm/firebase@10.12.2/firebase-firestore-compat.js'
];
const PARTE = 900000;   // caracteres por trozo en Firestore (máx. 1 MiB por documento)
const ES_APP = !!window.Capacitor?.isNativePlatform?.() || /[?&]modo=app\b/.test(location.search);
let fb = null, user = null, sincronizando = false, pendiente = false, errorNube = '', progreso = '';
let todoOffline = ls.get('offline') === '1';

function cargarScript(src){
  return new Promise((res, rej)=>{ const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = ()=>rej(new Error('No se pudo cargar '+src)); document.head.appendChild(s); });
}
async function initNube(){
  if(!FIREBASE_CONFIG.apiKey){ pintarCuenta(); return; }
  try{
    for(const u of FB_URLS) await cargarScript(u);
    firebase.initializeApp(FIREBASE_CONFIG);
    fb = {auth: firebase.auth(), db: firebase.firestore()};
    fb.auth.onAuthStateChanged(u=>{ user = u; pintarCuenta(); pintarBienvenida(); if(u) sincronizar(); });
  }catch(e){ console.warn(e); fb = null; }
  pintarCuenta();
  if(!fb) pintarBienvenida();
}

/* ---- Bienvenida: en la app, la cuenta es obligatoria ---- */
let bvModo = 'crear';
function pintarBienvenida(){
  if(!ES_APP) return;
  const on = !user;
  $('bienv').classList.toggle('on', on);
  if(!on) return;
  if(!fb) $('bvErr').textContent = navigator.onLine ? 'No se pudo iniciar el servicio de cuentas. Cierra y vuelve a abrir la app.' : 'Conéctate a internet para crear tu cuenta o entrar.';
}
function modoBienvenida(m){
  bvModo = m;
  $('bvTabCrear').classList.toggle('on', m==='crear'); $('bvTabEntrar').classList.toggle('on', m==='entrar');
  $('bvNombreBox').classList.toggle('oculto', m!=='crear');
  $('bvOlvido').classList.toggle('oculto', m==='crear');
  $('bvPass').autocomplete = m==='crear' ? 'new-password' : 'current-password';
  $('bvOk').textContent = m==='crear' ? 'Crear cuenta' : 'Entrar';
  $('bvErr').textContent = '';
}
$('bvTabCrear').onclick = ()=>modoBienvenida('crear');
$('bvTabEntrar').onclick = ()=>modoBienvenida('entrar');
$('bvVer').onclick = ()=>{ const i = $('bvPass'); i.type = i.type==='password' ? 'text' : 'password'; $('bvVer').textContent = i.type==='password' ? 'Ver' : 'Ocultar'; };
$('bvPass').onkeydown = e=>{ if(e.key==='Enter') $('bvOk').click(); };
$('bvOk').onclick = async ()=>{
  const nombre = $('bvNombre').value.trim(), mail = $('bvMail').value.trim(), pass = $('bvPass').value, err = $('bvErr');
  err.textContent = '';
  if(bvModo==='crear' && nombre.length < 2) return err.textContent = 'Escribe tu nombre';
  if(!/^\S+@\S+\.\S+$/.test(mail)) return err.textContent = 'Escribe un correo válido';
  if(pass.length < 6) return err.textContent = 'La contraseña debe tener al menos 6 caracteres';
  if(!navigator.onLine) return err.textContent = 'Conéctate a internet para continuar';
  if(!fb) return err.textContent = 'El servicio de cuentas no está disponible. Cierra y vuelve a abrir la app.';
  const b = $('bvOk'), txt = b.textContent; b.disabled = true; b.textContent = bvModo==='crear' ? 'Creando cuenta…' : 'Entrando…';
  try{
    if(bvModo==='crear'){
      const cred = await fb.auth.createUserWithEmailAndPassword(mail, pass);
      await cred.user.updateProfile({displayName:nombre});
      try{ await fb.db.collection('usuarios').doc(cred.user.uid).set({nombre, correo:mail, creado:Date.now()}, {merge:true}); }catch(e){ console.warn(e); }
      user = fb.auth.currentUser; pintarCuenta(); pintarBienvenida();
      toast(`Bienvenido, ${nombre.split(' ')[0]}`);
    } else {
      await fb.auth.signInWithEmailAndPassword(mail, pass);
      toast('Sesión iniciada');
    }
    $('bvPass').value = '';
  }catch(e){ err.textContent = traducirError(e); }
  b.disabled = false; b.textContent = txt;
};
$('bvOlvido').onclick = async ()=>{
  const mail = $('bvMail').value.trim();
  if(!mail) return $('bvErr').textContent = 'Escribe tu correo arriba';
  try{ await fb.auth.sendPasswordResetEmail(mail); $('bvErr').textContent = 'Te enviamos un correo para cambiar la contraseña'; }catch(e){ $('bvErr').textContent = traducirError(e); }
};

// Miniatura liviana para mostrar la tarjeta aunque el documento no esté descargado
function miniatura(src){
  return new Promise(res=>{
    if(!src) return res('');
    const img = new Image();
    img.onload = ()=>{ const w = 240, h = Math.round(img.naturalHeight*w/img.naturalWidth), c = document.createElement('canvas'); c.width = w; c.height = Math.min(h, 400);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0,0,w,c.height); g.drawImage(img, 0, 0, w, h); res(c.toDataURL('image/jpeg', .7)); };
    img.onerror = ()=>res('');
    img.src = src;
  });
}

let tSync;
function programarSync(){ clearTimeout(tSync); tSync = setTimeout(()=>sincronizar(), 1200); }
addEventListener('online', ()=>{ pintarCuenta(); sincronizar(); });
addEventListener('offline', pintarCuenta);
document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState==='visible') sincronizar(); });

async function bajarPaginas(ref, n){
  if(!n) return {paginas:[], completas:[]};
  const ps = await Promise.all(Array.from({length:n}, (_,i)=>ref.collection('partes').doc(String(i)).get()));
  const o = JSON.parse(ps.map(p=>p.data()?.d || '').join(''));
  return Array.isArray(o) ? {paginas:o, completas:[]} : {paginas:o.p || [], completas:o.c || []};
}

async function sincronizar(){
  if(!fb || !user) return pintarCuenta();
  if(!navigator.onLine) return pintarCuenta();
  if(sincronizando){ pendiente = true; return; }
  sincronizando = true; errorNube = ''; progreso = ''; pintarCuenta();
  try{
    const base = fb.db.collection('usuarios').doc(user.uid);

    // Autos: gana el cambio más reciente
    const remV = {}; (await base.collection('vehiculos').get()).forEach(d=>remV[d.id] = d.data());
    const locV = {}; (await getAll('vehiculos')).forEach(v=>locV[v.id] = v);
    for(const id of new Set([...Object.keys(remV), ...Object.keys(locV)])){
      const r = remV[id], l = locV[id];
      if(r && (!l || r.act > l.act)) await put('vehiculos', r);
      else if(l && (!r || l.act > r.act)) await base.collection('vehiculos').doc(id).set(l);
    }

    // Documentos: datos y miniatura siempre; páginas en trozos (subcolección "partes")
    const remD = {}; (await base.collection('docs').get()).forEach(d=>remD[d.id] = d.data());
    const locD = {}; (await getAll('docs')).forEach(d=>locD[d.id] = d);
    const ids = [...new Set([...Object.keys(remD), ...Object.keys(locD)])];
    let n = 0;
    for(const id of ids){
      n++;
      const r = remD[id], l = locD[id], ref = base.collection('docs').doc(id);
      if(r && (!l || r.act > l.act)){
        const nuevo = {id, vid:r.vid, tipo:r.tipo, vence:r.vence||'', act:r.act, pv:r.pv||r.act, borrado:!!r.borrado, mini:r.mini||'', paginas:[], completas:[]};
        if(!r.borrado){
          if(l?.paginas?.length && l.pv === nuevo.pv){ nuevo.paginas = l.paginas; nuevo.completas = l.completas || []; }
          else if(todoOffline || l?.paginas?.length){ progreso = `Descargando ${n} de ${ids.length}…`; pintarCuenta(); Object.assign(nuevo, await bajarPaginas(ref, r.partes)); }
        }
        await put('docs', nuevo);
      } else if(l && (!r || l.act > r.act)){
        const meta = {id, vid:l.vid, tipo:l.tipo, vence:l.vence||'', act:l.act, pv:l.pv||l.act, borrado:!!l.borrado, mini:l.mini||''};
        if(!meta.borrado && !meta.mini && l.paginas?.length){ meta.mini = await miniatura(l.paginas[0]); await put('docs', {...l, mini:meta.mini}); }
        const viejas = r?.partes || 0;
        if(meta.borrado) meta.partes = 0;
        else if(l.paginas?.length && (!r || r.pv !== meta.pv)){
          progreso = `Subiendo ${n} de ${ids.length}…`; pintarCuenta();
          const json = JSON.stringify({p:l.paginas, c:l.completas||[]}), trozos = [];
          for(let i=0;i<json.length;i+=PARTE) trozos.push(json.slice(i, i+PARTE));
          for(let i=0;i<trozos.length;i++) await ref.collection('partes').doc(String(i)).set({d:trozos[i]});
          meta.partes = trozos.length;
        } else meta.partes = viejas;
        await ref.set(meta);
        for(let i=meta.partes;i<viejas;i++) await ref.collection('partes').doc(String(i)).delete();
      } else if(r && l && !r.borrado && todoOffline && !l.paginas?.length && r.partes){
        progreso = `Descargando ${n} de ${ids.length}…`; pintarCuenta();
        await put('docs', {...l, ...(await bajarPaginas(ref, r.partes))});
      }
    }
    ls.set('ultSync', String(Date.now()));
    await cargar(); render();
  }catch(e){ console.error(e); errorNube = e.code==='permission-denied' ? 'Firestore rechazó el acceso (revisa las reglas)' : (e.message || 'Error'); }
  sincronizando = false; progreso = ''; pintarCuenta();
  if(pendiente){ pendiente = false; sincronizar(); }
}

// Baja un documento puntual (al abrirlo en el visor sin tenerlo descargado)
async function descargarDoc(id){
  if(!fb || !user || !navigator.onLine) return false;
  try{
    const ref = fb.db.collection('usuarios').doc(user.uid).collection('docs').doc(id);
    const r = (await ref.get()).data(); if(!r || r.borrado) return false;
    const l = (await getAll('docs')).find(d=>d.id===id) || {};
    await put('docs', {...l, ...(await bajarPaginas(ref, r.partes))});
    await cargar(); return true;
  }catch(e){ console.warn(e); return false; }
}

/* ---- Indicador y hoja de cuenta ---- */
function textoCuenta(){
  if(!FIREBASE_CONFIG.apiKey || !user) return {t:'Sin cuenta · solo este equipo', c:''};
  if(sincronizando) return {t: progreso || 'Sincronizando…', c:'gira'};
  if(!navigator.onLine) return {t:'Sin señal · usando la copia local', c:'warn'};
  if(errorNube) return {t:'No se pudo sincronizar', c:'bad'};
  return {t: todoOffline ? 'Sincronizado · disponible sin señal' : 'Sincronizado', c:'ok'};
}
function pintarCuenta(){
  const s = textoCuenta(), b = $('btnCuenta');
  b.className = 'cuenta ' + s.c; b.querySelector('span').textContent = s.t;
  if($('hCuenta').classList.contains('on')) pintarHojaCuenta();
}
function hace(ms){
  const m = Math.round((Date.now()-ms)/60000);
  if(m < 1) return 'recién'; if(m < 60) return `hace ${m} min`;
  const h = Math.round(m/60); if(h < 24) return `hace ${h} h`;
  return new Date(ms).toLocaleDateString('es-CL', {day:'numeric', month:'short'});
}
function pintarHojaCuenta(){
  const c = $('cuentaCont');
  if(!FIREBASE_CONFIG.apiKey){ c.innerHTML = `<h2>Solo en este equipo</h2><p class="sub">Esta versión no tiene configurada la sincronización. Los documentos quedan guardados solo aquí.</p><div class="acc"><button class="b" data-cerrar>Cerrar</button></div>`; return; }
  if(!fb){ c.innerHTML = `<h2>Sin conexión</h2><p class="sub">No se pudo conectar con el servicio de cuentas. Tus documentos siguen disponibles en este equipo; vuelve a intentarlo cuando tengas señal.</p><div class="acc"><button class="b" data-cerrar>Cerrar</button></div>`; return; }
  if(!user){
    c.innerHTML = `<h2>Tu cuenta</h2><p class="sub">Con una cuenta, tus documentos quedan iguales en el teléfono y en la web.</p>
      <label class="campo" for="cMail">Correo</label><input class="inp" type="email" id="cMail" autocomplete="username">
      <label class="campo" for="cPass">Contraseña</label><input class="inp" type="password" id="cPass" autocomplete="current-password">
      <p class="sub mal" id="cErr"></p>
      <div class="acc"><button class="b" id="cCrear">Crear cuenta</button><button class="b pri" id="cEntrar">Entrar</button></div>
      <button class="manual" id="cOlvido">Olvidé mi contraseña</button>`;
    const go = async crear=>{
      const m = $('cMail').value.trim(), p = $('cPass').value;
      try{ crear ? await fb.auth.createUserWithEmailAndPassword(m,p) : await fb.auth.signInWithEmailAndPassword(m,p); cerrarH('hCuenta'); toast('Sesión iniciada'); }
      catch(e){ $('cErr').textContent = traducirError(e); }
    };
    $('cEntrar').onclick = ()=>go(false); $('cCrear').onclick = ()=>go(true);
    $('cOlvido').onclick = async ()=>{ const m = $('cMail').value.trim(); if(!m) return $('cErr').textContent = 'Escribe tu correo arriba';
      try{ await fb.auth.sendPasswordResetEmail(m); $('cErr').textContent = 'Te enviamos un correo para cambiar la contraseña'; }catch(e){ $('cErr').textContent = traducirError(e); } };
    return;
  }
  const u = ls.get('ultSync'), s = textoCuenta();
  const total = Object.keys(docs).length, bajados = Object.values(docs).filter(d=>d.paginas?.length).length;
  c.innerHTML = `<h2>${esc(user.displayName || 'Tu cuenta')}</h2><p class="sub">${esc(user.email)}</p>
    <div class="estado ${s.c==='bad'?'bad':s.c==='warn'?'warn':''}"><i class="pto"></i><div>${esc(s.t)}<span>${u ? 'Última sincronización: '+hace(+u) : 'Aún no sincroniza'}${errorNube ? ' · '+esc(errorNube) : ''}</span></div></div>
    <div class="descarga">
      <b>${todoOffline ? 'Disponible sin señal' : 'Descargar al teléfono'}</b>
      <span>${bajados} de ${total} documento${total===1?'':'s'} guardado${total===1?'':'s'} en este ${ES_APP?'teléfono':'equipo'}. ${todoOffline ? 'Los cambios que hagas en la web se descargan solos cada vez que abres la app con señal.' : 'Descárgalos para verlos aunque no haya señal en un control.'}</span>
      <button class="b pri" id="cDescargar" ${sincronizando||!navigator.onLine?'disabled':''}>${sincronizando ? esc(progreso||'Sincronizando…') : todoOffline ? 'Actualizar descarga' : 'Descargar al teléfono'}</button>
    </div>
    <div class="acc"><button class="b" id="cSync" ${sincronizando?'disabled':''}>Sincronizar ahora</button><button class="b" data-cerrar>Cerrar</button></div>
    <button class="manual" id="cSalir">Cerrar sesión</button>`;
  $('cDescargar').onclick = ()=>{ todoOffline = true; ls.set('offline','1'); sincronizar(); };
  $('cSync').onclick = ()=>sincronizar();
  $('cSalir').onclick = e=>confirmar(e.currentTarget, ES_APP ? 'Toca de nuevo para cerrar sesión' : 'Toca de nuevo: los documentos siguen en este equipo', async()=>{ await fb.auth.signOut(); cerrarH('hCuenta'); toast('Sesión cerrada'); });
}
function traducirError(e){
  const m = {'auth/invalid-credential':'Correo o contraseña incorrectos','auth/invalid-login-credentials':'Correo o contraseña incorrectos','auth/wrong-password':'Contraseña incorrecta','auth/user-not-found':'No existe una cuenta con ese correo','auth/email-already-in-use':'Ese correo ya tiene cuenta: usa Entrar','auth/weak-password':'La contraseña debe tener al menos 6 caracteres','auth/invalid-email':'Correo no válido','auth/missing-password':'Escribe la contraseña','auth/network-request-failed':'Sin conexión','auth/too-many-requests':'Demasiados intentos: espera unos minutos'};
  return m[e.code] || e.message;
}
$('btnCuenta').onclick = ()=>{ pintarHojaCuenta(); abrirH('hCuenta'); };
