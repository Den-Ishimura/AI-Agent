import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const START = 63.3;
const DELAY = 1.5;
const DURATION = 22;
const HOLD = 2;
const PAD = 96,
    BOTTOM_H = 200;
let idleMode = false;
let loopFrame = 0;
let completionTimer = null;

let W = innerWidth,
    H = innerHeight;
const $ = id => document.getElementById(id);
const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
};
const clamp01 = x => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const gauss = () => {
    let u = 0;
    for (let i = 0; i < 4; i++) u += Math.random();
    return (u - 2) / 2;
};

addEventListener('keydown', e => {
    if (e.key === 'f' || e.key === 'F') toggleFS();
    if (e.key === 'r' || e.key === 'R') restart();
});
$('fs').onclick = toggleFS;
$('again').onclick = restart;

function toggleFS() {
    try {
        document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
    } catch (e) {}
}

const list = $('list');
for (let i = 0; i < 9; i++) {
    const extra = (i >= 3 && i <= 7) ? `<span class="num">3632.88</span><span class="bar" style="width:${20+Math.random()*60}px"></span>` : '';
    list.insertAdjacentHTML('beforeend',
        `<div class="row"><div class="t ${i===3?'on':''}"><i>✕</i>RN 001284</div>${i<7?`<div class="t" style="width:120px;opacity:${i<3?.5:.8}"><i>✕</i>RN 001284</div>`:''}${extra}</div>`);
}
['sRD', 'sDC', 'sDN'].forEach(id => $(id).innerHTML = '<i></i>'.repeat(6));
const segFill = (id, v) => [...$(id).children].forEach((el, i) => el.classList.toggle('g', i < Math.round(v / 100 * 6)));

const modDefs = [
    ['SYNC.DATA', 1, .35],
    ['SCAN.A/B', 0, .2],
    ['REC.SCAN', 0, .15],
    ['SYNC.DATA', 0, .25],
    ['SCAN.A/B', 0, .3],
    ['REC.SCAN', 1, .4]
];
const CIRC = 2 * Math.PI * 26;

function ring(cx, cy, active, dbl) {
    const c = active ? '#b9c6d4' : '#6f7d8c';
    let s = `<circle cx="${cx}" cy="${cy}" r="26" fill="none" stroke="${c}" stroke-width="1.6"/>`;
    s += `<circle class="arc" cx="${cx}" cy="${cy}" r="26" fill="none" stroke="#f2b233" stroke-width="2.6" stroke-dasharray="0 ${CIRC}" transform="rotate(-90 ${cx} ${cy})"/>`;
    if (active || dbl) s += `<circle cx="${cx}" cy="${cy}" r="18" fill="none" stroke="${c}" stroke-width="1.6"/>`;
    if (active) s += `<g class="spin" style="transform-origin:${cx}px ${cy}px"><path d="M ${cx} ${cy-12} A 12 12 0 1 1 ${cx-11} ${cy-4}" fill="none" stroke="#dfe7ef" stroke-width="2.4"/><polygon points="${cx-14},${cy-8} ${cx-8},${cy-2} ${cx-15},${cy}" fill="#dfe7ef"/></g>`;
    else s += `<circle cx="${cx}" cy="${cy}" r="11" fill="none" stroke="${c}" stroke-width="1.4"/>`;
    return s;
}

function modHTML([name, dim, g], idx) {
    const big = idx % 3;
    return `<div class="mod" data-g="${g}">
    <div class="lb ${dim?'dim':''}">${name} <s>✕</s></div>
    <div class="ln" style="margin-top:14px"><i class="f1"></i></div>
    <div class="ln" style="width:110px;background:#1f2833"><i class="f2" style="background:#5b6b7d"></i></div>
    <div class="ln" style="width:150px;background:#2a3440"><i class="f3" style="background:#d7dee6"></i></div>
    <svg width="200" height="70" viewBox="0 0 200 70">
      ${ring(30, 35, big===0)}
      <rect x="73" y="31" width="8" height="8" fill="#4a5664"/>
      ${ring(122, 35, big!==0, true)}
    </svg>
  </div>`;
}
$('bottom').innerHTML =
    modDefs.slice(0, 3).map((d, i) => modHTML(d, i)).join('') +
    `<div id="sys"><div class="hd mono"><span>✕ RN 001284</span><span>✕ RN 001284</span></div>
     <div class="tt">SYS.3643 <s>✕</s></div><div class="pct mono" id="sysP">0%</div>
     <canvas id="sysc" width="440" height="108"></canvas></div>` +
    modDefs.slice(3).map((d, i) => modHTML(d, i + 3)).join('');
