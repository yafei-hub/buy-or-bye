"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { ProductModel, SunglassShape } from "@/lib/types";

type Pt = [number, number];

type ShapeKind = SunglassShape;

/** 采样椭圆 */
function ellipsePoints(rx: number, ry: number, n = 56): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push([Math.cos(a) * rx, Math.sin(a) * ry]);
  }
  return pts;
}

/** 采样圆角矩形 */
function roundedRectPoints(hx: number, hy: number, r: number, seg = 8): Pt[] {
  const rr = Math.min(r, hx, hy);
  const pts: Pt[] = [];
  const corners: [number, number, number][] = [
    [hx - rr, hy - rr, 0],
    [-(hx - rr), hy - rr, Math.PI / 2],
    [-(hx - rr), -(hy - rr), Math.PI],
    [hx - rr, -(hy - rr), Math.PI * 1.5],
  ];
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= seg; i++) {
      const a = start + (i / seg) * (Math.PI / 2);
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
  }
  return pts;
}

/** 采样闭合三次贝塞尔轮廓 */
function bezierLoop(segments: [Pt, Pt, Pt, Pt][], steps = 14): Pt[] {
  const pts: Pt[] = [];
  for (const [p0, c1, c2, p3] of segments) {
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      const x = mt * mt * mt * p0[0] + 3 * mt * mt * t * c1[0] + 3 * mt * t * t * c2[0] + t * t * t * p3[0];
      const y = mt * mt * mt * p0[1] + 3 * mt * mt * t * c1[1] + 3 * mt * t * t * c2[1] + t * t * t * p3[1];
      pts.push([x, y]);
    }
  }
  return pts;
}

/** 单个镜片的轮廓（以镜片中心为原点；outer = +1 表示外眼角在 +x 侧） */
function lensOutline(shape: ShapeKind, outer: 1 | -1): Pt[] {
  let pts: Pt[];
  switch (shape) {
    case "round":
      pts = ellipsePoints(2.35, 2.35);
      break;
    case "oval":
      pts = ellipsePoints(2.85, 1.8);
      break;
    case "rectangle":
      pts = roundedRectPoints(2.8, 1.5, 0.45);
      break;
    case "oversize":
      pts = roundedRectPoints(3.05, 2.45, 0.75);
      break;
    case "geometric":
      pts = [
        [-2.2, -1.5],
        [-1.9, 1.1],
        [-0.3, 1.85],
        [1.6, 1.5],
        [2.65, -0.1],
        [1.6, -1.65],
        [-0.6, -1.8],
      ];
      break;
    case "browline":
      pts = roundedRectPoints(2.5, 1.8, 1.0);
      break;
    case "cateye":
      pts = bezierLoop([
        [[-2.2, 1.15], [-1.2, 1.6], [1.2, 1.7], [2.9, 2.15]],
        [[2.9, 2.15], [3.3, 1.35], [3.15, 0.3], [2.7, -0.4]],
        [[2.7, -0.4], [2.15, -1.55], [0.9, -1.9], [-0.4, -1.9]],
        [[-0.4, -1.9], [-1.7, -1.9], [-2.5, -0.9], [-2.2, 1.15]],
      ]);
      break;
    case "aviator":
      pts = bezierLoop([
        [[-2.3, 1.3], [-1.5, 1.75], [0.7, 1.8], [2.0, 1.6]],
        [[2.0, 1.6], [2.75, 1.3], [3.05, 0.6], [2.85, -0.25]],
        [[2.85, -0.25], [2.4, -1.5], [0.8, -2.05], [-0.5, -2.0]],
        [[-0.5, -2.0], [-1.75, -1.85], [-2.55, -0.55], [-2.3, 1.3]],
      ]);
      break;
    case "square":
    default:
      pts = roundedRectPoints(2.55, 2.0, 0.55);
      break;
  }
  // 让外眼角朝向 outer 一侧：默认轮廓以 +x 为外眼角
  return outer === 1 ? pts : pts.map(([x, y]) => [-x, y] as Pt);
}

