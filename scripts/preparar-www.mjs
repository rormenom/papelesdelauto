// Arma la carpeta www de la app Android a partir de index.html (la misma página de la web).
// Las librerías que en la web se cargan de internet se copian dentro de la app,
// para que funcione aunque no haya señal.
import fs from 'node:fs';
const libs = {
  'https://cdn.jsdelivr.net/npm/firebase@10.12.2/firebase-app-compat.js': 'node_modules/firebase/firebase-app-compat.js',
  'https://cdn.jsdelivr.net/npm/firebase@10.12.2/firebase-auth-compat.js': 'node_modules/firebase/firebase-auth-compat.js',
  'https://cdn.jsdelivr.net/npm/firebase@10.12.2/firebase-firestore-compat.js': 'node_modules/firebase/firebase-firestore-compat.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js': 'node_modules/pdfjs-dist/build/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js': 'node_modules/pdfjs-dist/build/pdf.worker.min.js'
};
fs.rmSync('www', {recursive:true, force:true});
fs.mkdirSync('www/lib', {recursive:true});
let html = fs.readFileSync('index.html', 'utf8');
for(const [url, local] of Object.entries(libs)){
  const nombre = local.split('/').pop();
  fs.copyFileSync(local, 'www/lib/' + nombre);
  if(!html.includes(url) && !url.endsWith('.min.js')) throw new Error('No se encontró en index.html: ' + url);
  html = html.split(url).join('lib/' + nombre);
}
// pdf.js se busca como carpeta base
html = html.replace("const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';", "const PDFJS = 'lib/';");
if(!html.includes("const PDFJS = 'lib/';")) throw new Error('No se pudo cambiar la ruta de pdf.js');
// Las fuentes de Google no se incluyen: sin señal se usan las del sistema
fs.writeFileSync('www/index.html', html);
console.log('www listo:', fs.readdirSync('www/lib').join(', '));
