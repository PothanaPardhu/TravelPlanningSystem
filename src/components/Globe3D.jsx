import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Globe2, MapPin } from 'lucide-react';
import { POPULAR_DESTINATIONS } from '../utils/format.js';

function latLngToVec3(lat, lng, radius = 1) {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lng + 180) * Math.PI) / 180;
  const x = -(radius * Math.sin(phi) * Math.cos(theta));
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return new THREE.Vector3(x, y, z);
}

function createProceduralEarthTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Deep oceanic gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#0c2340');
  grad.addColorStop(0.5, '#0b3559');
  grad.addColorStop(1, '#081e36');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle graticule grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= 1024; x += 42.66) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let y = 0; y <= 512; y += 42.66) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  // Stylized landmass silhouettes positioned roughly by equirectangular projection
  ctx.fillStyle = '#13506a';
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.35)';
  ctx.lineWidth = 1.6;

  const drawLandBlob = (pts) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => {
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };

  // North America
  drawLandBlob([[110, 95], [220, 75], [305, 115], [275, 185], [225, 225], [190, 210], [150, 175]]);
  // South America
  drawLandBlob([[270, 250], [335, 275], [355, 345], [310, 425], [275, 385], [260, 300]]);
  // Europe
  drawLandBlob([[475, 95], [565, 85], [585, 145], [520, 168], [465, 152]]);
  // Africa
  drawLandBlob([[475, 185], [575, 195], [605, 265], [565, 365], [520, 355], [470, 250]]);
  // Asia & India
  drawLandBlob([[585, 85], [840, 88], [885, 165], [820, 225], [755, 225], [725, 268], [690, 215], [605, 185]]);
  // Maritime SE Asia
  drawLandBlob([[760, 255], [845, 265], [855, 295], [775, 290]]);
  // Australia
  drawLandBlob([[815, 325], [905, 320], [918, 385], [840, 395], [805, 360]]);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const FLIGHT_PAIRS = [
  ['Hyderabad', 'Paris'],
  ['Mumbai', 'Dubai'],
  ['Delhi', 'Tokyo'],
  ['Goa', 'Singapore'],
  ['Jaipur', 'London'],
  ['Bangalore', 'Bali'],
  ['Kerala', 'Thailand'],
];