function wrapOutline(): Pt[] {
  return bezierLoop([
    [[-6.5, 0.95], [-5.2, 1.85], [-2.0, 2.15], [0, 2.1]],
    [[0, 2.1], [2.0, 2.15], [5.2, 1.85], [6.5, 0.95]],
    [[6.5, 0.95], [6.9, 0.05], [6.3, -0.95], [5.3, -1.3]],
    [[5.3, -1.3], [3.6, -1.9], [1.6, -2.0], [0, -1.7]],
    [[0, -1.7], [-1.6, -2.0], [-3.6, -1.9], [-5.3, -1.3]],
    [[-5.3, -1.3], [-6.3, -0.95], [-6.9, 0.05], [-6.5, 0.95]],
  ]);
}

function shapeFromPoints(pts: Pt[]): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  return s;
}

function holeFromPoints(pts: Pt[]): THREE.Path {
  const p = new THREE.Path();
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) p.lineTo(pts[i][0], pts[i][1]);
  p.closePath();
  return p;
}

function scalePoints(pts: Pt[], s: number): Pt[] {
  return pts.map(([x, y]) => [x * s, y * s] as Pt);
}

/** 根据商品的外观参数程序化拼出一副 3D 墨镜 */
function buildSunglasses(model: ProductModel): THREE.Group {
  const group = new THREE.Group();
  const shape: ShapeKind = (model.shape ?? "square") as ShapeKind;
  const isMetal = model.frameMaterial === "metal";
  const lensW = model.size?.lensWidth ?? 52;
  const bridge = model.size?.bridge ?? 18;
  const k = lensW / 52; // 以 52mm 镜片为基准缩放
  const frameColor = new THREE.Color(model.frameColor ?? "#17191d");
  const lensColor = new THREE.Color(model.lensColor ?? "#2f342f");

  const frameMat = isMetal
    ? new THREE.MeshStandardMaterial({ color: frameColor, metalness: 0.92, roughness: 0.24, envMapIntensity: 1.25 })
    : new THREE.MeshPhysicalMaterial({ color: frameColor, roughness: 0.3, metalness: 0.0, clearcoat: 0.85, clearcoatRoughness: 0.18, envMapIntensity: 0.9 });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: lensColor,
    transparent: true,
    opacity: Math.min(0.95, Math.max(0.45, model.lensOpacity ?? 0.82)),
    roughness: 0.04,
    metalness: 0.05,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    side: THREE.DoubleSide,
    depthWrite: false,
    envMapIntensity: 1.4,
  });
  const accentMat = new THREE.MeshStandardMaterial({ color: isMetal ? frameColor : new THREE.Color("#d8bd8a"), metalness: 0.9, roughness: 0.28 });

  const frameThick = isMetal ? 1.1 : 1.14; // 外轮廓相对镜片的放大倍率
  const depth = isMetal ? 0.3 : 0.44; // 镜框厚度（Z 方向）
  const bridgeHalf = (bridge / 10 / 2) * 1.0;
  const cx = (lensW / 10 / 2) * 0.92 + bridgeHalf + 0.42;

  if (shape === "wrap") {
    const lensPts = wrapOutline().map(([x, y]) => [x * k, y * k] as Pt);
    const outerPts = lensPts.map(([x, y]) => [x * 1.07, y * 1.1] as Pt);
    // 镜片（单镜面）
    const lensGeom = new THREE.ExtrudeGeometry(shapeFromPoints(lensPts), { depth: 0.12, bevelEnabled: false, curveSegments: 1 });
    lensGeom.translate(0, 0, -0.06);
    const lens = new THREE.Mesh(lensGeom, lensMat);
    // 镜框
    const frameShape = shapeFromPoints(outerPts);
    frameShape.holes.push(holeFromPoints(lensPts));
    const frameGeom = new THREE.ExtrudeGeometry(frameShape, { depth, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 1 });
    frameGeom.translate(0, 0, -depth / 2);
    const frame = new THREE.Mesh(frameGeom, frameMat);
    group.add(lens, frame);
    // 鼻梁上的小桥
    const bridgeGeom = new THREE.CapsuleGeometry(0.2, 1.4 * k, 6, 12);
    const bridgeMesh = new THREE.Mesh(bridgeGeom, frameMat);
    bridgeMesh.rotation.z = Math.PI / 2;
    bridgeMesh.position.set(0, 1.05 * k, 0);
    group.add(bridgeMesh);
  } else {
    for (const outer of [-1, 1] as const) {
      const pts = lensOutline(shape, outer).map(([x, y]) => [x * k, y * k] as Pt);
      const outerPts = scalePoints(pts, frameThick);
      const lensGeom = new THREE.ExtrudeGeometry(shapeFromPoints(pts), { depth: 0.1, bevelEnabled: false, curveSegments: 1 });
      lensGeom.translate(0, 0, -0.05);
      const lens = new THREE.Mesh(lensGeom, lensMat);
      lens.position.x = outer * cx;

      const frameShape = shapeFromPoints(outerPts);
      frameShape.holes.push(holeFromPoints(pts));
      const frameGeom = new THREE.ExtrudeGeometry(frameShape, {
        depth,
        bevelEnabled: true,
        bevelSize: isMetal ? 0.03 : 0.07,
        bevelThickness: isMetal ? 0.03 : 0.07,
        bevelSegments: 2,
        curveSegments: 1,
      });
      frameGeom.translate(0, 0, -depth / 2);
      const frame = new THREE.Mesh(frameGeom, frameMat);
      frame.position.x = outer * cx;

      group.add(lens, frame);

      // 眉线款：加粗上缘
      if (shape === "browline") {
        const barPts = roundedRectPoints(2.85 * k, 0.36 * k, 0.3 * k, 6);
        const barGeom = new THREE.ExtrudeGeometry(shapeFromPoints(barPts), {
          depth: depth + 0.1,
          bevelEnabled: true,
          bevelSize: 0.08,
          bevelThickness: 0.08,
          bevelSegments: 2,
          curveSegments: 1,
        });
        barGeom.translate(0, 0, -(depth + 0.1) / 2);
        const bar = new THREE.Mesh(barGeom, frameMat);
        bar.position.set(outer * cx, 1.62 * k, 0);
        group.add(bar);
        // 眉梁连接处
        if (outer === 1 || outer === -1) {
          const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 14), accentMat);
          rivet.position.set(outer * (cx + 2.4 * k), 1.62 * k, depth / 2 + 0.06);
          group.add(rivet);
        }
      }

      // 铰链铆钉（板材款两枚小圆点）
      if (!isMetal) {
        for (const dy of [0.28, -0.02]) {
          const r = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 16), accentMat);
          r.rotation.x = Math.PI / 2;
          r.position.set(outer * (cx + 2.55 * k), (dy + 0.25) * k, depth / 2 + 0.04);
          group.add(r);
        }
      }
    }

    // 鼻梁：连接左右镜框内侧上缘
    const bridgeStart = new THREE.Vector3(-bridgeHalf - 0.1, 0.62 * k, 0);
    const bridgeEnd = new THREE.Vector3(bridgeHalf + 0.1, 0.62 * k, 0);
    const bridgeCurve = new THREE.CatmullRomCurve3([
      bridgeStart,
      new THREE.Vector3(-bridgeHalf * 0.5, 0.82 * k, 0.02),
      new THREE.Vector3(0, 0.88 * k, 0.03),
      new THREE.Vector3(bridgeHalf * 0.5, 0.82 * k, 0.02),
      bridgeEnd,
    ]);
    const bridgeRadius = isMetal ? 0.09 : 0.2;
    const bridgeMesh = new THREE.Mesh(new THREE.TubeGeometry(bridgeCurve, 24, bridgeRadius, 10, false), frameMat);
    group.add(bridgeMesh);

    // 金属款：鼻托
    if (isMetal) {
      for (const outer of [-1, 1]) {
        const pad = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), new THREE.MeshStandardMaterial({ color: 0xe8dcc4, transparent: true, opacity: 0.8, roughness: 0.4 }));
        pad.scale.set(0.7, 1.2, 0.5);
        pad.position.set(outer * (bridgeHalf * 0.7 + 0.25), -0.55 * k, -0.35);
        group.add(pad);
      }
    }
  }

  // 镜腿：从外眼角铰链向后延伸并微微下弯
  const outerHalf = shape === "wrap" ? 6.95 * k : cx + 2.95 * k;
  const templeLen = 10.5;
  for (const outer of [-1, 1]) {
    const x = outer * (outerHalf - 0.05);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, 0.42 * k, -0.05),
      new THREE.Vector3(x + outer * 0.12, 0.38 * k, -templeLen * 0.45),
      new THREE.Vector3(x + outer * 0.02, 0.22 * k, -templeLen * 0.8),
      new THREE.Vector3(x - outer * 0.18, -0.35 * k, -templeLen * 0.94),
      new THREE.Vector3(x - outer * 0.45, -0.95 * k, -templeLen),
    ]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, isMetal ? 0.075 : 0.15, 10, false), frameMat);
    group.add(tube);
    // 铰链连接块
    const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.52, 0.5), frameMat);
    hinge.position.set(outer * (outerHalf - 0.22), 0.42 * k, -0.16);
    group.add(hinge);
  }

  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = false;
    }
  });
  return group;
}

