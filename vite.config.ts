import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** Writes sw.js with the list of files this build is made of. */
const offline = (): Plugin => ({
  name: 'offline', apply: 'build', enforce: 'post',
  writeBundle(o, bundle) {
    const files = ['./', ...[...Object.keys(bundle).filter(f => f !== 'index.html'), ...readdirSync('public').filter(f => !f.startsWith('.'))].map(f => `./${f}`)];
    const version = createHash('sha256').update(files.join() + readFileSync(`${o.dir}/index.html`)).digest('hex').slice(0, 10);
    writeFileSync(`${o.dir}/sw.js`, readFileSync('src/sw.js', 'utf8').replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files)));
  },
});
export default defineConfig({ base: './', define: { __BUILT__: JSON.stringify(new Date().toISOString()) }, plugins: [offline()] }); // relative, so the same build works at any GitHub Pages path
