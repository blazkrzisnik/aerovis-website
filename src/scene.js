// Živi 3D-prikaz Aerovisa 2.0. Zgradi se v js/scene.js (glej README.md).
import {
  WebGLRenderer, Scene, PerspectiveCamera, PMREMGenerator, NeutralToneMapping, Group, Mesh,
  MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial, ShaderMaterial, PlaneGeometry, BoxGeometry,
  TubeGeometry, CatmullRomCurve3, CanvasTexture, DirectionalLight, PointLight, PCFShadowMap, Vector3, Color, DoubleSide, MathUtils
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const { lerp, clamp, damp } = MathUtils;
const ease = t => t * t * (3 - 2 * t);
const span = (p, a, b) => ease(clamp((p - a) / (b - a), 0, 1));
const V = (x, y, z) => new Vector3(x, y, z);

// Kadri: napredek, smer kamere, točka pogleda, vidna širina (v enotah po 10 cm)
const SHOTS = [
  { p: 0.00, dir: [0.42, 0.20, 1.0],  at: [0, 1.2, 0],     w: 9.0 },
  { p: 0.11, dir: [0.30, 0.16, 1.0],  at: [0, 1.2, 0],     w: 9.0 },
  { p: 0.23, dir: [-1.0, 0.30, 1.0],  at: [-0.4, 1.2, 0],  w: 10.6 },
  { p: 0.34, dir: [-0.85, 0.24, 1.0], at: [-0.4, 1.2, 0],  w: 10.6 },
  { p: 0.46, dir: [0.50, 0.42, 1.0],  at: [0, 1.4, 0],     w: 13.4 },
  { p: 0.56, dir: [0.34, 0.38, 1.0],  at: [0, 1.4, 0],     w: 13.4 },
  { p: 0.66, dir: [0.34, 0.36, 1.0],  at: [1.1, 1.75, 0],  w: 8.0 },
  { p: 0.74, dir: [0.20, 0.30, 1.0],  at: [1.1, 1.6, 0],   w: 7.8 },
  { p: 0.84, dir: [-0.14, 0.14, 1.0], at: [0.1, 1.2, 0],   w: 10.8 },
  { p: 0.93, dir: [-0.30, 0.16, 1.0], at: [0.1, 1.2, 0],   w: 10.8 },
  { p: 1.00, dir: [-0.42, 0.16, 1.0], at: [0, 1.2, 0],     w: 9.0 }
].map(s => ({ p: s.p, dir: V(...s.dir).normalize(), at: V(...s.at), w: s.w }));

// Notranji presek tunela pri danem x (izmerjen iz modela)
function half(x) {
  if (x < -3.25) return [1.2, 1.2];
  if (x < -0.75) { const t = ease((x + 3.25) / 2.5); return [lerp(1.2, 0.7, t), lerp(1.2, 0.5, t)]; }
  if (x < 2.75) return [0.7, 0.5];
  if (x < 3.25) return [0.7, lerp(0.5, 0.7, (x - 2.75) / 0.5)];
  return [0.7 + 0.05 * (x - 3.25), 0.7 + 0.05 * (x - 3.25)];
}
const lift = x => 0.6 * span(x, -0.45, 0.2) * (1 - 0.8 * span(x, 1.35, 2.85));

function streamline(u, v, ph) {
  const pts = [];
  for (let i = 0; i <= 90; i++) {
    const x = -5.6 + (11.2 * i) / 90, [hy, hz] = half(x);
    const wob = Math.max(0, x - 3) * 0.06 + Math.max(0, -3.6 - x) * 0.03;
    const side = u * hy, g = Math.exp(-Math.pow(side / 0.38, 4));
    let y = 1.25 + v * hz;
    if (x > -0.75) y += (lift(x) * g * (1.25 + hz - y)) / (2 * hz) * (x < 2.75 ? 1 : Math.max(0, 1 - (x - 2.75) / 1.5));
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
  key.castShadow = true; key.shadow.mapSize.set(1536, 1536); key.shadow.normalBias = 0.03; key.shadow.radius = 5;
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 5, bottom: -5, near: 1, far: 28 });
  const leds = [-0.2, 1, 2.2].map(x => { const l = new PointLight(0xfff1dc, 0, 3.2, 1.4); l.position.set(x, 1.45, 0.05); return l; });

  const gltf = await new GLTFLoader().loadAsync('model/aerovis-2.glb');
  const mats = {
    white: new MeshStandardMaterial({ color: 0xe6dfd1, roughness: 0.42, side: DoubleSide }),
    black: new MeshStandardMaterial({ color: 0x17171a, roughness: 0.46 }),
    inside: new MeshStandardMaterial({ color: 0x1b1b1e, roughness: 0.82 }),
    orange: new MeshStandardMaterial({ color: 0xff6a00, roughness: 0.5 }),
    glow: new MeshStandardMaterial({ color: 0xff6a00, roughness: 0.5, emissive: 0xff5a00, emissiveIntensity: 0.3 }),
    abody: new MeshStandardMaterial({ color: 0xe9e7e2, roughness: 0.32 }),
    glass: new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, transparent: true, opacity: 0.13, depthWrite: false, side: DoubleSide, envMapIntensity: 2 })
  };
  const part = {}, model = new Group();
  for (const o of [...gltf.scene.children]) {
    o.traverse(m => { if (!m.isMesh) return; const g = m.material.name; m.material = mats[g] || m.material; m.castShadow = m.receiveShadow = g !== 'glass'; });
    part[o.name] = o; model.add(o);
  }
  // pokrov se odpira okoli svojih zatičev
  const hinge = new Group(), HY = 1.835, HZ = -0.575;
  hinge.position.set(0, HY, HZ); part.glass.position.set(0, -HY, -HZ); hinge.add(part.glass); model.add(hinge);
  part.glass.traverse(m => { m.renderOrder = 3; });
  const strip = new Mesh(new BoxGeometry(2.95, 0.025, 0.05), new MeshBasicMaterial({ color: 0xfff6e8 }));
  strip.position.set(1, 1.735, -0.62); part.mid.add(strip, ...leds);
  part.mid.traverse(m => { if (m.isMesh && m !== strip) m.material = mats.inside; });
  scene.add(model);

  // mehka senca na tleh
  const sc = document.createElement('canvas'); sc.width = sc.height = 256;
  const g2 = sc.getContext('2d'), gr = g2.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(0.45, 'rgba(0,0,0,.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g2.fillStyle = gr; g2.fillRect(0, 0, 256, 256);
  const shadow = new Mesh(new PlaneGeometry(8.6, 4.4), new MeshBasicMaterial({ map: new CanvasTexture(sc), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -0.01; scene.add(shadow);

  // tokovnice
  const uni = { t: { value: 0 }, amount: { value: 0 }, from: { value: 0 }, tint: { value: new Color() } };
  const air = new ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false,
    vertexShader: 'attribute float seed; varying float x; varying float s; void main(){ x = uv.x; s = seed; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float t, amount, from; uniform vec3 tint; varying float x; varying float s;
      void main(){
        float head = amount * 1.25;
        float a = smoothstep(head, head - .22, x) * smoothstep(from, from + .1, x) * smoothstep(1., .8, x);
        float w = .5 + .5 * sin(x * 26. - t * 3.4 + s * 40.);
        float q = .5 + .5 * sin(x * 9. - t * 1.7 + s * 17.);
        gl_FragColor = vec4(tint, a * (.16 + .62 * w * q + .14 * q));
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
    loft: V(-2.2, 2.4, 0), mid: V(1.9, 1.95, -0.5), glass: V(1, 1.9, 0.75), exh: V(2.9, 2.0, 0), base: V(0.1, 0.62, 0.78)
  };
  const off = {
    loft: V(-1.0, 0, 0), exh: V(0.85, 0, 0), base: V(0, -1.0, 0), glass: V(0, 0.95, 0.75), mid: V(0, 0, 0)
  };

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
    for (const n in off) if (n !== 'glass') part[n].position.copy(off[n]).multiplyScalar(ex);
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
    part.loft.traverse(m => { m.castShadow = see < 0.5; });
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
    uni.tint.value.set(d ? 0xffffff : 0xff7a00);
    scene.environmentIntensity = d ? 0.42 : 0.4; key.intensity = d ? 1.7 : 2.1;
    mats.black.color.set(d ? 0x303036 : 0x17171a);
  }

  function tick(ms) {
    requestAnimationFrame(tick);
    const time = ms / 1000, dt = Math.min(0.05, time - last); last = time;
    measure(); if (!visible || document.hidden) return;
    theme();
    p = calm ? target : damp(p, target, 7, dt);
    mx = damp(mx, tx, 3, dt); my = damp(my, ty, 3, dt);
    draw(time);
  }

  addEventListener('resize', resize);
  if (!calm && matchMedia('(hover:hover)').matches) addEventListener('pointermove', e => { tx = e.clientX / innerWidth - 0.5; ty = e.clientY / innerHeight - 0.5; }, { passive: true });
  resize(); measure(); theme(); p = target; draw(0);
  canvas.classList.add('ready');
  requestAnimationFrame(tick);
}
