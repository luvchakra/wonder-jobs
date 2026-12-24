import { AmbientLight, BufferGeometry, ConeGeometry, CylinderGeometry, DirectionalLight, DynamicDrawUsage, Group, InstancedMesh, Line, LineBasicMaterial, type Material, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, Quaternion, Scene, SphereGeometry, Spherical, TorusGeometry, Vector3, WebGLRenderer } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { POINTS, lengthOf, type Vec } from "@/domain/skills/bloch";

/** The one place this section draws in 3D: a qubit's ball, its arrow, and the line and path of the gate being played. */
export interface Ball {
  show(arrow: Vec, turning?: { axis: Vec; trail: readonly Vec[] }): void;
  /** Turns the ball itself, in radians: the arrow keys' way of dragging it. */
  spin(across: number, down: number): void;
  front(): void;
  dispose(): void;
}

const UP = new Vector3(0, 1, 0);
const FRONT = new Vector3(2.6, 1.7, 3.9);
const MOST_DOTS = 64;
/**
 * Fixed, whatever the look: the gates' explanations (domain/skills/bloch.ts) call the lines green, purple and blue, and
 * the arrow, the yellow turning line and its path must stand apart from them.
 */
const COLOUR = { ball: 0x4f46e5, faint: 0x6b6d8a, x: 0x187c4e, y: 0x7c3aed, z: 0x2563eb, arrow: 0xe11d48, turning: 0xf5a30b };
/** The Bloch sphere's x comes towards the viewer, y goes right and z up. */
const at = ([x, y, z]: Vec) => new Vector3(y, z, x);