const modEls = [...document.querySelectorAll('.mod')];
const spinEls = [...document.querySelectorAll('.spin')];

const jit = [...document.querySelectorAll('.j')];
setInterval(() => jit.forEach(el => {
    if (Math.random() < .5) return;
    el.textContent = (+el.dataset.b + (Math.random() - .5) * .6).toFixed(1);
}), 700);

const sc = $('sysc'),
    sx = sc.getContext('2d');
const COLS = 22,
    ROWS = 12;
const cells = new Array(COLS * ROWS).fill(null);

function pickCell(i, fill) {
    const c = i % COLS,
        d = Math.abs(c - 11) / 11;
    const emptyP = (d * .55 + .12) * (1 - fill);
    if (Math.random() < emptyP) return null;
    const p = Math.random(),
        goldBias = fill * .5;
    return p < .45 + goldBias ? '#f2b233' : p < .62 + goldBias ? '#ffd98a' : p < .78 ? '#6e8fd8' : p < .9 ? '#c8d2de' : '#9a6a1a';
}

function drawSys() {
    sx.fillStyle = '#1a222c';
    sx.fillRect(0, 0, 440, 108);
    cells.forEach((col, i) => {
        if (!col) return;
        sx.fillStyle = col;
        sx.fillRect(10 + (i % COLS) * 19, 6 + ((i / COLS) | 0) * 8.2, 14, 3);
    });
}

const renderer = new THREE.WebGLRenderer({
    canvas: $('gl'),
    antialias: true
});
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = .85;
renderer.setClearColor(0x000000, 1);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, W / H, .1, 200);
scene.add(new THREE.AmbientLight(0xffffff, .75));
const key = new THREE.DirectionalLight(0xfff2d6, 2.2);
key.position.set(4, 8, 10);
scene.add(key);
const rim = new THREE.DirectionalLight(0x6f8cff, 1.2);
rim.position.set(-10, -4, -6);
scene.add(rim);

const helix = new THREE.Group();
helix.rotation.z = -.06;
helix.position.y = .35;
scene.add(helix);

const R = 2.7,
    K = .6;
const X0 = -13.5,
    X1 = 12.5,
    RUNG = .38;

const P = [];

function add(x, a, r, s, kind) {
    P.push({
        x,
        a,
        r,
        s,
        kind,
        xj: rnd(-1.3, 1.3),
        sx: gauss(),
        sy: gauss(),
        sz: gauss(),
        ph: Math.random() * 6.28,
        sp: rnd(.3, 1.2)
    });
}
for (let x = X0; x <= X1; x += .115)
    for (let strand = 0; strand < 2; strand++)
        for (let w = -1; w <= 1; w++) {
            if (Math.random() < .15) continue;
            add(x + rnd(-.03, .03), strand * Math.PI + w * .075, R + rnd(-.08, .08), rnd(.09, .16), 'strand');
        }
for (let x = X0; x <= X1; x += RUNG)
    for (let i = 1; i < 11; i++) add(x + rnd(-.02, .02), 0, (1 - 2 * i / 11) * R, rnd(.06, .1), 'rung');
