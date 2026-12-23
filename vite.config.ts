import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** Writes sw.js with the list of built files, so every release caches exactly what it needs. */
const offline = (): Plugin => { let out = 'dist'; return { name: 'roadbook-offline', apply: 'build', configResolved(c) { out = c.build.outDir; }, closeBundle() {
  const walk = (d: string): string[] => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
  const files = walk(out).filter(f => !/sw\.js$|\.map$|\.nojekyll$|404\.html$/.test(f)); const hash = createHash('sha256'); files.sort().forEach(f => hash.update(relative(out, f)).update(readFileSync(f)));
  const src = readFileSync('src/sw.js', 'utf8').replace('__SW_VERSION__', hash.digest('hex').slice(0, 12)).replace('__SW_FILES__', JSON.stringify(files.map(f => './' + relative(out, f).replace(/\\/g, '/')))); writeFileSync(join(out, 'sw.js'), src);
} }; };
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
export default defineConfig({
  base: './', // relative, so the same build works at any GitHub Pages path
  define: { __VERSION__: JSON.stringify(pkg.version), __BUILT__: JSON.stringify(new Date().toISOString().slice(0, 10)) },
  build: { target: ['es2021', 'safari16'], assetsInlineLimit: 0, chunkSizeWarningLimit: 700 },
  worker: { format: 'es' }, plugins: [offline()],
});