/** Draws a ball in `host`, which holds its size. Throws where the browser has no WebGL. */
export function createBall(host: HTMLElement): Ball {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.display = "block";
  host.appendChild(canvas);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new Scene();
  const camera = new PerspectiveCamera(34, 1, 0.1, 50);
  scene.add(new AmbientLight(0xffffff, 2.2));
  const light = new DirectionalLight(0xffffff, 1.6);
  light.position.set(3, 4, 5);
  scene.add(light);

  const flat = (c: number, opacity = 1) => new MeshBasicMaterial({ color: c, transparent: opacity < 1, opacity });
  const rod = (from: Vector3, to: Vector3, radius: number, material: Material) => {
    const mesh = new Mesh(new CylinderGeometry(radius, radius, from.distanceTo(to), 8), material);
    mesh.position.copy(from).add(to).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(UP, to.clone().sub(from).normalize());
    return mesh;
  };
  scene.add(new Mesh(new SphereGeometry(1, 48, 32), new MeshLambertMaterial({ color: COLOUR.ball, transparent: true, opacity: 0.1, depthWrite: false })));

  const ring = (points: (a: number) => Vec, opacity: number) =>
    scene.add(new Line(new BufferGeometry().setFromPoints(Array.from({ length: 97 }, (_, i) => at(points((i / 96) * 2 * Math.PI)))), new LineBasicMaterial({ color: COLOUR.faint, transparent: true, opacity })));
  ring((a) => [Math.cos(a), 0, Math.sin(a)], 0.45);
  ring((a) => [0, Math.cos(a), Math.sin(a)], 0.45);
  for (const z of [0.5, -0.5]) ring((a) => [Math.sqrt(1 - z * z) * Math.cos(a), Math.sqrt(1 - z * z) * Math.sin(a), z], 0.2);
  const equator = new Mesh(new TorusGeometry(1, 0.008, 6, 96), flat(COLOUR.faint, 0.7));
  equator.rotation.x = Math.PI / 2;
  scene.add(equator);

  const lines: [Vec, number][] = [
    [[1, 0, 0], COLOUR.x],
    [[0, 1, 0], COLOUR.y],
    [[0, 0, 1], COLOUR.z],
  ];
  for (const [v, c] of lines) scene.add(rod(at(v).multiplyScalar(1.12), at(v).multiplyScalar(-1.12), 0.011, flat(c)));

  const dot = new SphereGeometry(0.035, 12, 8);
  const names = POINTS.map(({ at: v, name }) => {
    const mesh = new Mesh(dot, flat(COLOUR.faint));
    mesh.position.copy(at(v));
    scene.add(mesh);
    const label = document.createElement("span");
    label.textContent = name;
    label.setAttribute("aria-hidden", "true");
    label.className = "pointer-events-none absolute left-0 top-0 whitespace-nowrap text-[12px] font-semibold text-ink-2 max-sm:text-[11px]";
    host.appendChild(label);
    return {
      label,
      // x points at the viewer, so its two labels need more room to clear the ball.
      place: at(v).multiplyScalar(v[0] ? 1.5 : 1.28),
    };
  });

  const pink = new MeshLambertMaterial({ color: COLOUR.arrow });
  const shaft = new Mesh(new CylinderGeometry(0.034, 0.034, 1, 12), pink);
  const head = new Mesh(new ConeGeometry(0.095, 0.22, 20), pink);
  const middle = new Mesh(new SphereGeometry(0.07, 16, 12), pink);
  scene.add(shaft, head, middle);

  const amber = flat(COLOUR.turning);
  const axis = new Group();
  axis.add(rod(new Vector3(0, 1.35, 0), new Vector3(0, -1.35, 0), 0.017, amber));
  axis.visible = false;
  const path = new InstancedMesh(new SphereGeometry(0.02, 8, 6), amber, MOST_DOTS);
  path.instanceMatrix.setUsage(DynamicDrawUsage);
  path.count = 0;
  path.frustumCulled = false;
  scene.add(axis, path);

  const controls = new OrbitControls(camera, canvas);
  controls.enableZoom = false;
  controls.enablePan = false;
  const glide = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  controls.enableDamping = glide;

  let size = { w: 0, h: 0 };
  const draw = () => {
    if (!size.w) return;
    renderer.render(scene, camera);
    for (const { label, place } of names) {
      const p = place.clone().project(camera);
      label.style.transform = `translate(${((p.x + 1) / 2) * size.w}px, ${((1 - p.y) / 2) * size.h}px) translate(-50%, -50%)`;
    }
  };
  // Drawn only while something moves: a page left open costs nothing.
  let frame = 0;
  const run = () => {
    const moving = controls.update();
    draw();
    frame = moving ? requestAnimationFrame(run) : 0;
  };
  const kick = () => {
    if (!frame) frame = requestAnimationFrame(run);
  };
  controls.addEventListener("change", kick);
  controls.addEventListener("start", kick);
  const front = () => {
    // What is left of a drag's glide is spent first, or it would carry the ball past the front.
    controls.enableDamping = false;
    controls.update();
    camera.position.copy(FRONT);
    controls.update();
    controls.enableDamping = glide;
    kick();
  };
  const fit = () => {
    size = { w: host.clientWidth, h: host.clientHeight };
    if (!size.w || !size.h) return;
    renderer.setSize(size.w, size.h);
    camera.aspect = size.w / size.h;
    // A narrow ball (three across a phone) steps back until its labels fit.
    camera.fov = camera.aspect < 1 ? (2 * Math.atan(Math.tan((17 * Math.PI) / 180) / camera.aspect) * 180) / Math.PI : 34;
    camera.updateProjectionMatrix();
    draw();
  };
  const watch = new ResizeObserver(fit);
  watch.observe(host);
  front();
  fit();

  return {
    show(v, turning) {
      const tip = at(v);
      const length = lengthOf(v);
      const way = length > 1e-6 ? tip.clone().divideScalar(length) : UP;
      const turn = new Quaternion().setFromUnitVectors(UP, way);
      const rodLength = Math.max(length - 0.22, 0.001);
      shaft.visible = length > 0.23;
      shaft.scale.set(1, rodLength, 1);
      shaft.position.copy(way).multiplyScalar(rodLength / 2);
      shaft.quaternion.copy(turn);
      head.visible = length > 0.15;
      head.position.copy(way).multiplyScalar(Math.max(length - 0.11, 0));
      head.quaternion.copy(turn);
      middle.visible = !head.visible;
      middle.position.copy(tip);
      axis.visible = !!turning;
      if (turning) axis.quaternion.setFromUnitVectors(UP, at(turning.axis).normalize());
      const dots = turning?.trail.slice(0, MOST_DOTS) ?? [];
      dots.forEach((d, i) => path.setMatrixAt(i, new Matrix4().setPosition(at(d))));
      path.count = dots.length;
      path.instanceMatrix.needsUpdate = true;
      kick();
    },
    spin(across, down) {
      const s = new Spherical().setFromVector3(camera.position);
      s.theta += across;
      s.phi += down;
      camera.position.setFromSpherical(s.makeSafe());
      kick();
    },
    front,
    dispose() {
      cancelAnimationFrame(frame);
      frame = -1;
      watch.disconnect();
      controls.dispose();
      scene.traverse((o) => {
        if (o instanceof Mesh || o instanceof Line) {
          o.geometry.dispose();
          (o.material as Material).dispose();
        }
      });
      path.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      for (const { label } of names) label.remove();
    },
  };
}
