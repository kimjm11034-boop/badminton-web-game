// Rebuilds game/assets/player.meshopt.glb from game/assets/player.glb (12-07). Needs the glTF Transform packages, which
// are not project dependencies:  npx -p @gltf-transform/core@4 -p @gltf-transform/extensions@4 -p meshoptimizer \n//   node tools/compress-player.mjs game/assets/player.glb game/assets/player.meshopt.glb
// Compress only what is big - the animation keyframes - and leave the body mesh, skin and racket exactly as they are.
// Rotations go to 16-bit normalized quaternions, translations/scales stay float; then EXT_meshopt_compression packs
// every buffer view losslessly (FILTER method: no extra quantization of the mesh).
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS, EXTMeshoptCompression} from '@gltf-transform/extensions';
import {MeshoptEncoder} from 'meshoptimizer';
const [src,out,mode]=process.argv.slice(2);
await MeshoptEncoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});
const doc=await io.read(src);
if(mode==='quat16'){
  for(const anim of doc.getRoot().listAnimations())for(const ch of anim.listChannels()){
    if(ch.getTargetPath()!=='rotation')continue;const acc=ch.getSampler().getOutput();
    if(acc.getComponentType()!==5126)continue;const a=acc.getArray(),q=new Int16Array(a.length);
    for(let i=0;i<a.length;i++)q[i]=Math.round(Math.max(-1,Math.min(1,a[i]))*32767);
    acc.setArray(q).setNormalized(true);
  }
}
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.FILTER});
await io.write(out,doc);
