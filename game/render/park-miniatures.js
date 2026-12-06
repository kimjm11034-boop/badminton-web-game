// Batch the actual club player and the match racket for the tiny park walkers.
import * as T from 'three';
import {GLTFLoader} from '/vendor/jsm/loaders/GLTFLoader.js';
import {mergeGeometries} from '/vendor/jsm/utils/BufferGeometryUtils.js';
import {createFigure, poseLimbs} from '/game/render/figure.js';
import {createRacketModel, MATCH_RACKET_SCALE} from '/game/render/racket-model.js';
import {racketById} from '/game/rules/gear.js';

function coloredGeometry(geometry, transform, color) {
  const g = geometry.clone().applyMatrix4(transform);
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  }
  const count = g.attributes.position.count;
  if (!g.index) g.setIndex(Array.from({length:count}, (_,i)=>i));
  const colors = new Float32Array(count * 3);
  for (let i=0; i<count; i++) color.toArray(colors, i*3);
  g.setAttribute('color',new T.BufferAttribute(colors,3));
  return g;
}

// Narrow ribbons for the original string pattern; they batch with the racket frame.
function stringMesh(lines) {
  const position = lines.geometry.attributes.position;
  const vertices=[], a=new T.Vector3(), b=new T.Vector3();
  for(let i=0;i<position.count;i+=2){
    a.fromBufferAttribute(position,i); b.fromBufferAttribute(position,i+1);
    const delta=new T.Vector2(b.y-a.y,a.x-b.x).normalize().multiplyScalar(.0017);
    const corners=[[a.x+delta.x,a.y+delta.y,0],[a.x-delta.x,a.y-delta.y,0],
      [b.x-delta.x,b.y-delta.y,0],[b.x+delta.x,b.y+delta.y,0]];
    for(const j of [0,1,2,0,2,3])vertices.push(...corners[j]);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.computeVertexNormals();
  return geo;
}

export async function loadMiniatures(capacity, scene) {
  const asset=await new GLTFLoader().loadAsync('/game/assets/club-player.glb');
  const f=createFigure(asset.scene);
  poseLimbs(f);
  const starter=racketById('starter');
  const racket=createRacketModel({frame:starter.frame,accent:starter.accent,grip:starter.frame});
  racket.scale.setScalar(MATCH_RACKET_SCALE);
  racket.rotation.set(-.18,.12,-.44);
  f.hand.add(racket);
  f.root.updateMatrixWorld(true);

  const pieces={body:[],shirt:[],left:[],right:[]}, white=new T.Color(0xffffff);
  for(const child of f.root.children){
    const side=f.limbs.findIndex(l=>[l.thigh,l.shin,l.foot].includes(child));
    child.traverse(o=>{
      if(!o.isMesh && !o.isLineSegments)return;
      const shirt=o.userData.role==='jersey';
      const group=shirt?'shirt':side===0?'left':side===1?'right':'body';
      const color=shirt?white:o.material.color;
      const geometry=o.isLineSegments?stringMesh(o):o.geometry;
      if(o.isInstancedMesh){
        const m=new T.Matrix4();
        for(let i=0;i<o.count;i++){
          o.getMatrixAt(i,m);m.premultiply(o.matrixWorld);
          pieces[group].push(coloredGeometry(geometry,m,color));
        }
      }else pieces[group].push(coloredGeometry(geometry,o.matrixWorld,color));
    });
  }
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.54});
  const batches=Object.fromEntries(Object.entries(pieces).map(([name,parts])=>{
    const mesh=new T.InstancedMesh(mergeGeometries(parts),material,capacity);
    mesh.count=0;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;
    scene.add(mesh);return [name,mesh];
  }));
  const hip=new T.Matrix4().makeTranslation(0,.47,0), invHip=new T.Matrix4().makeTranslation(0,-.47,0);
  const m=new T.Matrix4(), rotation=new T.Matrix4();
  return {
    place(i,world,stride,color){
      batches.body.setMatrixAt(i,world);batches.shirt.setMatrixAt(i,world);
      batches.shirt.setColorAt(i,color);
      for(const [batch,angle] of [[batches.left,stride],[batches.right,-stride]]){
        m.copy(world).multiply(hip).multiply(rotation.makeRotationX(angle)).multiply(invHip);
        batch.setMatrixAt(i,m);
      }
    },
    update(count){
      for(const batch of Object.values(batches)){
        batch.count=count;batch.instanceMatrix.needsUpdate=true;
      }
      if(batches.shirt.instanceColor)batches.shirt.instanceColor.needsUpdate=true;
    }
  };
}
