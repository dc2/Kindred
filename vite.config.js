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
// Tests evaluate expressions inside the app. Where a library has a function of the same name, the
// bundler renames ours (render$1); the hook gives them their own names back.
const evalHook = {
  name: 'eval-hook',
  transform: (code, id) => (id.endsWith('/src/main.js') ? `${code}\nglobalThis.__ev = x => eval(x);\n` : null),
  generateBundle(_, bundle) {
    const chunk = Object.values(bundle).find((c) => c.isEntry);
    // the bundler marks where each file starts: // app/src/ui/dom.js
    const parts = chunk.code.split(/^\/\/ ((?:app\/src|node_modules)\/.*|\\0.*)$/m);
    const ours = parts.filter((_, i) => i % 2 === 0 && /^app\/src\/.*\.js$/.test(parts[i - 1])).join('');
    const renamed = [...ours.matchAll(/^(?:async )?(function|const|let|class) (\w+)(\$\d+)\b/gm)].filter((m) => m[2] !== 'init');
    if (!ours || renamed.some((m) => m[1] === 'let')) this.error('eval hook: cannot give renamed variables their names back');
    const names = renamed.map(([, , name, n]) => `${name} = ${name}${n}`).join(', ');
    chunk.code = chunk.code.replace(/__ev = \(?x\)? => eval\(x\)/, () => `__ev = (x) => { ${names && `const ${names};`} return eval(x); }`);
  },
};

// The minifier writes the escaped U+FFFD out, and publishing rejects a page with that character.
const escapeFFFD = {
  name: 'escape-fffd',
  enforce: 'post',
  generateBundle(_, bundle) { for (const chunk of Object.values(bundle)) if (chunk.type === 'chunk') chunk.code = chunk.code.replaceAll('\uFFFD', '\\uFFFD'); },
};

export default defineConfig(({ mode }) => ({
  root: at('app'),
  json: { namedExports: false }, // or every key of a catalogue becomes a variable of the bundle
  plugins: [vue(), mode === 'test' && evalHook, escapeFFFD, viteSingleFile(), blocks],
  build: {
    outDir: mode === 'test' ? at('tools/test/out/build') : at('.'), emptyOutDir: false, minify: mode !== 'test', target: 'esnext',
    // const stays const: a module that uses another one too early fails loudly
    rolldownOptions: { treeshake: mode !== 'test', output: { topLevelVar: false } },
  },
}));
