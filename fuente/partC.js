/* ============ Leer datos del documento ============ */
const MESES = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];
const iso = (y,m,d) => `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
const finDeMes = (y,m) => iso(y,m,new Date(y,m,0).getDate());

function tipoDetectado(T, nombre=''){
  if(/CERTIFICADO DE INSCRIPCION|R\.V\.M\./.test(T)) return 'padron';
  if(/REVISION TECNICA|EMISIONES CONTAMINANTES/.test(T)) return 'revision';
  if(/SEGURO OBLIGATORIO|\bSOAP\b|ACCIDENTES PERSONALES|LEY 18\.?490/.test(T)) return 'soap';
  if(/PERMISO DE CIRCULACION/.test(T)) return 'permiso';
  // Permiso municipal: comprobante + permiso, cada uno con su línea "Verificar en www…"
  if((T.match(/VERIFICAR EN WWW/g)||[]).length>=2 && /\b31[\/\-.]0?[38][\/\-.]20\d\d\b/.test(T)) return 'permiso';
  if(/POLIZA|SEGURO (AUTOMOTRIZ|COMPLEMENTARIO|DE VEHICULO)|DANOS PROPIOS|PERDIDA TOTAL/.test(T)) return 'complementario';
  // Si el texto no basta, se usa el nombre del archivo
  const N = norm(nombre).replace(/[_\-.]+/g,' ');
  if(/PADRON|INSCRIPCION|\bINC\b|\bRVM\b/.test(N)) return 'padron';
  if(/REVISION|TECNICA|\bRT\b|GASES/.test(N)) return 'revision';
  if(/PERMISO|CIRCULACION/.test(N)) return 'permiso';
  if(/SOAP|OBLIGATORIO/.test(N)) return 'soap';
  if(/COMPLEMENTARIO|POLIZA|SEGURO/.test(N)) return 'complementario';
  return null;
}
function todasLasFechas(T){
  const f = [];
  for(const m of T.matchAll(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](20\d{2})\b/g)) f.push(iso(m[3],m[2],m[1]));
  for(const m of T.matchAll(new RegExp(`\\b(\\d{1,2})\\s+(?:DE\\s+)?(${MESES.join('|')})\\s+(?:DE\\s+)?(20\\d{2})\\b`,'g'))) f.push(iso(m[3],MESES.indexOf(m[2])+1,m[1]));
  return f.sort();
}
function leerDatos(res, slot){
  const T = norm(res.texto); if(!T.trim()) return null;
  const out = {tipo: res.tipoDet || tipoDetectado(T), vence:'', nota:''};

  // Patentes: 4 letras + 2 números (actual) o 2 letras + 4 números (antigua)
  const plano = T.replace(/([A-Z]{2,4})[.\s-](\d{2})/g,'$1$2');
  out.patentes = [...new Set([...plano.matchAll(/\b([BCDFGHJKLPRSTVWXYZ]{4}\d{2}|[A-Z]{2}\d{4})\b/g)].map(m=>m[1]))];
  out.sinSignos = T.replace(/[^A-Z0-9]/g,'');
  const conocida = vehiculos.find(v=>out.sinSignos.includes(v.patente));
  out.patente = conocida?.patente || out.patentes.find(p=>/^[A-Z]{4}\d{2}$/.test(p)) || out.patentes.find(p=>!new RegExp('PLANTA\\W*'+p).test(T)) || '';

  const tipo = out.tipo || slot;
  if(tipo==='revision'){
    // "VÁLIDO HASTA OCTUBRE 2027" → último día de ese mes (se toma el mes/año más lejano del documento)
    const c = [...T.matchAll(new RegExp(`(${MESES.join('|')})\\s+(20\\d{2})`,'g'))].map(m=>[+m[2], MESES.indexOf(m[1])+1]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    if(c.length){ const [y,m] = c[c.length-1]; out.vence = finDeMes(y,m); out.nota = 'Leído de "válido hasta"'; }
  } else if(tipo==='permiso'){
    let anio = +(T.match(/MUNICIPALIDAD DE [A-Z ]+?\s(20\d{2})/)||T.match(/\bANO\s+(20\d{2})/)||[])[1];
    // ¿Pago total o solo 1ª cuota? El valor del permiso aparece como "pago en cuotas",
    // "total a pagar" y "total pagado": si el monto mayor se repite 3+ veces, se pagó completo.
    const montos = res.items.map(i=>i.s).filter(s=>/^\d{1,3}(\.\d{3})+$/.test(s)).map(s=>+s.replace(/\./g,'')).filter(v=>v<5e6);
    let pago = '';
    if(montos.length){ const max = Math.max(...montos), veces = montos.filter(v=>v===max).length; pago = veces>=3 ? 'TOTAL' : (veces===1 && montos.length>=3 ? 'CUOTA 1' : ''); }
    const ag = T.match(/\b31[\/\-.]0?8[\/\-.](20\d{2})\b/);
    if(!anio && ag) anio = +ag[1];
    if(anio && pago==='TOTAL'){ out.vence = iso(anio+1,3,31); out.nota = `Pago total del permiso ${anio}: vale hasta el 31 de marzo de ${anio+1}`; }
    else if(anio && pago==='CUOTA 1'){ out.vence = iso(anio,8,31); out.nota = `Pagada solo la 1ª cuota de ${anio}: vale hasta el 31 de agosto`; }
    else if(ag){ out.vence = iso(ag[1],8,31); out.nota = 'No se pudo saber si el pago fue total: revisa la fecha'; }
    else if(anio){ out.vence = iso(anio+1,3,31); out.nota = 'Fecha supuesta (pago total): revísala'; }
  } else if(tipo!=='padron'){
    const f = todasLasFechas(T);
    if(f.length){ out.vence = f[f.length-1]; out.nota = 'Fecha más lejana del documento: revísala'; }
  }
  return out;
}


