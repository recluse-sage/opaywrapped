// Geometry helpers shared by the five still-life scenes.
import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** Rounded rectangle Shape centred on the origin. */
export function roundedRectShape(w, h, r) {
  const rr = Math.max(0.0001, Math.min(r, w / 2 - 0.0001, h / 2 - 0.0001));
  const x = -w / 2;
  const y = -h / 2;
  const s = new THREE.Shape();
  s.moveTo(x + rr, y);
  s.lineTo(x + w - rr, y);
  s.absarc(x + w - rr, y + rr, rr, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - rr);
  s.absarc(x + w - rr, y + h - rr, rr, 0, Math.PI / 2, false);
  s.lineTo(x + rr, y + h);
  s.absarc(x + rr, y + h - rr, rr, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + rr);
  s.absarc(x + rr, y + rr, rr, Math.PI, Math.PI * 1.5, false);
  s.closePath();
  return s;
}

/**
 * Flat rounded-rectangle decal with UVs mapped 0..1 across its bounding box.
 * Use for printed faces placed a hair in front of a body.
 */
export function roundedDecal(w, h, r, curveSegments = 20) {
  const geo = new THREE.ShapeGeometry(roundedRectShape(w, h, r), curveSegments);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Extruded rounded slab, centred at the origin, lying in XY with thickness along Z.
 * `w`/`h`/`thickness` are OUTER dimensions (including the rounded bevel bulge).
 * The flat front cap therefore measures (w - 2*bevel) x (h - 2*bevel) and sits at z = +thickness/2.
 * Material groups: 0 = caps, 1 = sides + bevel.
 */
export function slabGeometry({ w, h, thickness, corner = 0.12, bevel = 0.04, bevelDepth = 0.03, bevelSegments = 6, curveSegments = 28 }) {
  const bd = Math.min(bevelDepth, thickness / 2 - 0.0005);
  const bw = Math.min(bevel, w / 2 - 0.002, h / 2 - 0.002, corner - 0.002);
  const sw = w - 2 * bw;
  const sh = h - 2 * bw;
  const sr = Math.max(0.001, corner - bw);
  const depth = Math.max(0.002, thickness - 2 * bd);
  const shape = roundedRectShape(sw, sh, sr);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bd,
    bevelSize: bw,
    bevelSegments,
    curveSegments,
    steps: 1,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeBoundingBox();
  geo.userData.face = { w: sw, h: sh, corner: sr };
  return geo;
}

/** Remap the cap UVs of a slabGeometry from shape coordinates to 0..1. */
export function remapCapUV(geo, faceW, faceH) {
  const uv = geo.attributes.uv;
  const cap = geo.groups[0];
  const idx = geo.index;
  if (idx) {
    for (let k = cap.start; k < cap.start + cap.count; k++) {
      const i = idx.getX(k);
      uv.setXY(i, uv.getX(i) / faceW + 0.5, uv.getY(i) / faceH + 0.5);
    }
  } else {
    for (let i = cap.start; i < cap.start + cap.count; i++) {
      uv.setXY(i, uv.getX(i) / faceW + 0.5, uv.getY(i) / faceH + 0.5);
    }
  }
  uv.needsUpdate = true;
}

/* ------------------------------------------------------------------ */
/* SVG paths -> three.js shapes                                        */
/* ------------------------------------------------------------------ */

const svgLoader = new SVGLoader();

/** Parse a single SVG path (viewBox 0 0 85 40) into three.js Shape objects (SVG y-down coords). */
export function svgPathShapes(d) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 85 40"><path d="${d}"/></svg>`;
  const data = svgLoader.parse(svg);
  const shapes = [];
  for (const p of data.paths) shapes.push(...p.toShapes());
  return shapes;
}

/** Bounding box (SVG units) of the shapes produced by svgPathShapes. */
export function svgShapesBox(shapes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of shapes) {
    for (const p of s.getPoints(24)) {
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      y0 = Math.min(y0, p.y);
      y1 = Math.max(y1, p.y);
    }
  }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}

/**
 * Extrude an SVG path into a rounded, beveled 3D relief.
 * The 180° X rotation turns SVG's y-down coordinates upright without flipping winding.
 * Output is scaled by `scale` and centred on the origin by default.
 */
export function extrudeSvgPath(d, { depth = 2, bevelThickness = 1, bevelSize = 0.6, bevelSegments = 8, curveSegments = 32, scale = 1, center = true, zOffset = 0 } = {}) {
  const shapes = svgPathShapes(d);
  const geo = new THREE.ExtrudeGeometry(shapes, {
    depth,
    bevelEnabled: bevelSize > 0 || bevelThickness > 0,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments,
    steps: 1,
  });
  geo.rotateX(Math.PI);
  if (scale !== 1) geo.scale(scale, scale, scale);
  if (center) geo.center();
  if (zOffset) geo.translate(0, 0, zOffset);
  geo.computeBoundingBox();
  return geo;
}

/** Flat SVG shape (no thickness) in XY, rotated upright (y-up) and optionally scaled. */
export function flatSvgPath(d, { scale = 1, curveSegments = 24 } = {}) {
  const shapes = svgPathShapes(d);
  const geo = new THREE.ShapeGeometry(shapes, curveSegments);
  geo.rotateX(Math.PI);
  if (scale !== 1) geo.scale(scale, scale, 1);
  return geo;
}

/* ------------------------------------------------------------------ */
/* misc                                                                */
/* ------------------------------------------------------------------ */

/**
 * Build a Shape from a list of SVG-like commands. Supports ['M',x,y], ['L',x,y],
 * ['Q',cx,cy,x,y], ['C',c1x,c1y,c2x,c2y,x,y], ['Z'].
 */
export function shapeFromCommands(cmds) {
  const s = new THREE.Shape();
  for (const c of cmds) {
    switch (c[0]) {
      case 'M':
        s.moveTo(c[1], c[2]);
        break;
      case 'L':
        s.lineTo(c[1], c[2]);
        break;
      case 'Q':
        s.quadraticCurveTo(c[1], c[2], c[3], c[4]);
        break;
      case 'C':
        s.bezierCurveTo(c[1], c[2], c[3], c[4], c[5], c[6]);
        break;
      case 'Z':
        s.closePath();
        break;
      default:
        break;
    }
  }
  return s;
}

export { THREE, RoundedBoxGeometry };
export { svgPathShapes as svgShapes };
