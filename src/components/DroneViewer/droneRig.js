import * as THREE from 'three';
import { recolorDrone, mergePartMeshes } from './droneMaterials';

// "front left", "back right"… from a part name ("rear" counts as back).
function cornerOf(name) {
  const fb = name.includes('front') ? 'front' : (name.includes('back') || name.includes('rear')) ? 'back' : '';
  const lr = name.includes('left') ? 'left' : name.includes('right') ? 'right' : '';
  return fb && lr ? `${fb} ${lr}` : '';
}

// Pull each propeller out under its own pivot so it can spin in place.
//
// The pivot sits on the shaft of the motor at the same corner: a prop's
// bounding-box centre is NOT its hub for 3-blade or unevenly exported props,
// and spinning about it makes the prop wobble off the motor. The spin axis is
// the prop's flat side. Diagonal pairs turn
// opposite ways, like a real quad.
export function rigPropellers(model) {
  model.updateMatrixWorld(true);
  const parts = model.children.map((node) => ({ node, name: (node.name || '').toLowerCase() }));
  const motors = parts.filter((p) => p.name.includes('motor') && !p.name.includes('mount'));
  const props = [];
  for (const { node, name } of parts) {
    if (!name.includes('propeller') || name.includes('guard')) continue;

    const box = new THREE.Box3().setFromObject(node);
    const size = box.getSize(new THREE.Vector3()).toArray();
    const sorted = [...size].sort((a, b) => a - b);
    // Trust the thinnest side only when the prop is clearly a flat disc;
    // otherwise (a 2-blade prop lying along an axis) use the CAD vertical, Z.
    const axisIndex = sorted[0] * 3 < sorted[1] ? size.indexOf(sorted[0]) : 2;
    const axis = new THREE.Vector3().setComponent(axisIndex, 1);

    const hub = box.getCenter(new THREE.Vector3());
    const corner = cornerOf(name);
    const motor = corner && motors.find((m) => cornerOf(m.name) === corner);
    if (motor) {
      // Shaft position in the prop's plane; keep the prop's own height.
      const shaft = new THREE.Box3().setFromObject(motor.node).getCenter(new THREE.Vector3());
      shaft.setComponent(axisIndex, hub.getComponent(axisIndex));
      hub.copy(shaft);
    }

    const pivot = new THREE.Group();
    pivot.position.copy(hub);
    model.add(pivot);
    node.position.sub(hub);
    pivot.add(node);
    const front = name.includes('front');
    const left = name.includes('left');
    props.push({ pivot, axis, dir: front === left ? 1 : -1 });
  }
  return props;
}

/**
 * A copy of a drone's CAD scene, coloured and split into parts that can be
 * pulled apart. For each part: where it sits (`home`), which way it leaves
 * (`away`, from the middle of the drone) and its own middle (`mid`).
 */
export function buildDrone(scene) {
  const model = scene.clone(true);
  const materials = recolorDrone(model);
  mergePartMeshes(model);
  const names = new Map(model.children.map((node) => [node, node.name]));
  const props = rigPropellers(model);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  const parts = model.children.map((node) => {
    const middle = new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3());
    return {
      node,
      name: names.get(node) || node.children[0]?.name || '',
      home: node.position.clone(),
      away: middle.clone().sub(center),
      mid: node.worldToLocal(middle.clone()),
    };
  });
  return { model, materials, props, parts, center, radius: box.getBoundingSphere(new THREE.Sphere()).radius || 1 };
}
