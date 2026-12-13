// Общая 3D-модель стилбокса для сайта (site3d.js) и роликов Telegram (scripts/render-box.mjs).
// Настоящий корпус: скруглённые углы, фаска по краю, обложка на лице и обороте, глянцевый металл в цвет обложки.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

// размеры в условных единицах: ширина обложки = 2
const W = 2, H = 3, D = 0.2, R = 0.04, BT = 0.035, BS = 0.035;
const FOV = 24, TAN = Math.tan((FOV / 2) * Math.PI / 180);

function rrect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, 1.5 * Math.PI);
  return s;
}

// основной цвет обложки: корзины по оттенку, вес = насыщенность * яркость
function dominant(img) {
  const c = document.createElement("canvas"); c.width = c.height = 32;
  const g = c.getContext("2d"); g.drawImage(img, 0, 0, 32, 32);
  const d = g.getImageData(0, 0, 32, 32).data; // для чужих картинок без разрешения бросит SecurityError
  const B = Array.from({ length: 12 }, () => [0, 0, 0, 0]);
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    const r = d[i], gg = d[i + 1], b = d[i + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    let h = 0;
    if (mx !== mn) h = mx === r ? ((gg - b) / (mx - mn) + 6) % 6 : mx === gg ? (b - r) / (mx - mn) + 2 : (r - gg) / (mx - mn) + 4;
    const w = (mx ? (mx - mn) / mx : 0) * (mx / 255) + 0.02, k = Math.floor(h * 2) % 12;
    B[k][0] += r * w; B[k][1] += gg * w; B[k][2] += b * w; B[k][3] += w;
  }
  const best = B.reduce((a, c) => (c[3] > a[3] ? c : a));
  if (!best[3]) return new THREE.Color(0.3, 0.3, 0.35);
  return new THREE.Color(best[0] / best[3] / 255, best[1] / best[3] / 255, best[2] / best[3] / 255);
}

// Карта высот для «рельефа» по картинке обложки. Настоящего тиснения программа не знает, поэтому:
//   "lum"  : выше там, где светлее (крупный рельеф: фигуры и надписи вырастают из фона)
//   "edge" : выше на контурах и мелких деталях (рельефные буквы и линии)
function reliefMap(cover, type) {
  const w = cover.width, h = cover.height;
  const src = cover.getContext("2d").getImageData(0, 0, w, h).data;
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) gray[i] = (0.299 * src[i * 4] + 0.587 * src[i * 4 + 1] + 0.114 * src[i * 4 + 2]) / 255;
  const out = new Float32Array(w * h);
  if (type === "lum") {
    out.set(gray);
  } else {
    // контуры = исходная яркость минус размытая (простой высокочастотный фильтр через интегральную картинку)
    const rad = 4, I = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += gray[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; } }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - rad), x1 = Math.min(w, x + rad + 1), y0 = Math.max(0, y - rad), y1 = Math.min(h, y + rad + 1);
      const m = (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      out[y * w + x] = 0.5 + (gray[y * w + x] - m) * 2.2;
    }
  }
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"), id = g.createImageData(w, h);
  for (let i = 0; i < w * h; i++) { const v = Math.max(0, Math.min(255, out[i] * 255)); id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
  g.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8;
  return t;
}

export function createStudio(opts = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: !!opts.preserve });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  const key = new THREE.DirectionalLight(0xffffff, 1.1);
  key.position.set(-2, 3, 4);
  scene.add(key);
  const cam = new THREE.PerspectiveCamera(FOV, 2 / 3, 0.1, 50);

  // корпус: плоские торцы под обложку (лицо и оборот), скруглённая фаска по краю
  const sw = W - 2 * BS, sh = H - 2 * BS, depth = D - 2 * BT;
  const geo = new THREE.ExtrudeGeometry(rrect(sw, sh, R), { depth, bevelEnabled: true, bevelThickness: BT, bevelSize: BS, bevelSegments: 6, curveSegments: 14 });
  geo.translate(0, 0, -depth / 2);
  {
    const g0 = geo.groups[0], pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = g0.start; i < g0.start + g0.count; i++) {
      let u = (pos.getX(i) + sw / 2) / sw;
      const v = (pos.getY(i) + sh / 2) / sh;
      if (pos.getZ(i) < 0) u = 1 - u; // оборот смотрится «изнутри», картинку отзеркаливаем
      uv.setXY(i, u, v);
    }
  }
  const cap = new THREE.MeshPhysicalMaterial({ roughness: 0.5, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: 0.45, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.4 });
  const side = new THREE.MeshStandardMaterial({ metalness: 0.85, roughness: 0.3, envMapIntensity: 1.3 });
  const mesh = new THREE.Mesh(geo, [cap, side]);
  scene.add(mesh);

  return {
    canvas: renderer.domElement,
    // w, h: размер картинки в пикселях; viewH: сколько единиц высоты видно в кадре (3 = ровно по высоте обложки)
    setView(w, h, viewH, pixelRatio = 1) {
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(w / pixelRatio, h / pixelRatio, false);
      cam.aspect = w / h;
      cam.position.set(0, 0, viewH / 2 / TAN);
      cam.updateProjectionMatrix();
    },
    // img: загруженная картинка (может бросить исключение, если чужой сервер не разрешает читать пиксели) или null
    prepare(img, { bg = "#14161c", grad = ["#3a6a4a", "#10241a"], relief = "lum", reliefScale = 6 } = {}) {
      const c = document.createElement("canvas"); c.width = 512; c.height = 768;
      const g = c.getContext("2d");
      let sideColor;
      if (img) {
        sideColor = dominant(img);
        g.fillStyle = bg; g.fillRect(0, 0, 512, 768);
        // настоящие размеры файла: img.width у элемента на странице растянут стилями до пропорций коробки
        const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
        const s = Math.min(512 / iw, 768 / ih), w = iw * s, h = ih * s;
        g.drawImage(img, (512 - w) / 2, (768 - h) / 2, w, h);
      } else {
        const gr = g.createLinearGradient(0, 0, 512, 768); gr.addColorStop(0, grad[0]); gr.addColorStop(1, grad[1]);
        g.fillStyle = gr; g.fillRect(0, 0, 512, 768);
        sideColor = new THREE.Color(grad[0]);
      }
      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
      const bump = relief && img ? reliefMap(c, relief) : null;
      return { map, side: sideColor, bump, bumpScale: reliefScale };
    },
    draw(p, angleDeg) {
      cap.map = p.map; cap.emissiveMap = p.map;
      if (!!cap.bumpMap !== !!p.bump) cap.needsUpdate = true;
      cap.bumpMap = p.bump || null; cap.bumpScale = p.bumpScale || 0;
      side.color.copy(p.side).multiplyScalar(1.1);
      mesh.rotation.y = (angleDeg * Math.PI) / 180;
      renderer.render(scene, cam);
    },
    release(p) { if (p && p.map) p.map.dispose(); if (p && p.bump) p.bump.dispose(); },
  };
}