for (let i = 0; i < 3400; i++) {
    const left = Math.random() < .93;
    const x = left ? Math.min(X0 + Math.pow(Math.random(), .75) * (-X0 - .2), -.3) : rnd(9, X1 + 1);
    const p = (add(x, rnd(0, Math.PI * 2), R * Math.sqrt(Math.random()) * rnd(.5, 1.35), rnd(.04, .13), 'cloud'), P[P.length - 1]);
    if (Math.random() < .55) {
        p.tKind = 'strand';
        p.ta = (Math.random() < .5 ? 0 : Math.PI) + rnd(-.13, .13);
        p.tr = R + rnd(-.14, .14);
        p.tx = p.x;
    } else {
        p.tKind = 'rung';
        p.tx = X0 + Math.round((p.x - X0) / RUNG) * RUNG + rnd(-.03, .03);
        p.tr = rnd(-.92, .92) * R;
    }
    p.cs = (1 - smooth(-10, -.8, p.x)) * 1.7 + smooth(8.6, 12.5, p.x) * 1.4 + .3;
}

const geo = new THREE.BoxGeometry(1, 1, 1);
const mat = new THREE.MeshStandardMaterial({
    roughness: .45,
    metalness: .25
});
mat.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance = vColor.rgb * 0.22;');
};
const mesh = new THREE.InstancedMesh(geo, mat, P.length);
mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
mesh.setColorAt(0, new THREE.Color());
mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
helix.add(mesh);

const C = {
    bD: new THREE.Color('#0d1a8a'),
    b: new THREE.Color('#1f45e0'),
    bL: new THREE.Color('#5d83ff'),
    bW: new THREE.Color('#b9c8ff'),
    gD: new THREE.Color('#b86e10'),
    g: new THREE.Color('#ffae22'),
    gL: new THREE.Color('#ffe08a'),
    v: new THREE.Color('#7a55e0')
};
const blueC = new Float32Array(P.length * 3),
    goldC = new Float32Array(P.length * 3);
P.forEach((p, i) => {
    const r = Math.random();
    const b = (r < .05 ? C.bW : r < .45 ? C.bL : r < .8 ? C.b : C.bD).clone();
    const g = (r < .2 ? C.gL : r < .78 ? C.g : C.gD).clone();
    if (p.kind === 'cloud') {
        b.multiplyScalar(rnd(.3, .85));
        g.multiplyScalar(rnd(.65, 1));
    }
    b.toArray(blueC, i * 3);
    g.toArray(goldC, i * 3);
});
const col = mesh.instanceColor.array;

const dummy = new THREE.Object3D();

function bounds(e) {
    return {
        bl: lerp(-1, X0 - 3.5, e),
        br: lerp(9.6, X1 + 3.5, e)
    };
}

function place(t, e) {
    const phase = t * .22,
        {
            bl,
            br
        } = bounds(e);
    for (let i = 0; i < P.length; i++) {
        const p = P[i],
            xx = p.x + p.xj;
        let A = smooth(bl - 2.4, bl + .4, xx) * (1 - smooth(br - .4, br + 2.4, xx));
        if (e >= 1) A = 1;
        let x, y, z, ang;
        const wobT = Math.sin(t * p.sp + p.ph);

        if (p.kind !== 'cloud') {
            ang = K * p.x + p.a + phase;
            const ra = p.kind === 'rung' ? K * p.x + phase : ang;
            const s = (1 - A) * (.9 + smooth(0, 8, Math.max(bl - p.x, p.x - br)) * 1.1);
            x = p.x + p.sx * s * .9 + wobT * .12 * s;
            y = Math.cos(ra) * p.r + p.sy * s + wobT * .12 * s;
            z = Math.sin(ra) * p.r + p.sz * s;
        } else {
            const ca = K * p.x + p.a + phase + t * .05 * p.sp;
            const s = p.cs;
            const cx = p.x + p.sx * s * .9 + wobT * .12 * s,
                cy = Math.cos(ca) * p.r + p.sy * s + wobT * .12 * s,
                cz = Math.sin(ca) * p.r + p.sz * s;
            let hx, hy, hz;
            if (p.tKind === 'strand') {
                const ha = K * p.tx + p.ta + phase;
                hx = p.tx;
                hy = Math.cos(ha) * p.tr;
                hz = Math.sin(ha) * p.tr;
            } else {
                const ha = K * p.tx + phase;
                hx = p.tx;
                hy = Math.cos(ha) * p.tr;
                hz = Math.sin(ha) * p.tr;
            }
            const k = A * A * (3 - 2 * A);
            const lift = Math.sin(Math.PI * k) * .9;
            x = lerp(cx, hx, k);
            y = lerp(cy, hy, k) + lift * p.sy;
            z = lerp(cz, hz, k) + lift;
            ang = ca;
        }
        const tw = p.kind === 'cloud' ? lerp(.75 + .45 * Math.sin(t * 2.2 * p.sp + p.ph), 1, A) : 1;
        dummy.position.set(x, y, z);
        dummy.scale.setScalar(p.s * tw);
        dummy.rotation.set(ang * .3, ang, p.ph + t * .2 * (1 - A));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);

        const v = (A > .15 && A < .7) ? .35 * (1 - Math.abs(A - .42) / .28) : 0,
            j = i * 3;
        for (let c = 0; c < 3; c++) {
            const base = lerp(blueC[j + c], goldC[j + c], A);
            col[j + c] = lerp(base, [C.v.r, C.v.g, C.v.b][c], v);
        }
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
}

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), .55, .45, .42);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const ov = $('ov'),
    o = ov.getContext('2d');
