/**
 * The pitch film: one pipeline, travelled end to end.
 *
 * The rule the whole scene obeys is that nothing on screen is an
 * illustration of a caption. There is one population of candidates, it
 * enters at one end, and every gate it passes physically removes some of it.
 * The camera dollies along that pipeline for two minutes and never cuts, so
 * what a viewer is watching is the flow of the product rather than a series
 * of objects that happen to appear while something is said.
 *
 * The one idea the film has to land is the reversal: at the assessment gate
 * each survivor grows a bar whose height is what the post is worth paying,
 * and the largest sphere in the stream gets the shortest bar in the row. No
 * caption can do that as fast as seeing it.
 *
 * `render(t)` draws the world at t seconds and nothing else - no internal
 * clock, no accumulated tweens. The film can therefore be scrubbed, and a
 * screen recording cannot drift from the captions, which read the same t.
 */

import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";

export interface Film {
  render(t: number): void;
  resize(w: number, h: number): void;
  dispose(): void;
}

/* ----------------------------------------------------------------- maths */

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const smooth = (x: number) => x * x * (3 - 2 * x);
const ease = (t: number, a: number, b: number) => smooth(seg(t, a, b));
const band = (t: number, a: number, b: number, f = 1) => Math.min(seg(t, a, a + f), 1 - seg(t, b - f, b));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/**
 * Eased, with a small overshoot and a settle.
 *
 * Objects that arrive on a pure smoothstep look like they were placed.
 * Everything physical overshoots a little and comes back, and the eye knows
 * it even when it cannot name it - so anything that lands in this film lands
 * with this rather than with `ease`.
 */
const settle = (t: number, a: number, b: number) => {
  const k = seg(t, a, b);
  if (k >= 1) return 1;
  const p = 1 - k;
  return 1 - p * p * p * Math.cos(p * Math.PI * 1.4);
};
/** A stable pseudo-random in [0,1) from an integer. The film must cut the
    same way on every playback, so nothing here may call Math.random(). */
const rnd = (i: number, salt = 0) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const INK = 0x0d1018;
const PAPER = 0xe2e7f2;
const ACCENT = 0x8a90ff;
const WARN = 0xe08a72;
const GOOD = 0x9fd3b0;

/* ------------------------------------------------- the shape of the film */

/**
 * The pipeline, left to right. Each gate is a place on the X axis and a time
 * at which the population reaches it; the camera and the candidates share
 * both, which is what keeps the move motivated.
 */
const GATE = {
  /** The post that was already bought, and the money that went with it. */
  waste: { x: -46, t: 0 },
  brief: { x: -34, t: 20 },
  enter: { x: -24, t: 28 },
  pass: { x: -10, t: 44 },
  assess: { x: 6, t: 58 },
  ceiling: { x: 6, t: 68 },
  negotiate: { x: 22, t: 82 },
  escrow: { x: 36, t: 94 },
  /** Settlement: the escrow opens and pays two parties. */
  settle: { x: 36, t: 101 },
  result: { x: 48, t: 110 },
} as const;

/** 4,112 candidates, drawn as 1,600. The survivor counts are exact. */
const N = 1150;
const SETTLED = 5;
const OVER = 11; // held above their ceiling
const REFUSED = 9;
const QUIET = 15; // never replied
const NEGOTIATED = 40; // = 5 + 11 + 9 + 15
const ASSESSED = 101;

/** Which gate a candidate dies at. Index order is deliberate, not random. */
type Fate = "settled" | "over" | "refused" | "quiet" | "assessed" | "passed";
function fateOf(i: number): Fate {
  if (i < SETTLED) return "settled";
  if (i < SETTLED + OVER) return "over";
  if (i < SETTLED + OVER + REFUSED) return "refused";
  if (i < NEGOTIATED) return "quiet";
  if (i < ASSESSED) return "assessed"; // cut by the expensive model
  return "passed"; // cut by the cheap pass
}

/** Where a candidate stops moving forward, and when. */
function endOf(f: Fate): { x: number; t: number } {
  if (f === "passed") return GATE.pass;
  if (f === "assessed") return GATE.assess;
  if (f === "quiet" || f === "refused") return GATE.negotiate;
  if (f === "over") return GATE.negotiate;
  return GATE.result;
}

/* ------------------------------------------------------------- textures */

