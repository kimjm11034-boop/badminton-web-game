// Loads a GLB in Node for skeletal measurements. Textures are stripped because
// Node has no image decoder; geometry, skins and animations stay untouched.
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export async function loadGlb(file) {
  const bytes = await readFile(file);
  const jsonLength = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8'));
  delete json.images; delete json.textures; delete json.samplers;
  for (const m of json.materials || []) {
    const pbr = m.pbrMetallicRoughness || {};
    delete pbr.baseColorTexture; delete pbr.metallicRoughnessTexture;
    delete m.normalTexture; delete m.occlusionTexture; delete m.emissiveTexture;
    delete m.extensions;
  }
  json.extensionsUsed = (json.extensionsUsed || []).filter(e => e !== 'KHR_texture_transform');
  let text = Buffer.from(JSON.stringify(json), 'utf8');
  const pad = (4 - text.length % 4) % 4;
  text = Buffer.concat([text, Buffer.alloc(pad, 0x20)]);
  const rest = bytes.subarray(20 + jsonLength);
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + text.length + rest.length, 8);
  header.writeUInt32LE(text.length, 12); header.writeUInt32LE(0x4e4f534a, 16);
  const glb = Buffer.concat([header, text, rest]);
  const ab = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length);
  // 12-07: also reads EXT_meshopt_compression (game/assets/player.meshopt.glb).
  return new Promise((resolve, reject) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(ab, '', resolve, reject));
}
