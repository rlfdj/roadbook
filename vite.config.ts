import { defineConfig } from 'vite';
export default defineConfig({ base: './', define: { __BUILT__: JSON.stringify(new Date().toISOString()) } }); // relative, so the same build works at any GitHub Pages path
