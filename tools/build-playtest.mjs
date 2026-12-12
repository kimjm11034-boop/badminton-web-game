import {copyFile, mkdir, readFile, readdir, rm} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(root, '.cache/playtest-public');
// E-1 (12-12): clean output completely so deleted legacy assets (e.g. old *-tall.* videos) never linger,
// and exclude authoring/superseded files that stay in Git for tests/tools only (saves ~11.3 MB per Vercel deploy).
const EXCLUDE = new Set([
  'game/assets/player.glb',         // runtime loads player.meshopt.glb (1.9 MB vs 8.1 MB)
  'lobby/park/pass.png',            // runtime loads pass.webp (332 KB vs 2.1 MB)
  'lobby/park/medal.png',           // superseded by pass.webp (970 KB)
  'lobby/park/player-banner.png',   // runtime loads player-banner-frame.png
]);
await rm(output, {recursive: true, force: true});
let fileCount = 0;
async function publish(source, destination = source) {
  if (EXCLUDE.has(source)) return;
  const name = resolve(output, destination);
  await mkdir(dirname(name), {recursive: true});
  await copyFile(resolve(root, source), name);
  fileCount++;
}
// Photos listed in credits.json are the only ones published.
const gallery=JSON.parse(await readFile(resolve(root,'lobby/photos/credits.json'),'utf8'));
// Game: every runtime file under game/ (12-03 reorganisation), without the heavy authoring sources and notes.
const runtime = /\.(?:js|css|glb|wav|json|webp|png)$/;
for (const entry of await readdir(resolve(root, 'game'), {recursive: true, withFileTypes: true})) {
  if (!entry.isFile() || !runtime.test(entry.name)) continue;
  const rel = resolve(entry.parentPath ?? entry.path, entry.name).slice(resolve(root).length + 1).replaceAll('\\', '/');
  if (/^game\/assets\/(?:player-source|source)\//.test(rel)) continue;
  await publish(rel);
}
for (const name of ['index.html', 'play/index.html', 'm/index.html', 'privacy/index.html', 'delete-account/index.html', 'test/index.html', 'manifest.webmanifest', 'sw.js', '.well-known/assetlinks.json',
  'lobby/icons/mwg-512-maskable.png', ...[512,192,180,64,32].map(n=>'lobby/icons/mwg-'+n+'.png'),
  'lobby/home.js','lobby/home.css','lobby/park.js','lobby/park-season.js','lobby/park.css','lobby/park-avatar.js','lobby/park-live.js','lobby/park-vs.js',
  ...(await readdir(resolve(root,'lobby/park'))).filter(n=>/\.(mp4|jpg|webp|png)$/.test(n)).map(n=>'lobby/park/'+n),'lobby/progress.js','lobby/spotlight.js','lobby/catalog.js','lobby/sync.js','lobby/photos/credits.json',
  ...[gallery.backdrop,...gallery.players].map(p=>'lobby/photos/'+p.file),'vendor/lucide/lobby.svg','vendor/lucide/court.svg',
  'vendor/three.module.js', 'vendor/three.core.js']) {
  await publish(name);
}
for (const module of ['loaders/GLTFLoader.js', 'utils/SkeletonUtils.js', 'utils/BufferGeometryUtils.js', 'libs/meshopt_decoder.module.js']) {
  await publish('vendor/jsm/' + module);
}
await publish('court-studio/build/ATTRIBUTION.txt', 'licenses/athlete.txt');
await publish('vendor/THREE-LICENSE', 'licenses/three.txt');
await publish('vendor/lucide/LICENSE','licenses/lucide.txt');
await publish('game/assets/audio/SOURCE.txt','licenses/impact-audio.txt');
console.log(output);
