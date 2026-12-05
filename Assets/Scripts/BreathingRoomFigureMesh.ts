// BreathingRoomFigureMesh.ts
// Owns: the one shared crowd-figure mesh. A faceless low-poly body: a capsule torso (elliptic
//   cross-section, tapered towards the feet, widest at the shoulders) plus a sphere head. Origin at
//   the feet, +Y up, front = -Z (towards the stage). Unscaled it is FIGURE.baseHeightCm (170) tall;
//   CrowdController scales Y only per figure, so the 45 x 28 cm footprint never changes.
//   Torso: y 0..146, inside the footprint ellipse (FIGURE.widthCm x FIGURE.depthCm).
//   Head:  sphere r = 11 centred at y = 159, so y 148..170 (the shader's head region starts at 147).
//   192 triangles, 100 vertices, smooth normals for the fresnel rim.
// @inputs: none (plain module). CrowdController calls getFigureMesh() and assigns the result to
//   every figure's RenderMeshVisual; the material comes from CrowdController.figureMaterial.
// Must not: place figures, clone materials, or create scene objects. buildFigureGeometry() is pure
//   (no Lens globals) so it runs under `node --test`; only getFigureMesh() touches MeshBuilder.

import { FIGURE } from "./BreathingRoomGeometry";

export interface FigureGeometry {
  positions: number[]; // xyz per vertex, cm
  normals: number[]; // xyz per vertex, unit length
  colors: number[]; // rgba per vertex
  indices: number[]; // triangle list, CCW seen from outside
  torsoVertexCount: number; // vertices [0, torsoVertexCount) are torso, the rest are head
}

// Vertex colours, so the mesh also reads correctly under a plain vertex-colour material.
// The figure shader colours by object-space Y and ignores these.
const RIM_RGBA = [191 / 255, 239 / 255, 1, 1]; // #BFEFFF
const HEAD_RGBA = [230 / 255, 248 / 255, 1, 1]; // #E6F8FF

const TORSO_SEGMENTS = 12; // 12 keeps exact width (x = 0 deg) and depth (90 deg) vertices
const HEAD_SEGMENTS = 12;
const HEAD_LATITUDES_DEG = [-54, -18, 18, 54]; // rings between the poles, evenly 36 deg apart

// Torso rings bottom to top: [y fraction of torso top, width fraction, depth fraction].
// Poles close it at y = 0 (feet) and y = torso top (base of the neck gap).
const TORSO_RINGS: Array<[number, number, number]> = [
  [8 / 146, 0.66, 0.66], // rounded base at the feet
  [88 / 146, 0.8, 0.8], // hips
  [128 / 146, 1, 1], // shoulders: full 45 x 28 cm footprint
  [141 / 146, 0.6, 0.6], // shoulder rounding into the neck
];

interface Ring {
  y: number;
  rx: number;
  rz: number;
}

// A closed solid of revolution with elliptic rings: bottom pole, rings, top pole.
// Vertex order: bottom pole, ring 0 (segments verts), ..., ring n-1, top pole.
// Rings share vertices around the loop (no seam), so accumulated normals are smooth everywhere.
function appendEllipticLathe(
  g: FigureGeometry,
  bottomY: number,
  rings: Ring[],
  topY: number,
  segments: number,
  rgba: number[],
): void {
  const base = g.positions.length / 3;
  const pos: number[] = [];

  pos.push(0, bottomY, 0);
  for (const r of rings) {
    for (let i = 0; i < segments; i++) {
      const th = (i / segments) * Math.PI * 2;
      pos.push(r.rx * Math.cos(th), r.y, r.rz * Math.sin(th));
    }
  }
  pos.push(0, topY, 0);

  const vertexCount = pos.length / 3;
  const bottom = 0;
  const top = vertexCount - 1;
  const ring = (j: number, i: number): number => 1 + j * segments + (i % segments);

  // Winding follows the Y-axis lathe rule: quad (bl, br, tr) + (bl, tr, tl) with
  // bl = (angle i, ring j), br = (i, j + 1), tl = (i + 1, j), tr = (i + 1, j + 1).
  const tris: number[] = [];
  for (let i = 0; i < segments; i++) {
    tris.push(bottom, ring(0, i), ring(0, i + 1)); // bottom fan: pole = collapsed bl/tl
  }
  for (let j = 0; j < rings.length - 1; j++) {
    for (let i = 0; i < segments; i++) {
      const bl = ring(j, i);
      const br = ring(j + 1, i);
      const tl = ring(j, i + 1);
      const tr = ring(j + 1, i + 1);
      tris.push(bl, br, tr, bl, tr, tl);
    }
  }
  const last = rings.length - 1;
  for (let i = 0; i < segments; i++) {
    tris.push(ring(last, i), top, ring(last, i + 1)); // top fan: pole = collapsed br/tr
  }

  // Smooth normals: area-weighted sum of the face normals around each vertex.
  const nrm = new Array<number>(vertexCount * 3).fill(0);
  for (let t = 0; t < tris.length; t += 3) {
    const a = tris[t] * 3;
    const b = tris[t + 1] * 3;
    const c = tris[t + 2] * 3;
    const e1x = pos[b] - pos[a];
    const e1y = pos[b + 1] - pos[a + 1];
    const e1z = pos[b + 2] - pos[a + 2];
    const e2x = pos[c] - pos[a];
    const e2y = pos[c + 1] - pos[a + 1];
    const e2z = pos[c + 2] - pos[a + 2];
    const fx = e1y * e2z - e1z * e2y;
    const fy = e1z * e2x - e1x * e2z;
    const fz = e1x * e2y - e1y * e2x;
    for (const v of [a, b, c]) {
      nrm[v] += fx;
      nrm[v + 1] += fy;
      nrm[v + 2] += fz;
    }
  }
  for (let v = 0; v < vertexCount * 3; v += 3) {
    const len = Math.hypot(nrm[v], nrm[v + 1], nrm[v + 2]) || 1;
    nrm[v] /= len;
    nrm[v + 1] /= len;
    nrm[v + 2] /= len;
  }

  for (let k = 0; k < pos.length; k++) g.positions.push(pos[k]);
  for (let k = 0; k < nrm.length; k++) g.normals.push(nrm[k]);
  for (let v = 0; v < vertexCount; v++) g.colors.push(rgba[0], rgba[1], rgba[2], rgba[3]);
  for (let k = 0; k < tris.length; k++) g.indices.push(base + tris[k]);
}

