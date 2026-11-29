// Arma la vista previa sin servidor como UNA sola página HTML (JS y CSS embebidos),
// lista para abrir desde cualquier celular. Uso: npm run build:preview
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

const out = path.resolve('dist-preview');
process.env.VITE_STANDALONE = '1';
await build({
  configFile: false,
  plugins: [react()],
  logLevel: 'warn',
  build: {
    outDir: out,
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});

const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
const read = (rel) => fs.readFileSync(path.join(out, rel.replace(/^\//, '')), 'utf8');
const css = [...html.matchAll(/<link rel="stylesheet"[^>]*href="([^"]+\.css)"[^>]*>/g)].map((m) => read(m[1])).join('\n');
const js = [...html.matchAll(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g)].map((m) => read(m[1])).join('\n');
const fonts = html.match(/<link href="https:\/\/fonts\.googleapis\.com[^>]+>/)?.[0] ?? '';

const page = `<title>Rumbo Común</title>
<meta name="description" content="Organizá viajes grupales desde distintas provincias de Argentina.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
${fonts}
<style>:root{color-scheme:light}body{background:#f5f8fb}
${css}</style>
<div id="root"></div>
<script type="module">${js.replaceAll('</script', '<\\/script')}</script>
`;
fs.writeFileSync(path.join(out, 'rumbo-comun.html'), page);
console.log(`Vista previa: ${path.join(out, 'rumbo-comun.html')} (${Math.round(page.length / 1024)} KB)`);
