// Builds play.html, a single file that runs by double-clicking it.
// Needs esbuild (free): npm install esbuild, then node tools/build-standalone.mjs
import {createRequire} from 'node:module';
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const {build} = createRequire(import.meta.url)('esbuild');
const read = file => readFileSync(path.join(root, file), 'utf8');
const result = await build({
  entryPoints: [path.join(root, 'src/main.js')], bundle: true, write: false, format: 'iife', minify: true,
  alias: {three: path.join(root, 'vendor/three/build/three.module.js'), 'three/addons': path.join(root, 'vendor/three/examples/jsm')},
  legalComments: 'inline',
});
const code = result.outputFiles[0].text.replaceAll('</script', '<\\/script');
const model = readFileSync(path.join(root, 'assets/rookback.glb')).toString('base64');
const license = read('vendor/three/LICENSE');
const html = read('index.html')
  .replace('<link rel="stylesheet" href="src/style.css">', () => `<style>${read('src/style.css')}</style>`)
  .replace(/<script type="importmap">.*?<\/script>\n/, '')
  .replace('<script type="module" src="src/main.js"></script>',
    () => `<!-- Includes three.js\n${license}-->\n<script>window.ROOKBACK_URL='data:model/gltf-binary;base64,${model}';</script>\n<script>${code}</script>`);
writeFileSync(path.join(root, 'play.html'), html);
console.log(`play.html ${(html.length / 1e6).toFixed(1)} MB`);