let DPR = 1,
    vign;

function resize() {
    W = innerWidth;
    H = innerHeight;
    renderer.setSize(W, H, false);
    composer.setSize(W, H);
    camera.aspect = W / H;
    const halfW = 12.3,
        dist = halfW / (Math.tan(THREE.MathUtils.degToRad(17.5)) * camera.aspect);
    camera.position.set(.6, .9, Math.max(dist, 16));
    camera.lookAt(.6, .2, 0);
    camera.updateProjectionMatrix();
    DPR = Math.min(devicePixelRatio, 2);
    ov.width = W * DPR;
    ov.height = H * DPR;
    o.setTransform(DPR, 0, 0, DPR, 0, 0);
    vign = o.createRadialGradient(W * .52, H * .44, 150, W * .52, H * .48, Math.max(W, H) * .6);
    vign.addColorStop(0, 'rgba(0,0,0,0)');
    vign.addColorStop(.55, 'rgba(0,0,0,0.2)');
    vign.addColorStop(1, 'rgba(0,0,0,0.82)');
}
addEventListener('resize', resize);
resize();

const nodes = [
    [1.4, 0, '778.5 n'],
    [-1.0, 0, '83.1 n'],
    [2.2, 1, '147.1 n'],
    [4.9, 0, '1188 n'],
    [6.9, 1, '3348.1 n'],
    [8.6, 0, '742.9 n'],
    [3.0, 1, '2147.1 n']
].map(([x, s, label]) => ({
    x,
    s,
    label,
    br: true
}));
const links = [
    [0, 1],
    [0, 2],
    [0, 3],
    [0, 4],
    [0, 5],
    [1, 3],
    [1, 4],
    [1, 5],
    [2, 5],
    [3, 4],
    [1, 6]
];
const label = () => (Math.random() * 4000 + 40).toFixed(1) + ' n';
let prev = [1, 0];
[-2.6, -4.0, -5.3, -6.8, -8.1, -9.6, -10.9, -12.4].forEach((x, k) => {
    const id = nodes.push({
        x,
        s: k % 2,
        label: label(),
        br: k % 2 === 0
    }) - 1;
    links.push([prev[0], id]);
    if (Math.random() < .8) links.push([prev[1], id]);
    prev = [id, prev[0]];
});
prev = [5, 4];
[10.1, 11.5].forEach((x, k) => {
    const id = nodes.push({
        x,
        s: (k + 1) % 2,
        label: label(),
        br: true
    }) - 1;
    links.push([prev[0], id], [prev[1], id]);
    prev = [id, prev[0]];
});
const marks = [];
for (let i = 0; i < 20; i++) {
    let k;
    do {
        k = (Math.random() * P.length) | 0;
    } while (P[k].kind !== 'cloud' || P[k].x > -2);
    marks.push(k);
}
const m4 = new THREE.Matrix4(),
    v3 = new THREE.Vector3();