// Pure: the figure's vertex and index data at scale 1 (cm).
export function buildFigureGeometry(): FigureGeometry {
  const g: FigureGeometry = { positions: [], normals: [], colors: [], indices: [], torsoVertexCount: 0 };

  const headR = FIGURE.headDiameterCm / 2; // 11
  const torsoTop = FIGURE.baseHeightCm - FIGURE.headDiameterCm - FIGURE.neckGapCm; // 146
  const halfW = FIGURE.widthCm / 2; // 22.5
  const halfD = FIGURE.depthCm / 2; // 14

  const torsoRings: Ring[] = TORSO_RINGS.map(([fy, fw, fd]) => ({ y: fy * torsoTop, rx: fw * halfW, rz: fd * halfD }));
  appendEllipticLathe(g, 0, torsoRings, torsoTop, TORSO_SEGMENTS, RIM_RGBA);
  g.torsoVertexCount = g.positions.length / 3;

  const headCy = FIGURE.baseHeightCm - headR; // 159
  const headRings: Ring[] = HEAD_LATITUDES_DEG.map((deg) => {
    const phi = (deg * Math.PI) / 180;
    const r = headR * Math.cos(phi);
    return { y: headCy + headR * Math.sin(phi), rx: r, rz: r };
  });
  appendEllipticLathe(g, headCy - headR, headRings, headCy + headR, HEAD_SEGMENTS, HEAD_RGBA);

  return g;
}

// ---- Lens Studio runtime ----

// Module-level cache: one MeshBuilder and one RenderMesh shared by every figure. The builder is kept
// referenced because the RenderMesh stays linked to it.
let sharedBuilder: MeshBuilder | null = null;
let sharedMesh: RenderMesh | null = null;
let sharedTriangles = 0;

// Vertex layout: position (3) + normal (3) + texture0 (2) + color (4).
// texture0 = (head mask 0/1, y / FIGURE.baseHeightCm), so a graph can split head/torso by UV as well
// as by object-space Y (headStartY).
export function getFigureMesh(): RenderMesh {
  if (sharedMesh) return sharedMesh;

  const g = buildFigureGeometry();
  const builder = new MeshBuilder([
    { name: "position", components: 3 },
    { name: "normal", components: 3, normalized: true },
    { name: "texture0", components: 2 },
    { name: "color", components: 4 },
  ]);
  builder.topology = MeshTopology.Triangles;
  builder.indexType = MeshIndexType.UInt16;

  const vertexCount = g.positions.length / 3;
  const interleaved: number[] = [];
  for (let v = 0; v < vertexCount; v++) {
    const y = g.positions[v * 3 + 1];
    interleaved.push(
      g.positions[v * 3], y, g.positions[v * 3 + 2],
      g.normals[v * 3], g.normals[v * 3 + 1], g.normals[v * 3 + 2],
      v >= g.torsoVertexCount ? 1 : 0, y / FIGURE.baseHeightCm,
      g.colors[v * 4], g.colors[v * 4 + 1], g.colors[v * 4 + 2], g.colors[v * 4 + 3],
    );
  }
  builder.appendVerticesInterleaved(interleaved);
  builder.appendIndices(g.indices);
  builder.updateMesh();

  if (!builder.isValid()) {
    print("BreathingRoomFigureMesh: MeshBuilder data is not valid (" + vertexCount + " vertices, " + g.indices.length + " indices)");
  }

  sharedBuilder = builder;
  sharedTriangles = g.indices.length / 3;
  sharedMesh = builder.getMesh();
  return sharedMesh;
}

// Triangles in the shared mesh (builds it on first call). Budget: 200 or fewer.
export function getFigureTriangleCount(): number {
  if (!sharedMesh) getFigureMesh();
  return sharedTriangles;
}
