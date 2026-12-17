# Papeles del Auto

Documentos del auto (padrón, permiso de circulación, revisión técnica, SOAP y seguro complementario) para mostrarlos en un control.

- `index.html`: la app completa. Es la misma página para la web (se sube por FTP a `~rormeno/papelesdelauto`) y para Android.
- Android: cada cambio en `main` compila el APK en **Actions → Construir APK**. Con el secreto `KEYSTORE_PASS`, el APK queda firmado y se publica en **Releases**.
- Sincronización: Firebase (proyecto **papelesdelauto**), con cuenta de correo y contraseña. Los documentos se guardan en Firestore en trozos, sin necesitar Firebase Storage.
- Sin señal: el botón **Descargar al teléfono** (en la cuenta) deja todas las páginas guardadas en el teléfono.

## Cómo se arma index.html
`index.html` se genera desde la carpeta `fuente/` con `python3 fuente/armar.py index.html` (une la plantilla, la lógica de lectura de PDF, la app y la sincronización, e inserta `fuente/firebase.json`).