export function Globe3D({ onSelectDestination, selectedDestination }) {
  const mountRef = useRef(null);
  const [hoveredCity, setHoveredCity] = useState(null);
  const [contextLost, setContextLost] = useState(false);
  const [webglUnsupported, setWebglUnsupported] = useState(false);

  const onSelectRef = useRef(onSelectDestination);
  onSelectRef.current = onSelectDestination;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer;
    let frameId = 0;

    try {
      const width = container.clientWidth || 460;
      const height = container.clientHeight || 460;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
      camera.position.set(0, 0.25, 3.15);

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const glRendererName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
      const isSoftwareGl = /SwiftShader|llvmpipe|Microsoft Basic Render/i.test(glRendererName);

      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const handleContextLost = (e) => {
        e.preventDefault();
        setContextLost(true);
      };
      const handleContextRestored = () => {
        setContextLost(false);
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      // Lighting
      const ambient = new THREE.AmbientLight(0xdbeafe, 1.35);
      scene.add(ambient);
      const dirLight = new THREE.DirectionalLight(0xffffff, 1.45);
      dirLight.position.set(4, 3, 5);
      scene.add(dirLight);
      const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.9);
      rimLight.position.set(-4, -2, -3);
      scene.add(rimLight);

      // Globe Group
      const globeGroup = new THREE.Group();
      // Start centered roughly toward India/Eurasia
      globeGroup.rotation.y = -2.2;
      globeGroup.rotation.x = 0.22;
      scene.add(globeGroup);

      const earthGeo = new THREE.SphereGeometry(1, 52, 52);
      const earthTex = createProceduralEarthTexture();
      const earthMat = new THREE.MeshStandardMaterial({
        map: earthTex,
        roughness: 0.58,
        metalness: 0.12,
      });
      const earthMesh = new THREE.Mesh(earthGeo, earthMat);
      globeGroup.add(earthMesh);

      // Fresnel atmosphere shell
      const atmosGeo = new THREE.SphereGeometry(1.045, 48, 48);
      const atmosMat = new THREE.ShaderMaterial({
        vertexShader: `
          varying vec3 vNormal;
          void main() {
            vNormal = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec3 vNormal;
          void main() {
            float intensity = pow(0.66 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 2.8);
            gl_FragColor = vec4(0.22, 0.74, 0.97, 1.0) * intensity * 0.85;
          }
        `,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
      });
      const atmosMesh = new THREE.Mesh(atmosGeo, atmosMat);
      globeGroup.add(atmosMesh);

      // Starfield backdrop
      const starCount = isSoftwareGl ? 140 : 280;
      const starPos = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i += 1) {
        const r = 4.2 + Math.random() * 4;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        starPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
        starPos[i * 3 + 2] = r * Math.cos(phi);
      }
      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
      const starMat = new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.025, transparent: true, opacity: 0.7 });
      const stars = new THREE.Points(starGeo, starMat);
      scene.add(stars);

      // City markers
      const markerGeo = new THREE.SphereGeometry(0.026, 16, 16);
      const ringGeo = new THREE.RingGeometry(0.032, 0.048, 24);
      const markers = [];
      const disposables = [earthGeo, earthMat, earthTex, atmosGeo, atmosMat, starGeo, starMat, markerGeo, ringGeo];

      POPULAR_DESTINATIONS.forEach((city) => {
        const pos = latLngToVec3(city.lat, city.lng, 1.016);
        const isSelected = selectedDestination && city.name.toLowerCase() === selectedDestination.toLowerCase();
        const mat = new THREE.MeshBasicMaterial({ color: isSelected ? 0xf59e0b : 0x38bdf8 });
        const marker = new THREE.Mesh(markerGeo, mat);
        marker.position.copy(pos);
        marker.userData = { city };
        globeGroup.add(marker);
        markers.push(marker);
        disposables.push(mat);

        const ringMat = new THREE.MeshBasicMaterial({
          color: isSelected ? 0xfbbf24 : 0x2dd4bf,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.75,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.copy(pos.clone().multiplyScalar(1.002));
        ring.lookAt(pos.clone().multiplyScalar(2));
        globeGroup.add(ring);
        disposables.push(ringMat);
      });

      // Flight arcs + animated traveling pulses
      const arcPulses = [];
      const pulseGeo = new THREE.SphereGeometry(0.017, 10, 10);
      disposables.push(pulseGeo);

      FLIGHT_PAIRS.forEach(([fromName, toName], idx) => {
        const a = POPULAR_DESTINATIONS.find((d) => d.name === fromName);
        const b = POPULAR_DESTINATIONS.find((d) => d.name === toName);
        if (!a || !b) return;
        const p0 = latLngToVec3(a.lat, a.lng, 1.015);
        const p2 = latLngToVec3(b.lat, b.lng, 1.015);
        const dist = p0.distanceTo(p2);
        const mid = p0.clone().add(p2).multiplyScalar(0.5).normalize().multiplyScalar(1.05 + dist * 0.28);
        const curve = new THREE.QuadraticBezierCurve3(p0, mid, p2);
        const pts = curve.getPoints(44);
        const arcGeo = new THREE.BufferGeometry().setFromPoints(pts);
        const arcMat = new THREE.LineBasicMaterial({
          color: idx % 2 === 0 ? 0x38bdf8 : 0xfbbf24,
          transparent: true,
          opacity: 0.52,
        });
        const line = new THREE.Line(arcGeo, arcMat);
        globeGroup.add(line);
        disposables.push(arcGeo, arcMat);

        const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const pulse = new THREE.Mesh(pulseGeo, pMat);
        globeGroup.add(pulse);
        disposables.push(pMat);
        arcPulses.push({ curve, mesh: pulse, offset: idx * 0.17, speed: 0.22 + (idx % 3) * 0.05 });
      });

      // Interaction: drag rotate + raycast hover/click
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let isDragging = false;
      let isHoveringMarker = false;
      let movedDist = 0;
      let prevX = 0;
      let prevY = 0;

      const updatePointer = (clientX, clientY) => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      };

      const onPointerDown = (e) => {
        isDragging = true;
        movedDist = 0;
        prevX = e.clientX;
        prevY = e.clientY;
      };

      const onPointerMove = (e) => {
        updatePointer(e.clientX, e.clientY);
        if (isDragging) {
          const dx = e.clientX - prevX;
          const dy = e.clientY - prevY;
          movedDist += Math.hypot(dx, dy);
          globeGroup.rotation.y += dx * 0.0055;
          globeGroup.rotation.x = Math.max(-0.9, Math.min(0.9, globeGroup.rotation.x + dy * 0.0045));
          prevX = e.clientX;
          prevY = e.clientY;
          return;
        }
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(markers, false);
        if (hits.length > 0) {
          isHoveringMarker = true;
          renderer.domElement.style.cursor = 'pointer';
          const hitCity = hits[0].object.userData.city;
          setHoveredCity(hitCity);
        } else {
          isHoveringMarker = false;
          renderer.domElement.style.cursor = 'grab';
          setHoveredCity(null);
        }
      };

      const onPointerUp = (e) => {
        if (isDragging && movedDist < 6) {
          updatePointer(e.clientX, e.clientY);
          raycaster.setFromCamera(pointer, camera);
          const hits = raycaster.intersectObjects(markers, false);
          if (hits.length > 0) {
            const hitCity = hits[0].object.userData.city;
            onSelectRef.current?.(hitCity);
          }
        }
        isDragging = false;
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);

      const onResize = () => {
        if (!container || !renderer) return;
        const w = container.clientWidth || 460;
        const h = container.clientHeight || 460;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', onResize);

      const clock = new THREE.Clock();
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const animate = () => {
        frameId = requestAnimationFrame(animate);
        const elapsed = clock.getElapsedTime();
        if (!isDragging && !isHoveringMarker && !reducedMotion) {
          globeGroup.rotation.y += 0.0022;
        }
        arcPulses.forEach((p) => {
          const t = (elapsed * p.speed + p.offset) % 1;
          p.mesh.position.copy(p.curve.getPointAt(t));
        });
        renderer.render(scene, camera);
      };
      animate();

      return () => {
        cancelAnimationFrame(frameId);
        window.removeEventListener('resize', onResize);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        if (renderer?.domElement) {
          renderer.domElement.removeEventListener('pointerdown', onPointerDown);
          renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
          renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
        }
        disposables.forEach((d) => d?.dispose?.());
        renderer?.dispose?.();
      };
    } catch {
      setWebglUnsupported(true);
    }
  }, [selectedDestination]);

  if (webglUnsupported || contextLost) {
    return (
      <div className="w-full h-full min-h-[360px] rounded-3xl border border-white/15 bg-slate-900/70 flex flex-col items-center justify-center p-6 text-center text-white">
        <Globe2 className="w-14 h-14 text-sky-400 mb-3 animate-pulse" />
        <p className="font-display font-bold text-lg">Interactive Destination Selector</p>
        <p className="text-xs text-slate-300 mt-1 mb-4">Click any city below to pre-fill your trip</p>
        <div className="flex flex-wrap justify-center gap-2 max-w-md">
          {POPULAR_DESTINATIONS.slice(0, 8).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelectDestination?.(c)}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-sky-500/30 border border-white/15 text-xs font-medium"
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-[360px] sm:h-[430px] lg:h-[480px] select-none">
      <div ref={mountRef} className="w-full h-full" />

      {/* Subtle floating info chip (does NOT overlap canvas with backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-slate-950/90 border border-sky-400/30 text-xs text-slate-100 shadow-lg whitespace-nowrap">
        <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        {hoveredCity ? (
          <span>
            <strong>{hoveredCity.name}</strong> ({hoveredCity.country}) · Click to plan
          </span>
        ) : (
          <span>Drag to spin · Click any glowing city pin</span>
        )}
      </div>
    </div>
  );
}
