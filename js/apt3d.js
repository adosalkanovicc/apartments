// ------------------------------------------------------------
// 3D APARTMENT VIEW (bird's-eye) — Three.js
// Everything is built automatically from APT_TYPES (rooms + doors):
// walls, windows, floors, balcony railings and furniture.
// ------------------------------------------------------------

const Apt3D = (() => {
  const WALL_H = 2.3;   // height of the cut-away walls (m)
  const T_INT = 0.06;   // half the thickness of an interior wall
  const T_EXT = 0.18;   // thickness of an exterior wall
  const INSET = 0.16;   // gap between furniture and walls

  let renderer, scene, camera, controls, root, host, ro;
  let raf = 0, running = false, labels = [], labelsOn = true, camTween = null, frame = null;

  // ---------- materials and textures ----------
  const mats = {};
  const mat = (color, o = {}) => {
    const key = color + JSON.stringify(o);
    return mats[key] || (mats[key] = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o }));
  };
  const glass = () => mat('#bcd6e0', { transparent: true, opacity: 0.35, roughness: 0.05, depthWrite: false });

  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  const texCache = {};
  function canvasTex(key, draw) {
    if (texCache[key]) return texCache[key];
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    seed = 7;
    draw(c.getContext('2d'), 512);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 8;
    return (texCache[key] = t);
  }

  const TEX = {
    wood: () => canvasTex('wood', (g, s) => {
      const rows = 8, rh = s / rows;
      for (let r = 0; r < rows; r++) {
        let x = -rnd() * s * 0.5;
        while (x < s) {
          const len = s * (0.35 + rnd() * 0.4);
          const l = 62 + rnd() * 10;
          g.fillStyle = `hsl(30, 38%, ${l}%)`;
          g.fillRect(x, r * rh, len, rh);
          g.strokeStyle = 'rgba(90,60,35,.10)';
          for (let k = 0; k < 6; k++) {
            g.beginPath();
            const yy = r * rh + rnd() * rh;
            g.moveTo(x, yy); g.bezierCurveTo(x + len * 0.3, yy + 3, x + len * 0.6, yy - 3, x + len, yy);
            g.stroke();
          }
          g.fillStyle = 'rgba(70,45,25,.35)';
          g.fillRect(x, r * rh, 2, rh);
          x += len;
        }
        g.fillStyle = 'rgba(70,45,25,.3)';
        g.fillRect(0, r * rh, s, 2);
      }
    }),
    tile: () => canvasTex('tile', (g, s) => {
      const n = 4, ts = s / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        g.fillStyle = `hsl(195, 6%, ${88 + rnd() * 4}%)`;
        g.fillRect(i * ts, j * ts, ts, ts);
      }
      g.fillStyle = '#b9c0c1';
      for (let i = 0; i <= n; i++) { g.fillRect(i * ts - 2, 0, 4, s); g.fillRect(0, i * ts - 2, s, 4); }
    }),
    stone: () => canvasTex('stone', (g, s) => {
      const n = 2, ts = s / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        g.fillStyle = `hsl(36, 18%, ${86 + rnd() * 4}%)`;
        g.fillRect(i * ts, j * ts, ts, ts);
      }
      g.fillStyle = 'rgba(120,105,85,.35)';
      for (let i = 0; i <= n; i++) { g.fillRect(i * ts - 2, 0, 4, s); g.fillRect(0, i * ts - 2, s, 4); }
    }),
    deck: () => canvasTex('deck', (g, s) => {
      const n = 6, w = s / n;
      for (let i = 0; i < n; i++) {
        g.fillStyle = `hsl(25, 28%, ${40 + rnd() * 8}%)`;
        g.fillRect(i * w, 0, w - 6, s);
        g.fillStyle = 'rgba(0,0,0,.25)';
        g.fillRect(i * w + w - 6, 0, 6, s);
      }
    }),
  };

  function floorTexFor(name) {
    if (/Bathroom|WC/.test(name)) return [TEX.tile(), 1.2];
    if (/Balcony|Loggia/.test(name)) return [TEX.deck(), 1.2];
    if (/Hallway|Storage|closet|^Kitchen/.test(name)) return [TEX.stone(), 1.2];
    return [TEX.wood(), 2.4];
  }

  // ---------- geometry helpers ----------
  function box(g, w, h, d, color, x, y, z, o) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), color.isMaterial || Array.isArray(color) ? color : mat(color, o));
    m.position.set(x, y + h / 2, z);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  }
  function cyl(g, r1, r2, h, color, x, y, z) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 24), mat(color));
    m.position.set(x, y + h / 2, z);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  }
  function ball(g, r, color, x, y, z) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat(color));
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
    return m;
  }

  // ---------- furniture (local space: back towards -z, centred at 0) ----------
  const F = {
    kitchen(W) {
      const g = new THREE.Group();
      const fw = W >= 1.8 ? 0.62 : 0;
      const rw = W - fw, rx = -W / 2 + rw / 2;
      box(g, rw, 0.86, 0.6, '#efebe4', rx, 0, 0);
      box(g, rw + 0.02, 0.04, 0.63, '#2f3431', rx, 0.86, 0);
      box(g, 0.5, 0.02, 0.38, '#c9ccc9', -W / 2 + rw * 0.32, 0.9, 0);
      box(g, 0.56, 0.015, 0.46, '#151716', -W / 2 + rw * 0.74, 0.9, 0);
      if (fw) box(g, fw, 1.95, 0.62, '#dcdcd8', W / 2 - fw / 2, 0, 0);
      return g;
    },
    lounge(W) {
      const g = new THREE.Group();
      const sw = W - 0.1, D = 2.0;
      const sz = -D / 2 + 0.45;
      box(g, sw, 0.4, 0.9, '#7f8f87', 0, 0, sz);
      box(g, sw, 0.42, 0.2, '#74837b', 0, 0.4, -D / 2 + 0.1);
      box(g, 0.18, 0.24, 0.9, '#74837b', -sw / 2 + 0.09, 0.4, sz);
      box(g, 0.18, 0.24, 0.9, '#74837b', sw / 2 - 0.09, 0.4, sz);
      const cw = (sw - 0.4) / 2;
      box(g, cw, 0.12, 0.62, '#98a79f', -cw / 2 - 0.01, 0.4, sz + 0.1);
      box(g, cw, 0.12, 0.62, '#98a79f', cw / 2 + 0.01, 0.4, sz + 0.1);
      box(g, sw - 0.2, 0.012, 1.3, '#e3d7c3', 0, 0, 0.3);
      box(g, 0.9, 0.36, 0.5, '#a9784e', 0, 0, 0.45);
      box(g, 0.3, 0.02, 0.22, '#e9e4dc', 0.15, 0.36, 0.45);
      return g;
    },
    dining(W) {
      const g = new THREE.Group();
      const tw = W - 0.2, td = 0.85;
      box(g, tw, 0.04, td, '#b98a5e', 0, 0.72, 0);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => box(g, 0.05, 0.72, 0.05, '#7a5a3e', a * (tw / 2 - 0.08), 0, b * (td / 2 - 0.08)));
      const xs = tw > 1.2 ? [-tw / 4, tw / 4] : [0];
      xs.forEach((x) => [-1, 1].forEach((side) => {
        const z = side * (td / 2 + 0.22);
        box(g, 0.42, 0.45, 0.42, '#4a5650', x, 0, z);
        box(g, 0.42, 0.45, 0.05, '#3f4a44', x, 0.45, z + side * 0.19);
      }));
      return g;
    },
    bedSet(bw) {
      const g = new THREE.Group();
      const D = 2.15, bz = -D / 2 + 1.05;
      box(g, bw + 0.1, 0.28, 2.1, '#b08d6a', 0, 0, bz);
      box(g, bw, 0.2, 1.98, '#f7f5f0', 0, 0.28, bz);
      box(g, bw + 0.04, 0.07, 1.3, '#93a89c', 0, 0.46, bz + 0.33);
      box(g, bw / 2 - 0.12, 0.12, 0.38, '#ffffff', -bw / 4, 0.48, -D / 2 + 0.35);
      box(g, bw / 2 - 0.12, 0.12, 0.38, '#ffffff', bw / 4, 0.48, -D / 2 + 0.35);
      box(g, bw + 0.14, 1.0, 0.08, '#6f5b49', 0, 0, -D / 2 + 0.04);
      [-1, 1].forEach((s) => {
        const x = s * (bw / 2 + 0.3);
        box(g, 0.42, 0.48, 0.4, '#c19a70', x, 0, -D / 2 + 0.22);
        cyl(g, 0.08, 0.1, 0.28, '#f1e6cf', x, 0.48, -D / 2 + 0.22);
      });
      return g;
    },
    wardrobe(W) {
      const g = new THREE.Group();
      box(g, W, 2.0, 0.6, '#e9e4dc', 0, 0, 0);
      const doors = Math.max(2, Math.round(W / 0.6));
      for (let i = 1; i < doors; i++) box(g, 0.01, 1.9, 0.01, '#bdb5a8', -W / 2 + (W / doors) * i, 0.05, 0.3);
      return g;
    },
    desk() {
      const g = new THREE.Group();
      box(g, 1.2, 0.04, 0.6, '#c9a57c', 0, 0.72, 0);
      box(g, 0.04, 0.72, 0.56, '#2f3431', -0.56, 0, 0);
      box(g, 0.04, 0.72, 0.56, '#2f3431', 0.56, 0, 0);
      box(g, 0.45, 0.45, 0.45, '#4a5650', 0, 0, 0.45);
      box(g, 0.5, 0.3, 0.03, '#1d2120', 0, 0.76, -0.15);
      return g;
    },
    tub() {
      const g = new THREE.Group();
      box(g, 1.6, 0.55, 0.72, '#f4f4f2', 0, 0, 0);
      box(g, 1.42, 0.02, 0.54, '#a9c9d6', 0, 0.52, 0);
      return g;
    },
    shower() {
      const g = new THREE.Group();
      box(g, 0.9, 0.06, 0.9, '#f0f0ee', 0, 0, 0);
      box(g, 0.9, 1.9, 0.02, glass(), 0, 0.06, 0.44);
      cyl(g, 0.1, 0.1, 0.02, '#9aa3a6', 0, 1.9, -0.3);
      return g;
    },
    toilet() {
      const g = new THREE.Group();
      box(g, 0.38, 0.4, 0.18, '#f6f6f4', 0, 0.3, -0.25);
      cyl(g, 0.19, 0.16, 0.4, '#f6f6f4', 0, 0, 0.06);
      return g;
    },
    vanity(W = 0.8) {
      const g = new THREE.Group();
      box(g, W, 0.8, 0.46, '#cdb79a', 0, 0, 0);
      box(g, W - 0.3, 0.08, 0.36, '#ffffff', 0, 0.8, 0.02);
      box(g, W - 0.2, 0.7, 0.02, '#cfe0e6', 0, 1.1, -0.22);
      return g;
    },
    cabinet(W) {
      const g = new THREE.Group();
      box(g, W, 0.9, 0.35, '#e9e4dc', 0, 0, 0);
      return g;
    },
    shelves(W) {
      const g = new THREE.Group();
      box(g, W, 1.9, 0.45, '#d8cdbd', 0, 0, 0);
      const cols = ['#8fa39a', '#c19a70', '#e3d7c3', '#6f5b49'];
      for (let i = 0; i < Math.floor(W / 0.35); i++) box(g, 0.25, 0.25, 0.3, cols[i % 4], -W / 2 + 0.2 + i * 0.35, 1.9, 0.02);
      return g;
    },
    balconySet() {
      const g = new THREE.Group();
      cyl(g, 0.3, 0.3, 0.03, '#2f3431', 0, 0.68, 0);
      cyl(g, 0.03, 0.03, 0.68, '#2f3431', 0, 0, 0);
      [-0.6, 0.6].forEach((x) => {
        box(g, 0.45, 0.42, 0.45, '#c9a57c', x, 0, 0);
        box(g, 0.45, 0.4, 0.05, '#b08d6a', x, 0.42, -0.2);
      });
      return g;
    },
    planter(W) {
      const g = new THREE.Group();
      box(g, W, 0.4, 0.32, '#7b6a5a', 0, 0, 0);
      for (let i = 0; i < Math.max(2, Math.round(W / 0.25)); i++) ball(g, 0.16, i % 2 ? '#5f7d58' : '#6f8f66', -W / 2 + 0.15 + i * 0.25, 0.5, 0);
      return g;
    },
    plant() {
      const g = new THREE.Group();
      cyl(g, 0.17, 0.13, 0.38, '#d9cfc1', 0, 0, 0);
      ball(g, 0.3, '#5f7d58', 0, 0.72, 0);
      ball(g, 0.2, '#6f8f66', 0.12, 0.95, 0.06);
      return g;
    },
  };

  // ---------- furniture placement ----------
  const overlap = (a, b) => Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.z - b.z) * 2 < a.d + b.d;

  function wallCand(r, W, D, side, pos) {
    const horiz = side === 'top' || side === 'bottom';
    const along = horiz ? r.w : r.d;
    if (W > along + 0.001 || D > (horiz ? r.d : r.w)) return null;
    const off = pos === 'start' ? W / 2 : pos === 'end' ? along - W / 2 : along / 2;
    if (side === 'top') return { x: r.x0 + off, z: r.z0 + D / 2, w: W, d: D, rot: 0 };
    if (side === 'bottom') return { x: r.x0 + off, z: r.z1 - D / 2, w: W, d: D, rot: Math.PI };
    if (side === 'left') return { x: r.x0 + D / 2, z: r.z0 + off, w: D, d: W, rot: Math.PI / 2 };
    return { x: r.x1 - D / 2, z: r.z0 + off, w: D, d: W, rot: -Math.PI / 2 };
  }

  function place(r, build, W, D, sides = ['top', 'right', 'bottom', 'left'], pos = ['start', 'end', 'center']) {
    for (const side of sides) for (const p of pos) {
      const c = wallCand(r, W, D, side, p);
      if (!c || r.reserved.some((o) => overlap(c, o))) continue;
      r.reserved.push(c);
      const g = build();
      g.position.set(c.x, 0, c.z);
      g.rotation.y = c.rot;
      root.add(g);
      return true;
    }
    return false;
  }

  function placeFree(r, build, W, D) {
    const cands = [];
    for (let x = r.x0 + W / 2; x <= r.x1 - W / 2 + 0.001; x += 0.1)
      for (let z = r.z0 + D / 2; z <= r.z1 - D / 2 + 0.001; z += 0.1) cands.push({ x, z, w: W, d: D, rot: 0 });
    // as close to the room centre as possible
    cands.sort((a, b) => Math.hypot(a.x - r.cx, a.z - r.cz) - Math.hypot(b.x - r.cx, b.z - r.cz));
    const c = cands.find((c) => !r.reserved.some((o) => overlap(c, o)));
    if (!c) return false;
    r.reserved.push(c);
    const g = build();
    g.position.set(c.x, 0, c.z);
    root.add(g);
    return true;
  }

  function furnish(name, r) {
    const big = r.w > 4.2 || r.d > 4.2;
    if (/Living/.test(name)) {
      const kw = Math.min(3.0, Math.max(r.w, r.d) * 0.6);
      place(r, () => F.kitchen(kw), kw, 0.62, ['top', 'left', 'right'], ['start', 'end']);
      const lw = big ? 2.3 : 1.9;
      place(r, () => F.lounge(lw), lw, 2.0, ['bottom', 'right', 'left', 'top'], ['end', 'start', 'center']);
      const dw = big ? 1.6 : 1.1;
      placeFree(r, () => F.dining(dw), dw, 1.8) || placeFree(r, () => F.dining(0.9), 0.9, 1.4);
      place(r, F.plant, 0.6, 0.6, ['bottom', 'top', 'left', 'right'], ['start', 'end']);
    } else if (/Bedroom|^Room$/.test(name)) {
      const bw = r.w >= 2.9 && r.d >= 2.9 ? 1.6 : 1.4;
      place(r, () => F.bedSet(bw), bw + 1.0, 2.15, ['top', 'left', 'right', 'bottom'], ['center', 'start', 'end']);
      const ww = Math.min(1.8, Math.max(r.w, r.d) * 0.5);
      place(r, () => F.wardrobe(ww), ww, 0.6, ['right', 'left', 'bottom', 'top'], ['end', 'start', 'center']);
      if (/^Room$/.test(name)) place(r, F.desk, 1.2, 1.0, ['right', 'left', 'bottom'], ['start', 'center', 'end']);
      place(r, F.plant, 0.5, 0.5, ['bottom', 'right', 'left'], ['end', 'start']);
    } else if (/^Kitchen/.test(name)) {
      const kw = Math.min(r.w, 3.0);
      place(r, () => F.kitchen(kw), kw, 0.62, ['top', 'right'], ['start', 'end']);
      placeFree(r, () => F.dining(1.0), 1.0, 1.7);
    } else if (/Bathroom/.test(name)) {
      if (Math.max(r.w, r.d) >= 1.75) place(r, F.tub, 1.6, 0.72, ['top', 'bottom', 'left', 'right'], ['start', 'end']);
      else place(r, F.shower, 0.9, 0.9);
      place(r, F.toilet, 0.42, 0.7, ['top', 'right', 'left', 'bottom'], ['end', 'start']);
      place(r, () => F.vanity(0.8), 0.8, 0.48, ['right', 'left', 'bottom', 'top'], ['center', 'start', 'end']);
    } else if (/WC/.test(name)) {
      place(r, F.toilet, 0.42, 0.7, ['bottom', 'top', 'left', 'right'], ['center', 'start', 'end']);
      place(r, () => F.vanity(0.5), 0.5, 0.48, ['right', 'left', 'top'], ['center', 'start', 'end']);
    } else if (/Hallway/.test(name)) {
      place(r, () => F.cabinet(1.0), 1.0, 0.35, ['left', 'right', 'top', 'bottom'], ['center', 'start', 'end']);
    } else if (/Storage|closet/.test(name)) {
      const sw = Math.max(r.w, r.d) - 0.1;
      place(r, () => F.shelves(sw), sw, 0.45, ['top', 'left', 'bottom', 'right'], ['center']);
    } else if (/Balcony|Loggia/.test(name)) {
      placeFree(r, F.balconySet, 1.6, 0.8);
      place(r, () => F.planter(0.8), 0.8, 0.32, ['left', 'right', 'bottom', 'top'], ['start', 'end']);
    }
  }

  // ---------- room labels ----------
  function label(text, sub) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 150;
    const g = c.getContext('2d');
    g.font = '600 44px Inter, Segoe UI, sans-serif';
    const w = Math.max(g.measureText(text).width, 160) + 70;
    g.fillStyle = 'rgba(255,253,249,.94)';
    g.beginPath();
    g.roundRect ? g.roundRect((512 - w) / 2, 10, w, 128, 40) : g.rect((512 - w) / 2, 10, w, 128);
    g.fill();
    g.fillStyle = '#1f2622';
    g.textAlign = 'center';
    g.fillText(text, 256, 66);
    g.font = '500 36px Inter, Segoe UI, sans-serif';
    g.fillStyle = '#7c837e';
    g.fillText(sub, 256, 114);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    // sizeAttenuation:false = the label keeps the same on-screen size regardless of zoom
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, sizeAttenuation: false }));
    s.scale.set(0.2, 0.0586, 1);
    s.renderOrder = 10;
    return s;
  }

  // ---------- building the apartment ----------
  function build(type) {
    const T = APT_TYPES[type];
    const k = Math.sqrt(T.m2 / (T.w * T.h)); // metres per plan unit
    const W = T.w * k, D = T.h * k;
    const X = (u) => (u - T.w / 2) * k;
    const Z = (u) => (u - T.h / 2) * k;
    labels = [];

    const wallMats = [mat('#f4f1ec'), mat('#f4f1ec'), mat('#2b302d'), mat('#f4f1ec'), mat('#f4f1ec'), mat('#f4f1ec')];

    // floor slab and shadow
    box(root, W + 0.6, 0.25, D + 0.6, '#e6e0d6', 0, -0.25, 0);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.12 }));
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = -0.251;
    sh.receiveShadow = true;
    root.add(sh);

    const roomAt = (px, py) => T.plan.find(([x, y, w, h]) => px > x && px < x + w && py > y && py < y + h);
    const doors = T.doors.map(([x, y, len, o, g]) => ({ o, c: o === 'h' ? y : x, a: o === 'h' ? x : y, b: (o === 'h' ? x : y) + len, glass: !!g }));

    T.plan.forEach(([x, y, w, h, name, m2, balcony]) => {
      // floor
      const [tex, rep] = floorTexFor(name);
      const fg = new THREE.PlaneGeometry(w * k, h * k);
      const uv = fg.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w * k) / rep, (uv.getY(i) * h * k) / rep);
      const fl = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ map: tex, roughness: balcony ? 0.9 : 0.7 }));
      fl.rotation.x = -Math.PI / 2;
      fl.position.set(X(x + w / 2), 0.002, Z(y + h / 2));
      fl.receiveShadow = true;
      root.add(fl);

      // walls: every side of the room, split into segments
      const edges = [
        { o: 'h', c: y, a: x, b: x + w, out: -1 },
        { o: 'h', c: y + h, a: x, b: x + w, out: 1 },
        { o: 'v', c: x, a: y, b: y + h, out: -1 },
        { o: 'v', c: x + w, a: y, b: y + h, out: 1 },
      ];
      edges.forEach((e) => {
        const pts = new Set([e.a, e.b]);
        T.plan.forEach(([rx, ry, rw, rh]) => (e.o === 'h' ? [rx, rx + rw] : [ry, ry + rh]).forEach((p) => p > e.a && p < e.b && pts.add(p)));
        doors.forEach((d) => d.o === e.o && d.c === e.c && [d.a, d.b].forEach((p) => p > e.a && p < e.b && pts.add(p)));
        const ps = [...pts].sort((m, n) => m - n);

        for (let i = 0; i < ps.length - 1; i++) {
          const p = ps[i], q = ps[i + 1], mid = (p + q) / 2, L = (q - p) * k;
          const nb = e.o === 'h' ? roomAt(mid, e.c + e.out * 2) : roomAt(e.c + e.out * 2, mid);
          const door = doors.find((d) => d.o === e.o && d.c === e.c && d.a <= p && d.b >= q);
          const cx = e.o === 'h' ? X(mid) : X(e.c), cz = e.o === 'h' ? Z(e.c) : Z(mid);

          // helper: wall/glass of thickness t, inset into the room
          const seg = (t, h0, h1, material, off = 0, len = L, shift = 0) => {
            const inX = e.o === 'v' ? -e.out * (t / 2 + off) : 0;
            const inZ = e.o === 'h' ? -e.out * (t / 2 + off) : 0;
            const sx = e.o === 'h' ? shift : 0, sz = e.o === 'v' ? shift : 0;
            const m = box(root, e.o === 'h' ? len : t, h1 - h0, e.o === 'h' ? t : len, material, cx + inX + sx, h0, cz + inZ + sz);
            if (e.o === 'v') m.scale.y = 0.999; // avoid z-fighting of the wall tops
            return m;
          };

          if (balcony) {
            if (!nb) { // balcony railing
              seg(0.03, 0, 1.0, glass(), 0.03);
              seg(0.06, 1.0, 1.04, '#3a3f3c', 0.02);
            }
            continue;
          }
          if (door) {
            if (door.glass) { // glass sliding door to the balcony
              seg(0.03, 0, 2.15, glass(), 0);
              seg(0.05, 0, 0.04, '#3a3f3c', 0);
            }
            continue;
          }
          const exterior = !nb || nb[6];
          const t = exterior ? T_EXT : T_INT;
          if (exterior && !nb && L > 1.5) { // window
            const ww = Math.min(1.8, L - 0.6), side = (L - ww) / 2;
            seg(t, 0, WALL_H, wallMats, 0, side, -(ww / 2 + side / 2));
            seg(t, 0, WALL_H, wallMats, 0, side, ww / 2 + side / 2);
            seg(t, 0, 0.85, wallMats, 0, ww, 0);
            seg(0.03, 0.85, 2.15, glass(), t / 2 - 0.015, ww, 0);
          } else {
            seg(t, 0, WALL_H, wallMats);
          }
        }
      });

      // space for furniture (excluding the zones in front of doors)
      const r = { x0: X(x) + INSET, x1: X(x + w) - INSET, z0: Z(y) + INSET, z1: Z(y + h) - INSET, reserved: [] };
      r.w = r.x1 - r.x0; r.d = r.z1 - r.z0; r.cx = (r.x0 + r.x1) / 2; r.cz = (r.z0 + r.z1) / 2;
      doors.forEach((d) => {
        const len = (d.b - d.a) * k + 0.1;
        const mid = (d.a + d.b) / 2;
        const cl = d.glass ? 1.1 : 1.5; // clearance in front of the door
        r.reserved.push(d.o === 'h' ? { x: X(mid), z: Z(d.c), w: len, d: cl } : { x: X(d.c), z: Z(mid), w: cl, d: len });
      });
      furnish(name, r);

      const lb = label(name, `${m2.toFixed(1)} m²`);
      lb.position.set(X(x + w / 2), WALL_H + 0.5, Z(y + h / 2));
      lb.visible = labelsOn;
      labels.push(lb);
      root.add(lb);
    });

    return Math.hypot(W, D); // apartment diagonal, used to frame the camera
  }

  // ---------- scene ----------
  function init(container) {
    host = container;
    if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);

    scene.add(new THREE.HemisphereLight(0xffffff, 0xd8cfc0, 0.75));
    const sun = new THREE.DirectionalLight(0xfff4e2, 1.5);
    sun.position.set(-6, 12, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = 1.2;
    controls.minDistance = 5;
    controls.maxDistance = 30;
    controls.autoRotateSpeed = 0.6;
    controls.addEventListener('start', () => { controls.autoRotate = false; camTween = null; });

    ro = new ResizeObserver(resize);
  }

  function resize() {
    if (!host) return;
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function clear() {
    if (!root) return;
    root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); }
      else if (o.material && !Array.isArray(o.material) && o.material.map && !Object.values(mats).includes(o.material)) o.material.dispose();
    });
    scene.remove(root);
  }

  function loop() {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    if (camTween) {
      camTween.t = Math.min(1, camTween.t + 0.04);
      const e = 1 - Math.pow(1 - camTween.t, 3);
      camera.position.lerpVectors(camTween.from, camTween.to, e);
      if (camTween.t >= 1) camTween = null;
    }
    controls.update();
    renderer.render(scene, camera);
  }

  function viewPos(kind) {
    // distance so the whole apartment fits in view (takes the viewport width into account)
    const L = (frame * 1.08) / (2 * Math.tan((camera.fov * Math.PI) / 360) * Math.min(1.6, camera.aspect));
    if (kind === 'top') return new THREE.Vector3(0, L * 1.05, 0.01);
    return new THREE.Vector3(0.35, 0.95, 0.78).normalize().multiplyScalar(L);
  }

  return {
    supported() {
      try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl'))); }
      catch (e) { return false; }
    },
    show(container, type) {
      if (!renderer) init(container);
      if (renderer.domElement.parentNode !== container) {
        if (host) ro.unobserve(host);
        host = container;
        container.appendChild(renderer.domElement);
      }
      ro.observe(container);
      clear();
      root = new THREE.Group();
      scene.add(root);
      frame = build(type);
      resize();
      controls.target.set(0, 0, 0);
      camera.position.copy(viewPos('angle'));
      camTween = null;
      controls.autoRotate = true;
      if (!running) { running = true; loop(); }
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      if (host) ro.unobserve(host);
    },
    view(kind) {
      controls.autoRotate = false;
      camTween = { from: camera.position.clone(), to: viewPos(kind), t: 0 };
      controls.target.set(0, 0, 0);
    },
    toggleLabels() {
      labelsOn = !labelsOn;
      labels.forEach((l) => (l.visible = labelsOn));
      return labelsOn;
    },
  };
})();
