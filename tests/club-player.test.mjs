import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {loadGlb} from '../tools/glb-node.mjs';
import {createFigure, poseLimbs, paintFigure} from '../game/render/figure.js';

const template = (await loadGlb('game/assets/club-player.glb')).scene;
const point = (x,y,z) => new Vector3(x,y,z);
const endpoint = part => point(0,.2,0).multiply(part.scale).applyQuaternion(part.quaternion).add(part.position);

test('floating hands follow the grip and legs reach the shoe sockets throughout a reach, lean and jump', () => {
  for(const scale of [.88,.97,1]){
    const f = createFigure(template);
    f.body.scale.setScalar(scale);
    f.body.position.set(1.2,.95,-2.8);
    f.body.rotation.set(-.28,1.25,.08);
    f.feet.forEach((shoe,i) => shoe.position.set(1.05+i*.4,.35+i*.18,-2.8+i*.21));
    for(const target of [[.4,0,-.12],[-.29,.27,-.19],[.09,.46,.08],[.15,-.39,-.15]]){
      f.hand.position.set(...target).add(point(0,.48,0)).applyQuaternion(f.body.quaternion).add(f.body.position);
      const grip = f.hand.position.clone();
      poseLimbs(f);
      assert.ok(f.hand.position.equals(grip));
      assert.equal(f.root.getObjectByName('ForearmR'),undefined);
      assert.equal(f.root.getObjectByName('SleeveL'),undefined);
      for(const l of f.limbs){
        assert.ok(endpoint(l.thigh).distanceTo(l.shin.position)<1e-6);
        const ankle=point(0,.137,0).multiply(l.foot.scale).applyQuaternion(l.foot.quaternion).add(l.foot.position);
        assert.ok(endpoint(l.shin).distanceTo(ankle)<1e-6);
      }
    }
  }
});

test('fitting a shirt preserves both stripes and leaves the other team’s materials independent', () => {
  const own=createFigure(template), away=createFigure(template,{jersey:'#e0663a'});
  paintFigure(own.root,{jersey:'#3158b7',trim:'#fbfaf4'});
  for(const [figure,clubColor] of [[own,'3158b7'],[away,'e0663a']]){
    const colors=new Map();
    figure.body.traverse(o=>{if(o.isMesh)colors.set(o.userData.role,o.material.color.getHexString());});
    assert.equal(colors.get('jersey'),clubColor);
    assert.equal(colors.get('trim'),'fbfaf4');
  }
});
