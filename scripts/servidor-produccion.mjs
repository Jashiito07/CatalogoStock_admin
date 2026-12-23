// Servidor del panel en producción (Railway, D-149): sirve el panel compilado (`npm run build`)
// y reenvía `/api/` a la API por la red privada de Railway. Así el panel y la API comparten un
// solo origen HTTPS y `environment.ts` sigue con `apiUrl: '/api/v1'`. Sin dependencias.
//
// Variables: PORT (la pone Railway; si no, PUERTO o 8080), BACKEND_URL (obligatoria, por ejemplo
// http://catalogostock-backend.railway.internal:8080), RAIZ (carpeta del build) y ESCUCHAR
// (por defecto «::», todas las interfaces, porque Railway entrega el tráfico desde su borde).
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { crearServidor, direccionEscucha } from './servidor-nucleo.mjs';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(process.env.RAIZ ?? path.join(aqui, '..', 'dist', 'catalogostock-admin', 'browser'));
const puerto = Number(process.env.PORT ?? process.env.PUERTO ?? 8080);
const backendUrl = process.env.BACKEND_URL;

if (!Number.isInteger(puerto) || puerto < 1 || puerto > 65535) {
  console.error('PORT no es válido.');
  process.exit(1);
}
if (!backendUrl) {
  console.error('Falta BACKEND_URL (dirección interna de la API en Railway).');
  process.exit(1);
}
let escuchar;
try {
  escuchar = direccionEscucha(process.env.ESCUCHAR ?? '::');
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
if (!existsSync(path.join(raiz, 'index.html'))) {
  console.error(`No hay build del panel en ${raiz}. Ejecuta primero: npm run build`);
  process.exit(1);
}

const servidor = crearServidor({
  raiz,
  backendUrl,
  // D-204: salida rápida si la política bloqueara algo legítimo, sin volver a publicar código.
  cspSoloAviso: process.env.CSP_SOLO_AVISO === '1',
  // Solo método, ruta sin parámetros y estado (nunca cuerpos, cabeceras ni datos personales).
  registrar: (linea) => console.log(linea),
});

servidor.listen(puerto, escuchar, () => {
  console.log(`Panel escuchando en el puerto ${puerto} (API → ${new URL(backendUrl).origin})`);
});

for (const senal of ['SIGINT', 'SIGTERM']) {
  process.on(senal, () => servidor.close(() => process.exit(0)));
}