function toScreen(vec) {
    vec.applyMatrix4(helix.matrixWorld).project(camera);
    return {
        x: (vec.x * .5 + .5) * W,
        y: (-vec.y * .5 + .5) * H,
        z: vec.z
    };
}

function bracket(x, y, s, c) {
    o.strokeStyle = c;
    o.lineWidth = 2;
    const l = s * .45;
    o.beginPath();
    o.moveTo(x - s, y - s + l);
    o.lineTo(x - s, y - s);
    o.lineTo(x - s + l, y - s);
    o.moveTo(x + s - l, y - s);
    o.lineTo(x + s, y - s);
    o.lineTo(x + s, y - s + l);
    o.moveTo(x + s, y + s - l);
    o.lineTo(x + s, y + s);
    o.lineTo(x + s - l, y + s);
    o.moveTo(x - s + l, y + s);
    o.lineTo(x - s, y + s);
    o.lineTo(x - s, y + s - l);
    o.stroke();
}

function target(x, y) {
    o.strokeStyle = '#d99a26';
    o.lineWidth = 1.6;
    o.beginPath();
    o.arc(x, y, 9, 0, Math.PI * 2);
    o.stroke();
    o.beginPath();
    o.moveTo(x - 18, y);
    o.lineTo(x - 11, y);
    o.moveTo(x + 11, y);
    o.lineTo(x + 18, y);
    o.moveTo(x, y - 18);
    o.lineTo(x, y - 11);
    o.moveTo(x, y + 11);
    o.lineTo(x, y + 18);
    o.stroke();
    o.fillStyle = '#d99a26';
    o.fillRect(x - 2, y - 2, 4, 4);
}

