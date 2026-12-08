// 小工具共用的 three.js 檢視器：z 軸朝上、滑鼠／觸控旋轉縮放、跟著深淺色主題換背景。
import {
  Scene, PerspectiveCamera, WebGLRenderer, BufferGeometry, BufferAttribute, Mesh, Group,
  MeshStandardMaterial, DoubleSide, HemisphereLight, DirectionalLight, Vector3, ArrowHelper,
} from '../../vendor/three/three.module.min.js';
import { OrbitControls } from '../../vendor/three/OrbitControls.min.js';


export function createViewer(container, { forward = [-1, -0.35, -0.25] } = {}) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);

  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, 0.01, 1000);
  camera.up.set(0, 0, 1);                       // 與 VPython 版相同：z 軸朝上
  const fwd = new Vector3(...forward).normalize();

  scene.add(new HemisphereLight(0xffffff, 0x445066, 1.4));
  const key = new DirectionalLight(0xffffff, 1.6);
  camera.add(key);                              // 光源跟著相機，轉到哪都打得亮
  key.position.set(1, 1, 2);
  scene.add(camera);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;

  const content = new Group();
  scene.add(content);

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);
  resize();

  renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });

  return {
    scene, camera, controls, content,

    /** 目前所有網格的外接球半徑（以原點為中心）。 */
    contentRadius() {
      let r = 0;
      for (const o of content.children) {
        if (!o.geometry) continue;
        o.geometry.computeBoundingSphere();
        const s = o.geometry.boundingSphere;
        r = Math.max(r, s.center.length() + s.radius);
      }
      return r;
    },

    /** 把相機放到能看到半徑 radius 球體的距離（保留目前視角方向；第一次用預設方向）。 */
    frame(radius, keepView = false) {
      const dir = keepView ? camera.position.clone().sub(controls.target).normalize() : fwd.clone().negate();
      const vHalf = (camera.fov * Math.PI / 180) / 2;
      const hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);   // 直式螢幕時水平視角比較窄
      const dist = radius / Math.sin(Math.min(vHalf, hHalf)) * 1.02;
      controls.target.set(0, 0, 0);
      camera.position.copy(dir.multiplyScalar(dist));
      camera.near = dist / 100; camera.far = dist * 10;
      camera.updateProjectionMatrix();
      controls.minDistance = dist * 0.15;
      controls.maxDistance = dist * 4;
      controls.update();
    },

    clear() {
      for (const o of [...content.children]) {
        content.remove(o);
        o.traverse((c) => { c.geometry?.dispose(); c.material?.dispose?.(); });
      }
    },

    /** 加一個等值面網格。color 是單一顏色；colors 是每個頂點的 RGB（Float32Array）。 */
    addSurface({ positions, normals, index }, { color, colors, opacity = 1 } = {}) {
      const geo = new BufferGeometry();
      geo.setAttribute('position', new BufferAttribute(positions, 3));
      geo.setAttribute('normal', new BufferAttribute(normals, 3));
      if (colors) geo.setAttribute('color', new BufferAttribute(colors, 3));
      geo.setIndex(new BufferAttribute(index, 1));
      const mat = new MeshStandardMaterial({
        color: colors ? 0xffffff : color, vertexColors: !!colors,
        roughness: 0.45, metalness: 0.05, side: DoubleSide,
        transparent: opacity < 1, opacity, depthWrite: opacity >= 1,
      });
      const mesh = new Mesh(geo, mat);
      content.add(mesh);
      return mesh;
    },

    /** 加 x、y、z 座標軸（紅、綠、藍）。 */
    addAxes(len) {
      const g = new Group();
      [[1, 0, 0, 0xe5484d], [0, 1, 0, 0x30a46c], [0, 0, 1, 0x3e63dd]].forEach(([x, y, z, c]) => {
        const d = new Vector3(x, y, z);
        g.add(new ArrowHelper(d, d.clone().multiplyScalar(-len), len * 2, c, len * 0.08, len * 0.04));
      });
      scene.add(g);
      return g;
    },
  };
}
