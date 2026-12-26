import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));

// Styles and data stay blocks of their own in the page: exports and the family book read them there.
const blocks = {
  name: 'blocks',
  transformIndexHtml: { order: 'post', handler: (html) => html.replace(/<!--@@ <(\w+)(.*?)> (\S+) -->/g, (_, tag, attrs, file) => `<${tag}${attrs}>\n${readFileSync(at(`app/${file}`), 'utf8').trim()}\n</${tag}>`) },
};
// Tests evaluate expressions inside the app.
const evalHook = {
  name: 'eval-hook',
  transform: (code, id) => (id.endsWith('/src/kindred.js') ? code.replace(/\}\s*$/, 'globalThis.__ev = x => eval(x);\n}\n') : null),
};

// The minifier writes the escaped U+FFFD out, and publishing rejects a page with that character.
const escapeFFFD = {
  name: 'escape-fffd',
  enforce: 'post',
  generateBundle(_, bundle) { for (const chunk of Object.values(bundle)) if (chunk.type === 'chunk') chunk.code = chunk.code.replaceAll('\uFFFD', '\\uFFFD'); },
};

export default defineConfig(({ mode }) => ({
  root: at('app'),
  plugins: [vue(), mode === 'test' && evalHook, escapeFFFD, viteSingleFile(), blocks],
  build: { outDir: mode === 'test' ? at('tools/test/out/build') : at('.'), emptyOutDir: false, minify: mode !== 'test', target: 'esnext' },
}));