function drawOverlay(t, e) {
    o.clearRect(0, 0, W, H);
    o.fillStyle = vign;
    o.fillRect(0, 0, W, H);
    const GX0 = PAD,
        GX1 = W - PAD,
        GY0 = 136,
        GY1 = H - BOTTOM_H - 16,
        CELL = 59;
    o.strokeStyle = 'rgba(190,210,230,0.07)';
    o.lineWidth = 1;
    o.beginPath();
    for (let x = GX0; x <= GX1; x += CELL) {
        o.moveTo(x + .5, GY0);
        o.lineTo(x + .5, GY1);
    }
    for (let y = GY0; y <= GY1; y += CELL) {
        o.moveTo(GX0, y + .5);
        o.lineTo(GX1, y + .5);
    }
    o.stroke();
    o.fillStyle = 'rgba(200,215,230,0.18)';
    for (let x = GX0; x <= GX1; x += CELL)
        for (let y = GY0; y <= GY1; y += CELL) o.fillRect(x - 2, y, 5, 1);
    o.fillStyle = '#2e3a48';
    o.fillRect(GX0, GY1, GX1 - GX0, 2);
    const g0 = W * .36,
        gw = lerp(W * .224, GX1 - g0, e);
    o.fillStyle = '#d99a26';
    o.fillRect(g0, GY1 - 1, gw, 4);
    o.fillStyle = '#2e3a48';
    o.fillRect(GX0, GY1 + 4, GX1 - GX0, 1);
    helix.updateMatrixWorld();
    const {
        bl,
        br
    } = bounds(e);
    const edge = x => Math.min(GX1 - 24, Math.max(GX0 + 24, toScreen(new THREE.Vector3(x, 0, 0)).x));
    const d1 = edge(bl),
        d2 = edge(br);
    o.setLineDash([6, 6]);
    o.strokeStyle = 'rgba(200,215,230,0.35)';
    o.lineWidth = 1.2;
    [d1, d2].forEach(x => {
        o.beginPath();
        o.moveTo(x, GY0 + 10);
        o.lineTo(x, GY1 - 10);
        o.stroke();
    });
    o.setLineDash([]);
    o.fillStyle = 'rgba(242,178,51,0.025)';
    o.fillRect(d1, GY0 + 10, d2 - d1, GY1 - GY0 - 20);
    target(d1, GY0 + 10);
    target(d2, GY0 + 10);
    target(d1, GY1 - 74);
    target(d2, GY1 - 74);
    o.fillStyle = 'rgba(210,220,230,.6)';
    o.font = '14px "Share Tech Mono"';
    o.fillText('_778.5 n', W * .6125, GY0 + 44);

    const visOf = x => e >= 1 ? 1 : smooth(bl - 1.6, bl - .3, x) * (1 - smooth(br + .3, br + 1.6, x));
    nodes.forEach(n => {
        const a = K * n.x + n.s * Math.PI + t * .22;
        n.scr = toScreen(new THREE.Vector3(n.x, Math.cos(a) * R, Math.sin(a) * R));
        n.v = visOf(n.x);
    });
    o.lineWidth = 1.3;
    links.forEach(([a, b]) => {
        const A = nodes[a],
            B = nodes[b],
            v = Math.min(A.v, B.v);
        if (v <= 0) return;
        const from = A.v >= B.v ? A : B,
            to = from === A ? B : A,
            k = smooth(0, 1, v);
        o.strokeStyle = `rgba(235,240,248,${.55 * Math.min(1, v * 1.5)})`;
        o.beginPath();
        o.moveTo(from.scr.x, from.scr.y);
        o.lineTo(lerp(from.scr.x, to.scr.x, k), lerp(from.scr.y, to.scr.y, k));
        o.stroke();
    });
    nodes.forEach((n, i) => {
        if (n.v <= .02) return;
        o.globalAlpha = n.v;
        o.fillStyle = '#fff';
        o.fillRect(n.scr.x - 3, n.scr.y - 3, 6, 6);
        if (n.br) bracket(n.scr.x, n.scr.y, (i === 0 ? 20 : 15) * (1.6 - .6 * n.v), 'rgba(255,255,255,.92)');
        o.fillStyle = 'rgba(240,244,250,.9)';
        o.font = '13px "Share Tech Mono"';
        o.fillText(n.label, n.scr.x + 24, n.scr.y + (i % 2 ? 22 : -10));
        o.globalAlpha = 1;
    });
    const ma = 1 - smooth(.55, .85, e);
    if (ma > 0) {
        o.strokeStyle = `rgba(255,255,255,${.85 * ma})`;
        o.lineWidth = 1.3;
        marks.forEach((k, j) => {
            mesh.getMatrixAt(k, m4);
            v3.setFromMatrixPosition(m4);
            const s = toScreen(v3);
            if (s.z > 1) return;
            const sz = 4 + (j % 3) * 1.5;
            o.strokeRect(s.x - sz, s.y - sz, sz * 2, sz * 2);
        });
    }
}

let t0 = 0,
    doneAt = null,
    swapped = false,
    sysTick = 0,
    flash = 0;
const fmt = v => v.toFixed(1);

function restart() {
    t0 = clock.getElapsedTime();
    doneAt = null;
    swapped = false;
    clearTimeout(completionTimer);
    document.body.classList.remove('done');
    $('bottom').classList.remove('gone');
    $('done').classList.remove('show');
    $('doneT').textContent = '';
    for (let i = 0; i < cells.length; i++) cells[i] = pickCell(i, 0);
}

