import { cpSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

const list = (dir: string): string[] => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));

/** Chép phông chữ và bộ giải mã ảnh của PDF.js, rồi ghi service worker kèm danh sách file. */
function finish(): Plugin {
  return {
    name: 'qce-finish',
    apply: 'build',
    closeBundle() {
      for (const d of ['standard_fonts', 'wasm', 'iccs']) cpSync(`node_modules/pdfjs-dist/${d}`, `dist/pdfjs/${d}`, { recursive: true });
      const files = list('dist').map((f) => relative('dist', f).replaceAll('\\', '/')).filter((f) => !f.startsWith('pdfjs/') && !f.endsWith('.woff') && f !== 'index.html' && f !== 'sw.js').sort();
      const hash = createHash('sha1').update(readFileSync('dist/index.html'));
      for (const f of files) hash.update(f).update(readFileSync(`dist/${f}`));
      const sw = readFileSync('src/sw.js', 'utf8')
        .replace('__VERSION__', `${version}-${hash.digest('hex').slice(0, 8)}`)
        .replace('__FILES__', JSON.stringify(['./', ...files]));
      writeFileSync('dist/sw.js', sw);
    },
  };
}

export default defineConfig({
  base: '/QCenglish/',
  define: { __VERSION__: JSON.stringify(version) },
  build: { target: ['es2022', 'safari16.4'], assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  plugins: [finish()],
});
