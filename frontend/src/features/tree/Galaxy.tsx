import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import * as THREE from "three";
import { isReducedMotion } from "../../components/prefs";
import type { Course, Topic } from "./types";

const STAGE_COLOURS = { not_started: 0xfb923c, learning: 0x818cf8, solid: 0x4ade80 };
const MAX_COURSES = 24;
export const RESEARCH = -1;
const LOOSE = -2;

/** Courses as planets, their topics circling them. Drag to turn, scroll to zoom, click a planet. */
export default function Galaxy({ courses, topics, onPick, onClose }: { courses: Course[]; topics: Topic[]; onPick: (id: number) => void; onClose: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const group = (id: number, title: string, list: Topic[]) => ({ course: { id, title, credits: 0 }, list });
  const shown = [
    group(RESEARCH, "Research", topics.filter((t) => t.kind === "research" && !t.course_id)),
    group(LOOSE, "No course", topics.filter((t) => t.kind !== "research" && !t.course_id)),
    ...courses.map((c) => group(c.id, c.title, topics.filter((t) => t.course_id === c.id)))
      .sort((a, b) => b.list.length - a.list.length).slice(0, MAX_COURSES),
  ].filter((c) => c.list.length);

  useEffect(() => {
    const box = host.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
    catch { box.textContent = "This browser cannot draw 3D."; return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    box.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 600);
    const world = new THREE.Group();
    scene.add(world, new THREE.AmbientLight(0xffffff, 0.75));
    const sun = new THREE.PointLight(0xfff1d6, 900);
    scene.add(sun);
    world.add(new THREE.Mesh(new THREE.SphereGeometry(1.6, 32, 32), new THREE.MeshBasicMaterial({ color: 0xffd28a })));

    const stars = new Float32Array(1800).map(() => (Math.random() - 0.5) * 220);
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute("position", new THREE.BufferAttribute(stars, 3));
    scene.add(new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: 0xbfc4ff, size: 0.35 })));

    const sphere = new THREE.SphereGeometry(1, 24, 24);
    const moon = new THREE.SphereGeometry(0.16, 8, 8);
    const dummy = new THREE.Object3D();
    const planets = shown.map(({ course, list }, i) => {
      // a golden-angle spiral keeps neighbours apart however many there are
      const angle = i * 2.39996, radius = 7 + Math.sqrt(i) * 5.8;
      const system = new THREE.Group();
      system.position.set(Math.cos(angle) * radius, ((i % 5) - 2) * 2.2, Math.sin(angle) * radius);
      const size = 0.6 + Math.min(1.3, Math.sqrt(list.length) / 9);
      const planet = new THREE.Mesh(sphere, new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL((i * 0.137 + 0.68) % 1, 0.65, 0.62), roughness: 0.55 }));
      planet.scale.setScalar(size);
      planet.userData.course = course.id;
      const moons = new THREE.InstancedMesh(moon, new THREE.MeshBasicMaterial(), list.length);
      list.forEach((t, n) => {
        const a = n * 2.39996, r = size + 0.55 + (n % 4) * 0.34;
        dummy.position.set(Math.cos(a) * r, ((n % 7) - 3) * 0.13, Math.sin(a) * r);
        dummy.updateMatrix();
        moons.setMatrixAt(n, dummy.matrix);
        moons.setColorAt(n, new THREE.Color(STAGE_COLOURS[t.stage]));
      });
      system.add(planet, moons);
      world.add(system);
      const label = document.createElement("span");
      label.className = "galaxy-label";
      label.textContent = course.title;
      box.appendChild(label);
      return { system, planet, moons, size, label };
    });

    let yaw = 0.4, pitch = 0.55, far = 18 + Math.sqrt(shown.length) * 10, drag: { x: number; y: number; moved: number } | null = null;
    const point = new THREE.Vector3(), ray = new THREE.Raycaster();

    function resize() {
      renderer.setSize(box.clientWidth, box.clientHeight);
      camera.aspect = box.clientWidth / box.clientHeight;
      camera.updateProjectionMatrix();
    }
    const down = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      yaw += dx * 0.006;
      pitch = Math.min(1.45, Math.max(0.05, pitch + dy * 0.004));
      drag = { x: e.clientX, y: e.clientY, moved: drag.moved + Math.abs(dx) + Math.abs(dy) };
    };
    const up = (e: PointerEvent) => {
      if (drag && drag.moved < 6 && e.target === renderer.domElement) {
        const r = renderer.domElement.getBoundingClientRect();
        ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
        const hit = ray.intersectObjects(planets.map((p) => p.planet))[0];
        if (hit) onPick(hit.object.userData.course);
      }
      drag = null;
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); far = Math.min(120, Math.max(10, far + e.deltaY * 0.03)); };
    renderer.domElement.addEventListener("pointerdown", down);
    renderer.domElement.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("resize", resize);
    resize();

    const still = isReducedMotion();
    let frame = 0;
    function draw() {
      if (!still) {
        if (!drag) yaw += 0.0012;
        planets.forEach((p, i) => { p.moons.rotation.y += 0.004 + (i % 3) * 0.001; });
      }
      camera.position.set(Math.sin(yaw) * Math.cos(pitch) * far, Math.sin(pitch) * far, Math.cos(yaw) * Math.cos(pitch) * far);
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
      const placed: DOMRect[] = [];
      for (const p of planets) {
        point.copy(p.system.position).setY(p.system.position.y - p.size - 0.5).project(camera);
        p.label.style.display = point.z < 1 ? "" : "none";
        p.label.style.left = `${((point.x + 1) / 2) * box.clientWidth}px`;
        p.label.style.top = `${((1 - point.y) / 2) * box.clientHeight}px`;
        // a name that would cover an earlier one waits until the map turns
        const r = p.label.getBoundingClientRect();
        const covered = placed.some((o) => r.left < o.right && r.right > o.left && r.top < o.bottom && r.bottom > o.top);
        p.label.style.visibility = covered ? "hidden" : "";
        if (!covered) placed.push(r);
      }
      frame = requestAnimationFrame(draw);
    }
    draw();

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("resize", resize);
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose();
        (mesh.material as THREE.Material | undefined)?.dispose?.();
      });
      renderer.dispose();
      box.textContent = "";
    };
  }, [courses, topics]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // on the body, so it covers the side menu too
  return createPortal(
    <div className="galaxy-back" role="dialog" aria-modal="true" aria-label="3D course map">
      <div ref={host} style={{ position: "absolute", inset: 0, overflow: "hidden" }} />
      <div className="galaxy-bar">
        <p>{shown.length ? "Drag to turn, scroll to zoom, click a planet. Dots are topics: orange new, blue learning, green solid." : "Add topics to a course to see it here."}</p>
        <button type="button" className="btn-secondary" autoFocus onClick={onClose}>Close</button>
      </div>
      {/* the same choice for keyboard users */}
      <nav className="sr-only" aria-label="Courses">{shown.map((c) => <button key={c.course.id} type="button" onClick={() => onPick(c.course.id)}>{c.course.title}</button>)}</nav>
    </div>, document.body);
}
