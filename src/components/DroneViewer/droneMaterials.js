import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Shared by the full-screen viewer (DroneExperience) and the Drones page
// runway, so a drone looks the same in both places.

// CAD (FreeCAD) is Z-up; three.js is Y-up. Tilt the model -90° about X so its
// rotor plane lies flat → yaw about Y is then the correct horizontal spin.
// If the drone appears upside-down, flip the sign to +Math.PI / 2.
export const MODEL_TILT_X = Math.PI / 2;
// Starting yaw so the drone's front (webcam) faces the camera at rest. If the
// back or a side faces you instead, try Math.PI, -Math.PI / 2, or 0.
export const MODEL_YAW_OFFSET = Math.PI / 2;

// Per-part materials, keyed by category. metalness/roughness tuned to read
// against the studio Environment.
const PALETTE = {
  carbon:  { color: '#15171b', metalness: 0.4, roughness: 0.45 },
  silver:  { color: '#c9ced4', metalness: 0.95, roughness: 0.28 },
  black:   { color: '#08080a', metalness: 0.1, roughness: 0.6 }, // matte, reads black under HDR
  webcam:  { color: '#74879b', metalness: 0.25, roughness: 0.45 }, // blue-grey steel tint
  gold:    { color: '#d3a72c', metalness: 0.9, roughness: 0.33 },
  green:   { color: '#2f9e44', metalness: 0.25, roughness: 0.5 },
  blue:    { color: '#2f6bff', metalness: 0.35, roughness: 0.4 },
  neutral: { color: '#2b2e34', metalness: 0.5, roughness: 0.5 },
};

// Procedural triplanar carbon-fibre weave. The meshes have no UVs (FreeCAD
// didn't export any), so we sample a woven pattern from object-space position,
// blended across the three axes by the surface normal — no UVs required.
function applyCarbonWeave(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCfPos;\nvarying vec3 vCfNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCfPos = position;\nvCfNormal = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vCfPos;
varying vec3 vCfNormal;
float cfWeave(vec2 uv){
  vec2 g = abs(fract(uv) - 0.5);
  float cb = mod(floor(uv.x) + floor(uv.y), 2.0);     // basket-weave cells
  float thread = smoothstep(0.46, 0.5, max(g.x, g.y)); // dark groove between threads
  return cb * 0.6 - thread * 0.35;
}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 nn = abs(normalize(vCfNormal));
  nn /= (nn.x + nn.y + nn.z + 1e-5);
  float sc = 150.0; // weave cells ~ a few mm on a ~0.5 m model
  float p = cfWeave(vCfPos.yz * sc) * nn.x
          + cfWeave(vCfPos.xz * sc) * nn.y
          + cfWeave(vCfPos.xy * sc) * nn.z;
  diffuseColor.rgb = mix(vec3(0.030, 0.034, 0.040), vec3(0.105, 0.115, 0.135), clamp(p + 0.5, 0.0, 1.0));
}`);
  };
  material.customProgramCacheKey = () => 'carbon-weave-v1';
}

// Map a part's node name to a palette category. Order matters: more specific
// keywords (e.g. "arm mount", "standoff") are tested before broader ones.
function categorize(rawName) {
  const n = (rawName || '').toLowerCase();
  if (n.includes('standoff')) return 'gold';
  if (n.includes('arm mount') || n.includes('motor mount')) return 'black';
  if (n.includes('landing gear')) return 'black';
  if (n.includes('pixhawk')) return 'black';
  if (n.includes('gps')) return 'black';
  if (n.includes('ld06') || n.includes('lidar')) return 'black';
  if (n.includes('propeller')) return 'blue';
  if (n.includes('motor')) return 'silver';
  if (n.includes('dropping')) return 'silver';
  if (n.includes('arm')) return 'carbon';
  if (n.includes('plate')) return 'carbon';
  if (n.includes('logitech') || n.includes('c270')) return 'webcam';
  if (n.includes('raspberry') || n.includes('pi_5')) return 'green';
  if (n.includes('batter')) return 'green'; // "Li ion Battery" (standoffs handled above)
  return 'neutral';
}

// A copy of `mesh`'s geometry with only position + normal (so pieces from
// different exports can be merged), baked into `toPart` space and indexed.
function bakedPiece(mesh, toPart) {
  const src = mesh.geometry;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', src.attributes.position.clone());
  if (src.attributes.normal) geo.setAttribute('normal', src.attributes.normal.clone());
  if (src.index) {
    geo.setIndex(src.index.clone());
  } else {
    const count = src.attributes.position.count;
    const index = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
    for (let i = 0; i < count; i++) index[i] = i;
    geo.setIndex(new THREE.BufferAttribute(index, 1));
  }
  if (!geo.attributes.normal) geo.computeVertexNormals();
  geo.applyMatrix4(toPart);
  return geo;
}

/**
 * Merge each top-level part's meshes into one mesh per material.
 *
 * CAD exports split parts into thousands of tiny primitives (the Swaayatt
 * model has ~26k), and every one is a separate GPU draw call, every frame.
 * Merging keeps each named part as its own object (so exploding, picking and
 * spinning props still work) but draws it in one call.
 *
 * Call after materials are assigned. Mutates `model`; source geometries are
 * left untouched (they're shared with the loader cache).
 */
export function mergePartMeshes(model) {
  model.updateMatrixWorld(true);
  const toPart = new THREE.Matrix4();
  const partInverse = new THREE.Matrix4();

  for (const part of model.children) {
    const meshes = [];
    part.traverse((o) => { if (o.isMesh && o !== part) meshes.push(o); });
    if (meshes.length < 2) continue;

    partInverse.copy(part.matrixWorld).invert();
    const byMaterial = new Map();
    for (const mesh of meshes) {
      toPart.multiplyMatrices(partInverse, mesh.matrixWorld);
      const list = byMaterial.get(mesh.material) || [];
      list.push(bakedPiece(mesh, toPart));
      byMaterial.set(mesh.material, list);
    }

    for (const child of [...part.children]) part.remove(child);
    for (const [material, pieces] of byMaterial) {
      const merged = mergeGeometries(pieces, false);
      pieces.forEach((g) => g.dispose());
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      part.add(mesh);
    }
  }
}

/**
 * Recolour every top-level part of `model` by category, one shared material
 * per category. Returns the materials it created so callers can animate them
 * (the runway fades whole drones by changing their opacity).
 */
export function recolorDrone(model) {
  const cache = {};
  const matFor = (key) => {
    if (!cache[key]) {
      const p = PALETTE[key];
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(p.color),
        metalness: p.metalness,
        roughness: p.roughness,
        side: THREE.DoubleSide,
      });
      if (key === 'carbon') applyCarbonWeave(mat);
      cache[key] = mat;
    }
    return cache[key];
  };
  for (const part of model.children) {
    const mat = matFor(categorize(part.name));
    part.traverse((o) => {
      if (o.isMesh) {
        o.material = mat;
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }
  return Object.values(cache);
}