function updateHUD(prog, e, t) {
    const pct = START + (100 - START) * e;
    $('vRD').textContent = fmt(pct) + '%';
    const dc = lerp(33.5, 100, smooth(0, .92, e)),
        dn = lerp(55.3, 100, smooth(0, .96, e));
    $('vDC').textContent = fmt(dc) + '%';
    $('vDN').textContent = fmt(dn) + '%';
    segFill('sRD', pct);
    segFill('sDC', dc);
    segFill('sDN', dn);
    const p1 = lerp(81.9, 100, e),
        p2 = lerp(92.3, 100, e);
    $('pb1').style.width = p1 + '%';
    $('pb2').style.width = p2 + '%';
    $('pv1').textContent = fmt(p1) + ' %';
    $('pv2').textContent = fmt(p2) + ' %';

    modEls.forEach((m, k) => {
        const g = +m.dataset.g,
            f = clamp01(e * 1.25 - k * .04);
        m.querySelector('.f1').style.width = lerp(g, 1, f) * 150 + 'px';
        m.querySelector('.f2').style.width = lerp(g * .5, 1, clamp01(f * 1.1 - .05)) * 110 + 'px';
        m.querySelector('.f3').style.width = lerp(g * .6, 1, clamp01(f - .08)) * 150 + 'px';
        m.querySelectorAll('.arc').forEach((a, j) => a.setAttribute('stroke-dasharray', `${CIRC * clamp01(f * 1.05 - j * .05)} ${CIRC}`));
        m.classList.toggle('ok', f >= 1);
    });
    $('sysP').textContent = Math.floor(e * 100) + '%';
    if (t - sysTick > .16) {
        sysTick = t;
        for (let k = 0; k < 16; k++) {
            const i = (Math.random() * cells.length) | 0;
            cells[i] = pickCell(i, e);
        }
        if (e >= 1)
            for (let i = 0; i < cells.length; i++)
                if (!cells[i]) cells[i] = '#f2b233';
        drawSys();
    }
}

function showDone(t) {
    $('bottom').classList.add('gone');
    completionTimer = setTimeout(() => $('done').classList.add('show'), 650);
    $('mNodes').textContent = P.length.toLocaleString('en-GB');
    $('mTime').textContent = '00:' + (DURATION).toFixed(1).padStart(4, '0');
    const target = 'DNA MODEL COMPLETED',
        el = $('doneT'),
        chars = 'ACGT0123456789#/<>';
    const startT = performance.now() + 700;
    (function tick() {
        const k = (performance.now() - startT) / 900;
        if (k < 0) {
            requestAnimationFrame(tick);
            return;
        }
        let out = '';
        for (let i = 0; i < target.length; i++) {
            const ch = target[i];
            if (ch === ' ') out += ' ';
            else if (i / target.length < k) out += ch;
            else if (i / target.length < k + .25) out += chars[(Math.random() * chars.length) | 0];
        }
        el.innerHTML = out.replace('DNA', '<em>DNA</em>');
        if (k < 1.3 && swapped) requestAnimationFrame(tick);
    })();
}

const clock = new THREE.Clock();
restart();

function renderFrame() {
    const t = clock.getElapsedTime();
    const prog = clamp01((t - t0 - DELAY) / DURATION);
    const e = ease(prog);

    if (prog >= 1 && doneAt === null) {
        doneAt = t;
        flash = 1;
        document.body.classList.add('done');
    }
    if (doneAt !== null && !swapped && t - doneAt >= HOLD) {
        swapped = true;
        showDone(t);
    }

    place(t, e);
    helix.rotation.y = Math.sin(t * .12) * .04;
    flash *= .96;
    bloom.strength = .55 + flash * .7;
    composer.render();
    drawOverlay(t, e);
    updateHUD(prog, e, t);
    spinEls.forEach((el, i) => el.style.transform = `rotate(${(t * (i % 2 ? -50 : 70)) % 360}deg)`);
}

function loop() {
    loopFrame = 0;
    renderFrame();
    loopFrame = requestAnimationFrame(loop);
}

function setIdleMode(idle) {
    if (idle === idleMode) return;
    idleMode = idle;
    if (idleMode) {
        restart();
        renderFrame();
    }
}

window.addEventListener('message', event => {
    if (event.source !== window.parent || !event.data || event.data.type !== 'local-agent-idle') return;
    setIdleMode(event.data.idle === true);
});

document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        cancelAnimationFrame(loopFrame);
        loopFrame = 0;
    } else if (!loopFrame) {
        loopFrame = requestAnimationFrame(loop);
    }
});

renderFrame();
loopFrame = requestAnimationFrame(loop);