export default function Sunglasses3D({ model, image, name }: { model: ProductModel; image: string; name: string }) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const resetRef = useRef<(() => void) | null>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.setAttribute("aria-label", `${name} 的 3D 模型，可拖动旋转`);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, mount.clientWidth / Math.max(1, mount.clientHeight), 0.1, 200);
    camera.position.set(0.5, 3.2, 21);

    let envTex: THREE.Texture | null = null;
    let pmrem: THREE.PMREMGenerator | null = null;
    try {
      pmrem = new THREE.PMREMGenerator(renderer);
      envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
    } catch {
      /* 环境贴图失败时仅用灯光 */
    }

    const hemi = new THREE.HemisphereLight(0xffffff, 0xb9c4d4, 0.7);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(7, 12, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -12;
    key.shadow.camera.right = 12;
    key.shadow.camera.top = 10;
    key.shadow.camera.bottom = -10;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xdfe8ff, 1.0);
    fill.position.set(-8, 4, -6);
    scene.add(fill);

    const glasses = buildSunglasses(model);
    scene.add(glasses);

    // 地面投影
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: 0.16 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -3.6;
    ground.receiveShadow = true;
    scene.add(ground);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, -2.4);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 11;
    controls.maxDistance = 34;
    controls.minPolarAngle = Math.PI * 0.2;
    controls.maxPolarAngle = Math.PI * 0.72;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.1;
    const stopAuto = () => {
      controls.autoRotate = false;
    };
    controls.addEventListener("start", stopAuto);
    resetRef.current = () => {
      camera.position.set(0.5, 3.2, 21);
      controls.target.set(0, 0, -2.4);
      controls.autoRotate = true;
      controls.update();
    };

    const ro = new ResizeObserver(() => {
      const w = mount.clientWidth;
      const h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(mount);

    let raf = 0;
    const tick = () => {
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    setReady(true);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.removeEventListener("start", stopAuto);
      controls.dispose();
      resetRef.current = null;
      scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) {
          m.geometry?.dispose();
          const mat = m.material as THREE.Material | THREE.Material[];
          if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
          else mat?.dispose();
        }
      });
      envTex?.dispose();
      pmrem?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, [model, name]);

  if (failed) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-3xl bg-white/50 p-6 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} alt={name} className="product-img max-h-[220px] object-contain" />
        <p className="text-xs text-[#7a8ba0]">当前浏览器或设备不支持 WebGL，无法显示 3D 模型，已显示商品图。</p>
      </div>
    );
  }

  return (
    <div className="relative w-full overflow-hidden rounded-3xl bg-gradient-to-b from-white/45 to-[#e3e9f2]/30">
      <div ref={mountRef} className="h-[300px] w-full cursor-grab active:cursor-grabbing sm:h-[380px]" />
      {!ready && <div className="absolute inset-0 grid place-items-center text-xs text-[#7a8ba0]">正在加载 3D 模型…</div>}
      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white/70 px-3 py-1 text-[11px] text-[#55677c] shadow-sm">
        拖动旋转 · 滚轮缩放 · 自动旋转中
      </div>
      <button
        type="button"
        onClick={() => resetRef.current?.()}
        className="focus-ring absolute right-3 top-3 rounded-full bg-white/80 px-3 py-1.5 text-[11px] font-medium text-[#2f4c6e] shadow-sm hover:bg-white"
      >
        重置视角
      </button>
      <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-white/70 px-2.5 py-1 text-[11px] text-[#55677c]">3D 实时建模</span>
    </div>
  );
}