function grainTexture(): THREE.Texture {
  const s = 256;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  const img = g.createImageData(s, s);
  for (let i = 0; i < s * s; i++) {
    const n = 150 + Math.random() * 60;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = n;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

function dotTexture(): THREE.Texture {
  const s = 128;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.45)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
  return new THREE.CanvasTexture(c);
}

/**
 * The floor: a surveyed grid with a spot at every intersection.
 *
 * Two jobs. It gives the camera move something to read speed against - a
 * dolly over an unmarked plane looks like a still frame - and it puts the
 * pipeline on a measured surface, which is the right register for a thing
 * whose claim is that it computes a number rather than guesses one.
 */
function gridTexture(): THREE.Texture {
  const s = 256;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, s, s);

  // A spot at the corner of a grid that is not drawn. The eye joins them up
  // and gets the measure without a sheet of lines sitting under everything;
  // a ruled floor competes with the objects standing on it, and this one has
  // to hold forty bars of different heights without arguing with any of them.
  const spot = (x: number, y: number, r: number, a: number) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(198, 210, 252, ${a})`);
    grad.addColorStop(0.55, `rgba(198, 210, 252, ${a * 0.5})`);
    grad.addColorStop(1, "rgba(198, 210, 252, 0)");
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };

  // The four corners of the cell, so the texture tiles into one even field.
  for (const [x, y] of [[0, 0], [s, 0], [0, s], [s, s]] as [number, number][]) spot(x, y, 9, 1);
  // A fainter spot at the centre, which halves the apparent spacing without
  // doubling the tiling.
  spot(s / 2, s / 2, 5, 0.28);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/**
 * A panel of the product's own interface, as a texture.
 *
 * The film spends two minutes describing software and had not shown any. A
 * screenshot pasted into a corner would be a different medium arriving; a
 * panel standing in the scene at the gate it belongs to is the same object
 * the rest of the film is made of. Each one is drawn once per state change
 * rather than per frame - these are interface, not animation.
 */
interface Panel {
  mesh: THREE.Mesh;
  draw(state: number): void;
}

function makePanel(
  wUnits: number,
  hUnits: number,
  render: (g: CanvasRenderingContext2D, w: number, h: number, state: number) => void,
): Panel {
  const PX = 320; // texture pixels per world unit of height
  const c = document.createElement("canvas");
  c.width = Math.round(wUnits * PX);
  c.height = Math.round(hUnits * PX);
  const g = c.getContext("2d")!;
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;

  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(wUnits, hUnits),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false }),
  );

  let last = -1;
  return {
    mesh,
    draw(state: number) {
      if (state === last) return;
      last = state;
      g.clearRect(0, 0, c.width, c.height);
      render(g, c.width, c.height, state);
      tex.needsUpdate = true;
    },
  };
}

/** The product's own type, borrowed off the page so the panels match it. */
function faces() {
  const body = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  return { body, mono: "ui-monospace, SFMono-Regular, Menlo, monospace" };
}

/** A rounded card, drawn the way the console draws one. */
function card(g: CanvasRenderingContext2D, w: number, h: number) {
  g.fillStyle = "rgba(17, 21, 31, 0.94)";
  g.strokeStyle = "rgba(197, 207, 232, 0.22)";
  g.lineWidth = 3;
  const r = 14;
  g.beginPath();
  g.roundRect(2, 2, w - 4, h - 4, r);
  g.fill();
  g.stroke();
}

/**
 * A customer who signed up.
 *
 * Three glowing dots said "three of something". Three profile cards with a
 * tick on each say "three people", which is what the number means and what
 * makes $1,333 each land. The same object as a candidate card, finished
 * differently: the mark is struck through the avatar rather than placed
 * beside it, so the card reads as a person who did something rather than a
 * person with a badge.
 */
function convertedTexture(): THREE.Texture {
  const w = 256;
  const h = 330;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;

  g.fillStyle = "#1b2a24";
  g.strokeStyle = "rgba(159, 211, 176, 0.65)";
  g.lineWidth = 5;
  g.beginPath();
  g.roundRect(3, 3, w - 6, h - 6, 16);
  g.fill();
  g.stroke();

  g.fillStyle = "#2f4a3c";
  g.beginPath();
  g.arc(w / 2, 104, 46, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(190, 226, 204, 0.75)";
  g.beginPath();
  g.arc(w / 2, 90, 18, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(w / 2, 150, 32, Math.PI, 0);
  g.fill();

  const bar = (y: number, bw: number, a: number) => {
    g.fillStyle = `rgba(214, 240, 224, ${a})`;
    g.beginPath();
    g.roundRect((w - bw) / 2, y, bw, 12, 6);
    g.fill();
  };
  bar(186, 140, 0.75);
  bar(210, 96, 0.4);

  // The tick, struck into the card rather than stuck onto it.
  g.strokeStyle = "#9fd3b0";
  g.lineWidth = 15;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  g.moveTo(84, 268);
  g.lineTo(114, 296);
  g.lineTo(174, 236);
  g.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * A candidate, as the thing a candidate actually is.
 *
 * It was a sphere, which is an abstraction of nothing: an account is a
 * profile - a picture, a name, a handle and a follower count - and that is
 * what the agent reads. Drawn once and shared by every instance, because at
 * crowd scale the point is the population, not the particular account; up
 * close the two that matter get their own fully drawn cards.
 */
/**
 * A candidate, as the profile card a media kit would show.
 *
 * Avatar, name, handle, platform, the follower count it leads with - and a
 * fit meter underneath, empty, because nobody has measured it yet. That
 * empty meter is the film's question in one object.
 */
interface Who { initial: string; name: string; handle: string; count: string }
const SMALL: Who = { initial: "M", name: "Maya Okafor", handle: "@maya.builds", count: "4.1K" };
const BIG: Who = { initial: "T", name: "TechDaily", handle: "@techdaily", count: "214K" };

function paintCandidate(c: HTMLCanvasElement, who: Who = SMALL) {
  const w = c.width;
  const h = c.height;
  const g = c.getContext("2d")!;
  const F = faces();
  g.clearRect(0, 0, w, h);

  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#262d40");
  bg.addColorStop(1, "#181d2a");
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(3, 3, w - 6, h - 6, 22);
  g.fill();
  g.strokeStyle = "rgba(197, 207, 232, 0.32)";
  g.lineWidth = 3;
  g.stroke();

  // A banner strip, so the card has a top the way a profile does.
  const ban = g.createLinearGradient(0, 0, w, 0);
  ban.addColorStop(0, "rgba(138, 144, 255, 0.55)");
  ban.addColorStop(1, "rgba(159, 211, 176, 0.35)");
  g.save();
  g.beginPath();
  g.roundRect(3, 3, w - 6, 86, [22, 22, 0, 0]);
  g.clip();
  g.fillStyle = ban;
  g.fillRect(0, 0, w, 90);
  g.restore();

  // Avatar ring overlapping the banner.
  g.fillStyle = "#181d2a";
  g.beginPath();
  g.arc(64, 92, 44, 0, Math.PI * 2);
  g.fill();
  const av = g.createRadialGradient(54, 80, 4, 64, 92, 40);
  av.addColorStop(0, "#c9ccff");
  av.addColorStop(1, "#5b61c9");
  g.fillStyle = av;
  g.beginPath();
  g.arc(64, 92, 37, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#0d1018";
  g.font = `600 34px ${F.body}`;
  g.textAlign = "center";
  g.fillText(who.initial, 64, 104);
  g.textAlign = "left";

  // Platform chip.
  g.fillStyle = "rgba(13, 16, 24, 0.6)";
  g.beginPath();
  g.roundRect(w - 96, 102, 74, 30, 15);
  g.fill();
  g.fillStyle = "rgba(226, 231, 242, 0.8)";
  g.font = `500 16px ${F.mono}`;
  g.textAlign = "center";
  g.fillText("POST", w - 59, 123);
  g.textAlign = "left";

  g.fillStyle = "#e2e7f2";
  g.font = `500 28px ${F.body}`;
  g.fillText(who.name, 26, 176);
  g.fillStyle = "rgba(226, 231, 242, 0.5)";
  g.font = `400 19px ${F.mono}`;
  g.fillText(who.handle, 26, 204);

  g.strokeStyle = "rgba(197, 207, 232, 0.14)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(26, 230);
  g.lineTo(w - 26, 230);
  g.stroke();

  // The number a media kit leads with, large.
  g.fillStyle = "#e2e7f2";
  g.font = `300 40px ${F.body}`;
  g.fillText(who.count, 26, 284);
  g.fillStyle = "rgba(226, 231, 242, 0.45)";
  g.font = `400 16px ${F.mono}`;
  g.fillText("FOLLOWERS", 26, 308);

  // And the one it cannot tell you: fit, unmeasured.
  g.fillStyle = "rgba(226, 231, 242, 0.45)";
  g.fillText("FIT", 26, 352);
  g.fillStyle = "rgba(226, 231, 242, 0.1)";
  g.beginPath();
  g.roundRect(72, 340, w - 98, 14, 7);
  g.fill();
  g.setLineDash([6, 6]);
  g.strokeStyle = "rgba(138, 144, 255, 0.7)";
  g.lineWidth = 2;
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = "rgba(138, 144, 255, 0.9)";
  g.font = `500 18px ${F.mono}`;
  g.textAlign = "right";
  g.fillText("?", w - 26, 392);
  g.textAlign = "left";
  g.fillStyle = "rgba(226, 231, 242, 0.32)";
  g.font = `400 15px ${F.mono}`;
  g.fillText("not yet measured", 26, 392);
}

const candCanvas = (() => {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 320;
  c.height = 412;
  return c;
})();

const bigCanvas = (() => {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 320;
  c.height = 412;
  return c;
})();

function candidateTexture(big = false): THREE.Texture {
  const cv = big ? bigCanvas! : candCanvas!;
  paintCandidate(cv, big ? BIG : SMALL);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * A coin with a rim, an inset face and a bevelled edge.
 *
 * Turned on a lathe around Y, the same axis a cylinder uses, so it is a
 * drop-in for every place a flat disc stood in for money.
 */
function coinShape(r: number, h: number): THREE.BufferGeometry {
  const t = h / 2;
  const p = [
    [0, t * 0.55],
    [r * 0.78, t * 0.55],
    [r * 0.84, t],
    [r * 0.96, t],
    [r, t * 0.7],
    [r, -t * 0.7],
    [r * 0.96, -t],
    [r * 0.84, -t],
    [r * 0.78, -t * 0.55],
    [0, -t * 0.55],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.LatheGeometry(p.reverse(), 72);
  g.computeVertexNormals();
  return g;
}

/** Bright at the lamp, black at the far end: under additive blending that is
    a beam running out rather than a tube with a lid on it. */
function beamGradient(): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 8;
  c.height = 256;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.12, "#d8dcf0");
  grad.addColorStop(0.55, "#4b5370");
  grad.addColorStop(1, "#000000");
  g.fillStyle = grad;
  g.fillRect(0, 0, 8, 256);
  return new THREE.CanvasTexture(c);
}

/* ------------------------------------------------------------------ film */

export function createFilm(canvas: HTMLCanvasElement): Film {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(INK);
  scene.fog = new THREE.FogExp2(INK, 0.019);

  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 400);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.28);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.26;

  const grain = grainTexture();
  const dot = dotTexture();

  /* -------------------------------------------------------------- lights */

  const key = new THREE.DirectionalLight(0xdfe6ff, 1.4);
  key.position.set(10, 16, 10);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 90;
  key.shadow.camera.left = key.shadow.camera.bottom = -26;
  key.shadow.camera.right = key.shadow.camera.top = 26;
  key.shadow.bias = -0.0009;
  key.shadow.normalBias = 0.03;
  scene.add(key);

  const rim = new THREE.DirectionalLight(ACCENT, 0.5);
  rim.position.set(-12, 4, -9);
  scene.add(rim);
  scene.add(new THREE.AmbientLight(0x2d3650, 0.3));

  /* -------------------------------------------------------------- ground */

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 120),
    new THREE.MeshPhysicalMaterial({ color: 0x070a11, roughness: 0.85, metalness: 0.02 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // The grid sits just above the ground as its own surface rather than as a
  // map on it, so it takes no lighting and stays legible in the dark halves
  // of the film. One cell is four units, which is about a stride.
  const gridTex = gridTexture();
  gridTex.repeat.set(100, 30);
  const grid = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 120),
    new THREE.MeshBasicMaterial({ map: gridTex, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  grid.rotation.x = -Math.PI / 2;
  grid.position.y = 0.004;
  scene.add(grid);

  // The rail. One line down the floor the whole length of the pipeline, so
  // the shape of the thing is legible even in the shots where the stream is
  // thin. It is the spine the film is hung on and it is worth seeing.
  const rail = new THREE.Mesh(
    new THREE.BoxGeometry(96, 0.012, 0.05),
    new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.22 }),
  );
  rail.position.set(6, 0.006, 0);
  scene.add(rail);

  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.012, 22),
    new THREE.MeshBasicMaterial({ color: PAPER, transparent: true, opacity: 0 }),
  );
  base.position.set(GATE.assess.x, 0.008, 0);
  scene.add(base);

  const pulse = new THREE.Mesh(
    new THREE.BoxGeometry(5, 0.016, 0.1),
    new THREE.MeshBasicMaterial({ color: PAPER, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  pulse.position.y = 0.01;
  scene.add(pulse);

  /* --------------------------------------------------------- 1. the brief */

  // Two numbers on a slab. Everything downstream is computed from them, so
  // the film starts with them and the colour of the pipeline comes from here.
  const brief = new THREE.Group();
  // A plinth, not a prop: the panel above it is the brief, and this is just
  // the place it was set down.
  const slab = new THREE.Mesh(
    new THREE.CylinderGeometry(1.5, 1.7, 0.18, 64),
    new THREE.MeshPhysicalMaterial({
      color: PAPER,
      roughness: 0.26,
      metalness: 0.3,
      clearcoat: 0.8,
      clearcoatRoughness: 0.2,
      roughnessMap: grain,
      transparent: true,
      opacity: 0,
    }),
  );
  slab.castShadow = true;
  slab.position.y = 0.6;
  brief.add(slab);

  const briefGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 3.2),
    new THREE.MeshBasicMaterial({ map: dot, color: ACCENT, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  briefGlow.rotation.x = -Math.PI / 2;
  briefGlow.position.y = 0.02;
  brief.add(briefGlow);
  brief.position.set(GATE.brief.x, 0, 0);
  scene.add(brief);

  /* ---------------------------------------------- 2. the stream of candidates */

  const candTex = candidateTexture();
  // A card with a little depth, so it catches the key light edge-on and does
  // not vanish when the dolly passes its plane.
  const candGeo = new THREE.BoxGeometry(0.78, 1.0, 0.045);
  const candMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: candTex,
    roughness: 0.42,
    metalness: 0.06,
    clearcoat: 0.3,
    clearcoatRoughness: 0.4,
    transparent: true,
  });
  const stream = new THREE.InstancedMesh(candGeo, candMat, N);
  stream.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  stream.castShadow = false;
  /*
   * Never frustum-culled.
   *
   * An InstancedMesh is tested against the bounding sphere of its geometry
   * placed at the object's own origin - not against where its instances
   * actually are. This one's origin is a half-metre box at world zero while
   * its instances are spread over ninety metres of pipeline, so the moment
   * the camera stopped containing world zero the renderer dropped all
   * eleven hundred cards in a single frame. That is what "everything
   * disappears" was: not an animation, a cull.
   *
   * The alternative is recomputing a bounding sphere big enough to hold the
   * whole pipeline, which would never cull anyway. One draw call either way.
   */
  stream.frustumCulled = false;
  scene.add(stream);

  interface Cand {
    fate: Fate;
    /** Lateral place in the stream, kept through every gate. */
    y: number;
    z: number;
    size: number;
    /** Stagger, so the stream flows rather than marching. */
    lag: number;
    /** Where it sits once it reaches the assessment row. */
    row: number;
    ceiling: number;
    price: number;
  }

  const cands: Cand[] = [];
  const colour = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const fate = fateOf(i);
    const survives = fate !== "passed";
    // Survivors are placed in a readable row at the assessment gate; the rest
    // never get there, so their row index does not matter.
    const row = i < NEGOTIATED ? i : -1;
    // The ceiling each survivor turns out to be worth. Settled deals clear
    // theirs; the eleven do not. The numbers are the demo campaign's.
    const size = 0.055 + Math.pow(rnd(i, 4), 2.4) * 0.16;
    // Bigger account, smaller ceiling. Reach falls away faster than audience
    // grows, and the film's whole argument is that this is the normal case.
    const ceiling = survives ? clamp(2.5 - size * 9.4 + (rnd(i, 3) - 0.5) * 0.45, 0.35, 2.6) : 0;
    cands.push({
      fate,
      y: 0.8 + rnd(i, 1) * 5.2,
      z: (rnd(i, 2) - 0.5) * 21,
      size,
      lag: rnd(i, 5),
      row,
      ceiling,
      price: ceiling * (fate === "over" ? 1.35 + rnd(i, 7) * 0.5 : 0.62 + rnd(i, 7) * 0.26),
    });
    colour.setScalar(0.75 + rnd(i, 6) * 0.25);
    stream.setColorAt(i, colour);
  }
  stream.instanceColor!.needsUpdate = true;

  /* ------------------------------------------- 3. the one everybody buys */

  // A single enormous account travelling in the same stream. It survives the
  // cheap pass, reaches the assessment with everyone else, and is given the
  // shortest bar in the row. That shot is the entire thesis.
  const bigTex = candidateTexture(true);
  const giant = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 3.2, 0.1),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: bigTex,
      roughness: 0.34,
      metalness: 0.08,
      clearcoat: 0.5,
      clearcoatRoughness: 0.3,
      transparent: true,
    }),
  );
  giant.castShadow = true;
  scene.add(giant);

  const GIANT_ROW = 18;
  const GIANT_CEIL = 0.32;

  /* -------------------------------------------------- 4. the gates themselves */

  /** A gate: a ring the stream passes through, lit when it is being used. */
  function makeGate(x: number, r: number, colourHex: number) {
    const g = new THREE.Group();
    const mat = new THREE.MeshPhysicalMaterial({
      color: colourHex,
      roughness: 0.25,
      metalness: 0.7,
      emissive: new THREE.Color(colourHex),
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0,
    });

    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.085, 18, 160), mat);
    ring.rotation.y = Math.PI / 2;
    g.add(ring);

    /*
     * An aperture, not a hoop.
     *
     * A bare torus floating in the dark reads as a ring somebody drew. A
     * second rail inside it and a set of radial struts between the two read
     * as a thing that was built, and that is the difference between a
     * diagram and a place - the stream is passing through an instrument.
     */
    const inner = new THREE.Mesh(new THREE.TorusGeometry(r * 0.88, 0.03, 10, 120), mat);
    inner.rotation.y = Math.PI / 2;
    g.add(inner);

    const strutGeo = new THREE.BoxGeometry(0.05, r * 0.12, 0.05);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const strut = new THREE.Mesh(strutGeo, mat);
      strut.position.set(0, Math.sin(a) * r * 0.94, Math.cos(a) * r * 0.94);
      strut.rotation.x = -a;
      g.add(strut);
    }

    // Four heavier markers at the quarters, so the aperture has an up.
    const markGeo = new THREE.BoxGeometry(0.14, 0.5, 0.14);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const m = new THREE.Mesh(markGeo, mat);
      m.position.set(0, Math.sin(a) * r * 1.06, Math.cos(a) * r * 1.06);
      m.rotation.x = -a;
      g.add(m);
    }
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(r, 96),
      new THREE.MeshBasicMaterial({ color: colourHex, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    disc.rotation.y = Math.PI / 2;
    g.add(disc);
    g.position.set(x, 2.9, 0);
    scene.add(g);
    return { group: g, ring, disc };
  }

  const gatePass = makeGate(GATE.pass.x, 8.2, ACCENT);
  const gateAssess = makeGate(GATE.assess.x - 7, 7.5, PAPER);

  /* --------------------------------------------- 5. the bars, and the ceiling */

  // One bar per negotiated creator: its height is what that post is worth
  // paying. A price marker climbs each bar during the negotiation.
  const barGeo = new THREE.BoxGeometry(0.1, 1, 0.1);
  const bars: THREE.Mesh[] = [];
  const marks: THREE.Mesh[] = [];
  const caps: THREE.Mesh[] = [];
  const feet: THREE.Mesh[] = [];
  const barMatProto = new THREE.MeshPhysicalMaterial({
    color: 0x3b4254,
    roughness: 0.5,
    metalness: 0.2,
    transparent: true,
    opacity: 0,
  });

  /**
   * Forty bars in a straight line across the frame, evenly spaced.
   *
   * An arc or a scatter would be prettier and would destroy the shot: the
   * only thing this row has to do is let you compare heights at a glance,
   * and heights are only comparable from a common baseline.
   */
  function rowPos(row: number): { x: number; z: number } {
    return { x: GATE.assess.x, z: (row - (NEGOTIATED - 1) / 2) * 0.5 };
  }

  for (let r = 0; r < NEGOTIATED + 1; r++) {
    const isGiant = r === NEGOTIATED;
    const mat = barMatProto.clone();
    const bar = new THREE.Mesh(barGeo, mat);
    const pos = rowPos(isGiant ? GIANT_ROW : r);
    bar.position.set(pos.x, 0, pos.z);
    bar.castShadow = true;
    scene.add(bar);
    bars.push(bar);

    // A footing. Forty posts standing on nothing read as forty floating
    // lines; forty posts seated on plates read as a measuring rig, which is
    // what the row is.
    const foot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.2, 0.05, 20),
      mat,
    );
    foot.position.set(pos.x, 0.025, pos.z);
    foot.castShadow = true;
    scene.add(foot);
    feet.push(foot);

    // The ceiling itself: a small pane at the top of each bar. Glass, because
    // the point is that it is a hard surface you can see through.
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.028, 0.38),
      new THREE.MeshPhysicalMaterial({
        color: 0xdfe4ff,
        transmission: 0.9,
        thickness: 0.3,
        roughness: 0.08,
        ior: 1.45,
        transparent: true,
        opacity: 0,
        emissive: new THREE.Color(ACCENT),
        emissiveIntensity: 0.55,
      }),
    );
    cap.position.copy(bar.position);
    scene.add(cap);
    caps.push(cap);

    const mark = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.05, 0.22),
      new THREE.MeshPhysicalMaterial({
        color: GOOD,
        roughness: 0.3,
        metalness: 0.4,
        emissive: new THREE.Color(GOOD),
        emissiveIntensity: 0.4,
        transparent: true,
        opacity: 0,
      }),
    );
    mark.position.copy(bar.position);
    scene.add(mark);
    marks.push(mark);
  }

  /* -------------------------------------------------------- 6. the escrow */

  const vault = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 2.4, 3.2),
    new THREE.MeshPhysicalMaterial({
      color: 0xd8deff,
      transmission: 0.94,
      thickness: 0.45,
      roughness: 0.05,
      ior: 1.32,
      transparent: true,
      opacity: 0,
    }),
  );
  box.position.y = 1.3;
  vault.add(box);

  /*
   * A vault that was made, not outlined.
   *
   * Twelve machined members for the edges, a plinth it is bolted to, a lid
   * that lifts only at settlement, and a lock on the face that turns shut
   * when the money goes in. The lock is the contract: it is visibly closed
   * for exactly as long as nobody - Scout included - can open it.
   */
  const frameMat = new THREE.MeshPhysicalMaterial({
    color: 0xc5cbe0,
    roughness: 0.28,
    metalness: 0.85,
    clearcoat: 0.6,
    transparent: true,
    opacity: 0,
  });
  const frame = new THREE.Group();
  const E = 1.6;
  const beamT = 0.12;
  for (const [sx, sy, sz, ax] of [
    [1, 1, 0, "z"], [1, -1, 0, "z"], [-1, 1, 0, "z"], [-1, -1, 0, "z"],
    [0, 1, 1, "x"], [0, -1, 1, "x"], [0, 1, -1, "x"], [0, -1, -1, "x"],
    [1, 0, 1, "y"], [1, 0, -1, "y"], [-1, 0, 1, "y"], [-1, 0, -1, "y"],
  ] as [number, number, number, string][]) {
    const len = ax === "y" ? 2.4 : 3.2 + beamT;
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(ax === "x" ? len : beamT, ax === "y" ? len : beamT, ax === "z" ? len : beamT),
      frameMat,
    );
    m.position.set(sx * E, 1.3 + sy * 1.2, sz * E);
    m.castShadow = true;
    frame.add(m);
  }
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.16, 3.9), frameMat);
  plinth.position.y = 0.06;
  plinth.receiveShadow = true;
  frame.add(plinth);
  vault.add(frame);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.14, 3.5), frameMat);
  lid.position.y = 2.57;
  lid.castShadow = true;
  vault.add(lid);

  // The lock, on the face toward the camera: a ring, a hub and four spokes.
  const lock = new THREE.Group();
  const lockMat = new THREE.MeshPhysicalMaterial({
    color: ACCENT,
    roughness: 0.22,
    metalness: 0.8,
    emissive: new THREE.Color(ACCENT),
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0,
  });
  lock.add(new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.06, 16, 64), lockMat));
  lock.add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.12, 24).rotateX(Math.PI / 2), lockMat));
  for (let i = 0; i < 4; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.82, 0.05), lockMat);
    spoke.rotation.z = (i / 4) * Math.PI;
    lock.add(spoke);
  }
  lock.position.set(0, 1.3, E + 0.1);
  vault.add(lock);
  const edges = { material: frameMat };

  const inner = new THREE.PointLight(0xcfe6d8, 0, 7, 2);
  inner.position.set(0, 1.1, 0);
  vault.add(inner);
  const coins: THREE.Mesh[] = [];
  for (let i = 0; i < SETTLED; i++) {
    const c = new THREE.Mesh(
      coinShape(0.42, 0.14),
      new THREE.MeshPhysicalMaterial({
        color: GOOD,
        roughness: 0.22,
        metalness: 0.75,
        emissive: new THREE.Color(GOOD),
        emissiveIntensity: 0.18,
      }),
    );
    c.visible = false;
    c.castShadow = true;
    vault.add(c);
    coins.push(c);
  }
  vault.position.set(GATE.escrow.x, 0, 0);
  scene.add(vault);

  /* ----------------------------------------------- 7. the result, and the mark */

  const house = new THREE.Group();
  const profile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.98, 0.0),
    new THREE.Vector2(0.9, 0.16),
    new THREE.Vector2(0.62, 0.95),
    new THREE.Vector2(0.47, 1.9),
    new THREE.Vector2(0.4, 2.62),
    new THREE.Vector2(0.4, 2.72),
    new THREE.Vector2(0.62, 2.76),
    new THREE.Vector2(0.62, 2.93),
    new THREE.Vector2(0.44, 2.97),
    new THREE.Vector2(0.44, 3.62),
    new THREE.Vector2(0.3, 3.92),
    new THREE.Vector2(0.0, 4.06),
  ];
  const tower = new THREE.Mesh(
    new THREE.LatheGeometry(profile, 96),
    new THREE.MeshPhysicalMaterial({
      color: PAPER,
      roughness: 0.32,
      metalness: 0.12,
      clearcoat: 0.9,
      clearcoatRoughness: 0.25,
      roughnessMap: grain,
      transparent: true,
      opacity: 0,
    }),
  );
  tower.castShadow = true;
  const towerKit = new THREE.Group();
  towerKit.add(tower);
  house.add(towerKit);

  const kitMat = new THREE.MeshPhysicalMaterial({
    color: 0x9aa2bd,
    roughness: 0.3,
    metalness: 0.8,
    transparent: true,
    opacity: 0,
  });
  // Gallery railing around the walkway.
  const railTop = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.018, 8, 96), kitMat);
  railTop.rotation.x = Math.PI / 2;
  railTop.position.y = 3.22;
  towerKit.add(railTop);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.29, 6), kitMat);
    post.position.set(Math.cos(a) * 0.66, 3.075, Math.sin(a) * 0.66);
    towerKit.add(post);
  }
  // The lantern: glass, and the mullions that hold it.
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.42, 0.62, 48, 1, true),
    new THREE.MeshPhysicalMaterial({
      color: 0xfff6e2,
      transmission: 0.9,
      roughness: 0.08,
      thickness: 0.1,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    }),
  );
  glass.position.y = 3.29;
  towerKit.add(glass);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.64, 0.035), kitMat);
    m.position.set(Math.cos(a) * 0.43, 3.29, Math.sin(a) * 0.43);
    towerKit.add(m);
  }
  // One accent band, so the tower reads as a lighthouse and not a vase.
  const band1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.535, 0.575, 0.34, 96, 1, true),
    new THREE.MeshPhysicalMaterial({ color: ACCENT, roughness: 0.35, metalness: 0.2, transparent: true, opacity: 0 }),
  );
  band1.position.y = 1.42;
  towerKit.add(band1);
  const kitMats = [kitMat, glass.material as THREE.MeshPhysicalMaterial, band1.material as THREE.MeshPhysicalMaterial];

  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 32, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff6e2, transparent: true, opacity: 0 }),
  );
  lamp.position.y = 3.26;
  house.add(lamp);

  const beamPivot = new THREE.Group();
  beamPivot.position.y = 3.26;
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(2.3, 16, 48, 24, true),
    new THREE.MeshBasicMaterial({
      color: 0xdfe6ff,
      map: beamGradient(),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  beam.rotation.z = Math.PI / 2;
  beam.position.x = 8;
  beamPivot.add(beam);
  const spot = new THREE.SpotLight(0xe8eeff, 0, 40, 0.22, 0.65, 1.1);
  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(26, -2.8, 0);
  beamPivot.add(spot, spotTarget);
  spot.target = spotTarget;
  house.add(beamPivot);
  house.position.set(GATE.result.x + 2, 0, -1.5);
  scene.add(house);



  /* ----------------------------------------------- 0. the money already spent */

  /**
   * The waste, as an object.
   *
   * $4,000 leaves as a stack of USDC and is simply absorbed - no escrow, no
   * condition, nothing held back. Three small lights come out of the other
   * side, and the film holds on the gap between those two quantities for a
   * second longer than is comfortable, because that gap is the business
   * Scout is in.
   */
  const waste = new THREE.Group();
  waste.position.set(GATE.waste.x, 0, 0);

  const coinGeo = coinShape(0.3, 0.07);
  const spentMat = new THREE.MeshPhysicalMaterial({
    color: 0xbcc6e8,
    roughness: 0.22,
    metalness: 0.8,
    emissive: new THREE.Color(ACCENT),
    emissiveIntensity: 0.12,
  });
  const spent: THREE.Mesh[] = [];
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(coinGeo, spentMat);
    m.castShadow = true;
    m.visible = false;
    waste.add(m);
    spent.push(m);
  }

  // What came back: three people, each with a tick. Small, but not vague -
  // the whole weight of the opening is the gap between sixteen coins going
  // in and three customers coming out, and vagueness on either side of that
  // comparison costs the shot.
  const convertedTex = convertedTexture();
  const got: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 1.04, 0.05),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: convertedTex,
        roughness: 0.38,
        metalness: 0.06,
        clearcoat: 0.4,
        transparent: true,
        opacity: 0,
      }),
    );
    m.castShadow = true;
    waste.add(m);
    got.push(m);
  }
  scene.add(waste);

  /* ------------------------------------- 7b. settlement: who gets paid what */

  // The release, as two flights out of the vault: the creator's 85% and
  // Scout's 15%, in one transaction. Seeing the split is the difference
  // between "it takes a cut" and knowing what the cut is.
  const payCreator = new THREE.Mesh(
    coinGeo,
    new THREE.MeshPhysicalMaterial({ color: GOOD, roughness: 0.2, metalness: 0.7, emissive: new THREE.Color(GOOD), emissiveIntensity: 0.16 }),
  );
  payCreator.scale.setScalar(1.5);
  payCreator.visible = false;
  payCreator.castShadow = true;
  scene.add(payCreator);

  const payScout = new THREE.Mesh(
    coinGeo,
    new THREE.MeshPhysicalMaterial({ color: ACCENT, roughness: 0.2, metalness: 0.7, emissive: new THREE.Color(ACCENT), emissiveIntensity: 0.22 }),
  );
  payScout.scale.setScalar(0.72);
  payScout.visible = false;
  scene.add(payScout);

  /** Where the creator's share lands: a card, paid. */
  const paidCard = new THREE.Mesh(
    new THREE.BoxGeometry(1.0, 1.28, 0.05),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: candTex, roughness: 0.4, metalness: 0.06, transparent: true, opacity: 0 }),
  );
  paidCard.position.set(GATE.escrow.x + 6.5, 1.9, -2.6);
  scene.add(paidCard);

  /* --------------------------------------------------- the interface panels */

  const F = faces();
  const INKC = "#0d1018";
  const PAPERC = "#e2e7f2";
  const DIMC = "rgba(226, 231, 242, 0.62)";
  const FAINTC = "rgba(226, 231, 242, 0.4)";
  const ACC = "#8a90ff";
  const GOODC = "#9fd3b0";
  const WARNC = "#e08a72";

  function label(g: CanvasRenderingContext2D, x: number, y: number, text: string) {
    g.font = `500 17px ${F.mono}`;
    g.fillStyle = FAINTC;
    g.letterSpacing = "1.6px";
    g.fillText(text.toUpperCase(), x, y);
    g.letterSpacing = "0px";
  }

  function rule(g: CanvasRenderingContext2D, x: number, y: number, w: number) {
    g.strokeStyle = "rgba(197, 207, 232, 0.14)";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + w, y);
    g.stroke();
  }

  /** The brief, as the business typed it. The two numbers everything uses. */
  const briefPanel = makePanel(3.3, 1.3, (g, w, h) => {
    card(g, w, h);
    label(g, 34, 46, "New campaign");
    g.font = `300 40px ${F.body}`;
    g.fillStyle = PAPERC;
    g.fillText("A free-trial signup", 34, 108);
    g.fillText("is worth $8 to us.", 34, 156);
    rule(g, 34, 194, w - 68);
    g.font = `400 26px ${F.mono}`;
    g.fillStyle = DIMC;
    g.fillText("keep 60%", 34, 240);
    g.fillStyle = FAINTC;
    g.fillText("budget $1,600", 34, 284);
    g.fillStyle = ACC;
    g.font = `500 20px ${F.mono}`;
    g.letterSpacing = "1.4px";
    g.fillText("CEILING = PROJECTED x $8 x 40%", 34, h - 36);
    g.letterSpacing = "0px";
  });
  briefPanel.mesh.position.set(GATE.brief.x, 2.3, 0);
  briefPanel.mesh.rotation.y = -0.42;
  scene.add(briefPanel.mesh);

  /**
   * The comparison the whole film is built on, as two assessment cards from
   * the product: the same four rows, in the same order, with the ceiling at
   * the bottom of each. Big account on the left.
   */
  function assessCard(
    name: string,
    followers: string,
    reach: string,
    signups: string,
    ceiling: string,
    hot: boolean,
  ) {
    return makePanel(3.1, 1.45, (g, w, h) => {
      card(g, w, h);
      label(g, 30, 44, hot ? "Worth buying" : "Assessed");
      g.font = `400 30px ${F.body}`;
      g.fillStyle = PAPERC;
      g.fillText(name, 30, 92);
      rule(g, 30, 118, w - 60);

      const rows: [string, string][] = [
        ["followers", followers],
        ["reach", reach],
        ["signups", signups],
      ];
      rows.forEach(([k, v], i) => {
        const y = 164 + i * 48;
        g.font = `400 22px ${F.mono}`;
        g.fillStyle = FAINTC;
        g.fillText(k, 30, y);
        g.textAlign = "right";
        g.fillStyle = DIMC;
        g.fillText(v, w - 30, y);
        g.textAlign = "left";
      });

      rule(g, 30, 318, w - 60);
      label(g, 30, 360, "Worth paying");
      g.font = `300 58px ${F.body}`;
      g.fillStyle = hot ? GOODC : WARNC;
      g.textAlign = "right";
      g.fillText(ceiling, w - 30, 378);
      g.textAlign = "left";
    });
  }

  const bigCard = assessCard("214,000 followers", "214,000", "856 (0.4%)", "3", "$14", false);
  const smallCard = assessCard("4,100 followers", "4,100", "492 (12%)", "18", "$57.60", true);
  for (const c of [bigCard, smallCard]) scene.add(c.mesh);

  /**
   * The approval. The one interaction in the product that a human performs,
   * so it is the one the film performs on screen: the row, the ceiling it is
   * under, the button, and the press.
   */
  const approvePanel = makePanel(3.4, 1.4, (g, w, h, state) => {
    card(g, w, h);
    label(g, 32, 44, "Awaiting your approval");

    g.font = `400 32px ${F.body}`;
    g.fillStyle = PAPERC;
    g.fillText("@pg_rachel", 32, 98);
    g.font = `400 22px ${F.mono}`;
    g.fillStyle = FAINTC;
    g.fillText("23 projected  \u00b7  $2.95 each", 32, 134);

    g.textAlign = "right";
    g.font = `400 40px ${F.mono}`;
    g.fillStyle = PAPERC;
    g.fillText("$68.00", w - 32, 104);
    g.font = `400 20px ${F.mono}`;
    g.fillStyle = GOODC;
    g.fillText("ceiling $73.60", w - 32, 136);
    g.textAlign = "left";

    rule(g, 32, 168, w - 64);

    // The button, in three states: offered, pressed, done.
    const bw = 196;
    const bh = 60;
    const bx = 32;
    const by = 206;
    const pressed = state >= 1;
    g.fillStyle = state >= 2 ? GOODC : pressed ? "#ffffff" : PAPERC;
    g.beginPath();
    g.roundRect(bx, by, bw, bh, 8);
    g.fill();
    if (pressed && state < 2) {
      g.strokeStyle = ACC;
      g.lineWidth = 6;
      g.stroke();
    }
    g.fillStyle = INKC;
    g.font = `500 26px ${F.body}`;
    g.textAlign = "center";
    g.fillText(state >= 2 ? "Approved" : "Approve", bx + bw / 2, by + 40);
    g.textAlign = "left";

    g.strokeStyle = "rgba(197, 207, 232, 0.3)";
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(bx + bw + 18, by, 150, bh, 8);
    g.stroke();
    g.fillStyle = DIMC;
    g.font = `400 26px ${F.body}`;
    g.textAlign = "center";
    g.fillText("Reject", bx + bw + 18 + 75, by + 40);
    g.textAlign = "left";

    g.font = `400 19px ${F.mono}`;
    g.fillStyle = state >= 2 ? GOODC : FAINTC;
    g.fillText(state >= 2 ? "escrowed \u2014 releases on a verified post" : "nothing is committed yet", 32, h - 30);
  });
  approvePanel.mesh.position.set(GATE.escrow.x - 4.4, 2.8, 3.2);
  approvePanel.mesh.rotation.y = 0.5;
  scene.add(approvePanel.mesh);

  /** What came out: the slate's own figures. */
  const resultPanel = makePanel(3.4, 1.05, (g, w, h) => {
    card(g, w, h);
    label(g, 32, 44, "Tinybase, December");
    g.font = `200 86px ${F.body}`;
    g.fillStyle = PAPERC;
    g.fillText("$2.88", 32, 140);
    // Measured, not guessed: the figure's width changes with the face that
    // actually loaded, and a hard-coded offset put the label through it.
    const figW = g.measureText("$2.88").width;
    g.font = `400 26px ${F.body}`;
    g.fillStyle = DIMC;
    g.fillText("a projected signup", 32 + figW + 18, 140);
    rule(g, 32, 176, w - 64);
    g.font = `400 24px ${F.mono}`;
    g.fillStyle = FAINTC;
    g.fillText("5 deals  \u00b7  $274 spent  \u00b7  95 projected", 32, 222);
    g.fillStyle = GOODC;
    g.fillText("$1,326 of the budget unspent", 32, 262);
  });
  resultPanel.mesh.position.set(GATE.result.x - 4.0, 2.7, 4.2);
  resultPanel.mesh.rotation.y = 0.4;
  scene.add(resultPanel.mesh);

  /**
   * What the campaign leaves behind.
   *
   * Every settlement writes a band - never the figure - to that creator's
   * subname under the roster. It is the only part of this that compounds:
   * a creator who has never been paid by anyone now has a public rate card,
   * and the thousandth campaign opens from a better place than the first.
   */
  const rosterPanel = makePanel(3.4, 1.35, (g, w, h) => {
    card(g, w, h);
    label(g, 32, 44, "roster.scout.eth");
    const rows: [string, string, string][] = [
      ["a41f09c2", "$50\u201380", "3 delivered"],
      ["19dd4e8b", "$40\u201370", "1 delivered"],
      ["6c21ba70", "$35\u201360", "5 delivered"],
    ];
    rows.forEach(([hash, band, n], i) => {
      const y = 96 + i * 48;
      g.font = `400 23px ${F.mono}`;
      g.fillStyle = DIMC;
      g.fillText(`${hash}.roster.scout.eth`, 32, y);
      g.textAlign = "right";
      g.fillStyle = ACC;
      g.fillText(band, w - 250, y);
      g.fillStyle = FAINTC;
      g.fillText(n, w - 32, y);
      g.textAlign = "left";
    });
    rule(g, 32, 262, w - 64);
    g.font = `400 19px ${F.mono}`;
    g.fillStyle = FAINTC;
    g.fillText("a band, never the settled figure \u00b7 no handle, ever", 32, h - 30);
  });
  rosterPanel.mesh.position.set(GATE.result.x - 7.5, 2.6, 5.5);
  scene.add(rosterPanel.mesh);

  /**
   * The thing that moves when you approve.
   *
   * A deal approved is money leaving your balance for an escrow it cannot be
   * taken out of until a post exists. That is a journey between two places,
   * so the film flies it: it leaves the panel on the press and lands in the
   * vault.
   */
  const token = new THREE.Mesh(
    coinShape(0.3, 0.1),
    new THREE.MeshPhysicalMaterial({
      color: 0xe2e7f2,
      roughness: 0.2,
      metalness: 0.7,
      emissive: new THREE.Color(GOOD),
      emissiveIntensity: 0.3,
    }),
  );
  token.visible = false;
  token.castShadow = true;
  scene.add(token);

  // The panels are drawn once the product's own type has actually loaded;
  // before that the canvas would fall back to a system face and the panels
  // would not be the product.
  const drawAll = () => {
    briefPanel.draw(0);
    bigCard.draw(0);
    smallCard.draw(0);
    resultPanel.draw(0);
    rosterPanel.draw(0);
    paintCandidate(candCanvas!, SMALL);
    paintCandidate(bigCanvas!, BIG);
    candTex.needsUpdate = true;
    bigTex.needsUpdate = true;
  };
  drawAll();
  if (document.fonts?.ready) void document.fonts.ready.then(drawAll);

  /* ------------------------------------------------------------------ dust */

  const dustGeo = new THREE.BufferGeometry();
  const dustN = 1400;
  const dustPos = new Float32Array(dustN * 3);
  for (let i = 0; i < dustN; i++) {
    dustPos[i * 3] = -40 + rnd(i, 11) * 100;
    dustPos[i * 3 + 1] = rnd(i, 12) * 12;
    dustPos[i * 3 + 2] = (rnd(i, 13) - 0.5) * 40;
  }
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({ size: 0.07, map: dot, color: 0x9fb0e0, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  scene.add(dust);

  /* -------------------------------------------------------------- composer */

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.34, 0.7, 0.93);
  composer.addPass(bloom);

  /*
   * A vignette and a trace of grain.
   *
   * Both are doing structural work rather than decoration. The vignette pulls
   * the eye off the frame edges, which matters in a film whose subject is
   * usually one object in a wide dark space; the grain breaks up the smooth
   * gradients that a dark scene with soft lights produces, and which band
   * badly once a recording is compressed.
   */
  const gradePass = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      amount: { value: 1.0 },
      time: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float amount;
      uniform float time;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      void main() {
        vec4 c = texture2D(tDiffuse, vUv);

        // Vignette: a soft radial falloff on a corrected aspect, so it does
        // not go oval on a wide frame.
        vec2 d = vUv - 0.5;
        float v = smoothstep(0.92, 0.28, length(d * vec2(1.25, 1.0)));
        c.rgb *= mix(1.0, 0.52 + 0.48 * v, amount);

        // Grain, scaled by how dark the pixel already is: the flat shadows
        // are where banding shows and where it is worth spending noise.
        float n = hash(vUv * 900.0 + fract(time) * 77.0) - 0.5;
        float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
        c.rgb += n * 0.012 * amount * (1.0 - smoothstep(0.0, 0.35, lum));

        gl_FragColor = c;
      }
    `,
  });
  composer.addPass(gradePass);
  composer.addPass(new OutputPass());

  /* ---------------------------------------------------------------- camera */

  // One continuous dolly down the pipeline. Every key sits beside the gate
  // being discussed, so the camera is always travelling with the population
  // rather than cutting to look at props.
  type Key = { t: number; p: [number, number, number]; look: [number, number, number] };
  const KEYS: Key[] = [
    // One continuous travel down the pipeline. Every key frames a named
    // subject at its own centre, with the distance set from its size.

    // The post that was already bought, and the money going into it.
    { t: 0, p: [GATE.waste.x - 9, 3.6, 10], look: [GATE.waste.x, 3.0, 0] },
    { t: 10, p: [GATE.waste.x - 5, 3.2, 8.5], look: [GATE.waste.x + 1.4, 3.0, 0] },
    { t: 16, p: [GATE.waste.x - 2, 4.0, 11], look: [GATE.waste.x + 3, 3.2, 0] },

    // The brief, square on.
    { t: 21, p: [GATE.brief.x - 3, 3.2, 11], look: [GATE.brief.x, 2.1, 0] },
    { t: 27, p: [GATE.brief.x + 2, 2.9, 8], look: [GATE.brief.x + 0.4, 2.2, 0] },

    // The stream, from outside its volume and above it, tracking the head.
    { t: 31, p: [GATE.enter.x - 14, 8.0, 27], look: [GATE.enter.x - 8, 2.8, 0] },
    { t: 38, p: [GATE.enter.x - 4, 7.4, 25], look: [GATE.enter.x + 1, 2.8, 0] },

    // The cheap pass, three-quarters onto the aperture: a ring whose plane
    // lies across the pipeline is two slivers seen from beside it.
    { t: 44, p: [GATE.pass.x - 25, 6.6, 18], look: [GATE.pass.x + 1, 2.9, 0] },
    { t: 51, p: [GATE.pass.x - 16, 5.4, 12], look: [GATE.pass.x + 5, 2.8, 0] },
    { t: 55, p: [GATE.pass.x - 5, 5.6, 15], look: [GATE.pass.x + 13, 2.8, 0] },

    // The shortlist is a row across the pipeline, so the camera arcs round
    // to look along it. Forty heights seen from the travelling angle would
    // be forty bars hidden behind each other.
    { t: 60, p: [GATE.assess.x - 14, 6.0, 22], look: [GATE.assess.x - 2, 2.2, 0] },
    { t: 66, p: [GATE.assess.x + 13, 4.6, 17], look: [GATE.assess.x, 1.5, 0] },
    { t: 71, p: [GATE.assess.x + 17, 2.4, 3.5], look: [GATE.assess.x, 1.3, -1] },
    { t: 77, p: [GATE.assess.x + 16, 2.2, -3], look: [GATE.assess.x, 1.3, -1] },
    { t: 84, p: [GATE.assess.x + 15, 3.2, -10], look: [GATE.assess.x, 1.4, 0] },
    { t: 90, p: [GATE.assess.x + 9, 4.4, -18], look: [GATE.assess.x + 2, 1.6, 0] },

    // Escrow: the panel, the throw and the vault in one frame.
    { t: 95, p: [GATE.escrow.x - 11, 3.6, 14], look: [GATE.escrow.x - 2.2, 2.1, 1.0] },
    { t: 101, p: [GATE.escrow.x - 3, 3.4, 13], look: [GATE.escrow.x + 1, 2.0, 0] },

    // The release, wide enough to hold the vault and both destinations.
    { t: 106, p: [GATE.escrow.x + 2, 4.2, 16], look: [GATE.escrow.x + 5, 2.2, -1] },

    // The close: the roster, then the mark.
    { t: 112, p: [GATE.result.x - 9, 3.8, 16], look: [GATE.result.x - 4, 2.3, 1] },
    { t: 120, p: [GATE.result.x + 8, 4.4, 13], look: [GATE.result.x, 2.1, -0.8] },
  ];



  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();

  function placeCamera(t: number) {
    let i = 0;
    while (i < KEYS.length - 2 && t >= (KEYS[i + 1] as Key).t) i++;
    const a = KEYS[i] as Key;
    const b = KEYS[i + 1] as Key;
    const k = smooth(clamp((t - a.t) / (b.t - a.t)));
    camPos.set(mix(a.p[0], b.p[0], k), mix(a.p[1], b.p[1], k), mix(a.p[2], b.p[2], k));
    camLook.set(mix(a.look[0], b.look[0], k), mix(a.look[1], b.look[1], k), mix(a.look[2], b.look[2], k));
    camPos.x += Math.sin(t * 0.29) * 0.08;
    camPos.y += Math.cos(t * 0.23) * 0.05;
    camera.position.copy(camPos);
    camera.lookAt(camLook);
  }

  /* ---------------------------------------------------------------- render */

  const dummy = new THREE.Object3D();
  const tmp = new THREE.Color();

  /**
   * Where a candidate is at time t, and how solid it still is.
   *
   * Each one makes its own journey on its own clock. An earlier version had
   * them all reach the first gate on the same frame, which stacked eleven
   * hundred cards into a flat wall that hid the gate and then rained down at
   * once - it looked like a fault rather than a filter. They cross one after
   * another now, over the whole length of the beat that describes the pass,
   * so what you watch is a stream being sieved rather than a block falling.
   */
  function travel(c: Cand, t: number): { x: number; y: number; z: number; alpha: number } {
    // Its own three times: when it appears, when it reaches the cheap pass,
    // and - if it survives that - when it reaches the assessment.
    const tIn = 28 + c.lag * 10;
    const tPass = tIn + 11;
    // They wait at the pass gate until the beat that names them is up, then
    // go on together. Before this they slipped away to the next gate while
    // the camera was still watching the one they had left.
    const tGo = 52;
    const tAssess = 58 + c.lag * 3;

    if (t < tIn) return { x: GATE.enter.x - 16, y: c.y, z: c.z, alpha: 0 };

    const survivesPass = c.fate !== "passed";
    const survivesAssess = c.fate !== "passed" && c.fate !== "assessed";

    let x: number;
    let sink = 0;

    if (t < tPass) {
      x = mix(GATE.enter.x - 16, GATE.pass.x, smooth(clamp((t - tIn) / (tPass - tIn))));
    } else if (!survivesPass) {
      // Read, declined, and out of the stream where it was read. The drop is
      // the single most common thing that happens in this product. The jitter
      // matters: without it every card waits on one plane and the gate wears
      // a flat disc of cards instead of holding a shoal of them.
      sink = ease(t, tPass, tPass + 5.5);
      x = GATE.pass.x + (rnd(c.row + 97, 21) - 0.5) * 2.2 - sink * 1.8;
    } else if (t < tAssess) {
      x = mix(GATE.pass.x, GATE.assess.x, smooth(clamp((t - tGo) / (tAssess - tGo))));
    } else if (!survivesAssess) {
      sink = ease(t, GATE.assess.t, GATE.assess.t + 5.5 + c.lag * 3);
      x = GATE.assess.x + (rnd(c.row + 31, 22) - 0.5) * 2.2 - sink * 1.4;
    } else {
      x = GATE.assess.x;
    }

    const drop = sink * sink * (c.y + 4.5 + c.lag * 2.5);
    const y = c.y + Math.sin(t * 0.6 + c.lag * 9) * 0.07 - drop;
    // Full size until it is under the floor; the last of the fade is only
    // there to catch a card the camera can see beneath the plane's edge.
    const alpha = band(t, tIn, 400, 1.1) * (1 - clamp((sink - 0.82) / 0.18));
    return { x, y, z: c.z, alpha };
  }

  function render(t: number) {
    placeCamera(t);

    /* --- what was already spent, and what came back */
    const wasteOn = band(t, -1, 26, 2);
    waste.visible = wasteOn > 0.02;
    if (waste.visible) {
      spent.forEach((m, i) => {
        // The stack flies into the post and is absorbed. Nothing is held.
        const a = 2.6 + i * 0.22;
        const k = ease(t, a, a + 1.5);
        const gone = ease(t, a + 1.3, a + 1.9);
        m.visible = k > 0.01 && gone < 0.99;
        if (m.visible) {
          const from = new THREE.Vector3(-7.5, 1.1 + (i % 4) * 0.22, 1.6 - (i % 5) * 0.8);
          const to = new THREE.Vector3(1.6, 3.1, 0);
          m.position.lerpVectors(from, to, k);
          m.position.y += Math.sin(k * Math.PI) * 1.1;
          m.rotation.x = k * 7 + i;
          m.rotation.z = Math.PI / 2;
          m.scale.setScalar(mix(1, 0.2, gone));
        }
      });

      // Three customers, leaving the post one at a time. They arrive with a
      // settle rather than a fade, so each one registers as an event.
      got.forEach((card, i) => {
        const a = 10.4 + i * 0.85;
        const k = settle(t, a, a + 1.5);
        const drift = ease(t, a + 1.4, a + 7);
        const m = card.material as THREE.MeshPhysicalMaterial;
        m.opacity = wasteOn * Math.min(1, k * 1.4) * (1 - seg(t, 18.5, 23));
        card.visible = m.opacity > 0.02;
        // Spread across the camera rather than along its view, or three
        // cards become one card with edges.
        card.position.set(3.6 + drift * 1.4, 2.6 + drift * 0.45, 2.1 - i * 2.1);
        card.quaternion.copy(camera.quaternion);
        card.scale.setScalar(mix(0.2, 1, k));
      });
    }

    /* --- the brief: two numbers, landing */
    const briefOn = band(t, GATE.brief.t - 2, 31, 2);
    (slab.material as THREE.MeshPhysicalMaterial).opacity = briefOn;
    slab.position.y = mix(4.5, 0.6, ease(t, GATE.brief.t - 1, GATE.brief.t + 2.4));
    slab.rotation.y = mix(0.7, 0, ease(t, GATE.brief.t - 1, GATE.brief.t + 3));
    (briefGlow.material as THREE.MeshBasicMaterial).opacity = briefOn * mix(0, 0.5, ease(t, GATE.brief.t + 2, GATE.brief.t + 5));
    briefGlow.scale.setScalar(mix(0.4, 1.6, ease(t, GATE.brief.t + 2, GATE.brief.t + 8)));
    brief.visible = briefOn > 0.01;

    /* --- the rail lights up once the brief has landed */
    (rail.material as THREE.MeshBasicMaterial).opacity = 0.22 * ease(t, GATE.brief.t + 2, GATE.brief.t + 7);

    // The pulse runs the rail on a loop, so the pipeline has a direction even
    // in the shots where nothing is travelling along it.
    const loop = ((t - GATE.brief.t) % 9) / 9;
    pulse.position.x = mix(GATE.brief.x - 4, GATE.result.x + 8, loop);
    (pulse.material as THREE.MeshBasicMaterial).opacity =
      0.5 * ease(t, GATE.brief.t + 2, GATE.brief.t + 6) * Math.sin(loop * Math.PI);
    (grid.material as THREE.MeshBasicMaterial).opacity = mix(0.14, 0.5, ease(t, 1, 16)) * (1 - 0.45 * ease(t, GATE.result.t, 118));

    /* --- the stream */
    let alive = 0;
    for (let i = 0; i < N; i++) {
      const c = cands[i]!;
      const s = travel(c, t);
      // Survivors that reach the assessment step out of the stream and take
      // their place on the bar row; that is the moment the crowd becomes a
      // shortlist, so it is worth showing as a movement and not a cut.
      let px = s.x;
      let py = s.y;
      let pz = s.z;
      if (c.row >= 0) {
        const pos = rowPos(c.row);
        const toRow = ease(t, GATE.assess.t + 3, GATE.assess.t + 9);
        px = mix(s.x, pos.x, toRow);
        py = mix(s.y, c.ceiling + 0.28, toRow);
        pz = mix(s.z, pos.z, toRow);
        // The eleven that held above their ceiling leave at the negotiation.
        if (c.fate === "over" || c.fate === "refused" || c.fate === "quiet") {
          const go = ease(t, GATE.negotiate.t + 4 + c.lag * 3, GATE.negotiate.t + 12 + c.lag * 3);
          py += go * 7;
          pz += go * (c.z > 0 ? 6 : -6);
        }
      }
      dummy.position.set(px, py, pz);
      // Cards face the camera. They are things to be read, and the whole
      // reason they stopped being spheres is that a sphere has no front.
      dummy.quaternion.copy(camera.quaternion);
      const onRow = c.row >= 0 ? ease(t, GATE.assess.t, GATE.assess.t + 6) : 0;
      const free = c.size * 5.4;
      const lined = 0.42; // one card per 0.5 of spacing, with air between
      const w = mix(free, lined, onRow) * s.alpha;
      dummy.scale.set(Math.max(w, 0.0001), Math.max(w, 0.0001), 1);
      dummy.updateMatrix();
      stream.setMatrixAt(i, dummy.matrix);
      if (s.alpha > 0.02) alive++;
      // Opacity is per-material rather than per-instance, so the fade of the
      // cut ones is carried by their fall and by the colour below.
      tmp.setScalar(0.82 + 0.18 * s.alpha);
      if (c.fate === "over") tmp.lerp(new THREE.Color(WARN), ease(t, GATE.negotiate.t + 2, GATE.negotiate.t + 6) * 0.8);
      if (c.fate === "settled") tmp.lerp(new THREE.Color(PAPER), ease(t, GATE.negotiate.t, GATE.negotiate.t + 6));
      stream.setColorAt(i, tmp);
    }
    stream.instanceMatrix.needsUpdate = true;
    stream.instanceColor!.needsUpdate = true;
    candMat.opacity = band(t, 10, 118, 3);
    stream.visible = alive > 0 && candMat.opacity > 0.01;

    /* --- the one everybody buys, travelling in the same stream */
    const gpos = rowPos(GIANT_ROW);
    // It opens the film as the post that was already bought, then joins the
    // stream and takes the same journey as everyone else - which is the
    // point: it was never a different kind of thing, only a bigger one.
    const gx = mix(GATE.waste.x, GATE.pass.x, ease(t, 24, 43));
    const gx2 = mix(gx, GATE.assess.x, ease(t, 52, 59));
    const toRowG = ease(t, GATE.assess.t + 3, GATE.assess.t + 9);
    const leaveG = ease(t, GATE.negotiate.t + 4, GATE.negotiate.t + 12);
    giant.position.set(
      mix(gx2, gpos.x, toRowG),
      mix(3.1, GIANT_CEIL + 1.68, toRowG) + leaveG * 7,
      mix(0.0, gpos.z, toRowG) + leaveG * 7,
    );
    giant.quaternion.copy(camera.quaternion);
    const gm = giant.material as THREE.MeshPhysicalMaterial;
    gm.opacity = band(t, -1, 96, 2) * (1 - leaveG * 0.9);
    giant.visible = gm.opacity > 0.02;

    (base.material as THREE.MeshBasicMaterial).opacity = 0.3 * band(t, GATE.assess.t + 4, GATE.escrow.t, 2);

    /* --- the interface, at the gate each panel belongs to */
    const faceCam = (m: THREE.Object3D) => {
      m.rotation.y = Math.atan2(camera.position.x - m.position.x, camera.position.z - m.position.z);
    };
    /**
     * A panel does not appear, it arrives: it comes up a little, settles,
     * and only then is fully opaque. A card that simply fades in at its
     * final position reads as a texture being switched on.
     */
    const panelAt = (pan: { mesh: THREE.Mesh }, on: number) => {
      const mat = pan.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = on;
      pan.mesh.visible = on > 0.02;
      if (pan.mesh.visible) {
        faceCam(pan.mesh);
        const k = Math.min(1, on * 1.6);
        pan.mesh.scale.setScalar(mix(0.94, 1, k));
      }
      return on;
    };

    const briefOnP = band(t, GATE.brief.t - 0.6, 31, 1.6);
    panelAt(briefPanel, briefOnP);
    briefPanel.mesh.position.y = mix(1.9, 2.3, ease(t, GATE.brief.t, GATE.brief.t + 2));

    // The two assessment cards stand beside the bars they describe: the big
    // account's card above its stub, the small one's above its tall bar.
    const cardsOn = band(t, GATE.assess.t + 8, GATE.ceiling.t + 6, 1.8);
    const gz = rowPos(GIANT_ROW).z;
    // Symmetric about the giant and close enough that both are in frame
    // while the line comparing them is up.
    bigCard.mesh.position.set(GATE.assess.x + 2.2, 3.0, gz - 3.3);
    smallCard.mesh.position.set(GATE.assess.x + 2.2, 3.0, gz + 3.3);
    panelAt(bigCard, cardsOn);
    panelAt(smallCard, band(t, GATE.assess.t + 10, GATE.ceiling.t + 6, 1.8));

    // The approval, and the press. Three states, and the press is the only
    // moment in the film where something happens because a person did it.
    const approveOn = band(t, GATE.escrow.t - 2.5, GATE.result.t + 1, 1.6);
    const pressT = GATE.escrow.t + 2.4;
    const state = t >= pressT + 0.45 ? 2 : t >= pressT ? 1 : 0;
    approvePanel.draw(state);
    panelAt(approvePanel, approveOn);
    approvePanel.mesh.position.y = 2.8 + Math.sin(t * 0.7) * 0.03;

    // What the press moves: the money, out of the panel and into the vault.
    const fly = ease(t, pressT + 0.35, pressT + 2.1);
    token.visible = approveOn > 0.05 && fly > 0.001 && fly < 0.999;
    if (token.visible) {
      const from = approvePanel.mesh.position;
      const to = new THREE.Vector3(GATE.escrow.x, 1.6, 0);
      token.position.lerpVectors(from, to, fly);
      token.position.y += Math.sin(fly * Math.PI) * 1.3; // an arc, so it reads as a throw
      token.rotation.x = fly * 9;
      token.rotation.z = Math.PI / 2;
    }

    panelAt(resultPanel, band(t, GATE.result.t + 4.6, 121, 1.6));
    panelAt(rosterPanel, band(t, 110.4, 116, 1.4));

    /* --- the gates */
    const passOn = band(t, GATE.pass.t - 10, GATE.assess.t, 2.5);
    (gatePass.ring.material as THREE.MeshPhysicalMaterial).opacity = passOn;
    (gatePass.disc.material as THREE.MeshBasicMaterial).opacity = passOn * 0.035;
    gatePass.group.visible = passOn > 0.01;
    gatePass.group.rotation.x = t * 0.045;

    const assessOn = band(t, GATE.assess.t - 8, GATE.negotiate.t, 2.5);
    (gateAssess.ring.material as THREE.MeshPhysicalMaterial).opacity = assessOn;
    (gateAssess.disc.material as THREE.MeshBasicMaterial).opacity = assessOn * 0.03;
    gateAssess.group.visible = assessOn > 0.01;
    gateAssess.group.rotation.x = -t * 0.035;

    /* --- the bars: what each post is worth paying */
    const barsOn = band(t, GATE.assess.t + 4, GATE.escrow.t + 2, 2.5);
    for (let r = 0; r < bars.length; r++) {
      const isGiant = r === NEGOTIATED;
      const c = isGiant ? null : cands[r]!;
      const ceil = isGiant ? GIANT_CEIL : (c as Cand).ceiling;
      const grow = settle(t, GATE.assess.t + 5 + r * 0.06, GATE.assess.t + 9 + r * 0.06);
      const h = ceil * grow;

      const bar = bars[r]!;
      const mat = bar.material as THREE.MeshPhysicalMaterial;
      mat.opacity = barsOn * 0.85;
      bar.scale.y = Math.max(0.001, h);
      bar.position.y = h / 2;
      bar.visible = barsOn > 0.01;

      const foot = feet[r];
      if (foot) {
        foot.visible = bar.visible;
        foot.scale.setScalar(mix(0.2, 1, settle(t, GATE.assess.t + 4 + r * 0.05, GATE.assess.t + 6 + r * 0.05)));
      }

      const cap = caps[r]!;
      const capMat = cap.material as THREE.MeshPhysicalMaterial;
      cap.position.y = h;
      // The ceiling pane arrives on the line that names it.
      capMat.opacity = barsOn * ease(t, GATE.ceiling.t + r * 0.04, GATE.ceiling.t + 3 + r * 0.04) * 0.95;
      cap.visible = capMat.opacity > 0.01;

      // The price climbs during the negotiation. Five settle under their
      // pane; the eleven run into it and stop.
      const mark = marks[r]!;
      const markMat = mark.material as THREE.MeshPhysicalMaterial;
      if (isGiant) {
        markMat.opacity = 0;
        mark.visible = false;
      } else {
        const cc = c as Cand;
        const climb = ease(t, GATE.negotiate.t - 2 + cc.lag * 2, GATE.negotiate.t + 5 + cc.lag * 2);
        const wanted = cc.price * ceil * 0 + Math.min(cc.price, ceil * 1.6);
        const y = Math.min(wanted * climb, ceil - 0.06);
        mark.position.y = Math.max(0.05, y);
        const over = cc.fate === "over";
        tmp.setHex(over ? WARN : GOOD);
        markMat.color.copy(tmp);
        markMat.emissive.copy(tmp);
        markMat.opacity = barsOn * ease(t, GATE.negotiate.t - 3, GATE.negotiate.t) * (over ? 1 - ease(t, GATE.negotiate.t + 8, GATE.negotiate.t + 13) : 1);
        mark.visible = markMat.opacity > 0.01;
        // The pane flashes where one of the eleven hits it.
        if (over && climb > 0.95) capMat.emissiveIntensity = 0.3 + 1.6 * Math.abs(Math.sin(t * 3.4));
        else capMat.emissiveIntensity = 0.3;
      }
    }

    /* --- escrow */
    const vaultOn = band(t, GATE.escrow.t - 4, GATE.result.t + 4, 2.5);
    (box.material as THREE.MeshPhysicalMaterial).opacity = vaultOn * 0.5;
    frameMat.opacity = vaultOn;
    lockMat.opacity = vaultOn;
    // Shut as the first deal goes in; open again only on settlement.
    const shut = ease(t, GATE.escrow.t + 1.5, GATE.escrow.t + 3.5) - ease(t, GATE.settle.t - 0.6, GATE.settle.t + 0.4);
    lock.rotation.z = shut * Math.PI * 1.5;
    lockMat.emissive.setHex(shut > 0.5 ? GOOD : ACCENT);
    lockMat.color.copy(lockMat.emissive);
    lid.position.y = 2.57 + ease(t, GATE.settle.t - 0.4, GATE.settle.t + 0.8) * 0.9 * (1 - ease(t, GATE.settle.t + 4, GATE.settle.t + 6));
    void edges;
    inner.intensity = vaultOn * 3.2;
    vault.visible = vaultOn > 0.01;
    coins.forEach((c, i) => {
      const inAt = GATE.escrow.t + 1 + i * 0.5;
      const drop = ease(t, inAt, inAt + 1.6);
      const m = c.material as THREE.MeshPhysicalMaterial;
      // One of the five expires unposted and leaves again, which is the only
      // way to show that the refund needs nobody to notice.
      const refund = i === 2 ? ease(t, GATE.escrow.t + 7.5, GATE.escrow.t + 11) : 0;
      c.visible = vaultOn * drop > 0.03 && refund < 0.98;
      c.position.set(
        (i - 2) * 0.62 - refund * 7,
        mix(4.4, 1.0 + Math.abs(i - 2) * 0.02, drop) + refund * 1.6,
        0,
      );
      c.rotation.x = Math.PI / 2 + drop * 1.2 + refund * 4;
      tmp.setHex(refund > 0.4 ? ACCENT : GOOD);
      m.color.copy(tmp);
      m.emissive.copy(tmp);
    });

    /* --- settlement: the escrow opens and pays two parties at once */
    const vaultCentre = new THREE.Vector3(GATE.escrow.x, 1.3, 0);
    const outK = ease(t, GATE.settle.t, GATE.settle.t + 2.6);
    payCreator.visible = outK > 0.01 && outK < 0.999;
    if (payCreator.visible) {
      payCreator.position.lerpVectors(vaultCentre, paidCard.position, outK);
      payCreator.position.y += Math.sin(outK * Math.PI) * 1.1;
      payCreator.rotation.set(Math.PI / 2, 0, outK * 8);
    }
    (paidCard.material as THREE.MeshPhysicalMaterial).opacity = band(t, GATE.settle.t + 1, GATE.result.t + 4, 1.4);
    paidCard.quaternion.copy(camera.quaternion);

    // Scout's 15%, the same transaction, visibly the smaller object.
    const feeK = ease(t, GATE.settle.t + 0.7, GATE.settle.t + 3.4);
    payScout.visible = feeK > 0.01 && feeK < 0.999;
    if (payScout.visible) {
      payScout.position.lerpVectors(vaultCentre, new THREE.Vector3(GATE.result.x + 2, 3.4, -1.5), feeK);
      payScout.position.y += Math.sin(feeK * Math.PI) * 1.6;
      payScout.rotation.set(Math.PI / 2, 0, feeK * 11);
    }

    /* --- the mark, and the sweep it was doing all along */
    const houseOn = band(t, GATE.result.t - 4, 121, 2.5);
    house.visible = houseOn > 0.01;
    (tower.material as THREE.MeshPhysicalMaterial).opacity = houseOn;
    (lamp.material as THREE.MeshBasicMaterial).opacity = houseOn;
    towerKit.scale.setScalar(mix(0.88, 1, ease(t, GATE.result.t - 4, GATE.result.t + 3)));
    lamp.scale.setScalar(towerKit.scale.x);
    kitMats[0]!.opacity = houseOn;
    kitMats[1]!.opacity = houseOn * 0.35;
    kitMats[2]!.opacity = houseOn;
    beamPivot.rotation.y = -t * 0.55;
    (beam.material as THREE.MeshBasicMaterial).opacity = houseOn * 0.2;
    spot.intensity = houseOn * 300;

    dust.rotation.y = t * 0.004;
    (dust.material as THREE.PointsMaterial).opacity = 0.14 + 0.07 * Math.sin(t * 0.3);

    renderer.toneMappingExposure = mix(0.95, 1.08, ease(t, GATE.result.t, 118));
    bloom.strength = mix(0.34, 0.5, ease(t, GATE.result.t, 116));

    const grainTime = gradePass.uniforms.time;
    if (grainTime) grainTime.value = t;
    composer.render();
  }

  function resize(w: number, h: number) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
  }

  function dispose() {
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
    envRT.texture.dispose();
    pmrem.dispose();
    grain.dispose();
    dot.dispose();
    composer.dispose();
    renderer.dispose();
  }

  return { render, resize, dispose };
}
