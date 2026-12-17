/* ============ Procesar archivos ============ */
// Resultado de procesar: {paginas:[lo que se muestra], completas:[hoja entera], texto, items}
const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').toUpperCase();

function canvasJpeg(src,w,h,max=2000){
  const k = Math.min(1, max/Math.max(w,h)), c = document.createElement('canvas');
  c.width = Math.round(w*k); c.height = Math.round(h*k);
  const g = c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(src,0,0,c.width,c.height);
  return c;
}
// Recorta el blanco alrededor de una zona del canvas y la devuelve como JPEG
function recortar(cv, x0=0, y0=0, x1=cv.width, y1=cv.height){
  x0=Math.max(0,Math.floor(x0)); y0=Math.max(0,Math.floor(y0)); x1=Math.min(cv.width,Math.ceil(x1)); y1=Math.min(cv.height,Math.ceil(y1));
  const w=x1-x0, h=y1-y0, d=cv.getContext('2d').getImageData(x0,y0,w,h).data;
  let t=h, b=-1, l=w, r=-1;
  for(let y=0;y<h;y+=2) for(let x=0;x<w;x+=2){
    const i=(y*w+x)*4;
    if(d[i]<230||d[i+1]<230||d[i+2]<230){ if(y<t)t=y; if(y>b)b=y; if(x<l)l=x; if(x>r)r=x; }
  }
  if(b<0) { t=0; b=h-1; l=0; r=w-1; }
  const m=Math.round(cv.width*0.015);
  t=Math.max(0,t-m); l=Math.max(0,l-m); b=Math.min(h-1,b+m); r=Math.min(w-1,r+m);
  const c=document.createElement('canvas'); c.width=r-l+1; c.height=b-t+1;
  const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height);
  g.drawImage(cv, x0+l, y0+t, c.width, c.height, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg',0.9);
}
function imagenAJpeg(file){
  return new Promise((res,rej)=>{
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = ()=>{ res(canvasJpeg(img,img.naturalWidth,img.naturalHeight).toDataURL('image/jpeg',0.88)); URL.revokeObjectURL(url); };
    img.onerror = ()=>rej(new Error('No se pudo leer la imagen'));
    img.src = url;
  });
}
async function cargarPdfJs(){
  if(window.pdfjsLib) return;
  await new Promise((res,rej)=>{
    const s = document.createElement('script'); s.src = PDFJS+'pdf.min.js';
    s.onload = res; s.onerror = ()=>rej(new Error('Para leer un PDF por primera vez se necesita internet'));
    document.head.appendChild(s);
  });
  pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS+'pdf.worker.min.js';
}

// Busca las partes útiles de los documentos conocidos. Devuelve [[y0,y1],...] o null.
function zonasUtiles(items, H, slot){
  const pad = H*0.012, n = i => norm(i.s);
  // Revisión técnica / gases: varias copias por hoja → solo "COPIA CLIENTE"
  const titulos = items.filter(i=>/CERTIFICADO (DE )?REVISION TECNICA|CERTIFICADO (DE )?EMISIONES CONTAMINANTES/.test(n(i))).sort((a,b)=>a.y-b.y);
  const copias = items.filter(i=>/^COPIA /.test(n(i))).sort((a,b)=>a.y-b.y);
  if(titulos.length && copias.length){
    const z = [];
    titulos.forEach(t=>{ const c = copias.find(c=>c.y>t.y); if(c && /CLIENTE/.test(n(c))) z.push([t.y-t.h-pad, c.y+pad]); });
    if(z.length) return z;
  }
  // Permiso de circulación: hoja con comprobante de pago arriba y permiso abajo,
  // cada parte cerrada por la línea "Verificar en www…" → se deja solo la segunda
  if(slot==='permiso'){
    const pies = items.filter(i=>/^VERIFICAR EN/.test(n(i))).sort((a,b)=>a.y-b.y);
    if(pies.length>=2) return [[pies[0].y+pad*0.5, pies[1].y+pad]];
  }
  // Padrón: el recuadro del certificado
  const pad1 = items.find(i=>/^CERTIFICADO DE INSCRIPCION/.test(n(i)));
  if(pad1){
    const fin = items.filter(i=>/^(FECHA EMISION|EMISION)/.test(n(i)) && i.y>pad1.y).sort((a,b)=>b.y-a.y)[0];
    if(fin) return [[pad1.y-pad1.h-pad*2, fin.y+pad*2]];
  }
  return null;
}

async function pdfAImagenes(file, slot){
  await cargarPdfJs();
  const pdf = await pdfjsLib.getDocument({data: await file.arrayBuffer()}).promise;
  const res = {paginas:[], completas:[], texto:'', items:[]};
  for(let i=1;i<=Math.min(pdf.numPages,6);i++){
    const p = await pdf.getPage(i), v0 = p.getViewport({scale:1});
    const vp = p.getViewport({scale: Math.min(3.5, 2400/Math.max(v0.width,v0.height))});
    const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const g = c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height);
    await p.render({canvasContext:g, viewport:vp}).promise;
    const tc = await p.getTextContent();
    const items = tc.items.filter(t=>t.str && t.str.trim()).map(t=>{
      const [x,y] = vp.convertToViewportPoint(t.transform[4], t.transform[5]);
      return {s:t.str.trim(), x, y, h:(t.height||Math.hypot(t.transform[2],t.transform[3]))*vp.scale, w:(t.width||0)*vp.scale, pag:i};
    });
    res.items.push(...items);
    res.texto += items.map(t=>t.s).join(' ') + '\n';
    if(i===1) res.tipoDet = tipoDetectado(norm(res.texto), file.name);
    const zonas = zonasUtiles(items, c.height, slot || res.tipoDet);
    if(zonas) zonas.forEach(([a,b])=>res.paginas.push(recortar(c,0,a,c.width,b)));
    else res.paginas.push(recortar(c));
    res.completas.push(recortar(c));
  }
  // Si no hubo recorte especial, la hoja completa ya es lo que se muestra
  if(res.paginas.length===res.completas.length && res.paginas.every((p,i)=>p===res.completas[i])) res.completas = [];
  return res;
}
async function procesarArchivo(f, slot){
  if(f.type==='application/pdf' || /\.pdf$/i.test(f.name)) return pdfAImagenes(f, slot);
  return {paginas:[await imagenAJpeg(f)], completas:[], texto:'', items:[], tipoDet: tipoDetectado('', f.name)};
}


