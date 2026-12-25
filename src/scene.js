// Živi 3D-prikaz Aerovisa 2.0. Zgradi se v js/scene.js (glej README.md).
import {
  WebGLRenderer, Scene, PerspectiveCamera, PMREMGenerator, NeutralToneMapping, Group, Mesh,
  MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial, ShaderMaterial, PlaneGeometry, BoxGeometry,
  TubeGeometry, CatmullRomCurve3, CanvasTexture, DirectionalLight, PointLight, PCFShadowMap, Vector3, Color, DoubleSide, MathUtils,
  InstancedMesh, BufferGeometry, Float32BufferAttribute, Matrix4
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const { lerp, clamp, damp } = MathUtils;
const ease = t => t * t * (3 - 2 * t);
const span = (p, a, b) => ease(clamp((p - a) / (b - a), 0, 1));
const V = (x, y, z) => new Vector3(x, y, z);

// Kadri: napredek, smer kamere, točka pogleda, vidna širina (v enotah po 10 cm)
const SHOTS = [
  { p: 0.00, dir: [0.42, 0.20, 1.0],  at: [1, 1.2, 0],     w: 10.6 },
  { p: 0.11, dir: [0.30, 0.16, 1.0],  at: [1, 1.2, 0],     w: 10.6 },
  { p: 0.23, dir: [-1.0, 0.30, 1.0],  at: [0.75, 1.2, 0],  w: 15 },
  { p: 0.34, dir: [-0.85, 0.24, 1.0], at: [0.75, 1.2, 0],  w: 15 },
  { p: 0.46, dir: [0.50, 0.42, 1.0],  at: [1.3, 1.4, 0],  w: 20.6 },
  { p: 0.56, dir: [0.34, 0.38, 1.0],  at: [1.3, 1.4, 0],  w: 20.6 },
  { p: 0.66, dir: [0.34, 0.36, 1.0],  at: [1.1, 1.75, 0],  w: 8.0 },
  { p: 0.74, dir: [0.20, 0.30, 1.0],  at: [1.1, 1.6, 0],   w: 7.8 },
  { p: 0.84, dir: [-0.14, 0.14, 1.0], at: [1.2, 1.2, 0],   w: 15 },
  { p: 0.93, dir: [-0.30, 0.16, 1.0], at: [1.2, 1.2, 0],   w: 15 },
  { p: 1.00, dir: [-0.42, 0.16, 1.0], at: [1, 1.2, 0],     w: 10.6 }
].map(s => ({ p: s.p, dir: V(...s.dir).normalize(), at: V(...s.at), w: s.w }));

// Notranji presek tunela pri danem x (izmerjen iz modela)
function half(x) {
  if (x < -3.25) return [1.17, 1.17];
  if (x < -0.75) { const t = ease((x + 3.25) / 2.5); return [lerp(1.17, 0.7, t), lerp(1.17, 0.5, t)]; }
  if (x < 2.75) return [0.7, 0.5];
  if (x < 4.9) { const t = (x - 2.75) / 2.15; return [lerp(0.7, 0.98, t), lerp(0.5, 0.98, t)]; }
  return [0.98 + 0.03 * (x - 4.9), 0.98 + 0.03 * (x - 4.9)];
}

// Črna vstopna mreža: 30 × 35 lukenj premera 5 mm, plošča 240 × 240 × 30 mm (mere iz Fusiona).
// Ena celica (ploskev z luknjo in stena luknje) se ponovi 1050-krat, zato je ni treba prenašati v modelu.
function grille(material) {
  const PY = 0.0758621, PZ = 0.0647059, D = 0.3, R = 0.025, N = 12, pos = [], nor = [], idx = [];
  const add = (p, n) => { pos.push(...p); nor.push(...n); return pos.length / 3 - 1; };
  for (let i = 0; i < N; i++) {
    const c = [i, i + 1].map(k => {
      const a = ((k + 0.5) / N) * Math.PI * 2;
      let y = Math.sin(a), z = Math.cos(a);
      if (Math.abs(Math.abs(y) - Math.abs(z)) < 0.01) { const h = Math.hypot(PY, PZ); y = Math.sign(y) * PZ / h; z = Math.sign(z) * PY / h; } // vogal celice
      const e = Math.min(PZ / 2 / Math.max(1e-6, Math.abs(y)), PY / 2 / Math.max(1e-6, Math.abs(z)));
      return { y, z, e };
    });
    for (const s of [-1, 1]) {
      const q = [[c[0], R], [c[1], R], [c[1], c[1].e], [c[0], c[0].e]].map(([k, r]) => add([s * D / 2, k.y * r, k.z * r], [s, 0, 0]));
      idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
    const w = [[c[0], -1], [c[1], -1], [c[1], 1], [c[0], 1]].map(([k, s]) => add([s * D / 2, k.y * R, k.z * R], [0, -k.y, -k.z]));
    idx.push(w[0], w[1], w[2], w[0], w[2], w[3]);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  const holes = new InstancedMesh(g, material, 1050), m = new Matrix4(), group = new Group();
  for (let r = 0, i = 0; r < 35; r++) for (let c = 0; c < 30; c++) holes.setMatrixAt(i++, m.makeTranslation(0, (r - 17) * PZ, (c - 14.5) * PY));
  holes.receiveShadow = true; holes.frustumCulled = false; group.add(holes);
  const fw = 15 * PY, fh = 17.5 * PZ;
  for (const [w, h, y, z] of [[1.2 - fw, 2.4, 0, (1.2 + fw) / 2], [1.2 - fw, 2.4, 0, -(1.2 + fw) / 2], [fw * 2, 1.2 - fh, (1.2 + fh) / 2, 0], [fw * 2, 1.2 - fh, -(1.2 + fh) / 2, 0]]) {
    const b = new Mesh(new BoxGeometry(D, h, w), material); b.position.set(0, y, z); b.castShadow = b.receiveShadow = true; group.add(b);
  }
  group.position.set(-3.1, 1.251, 0); group.scale.set(1, 0.98, 0.98);
  const outer = new Group(); outer.add(group);
  return outer;
}
const lift = x => 0.6 * span(x, -0.45, 0.2) * (1 - 0.8 * span(x, 1.35, 2.85));

function streamline(u, v, ph) {
  const pts = [];
  for (let i = 0; i <= 100; i++) {
    const x = -5.6 + (13.4 * i) / 100, [hy, hz] = half(x);
    const wob = Math.max(0, x - 5) * 0.06 + Math.max(0, -3.6 - x) * 0.03;
    const side = u * hy, g = Math.exp(-Math.pow(side / 0.38, 4));
    let y = 1.25 + v * hz;
    if (x > -0.75) y += (lift(x) * g * (1.25 + hz - y)) / (2 * hz) * (x < 2.75 ? 1 : Math.max(0, 1 - (x - 2.75) / 2));
    const wake = 0.035 * clamp((x - 1.7) / 0.6, 0, 1) * g * (1 - (v + 1) / 2);
    pts.push(V(x, y + wob * Math.cos(x * 1.7 + ph) + wake * Math.sin(x * 9 + ph), -(side + (wob + wake) * Math.sin(x * 2.1 + ph))));
  }
  return new CatmullRomCurve3(pts);
}

export async function start({ canvas, stage, labels, calm }) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = NeutralToneMapping;
  const scene = new Scene();
  const camera = new PerspectiveCamera(26, 1, 0.5, 120);
  const pm = new PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    const key = new DirectionalLight(0xffffff, 1.7); key.position.set(6, 9.5, 3.6); scene.add(key);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = 0.06; key.shadow.radius = 5;
  Object.assign(key.shadow.camera, { left: -7.5, right: 7.5, top: 5, bottom: -5, near: 1, far: 28 });
  const leds = [-0.2, 1, 2.2].map(x => { const l = new PointLight(0xffffff, 0, 3.2, 1.4); l.position.set(x, 1.45, 0.05); return l; });

  const gltf = await new GLTFLoader().loadAsync('model/aerovis-2.glb');
  const mats = {
    white: new MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.42, side: DoubleSide }),
    black: new MeshStandardMaterial({ color: 0x161617, roughness: 0.46 }),
    inside: new MeshStandardMaterial({ color: 0x1b1b1c, roughness: 0.82 }),
    glow: new MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.12 }),
    rotor: new MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.36, side: DoubleSide }),
    abody: new MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.32 }),
    glass: new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, transparent: true, opacity: 0.13, depthWrite: false, side: DoubleSide, envMapIntensity: 2 })
  };
  const part = {}, model = new Group();
  for (const o of [...gltf.scene.children]) {
    o.traverse(m => { if (!m.isMesh) return; const g = m.material.name; m.material = mats[g] || m.material; m.castShadow = m.receiveShadow = g !== 'glass'; });
    part[o.name] = o; model.add(o);
  }
  mats.grid = mats.black.clone(); mats.grid.side = DoubleSide; mats.grid.transparent = true;
  part.grid = grille(mats.grid); model.add(part.grid);
  // pokrov se odpira okoli svojih zatičev
  const hinge = new Group(), HY = 1.835, HZ = -0.575;
  hinge.position.set(0, HY, HZ); part.glass.position.set(0, -HY, -HZ); hinge.add(part.glass); model.add(hinge);
  part.glass.traverse(m => { m.renderOrder = 3; });
  const strip = new Mesh(new BoxGeometry(2.95, 0.025, 0.05), new MeshBasicMaterial({ color: 0xffffff }));
  strip.position.set(1, 1.735, -0.62); part.mid.add(strip, ...leds);
  part.mid.traverse(m => { if (m.isMesh && m !== strip) m.material = mats.inside; });
  scene.add(model);

  // mehka senca na tleh
  const sc = document.createElement('canvas'); sc.width = sc.height = 256;
  const g2 = sc.getContext('2d'), gr = g2.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(0.45, 'rgba(0,0,0,.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g2.fillStyle = gr; g2.fillRect(0, 0, 256, 256);
  const shadow = new Mesh(new PlaneGeometry(11, 4.6), new MeshBasicMaterial({ map: new CanvasTexture(sc), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.set(0.95, -0.01, 0); scene.add(shadow);

  // tokovnice
  const uni = { t: { value: 0 }, amount: { value: 0 }, from: { value: 0 }, tint: { value: new Color() }, onDark: { value: 0 } };
  const air = new ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false,
    vertexShader: 'attribute float seed; varying float x; varying float s; varying float px; void main(){ px = position.x; x = uv.x; s = seed; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float t, amount, from, onDark; uniform vec3 tint; varying float x; varying float s; varying float px;
      void main(){
        float head = amount * 1.25;
        float a = smoothstep(head, head - .22, x) * smoothstep(from, from + .1, x) * smoothstep(1., .8, x);
        float w = .5 + .5 * sin(x * 26. - t * 3.4 + s * 40.);
        float q = .5 + .5 * sin(x * 9. - t * 1.7 + s * 17.);
        // v črni komori so tokovnice bele, na belem ozadju črne
        float inside = smoothstep(-.8, -.66, px) * smoothstep(2.8, 2.66, px);
        gl_FragColor = vec4(mix(tint, vec3(1.), max(onDark, inside)), a * (.16 + .62 * w * q + .14 * q));
        #include <colorspace_fragment>
      }`
  });
  const flow = new Group();
  let n = 0; const rnd = () => { n = (n * 9301 + 49297) % 233280; return n / 233280; };
  for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) {
    const geo = new TubeGeometry(streamline(-0.72 + j * 0.48 + (rnd() - 0.5) * 0.2, -0.9 + i * 0.225 + (rnd() - 0.5) * 0.1, rnd() * 6), 150, 0.006 + rnd() * 0.008, 5);
    const seed = new geo.attributes.uv.constructor(new Float32Array(geo.attributes.uv.count).fill(rnd()), 1);
    geo.setAttribute('seed', seed);
    const m = new Mesh(geo, air); m.renderOrder = 2; flow.add(m);
  }
  scene.add(flow);

  const anchors = {
    grid: V(-3.1, 2.45, 0), loft: V(-1.5, 1.95, 0), mid: V(1.9, 1.95, -0.5), glass: V(1, 1.9, 0.75), exh: V(4.2, 2.15, 0), fan: V(5.03, 2.24, 0), base: V(0.1, 0.62, 0.78)
  };
  const off = {
    grid: V(-1.75, 0, 0), loft: V(-0.8, 0, 0), exh: V(0.7, 0, 0), fan: V(1.75, 0, 0), rotor: V(1.75, 0, 0), base: V(0, -1.0, 0), glass: V(0, 0.95, 0.75), mid: V(0, 0, 0)
  };

  const home = {}; for (const n in off) home[n] = part[n].position.clone();
  let spin = 0; // ventilator se zavrti hitreje, ko steče zrak

  let W = 0, H = 0, p = 0, target = 0, dark = null, visible = true, last = 0, mx = 0, my = 0, tx = 0, ty = 0;
  const dir = V(0, 0, 1), at = V(0, 0, 0), tmp = V(0, 0, 0);

  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, W < 700 ? 1.6 : 1.9));
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
  }
  function measure() {
    const r = stage.getBoundingClientRect(), d = r.height - innerHeight;
    target = clamp(-r.top / d, 0, 1);
    visible = r.bottom > 0 && r.top < innerHeight;
  }

  function draw(time) {
    // kamera
    let i = 0; while (i < SHOTS.length - 2 && p > SHOTS[i + 1].p) i++;
    const a = SHOTS[i], b = SHOTS[i + 1], k = ease(clamp((p - a.p) / (b.p - a.p), 0, 1));
    dir.lerpVectors(a.dir, b.dir, k); at.lerpVectors(a.at, b.at, k);
    const narrow = W / H < 0.9, hero = 1 - span(p, 0.05, 0.16);
    const text = span(p, 0.1, 0.2) * (1 - span(p, 0.94, 1));
    const width = lerp(a.w, b.w, k) * (narrow ? lerp(0.9, 0.74, text) : 1);
    const idle = calm ? 0 : Math.sin(time * 0.35) * 0.05;
    dir.applyAxisAngle(V(0, 1, 0), idle + mx * 0.16).normalize();
    dir.y += my * 0.05;
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    // na širokih zaslonih omejimo tudi po višini
    const dist = Math.max(width / (2 * tan * camera.aspect), (narrow ? 0 : width * 0.62) / (2 * tan) );
    // prostor za besedilo: model na širokem zaslonu desno, na telefonu više
    camera.setViewOffset(W, H, narrow ? 0 : -W * (0.165 + 0.02 * span(p, 0.76, 0.84)) * text, narrow ? H * (0.11 * text + 0.03 * hero) : -H * 0.15 * hero, W, H);
    camera.position.copy(at).addScaledVector(dir, dist);
    camera.lookAt(at); camera.updateMatrixWorld();

    // razstavljen pogled, pokrov, zrak
    const ex = span(p, 0.35, 0.47) * (1 - span(p, 0.56, 0.65));
    for (const n in off) if (n !== 'glass') part[n].position.copy(home[n]).addScaledVector(off[n], ex);
    part.rotor.rotation.x = calm ? 0 : time * 1.1 + spin;
    hinge.position.set(0, HY + off.glass.y * ex, HZ + off.glass.z * ex);
    hinge.rotation.x = -1.15 * span(p, 0.62, 0.69) * (1 - span(p, 0.735, 0.79));
    model.position.y = ex * 0.95;
    part.ahmed.visible = p > 0.6;
    const drop = 1 - span(p, 0.67, 0.735);
    part.ahmed.position.set(0, drop * 2.3, drop * 1.1);
    part.ahmed.traverse(m => { if (m.isMesh) m.visible = drop < 0.98; });
    for (const l of leds) l.intensity = 0.35 + 0.55 * span(p, 0.6, 0.72);
    // lijak postane prosojen, da se vidi zrak v njem
    const see = span(p, 0.6, 0.68) * (1 - span(p, 0.92, 0.99));
    if (mats.white.transparent !== see > 0) { mats.white.transparent = see > 0; mats.white.needsUpdate = true; }
    mats.white.opacity = 1 - (dark ? 0.94 : 0.88) * see; mats.white.depthWrite = see < 0.5;
    for (const o of [part.loft, part.exh]) o.traverse(m => { m.castShadow = see < 0.5; });
    // mreža se med odpiranjem pokrova umakne besedilu
    mats.grid.opacity = 1 - span(p, 0.565, 0.61) * (1 - span(p, 0.83, 0.88)); mats.grid.depthWrite = mats.grid.opacity > 0.5; part.grid.visible = mats.grid.opacity > 0.01;
    uni.amount.value = span(p, 0.755, 0.87); flow.visible = uni.amount.value > 0.001;
    uni.from.value = narrow ? 0 : 0.21 * text;
    uni.t.value = calm ? 0 : time;
    shadow.material.opacity = (dark ? 0.9 : 0.75) * (1 - ex * 0.55);

    // oznake delov
    for (const n in labels) {
      const el = labels[n], o = clamp((ex - 0.75) * 4, 0, 1);
      el.style.opacity = o;
      if (o) {
        tmp.copy(anchors[n]).addScaledVector(off[n], ex); tmp.y += model.position.y; tmp.project(camera);
        el.style.transform = `translate(${((tmp.x + 1) / 2) * W}px, ${((1 - tmp.y) / 2) * H}px)`;
      }
    }
    renderer.render(scene, camera);
  }

  function theme() {
    const d = document.body.classList.contains('dark');
    if (d === dark) return;
    dark = d;
    uni.tint.value.set(d ? 0xffffff : 0x101012); uni.onDark.value = d ? 1 : 0;
    scene.environmentIntensity = d ? 0.42 : 0.4; key.intensity = d ? 1.7 : 2.1;
    for (const m of [mats.black, mats.grid]) m.color.set(d ? 0x2d2d2f : 0x161617);
  }

  function tick(ms) {
    requestAnimationFrame(tick);
    const time = ms / 1000, dt = Math.min(0.05, time - last); last = time;
    measure(); if (!visible || document.hidden) return;
    theme();
    p = calm ? target : damp(p, target, 7, dt);
    mx = damp(mx, tx, 3, dt); my = damp(my, ty, 3, dt);
    spin += dt * 9 * span(p, 0.755, 0.87);
    draw(time);
  }

  addEventListener('resize', resize);
  if (!calm && matchMedia('(hover:hover)').matches) addEventListener('pointermove', e => { tx = e.clientX / innerWidth - 0.5; ty = e.clientY / innerHeight - 0.5; }, { passive: true });
  resize(); measure(); theme(); p = target; draw(0);
  canvas.classList.add('ready');
  requestAnimationFrame(tick);
}
