// Render (y otros hostings) permiten cargar "Secret Files" además de variables de entorno.
// Si alguien cargó la configuración como archivo (por ejemplo /etc/secrets/SUPABASE_URL con la URL
// adentro, o un archivo .env con líneas CLAVE=valor), la pasamos a variables de entorno.
// No pisa variables que ya existan. Se importa antes que el resto del servidor.
import fs from 'node:fs';
import path from 'node:path';

const DIRS = [process.env.SECRETS_DIR ?? '/etc/secrets'];
export const secretFilesLoaded: string[] = [];

const VALID = /^[A-Z][A-Z0-9_]*$/;

for (const dir of DIRS) {
  let names: string[] = [];
  try {
    names = fs.readdirSync(dir);
  } catch {
    continue; // la carpeta no existe: no hay archivos secretos
  }
  for (const name of names) {
    let content = '';
    try {
      const full = path.join(dir, name);
      if (!fs.statSync(full).isFile()) continue;
      content = fs.readFileSync(full, 'utf8').trim();
    } catch {
      continue;
    }
    const envLines = content.split(/\r?\n/).filter((l) => /^\s*(export\s+)?[A-Z][A-Z0-9_]*\s*=/.test(l));
    if (envLines.length && (!VALID.test(name) || envLines.length > 1 || content.includes('='))) {
      // Archivo estilo .env
      for (const l of envLines) {
        const m = /^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=\s*(.*)\s*$/.exec(l);
        if (!m) continue;
        const value = m[2].replace(/^(['"])(.*)\1$/, '$2');
        if (!process.env[m[1]]) process.env[m[1]] = value;
      }
      secretFilesLoaded.push(name);
    } else if (VALID.test(name.trim())) {
      // Archivo con el nombre de la variable y el valor adentro
      if (!process.env[name.trim()]) process.env[name.trim()] = content;
      secretFilesLoaded.push(name);
    }
  }
}
