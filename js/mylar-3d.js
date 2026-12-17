/* AI LABELS — Mylar Bag Preview, 3D view (three.js r160, vendored in js/vendor).
   A procedural stand-up pouch: puffed front and back panels, gusseted oval bottom, top seal strip,
   zip line and hang hole. The front and back textures are the same watermarked artwork the 2D
   preview uses, so the AI LABELS watermark is always on the bag. */
import * as THREE from "./vendor/three.module.min.js";
import { RoomEnvironment } from "./vendor/RoomEnvironment.js";

var BW = 1.0, BH = 1.4;           // bag width / height (world units)
var SEG_U = 48, SEG_V = 64;
var TEX_W = 1024, TEX_H = Math.round(1024 * BH / BW);

function smooth(a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
// depth of one panel at (u, v): full puff in the body, flat at the top seal, deepest near the gusset
function depth(u, v) {
  var across = Math.pow(Math.sin(Math.PI * u), 0.55);
  var body = 0.15 * (1 - smooth(0.62, 0.9, v)) * (0.78 + 0.22 * (1 - v));
  return across * body;
}

function panelGeometry(side) {           // side: +1 front, -1 back
  var g = new THREE.BufferGeometry();
  var pos = [], uv = [], idx = [];
  for (var j = 0; j <= SEG_V; j++) {
    var v = j / SEG_V;
    for (var i = 0; i <= SEG_U; i++) {
      var u = i / SEG_U;
      var x = (u - 0.5) * BW;
      // the sides pull in slightly where the bag is puffed
      x *= 1 - 0.035 * Math.sin(Math.PI * v) * (1 - smooth(0.62, 0.9, v));
      var y = v * BH - BH / 2;
      var z = side * depth(u, v);
      pos.push(x, y, z);
      uv.push(side > 0 ? u : 1 - u, v);
    }
  }
  for (j = 0; j < SEG_V; j++) for (i = 0; i < SEG_U; i++) {
    var a = j * (SEG_U + 1) + i, b = a + 1, c = a + SEG_U + 1, d = c + 1;
    if (side > 0) idx.push(a, b, d, a, d, c); else idx.push(a, d, b, a, c, d);
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function bottomGeometry() {               // oval gusset base closing the two panels
  var g = new THREE.BufferGeometry();
  var pos = [0, -BH / 2, 0], idx = [];
  var n = SEG_U;
  for (var k = 0; k <= n; k++) {          // front edge then back edge
    var u = k / n;
    pos.push((u - 0.5) * BW, -BH / 2, depth(u, 0));
  }
  for (k = 0; k <= n; k++) {
    var u2 = 1 - k / n;
    pos.push((u2 - 0.5) * BW, -BH / 2, -depth(u2, 0));
  }
  var m = (n + 1) * 2;
  for (k = 1; k < m; k++) idx.push(0, k + 1, k);
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

var FINISH = {
  black:  { base: "#141418", metal: 0.3, rough: 0.42, clear: 0.55, iri: 0 },
  silver: { base: "#c9ced4", metal: 0.85, rough: 0.22, clear: 0.8, iri: 0 },
  holo:   { base: "#d9d2ee", metal: 0.75, rough: 0.2,  clear: 0.8, iri: 1 },
  kraft:  { base: "#b5895a", metal: 0.0,  rough: 0.85, clear: 0.0, iri: 0 },
  white:  { base: "#f4f4f6", metal: 0.05, rough: 0.45, clear: 0.6, iri: 0 }
};

// Builds the texture for one face: finish colour, printed artwork, zip line, seal strip, hang hole (transparent).
function paintFace(canvas, artCanvas, finish, back) {
  var x = canvas.getContext("2d");
  var f = FINISH[finish] || FINISH.black;
  x.clearRect(0, 0, TEX_W, TEX_H);
  x.fillStyle = f.base; x.fillRect(0, 0, TEX_W, TEX_H);
  // printed area (v from 0.04 to 0.84 of the height, measured from the bottom)
  var top = TEX_H * 0.16, bottom = TEX_H * 0.96, side = TEX_W * 0.055;
  if (artCanvas) {
    x.save();
    x.beginPath(); x.rect(side, top, TEX_W - side * 2, bottom - top); x.clip();
    var aw = TEX_W - side * 2, ah = bottom - top;
    var s = Math.max(aw / artCanvas.width, ah / artCanvas.height);
    x.drawImage(artCanvas, side + (aw - artCanvas.width * s) / 2, top + (ah - artCanvas.height * s) / 2, artCanvas.width * s, artCanvas.height * s);
    x.restore();
  }
  // top seal strip with crimp lines
  x.fillStyle = "rgba(0,0,0,0.18)"; x.fillRect(0, 0, TEX_W, TEX_H * 0.075);
  x.strokeStyle = "rgba(255,255,255,0.14)"; x.lineWidth = 2;
  for (var i = 0; i < TEX_W; i += 10) { x.beginPath(); x.moveTo(i, 4); x.lineTo(i, TEX_H * 0.07); x.stroke(); }
  // zip line
  var zy = TEX_H * 0.115;
  x.fillStyle = "rgba(0,0,0,0.35)"; x.fillRect(0, zy - 7, TEX_W, 14);
  x.fillStyle = "rgba(255,255,255,0.28)"; x.fillRect(0, zy - 7, TEX_W, 3);
  // tear notches
  x.fillStyle = "rgba(0,0,0,0.5)";
  x.beginPath(); x.moveTo(0, TEX_H * 0.08); x.lineTo(18, TEX_H * 0.088); x.lineTo(0, TEX_H * 0.096); x.fill();
  x.beginPath(); x.moveTo(TEX_W, TEX_H * 0.08); x.lineTo(TEX_W - 18, TEX_H * 0.088); x.lineTo(TEX_W, TEX_H * 0.096); x.fill();
  // side seals
  x.fillStyle = "rgba(0,0,0,0.12)"; x.fillRect(0, 0, side * 0.55, TEX_H); x.fillRect(TEX_W - side * 0.55, 0, side * 0.55, TEX_H);
  // bottom gusset seal
  x.fillStyle = "rgba(0,0,0,0.16)"; x.fillRect(0, TEX_H * 0.965, TEX_W, TEX_H * 0.035);
  if (back) { // back seam
    x.fillStyle = "rgba(0,0,0,0.22)"; x.fillRect(TEX_W / 2 - 9, TEX_H * 0.075, 18, TEX_H * 0.89);
    x.fillStyle = "rgba(255,255,255,0.18)"; x.fillRect(TEX_W / 2 - 9, TEX_H * 0.075, 3, TEX_H * 0.89);
  }
  // hang hole: cut out (alphaTest makes it a real hole through both faces)
  x.save(); x.globalCompositeOperation = "destination-out";
  x.beginPath(); x.arc(TEX_W / 2, TEX_H * 0.04, 20, 0, Math.PI * 2); x.fill(); x.restore();
  x.strokeStyle = "rgba(0,0,0,0.45)"; x.lineWidth = 4;
  x.beginPath(); x.arc(TEX_W / 2, TEX_H * 0.04, 22, 0, Math.PI * 2); x.stroke();
}

export function create(host, opts) {
  opts = opts || {};
  var probe = document.createElement("canvas");
  var gl = null;
  try { gl = probe.getContext("webgl2") || probe.getContext("webgl"); } catch (e) {}
  if (!gl) throw new Error("no_webgl");

  var mobile = Math.min(window.innerWidth, window.innerHeight) < 700;
  var renderer = new THREE.WebGLRenderer({ antialias: !mobile, alpha: false, preserveDrawingBuffer: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.domElement.className = "mylar-3d-canvas";
  renderer.domElement.setAttribute("aria-label", "3D mylar pouch. Swipe to rotate.");
  host.appendChild(renderer.domElement);

  var scene = new THREE.Scene();
  scene.background = new THREE.Color("#0d0a1c");
  var pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  var camera = new THREE.PerspectiveCamera(32, 0.8, 0.1, 50);
  var BASE_DIST = 3.6, zoom = 1;
  camera.position.set(0, 0.1, BASE_DIST);

  scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x1a1030, 0.55));
  var key = new THREE.DirectionalLight(0xffffff, 1.15); key.position.set(2.6, 2.2, 2.4); scene.add(key);
  var rim = new THREE.DirectionalLight(0x9db8ff, 1.0); rim.position.set(-3, 1.5, -2.5); scene.add(rim);
  var gold = new THREE.DirectionalLight(0xffd08a, 0.35); gold.position.set(-2.4, -0.6, 2.0); scene.add(gold);

  var frontCanvas = document.createElement("canvas"); frontCanvas.width = TEX_W; frontCanvas.height = TEX_H;
  var backCanvas = document.createElement("canvas"); backCanvas.width = TEX_W; backCanvas.height = TEX_H;
  var frontTex = new THREE.CanvasTexture(frontCanvas), backTex = new THREE.CanvasTexture(backCanvas);
  [frontTex, backTex].forEach(function (t) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); });

  function makeMat(tex) {
    return new THREE.MeshPhysicalMaterial({ map: tex, metalness: 0.3, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.28, envMapIntensity: 0.55, alphaTest: 0.5, side: THREE.DoubleSide });
  }
  var frontMat = makeMat(frontTex), backMat = makeMat(backTex);
  var bottomMat = new THREE.MeshPhysicalMaterial({ color: "#141418", metalness: 0.3, roughness: 0.5, side: THREE.DoubleSide });

  var bagGroup = new THREE.Group();
  bagGroup.add(new THREE.Mesh(panelGeometry(1), frontMat));
  bagGroup.add(new THREE.Mesh(panelGeometry(-1), backMat));
  bagGroup.add(new THREE.Mesh(bottomGeometry(), bottomMat));
  var pivot = new THREE.Group(); pivot.add(bagGroup); scene.add(pivot);

  // soft ground shadow (a blurred blob — cheap on phones)
  var sh = document.createElement("canvas"); sh.width = sh.height = 256;
  var sx = sh.getContext("2d"); var gr = sx.createRadialGradient(128, 128, 8, 128, 128, 128);
  gr.addColorStop(0, "rgba(0,0,0,0.65)"); gr.addColorStop(1, "rgba(0,0,0,0)"); sx.fillStyle = gr; sx.fillRect(0, 0, 256, 256);
  var shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sh), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -BH / 2 - 0.01; scene.add(shadow);

  var rotY = -0.45, rotX = 0.06, velY = 0, auto = true, dirty = true, running = false, visible = true;
  function reset() { rotY = -0.45; rotX = 0.06; zoom = 1; velY = 0; auto = true; dirty = true; kick(); }
  function setZoom(z) { zoom = Math.min(1.9, Math.max(0.6, z)); dirty = true; kick(); }
  function stopAuto() { auto = false; }

  // --- input: horizontal swipe rotates; vertical swipe still scrolls the page (touch-action: pan-y)
  var el = renderer.domElement;
  el.style.touchAction = "pan-y";
  var pointers = new Map(), lastX = 0, lastY = 0, pinch0 = 0, zoom0 = 1;
  el.addEventListener("pointerdown", function (e) {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    lastX = e.clientX; lastY = e.clientY; stopAuto();
    if (pointers.size === 2) { var p = Array.from(pointers.values()); pinch0 = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); zoom0 = zoom; }
    try { el.setPointerCapture(e.pointerId); } catch (er) {}
  });
  el.addEventListener("pointermove", function (e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      var p = Array.from(pointers.values()); var d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      if (pinch0 > 0) setZoom(zoom0 * d / pinch0);
      return;
    }
    var dx = e.clientX - lastX, dy = e.clientY - lastY; lastX = e.clientX; lastY = e.clientY;
    rotY += dx * 0.011; velY = dx * 0.011;
    if (e.pointerType === "mouse") rotX = Math.max(-0.5, Math.min(0.6, rotX + dy * 0.006));
    dirty = true; kick();
  });
  function up(e) { pointers.delete(e.pointerId); if (pointers.size < 2) pinch0 = 0; kick(); }
  el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  // no wheel handler on purpose: the mouse wheel keeps scrolling the page

  // --- scroll-linked spin while the viewer is on screen (passive, never blocks scrolling)
  var lastScroll = window.scrollY;
  function onScroll() {
    var y = window.scrollY, d = y - lastScroll; lastScroll = y;
    if (!visible || !running) return;
    rotY += d * 0.006; dirty = true; kick();
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  var io = "IntersectionObserver" in window ? new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible) kick(); }, { threshold: 0.05 }) : null;
  if (io) io.observe(host);

  function resize() {
    var w = host.clientWidth || 400, h = host.clientHeight || Math.round(w * 1.25);
    renderer.setSize(w, h, false);
    el.style.width = "100%"; el.style.height = "100%";
    camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true; kick();
  }
  var ro = "ResizeObserver" in window ? new ResizeObserver(resize) : null;
  if (ro) ro.observe(host); else window.addEventListener("resize", resize);

  var raf = 0, lastT = 0;
  function frame(t) {
    raf = 0;
    if (!running) return;
    var dt = Math.min(0.05, lastT ? (t - lastT) / 1000 : 0.016); lastT = t;
    if (auto) { rotY += dt * 0.35; dirty = true; }
    else if (Math.abs(velY) > 0.0005 && pointers.size === 0) { rotY += velY * dt * 60; velY *= Math.exp(-dt * 7); dirty = true; }
    if (dirty) {
      pivot.rotation.y = rotY; pivot.rotation.x = rotX;
      camera.position.z = BASE_DIST / zoom; camera.lookAt(0, -0.02, 0);
      renderer.render(scene, camera); dirty = false;
      host.dataset.rot = rotY.toFixed(3); host.dataset.zoom = zoom.toFixed(2); host.dataset.auto = auto ? '1' : '0';
    }
    if (visible && (auto || dirty || Math.abs(velY) > 0.0005)) raf = requestAnimationFrame(frame); else lastT = 0;
  }
  function kick() { if (running && !raf) raf = requestAnimationFrame(frame); }

  function update(frontArt, backArt, finish) {
    var f = FINISH[finish] || FINISH.black;
    paintFace(frontCanvas, frontArt, finish, false);
    paintFace(backCanvas, backArt, finish, true);
    frontTex.needsUpdate = true; backTex.needsUpdate = true;
    [frontMat, backMat].forEach(function (m) {
      m.metalness = f.metal; m.roughness = f.rough; m.clearcoat = f.clear; m.iridescence = f.iri; m.iridescenceIOR = 1.6;
    });
    bottomMat.color.set(f.base); bottomMat.metalness = f.metal; bottomMat.roughness = Math.min(0.9, f.rough + 0.1);
    dirty = true; kick();
  }

  function snapshot(corner) {    // returns a canvas with the current 3D view (and the corner logo)
    pivot.rotation.y = rotY; pivot.rotation.x = rotX; camera.position.z = BASE_DIST / zoom; camera.lookAt(0, -0.02, 0);
    renderer.render(scene, camera);
    var src = renderer.domElement, out = document.createElement("canvas");
    out.width = src.width; out.height = src.height;
    var o = out.getContext("2d"); o.drawImage(src, 0, 0);
    if (corner) { var lw = out.width * 0.22, lh = lw * corner.height / corner.width; o.globalAlpha = 0.9; o.drawImage(corner, out.width - lw - out.width * 0.03, out.width * 0.03, lw, lh); }
    return out;
  }

  resize();
  return {
    update: update, reset: reset, snapshot: snapshot,
    zoomIn: function () { stopAuto(); setZoom(zoom * 1.15); },
    zoomOut: function () { stopAuto(); setZoom(zoom / 1.15); },
    start: function () { running = true; lastScroll = window.scrollY; resize(); kick(); },
    stop: function () { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
    state: function () { return { rotY: rotY, zoom: zoom, auto: auto }; }
  };
}
