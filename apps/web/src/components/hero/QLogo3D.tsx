'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useTheme } from '@/lib/theme/theme-context';
import { QLogoFallback } from './QLogoFallback';

export { QLogoFallback };

function detectWebGlCapabilities(): { supported: boolean; isSoftwareGl: boolean } {
  if (typeof window === 'undefined') {
    return { supported: false, isSoftwareGl: false };
  }
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) return { supported: false, isSoftwareGl: false };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param =
      ext && 'UNMASKED_RENDERER_WEBGL' in ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: false };
  }
}

export function QLogo3D() {
  const { isDark } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<'loading' | 'webgl' | 'fallback'>('loading');
  const [isSoftwareGl, setIsSoftwareGl] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(media.matches);
    const onChange = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
    media.addEventListener('change', onChange);

    const caps = detectWebGlCapabilities();
    if (!caps.supported) {
      setMode('fallback');
    } else {
      setIsSoftwareGl(caps.isSoftwareGl);
      setMode('webgl');
    }

    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (mode !== 'webgl') return;
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let pmremGenerator: THREE.PMREMGenerator | null = null;
    let roomEnv: RoomEnvironment | null = null;
    let envTarget: THREE.WebGLRenderTarget | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let rafId: number | null = null;
    let disposed = false;

    const outerRadius = 1.48;
    const innerRadius = 0.94;

    const ringShape = new THREE.Shape();
    ringShape.absarc(0, 0, outerRadius, 0, Math.PI * 2, false);
    const innerHole = new THREE.Path();
    innerHole.absarc(0, 0, innerRadius, 0, Math.PI * 2, true);
    ringShape.holes.push(innerHole);

    const ringDepth = 0.44;
    const ringBevel = 0.115;
    const ringGeometry = new THREE.ExtrudeGeometry(ringShape, {
      depth: ringDepth,
      bevelEnabled: true,
      bevelThickness: ringBevel,
      bevelSize: 0.09,
      bevelSegments: 16,
      curveSegments: 144,
    });
    ringGeometry.translate(0, 0, -ringDepth / 2);
    ringGeometry.computeVertexNormals();

    // Sculpted, softly rounded diagonal tail recessed slightly so it merges cleanly with the ring
    const tailAngle = -Math.PI / 4;
    const ux = Math.cos(tailAngle);
    const uy = Math.sin(tailAngle);
    const nx = -uy;
    const ny = ux;

    const pt = (along: number, across: number): [number, number] => [
      ux * along + nx * across,
      uy * along + ny * across,
    ];

    const [s1x, s1y] = pt(0.84, 0.19);
    const [c1x, c1y] = pt(1.32, 0.215);
    const [e1x, e1y] = pt(1.74, 0.21);
    const [tc1x, tc1y] = pt(1.98, 0.18);
    const [tipX, tipY] = pt(1.98, 0.0);
    const [tc2x, tc2y] = pt(1.98, -0.18);
    const [e2x, e2y] = pt(1.74, -0.21);
    const [c2x, c2y] = pt(1.32, -0.215);
    const [s2x, s2y] = pt(0.84, -0.19);
    const [rcX, rcY] = pt(0.72, 0.0);

    const tailShape = new THREE.Shape();
    tailShape.moveTo(s1x, s1y);
    tailShape.quadraticCurveTo(c1x, c1y, e1x, e1y);
    tailShape.quadraticCurveTo(tc1x, tc1y, tipX, tipY);
    tailShape.quadraticCurveTo(tc2x, tc2y, e2x, e2y);
    tailShape.quadraticCurveTo(c2x, c2y, s2x, s2y);
    tailShape.quadraticCurveTo(rcX, rcY, s1x, s1y);
    tailShape.closePath();

    const tailDepth = 0.415;
    const tailGeometry = new THREE.ExtrudeGeometry(tailShape, {
      depth: tailDepth,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.095,
      bevelSegments: 16,
      curveSegments: 72,
    });
    tailGeometry.translate(0, 0, -tailDepth / 2);
    tailGeometry.computeVertexNormals();

    const primaryCopper = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#ff7420'),
      emissive: new THREE.Color('#4a1400'),
      emissiveIntensity: 0.24,
      metalness: 0.91,
      roughness: 0.19,
      clearcoat: 0.72,
      clearcoatRoughness: 0.15,
      reflectivity: 0.94,
    });

    const tailBronze = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#e85e12'),
      emissive: new THREE.Color('#340d00'),
      emissiveIntensity: 0.2,
      metalness: 0.9,
      roughness: 0.22,
      clearcoat: 0.64,
      clearcoatRoughness: 0.18,
      reflectivity: 0.9,
    });

    const pointerTilt = { x: 0, y: 0 };
    const handlePointerMove = (e: PointerEvent) => {
      const nxPos = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const nyPos = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      pointerTilt.x = nyPos * 0.07;
      pointerTilt.y = nxPos * 0.09;
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      if (!disposed) {
        setMode('fallback');
      }
    };

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: isSoftwareGl ? 'default' : 'high-performance',
      });
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));

      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);
      renderer.setSize(width, height, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.pointerEvents = 'none';
      renderer.domElement.style.touchAction = 'pan-y';
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);

      pmremGenerator = new THREE.PMREMGenerator(renderer);
      roomEnv = new RoomEnvironment();
      envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envTarget.texture;
      scene.environmentIntensity = 0.78;

      const hemiLight = new THREE.HemisphereLight('#ffe6c8', '#2a0c00', 0.9);
      const keyLight = new THREE.DirectionalLight('#ffd8ad', 2.35);
      keyLight.position.set(4.5, 5.2, 6.2);
      const fillLight = new THREE.DirectionalLight('#ffab70', 1.05);
      fillLight.position.set(-4.6, 1.6, 4.6);
      const rimLight = new THREE.DirectionalLight('#ff9a3c', 1.25);
      rimLight.position.set(-3.6, -3.4, -4.0);
      scene.add(hemiLight, keyLight, fillLight, rimLight);

      const innerGroup = new THREE.Group();
      const ringMesh = new THREE.Mesh(ringGeometry, primaryCopper);
      const tailMesh = new THREE.Mesh(tailGeometry, tailBronze);
      innerGroup.add(ringMesh, tailMesh);

      const unionBox = new THREE.Box3().setFromObject(innerGroup);
      const boxCenter = new THREE.Vector3();
      const boxSize = new THREE.Vector3();
      unionBox.getCenter(boxCenter);
      unionBox.getSize(boxSize);
      innerGroup.position.sub(boxCenter);

      const pivotGroup = new THREE.Group();
      pivotGroup.add(innerGroup);
      scene.add(pivotGroup);

      const maxFloatY = 0.065;
      const maxYawRad = 0.34;
      const maxPitchRad = 0.16;
      const halfW = boxSize.x * 0.5;
      const halfH = boxSize.y * 0.5 + maxFloatY;
      const frontReachZ =
        boxSize.z * 0.5 + halfW * Math.sin(maxYawRad) + halfH * Math.sin(maxPitchRad);

      const updateCameraFraming = (w: number, h: number) => {
        const aspect = Math.max(0.2, w / Math.max(1, h));
        camera.aspect = aspect;
        const vHalfTan = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
        const hHalfTan = vHalfTan * aspect;
        // Fill ~89% of the limiting canvas axis while keeping rotated edges unclipped
        const fillFactor = 0.89;
        const distV = halfH / (fillFactor * vHalfTan) + frontReachZ;
        const distH = halfW / (fillFactor * hHalfTan) + frontReachZ;
        camera.position.set(0, 0, Math.max(distV, distH));
        camera.updateProjectionMatrix();
      };

      updateCameraFraming(width, height);

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          if (!renderer || !container) return;
          const w = Math.max(1, container.clientWidth);
          const h = Math.max(1, container.clientHeight);
          updateCameraFraming(w, h);
          renderer.setSize(w, h, false);
        });
        resizeObserver.observe(container);
      }

      if (!reducedMotion) {
        window.addEventListener('pointermove', handlePointerMove, { passive: true });
      }

      if (reducedMotion || isSoftwareGl) {
        pivotGroup.rotation.y = -0.18;
        pivotGroup.rotation.x = 0.07;
        renderer.render(scene, camera);
      } else {
        const clock = new THREE.Clock();
        const animate = () => {
          if (disposed || !renderer) return;
          const delta = Math.min(clock.getDelta(), 0.05);
          const elapsed = clock.elapsedTime;

          // Gentle bounded 3D sway so the Q stays bold, front-facing, and fully inside frame
          const targetRotY = THREE.MathUtils.clamp(
            Math.sin(elapsed * 0.52) * 0.25 + pointerTilt.y,
            -maxYawRad,
            maxYawRad,
          );
          const targetRotX = THREE.MathUtils.clamp(
            Math.sin(elapsed * 0.38) * 0.095 + pointerTilt.x,
            -maxPitchRad,
            maxPitchRad,
          );

          pivotGroup.rotation.y = THREE.MathUtils.damp(pivotGroup.rotation.y, targetRotY, 3.8, delta);
          pivotGroup.rotation.x = THREE.MathUtils.damp(pivotGroup.rotation.x, targetRotX, 3.8, delta);
          pivotGroup.position.y = Math.sin(elapsed * 0.78) * maxFloatY;
          keyLight.position.x = 4.0 + Math.sin(elapsed * 0.45) * 1.4;

          renderer.render(scene, camera);
          rafId = window.requestAnimationFrame(animate);
        };
        rafId = window.requestAnimationFrame(animate);
      }
    } catch {
      if (!disposed) {
        setMode('fallback');
      }
    }

    return () => {
      disposed = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      resizeObserver?.disconnect();
      ringGeometry.dispose();
      tailGeometry.dispose();
      primaryCopper.dispose();
      tailBronze.dispose();
      envTarget?.dispose();
      roomEnv?.dispose();
      pmremGenerator?.dispose();
      if (renderer) {
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.remove();
        renderer.dispose();
      }
    };
  }, [isSoftwareGl, mode, reducedMotion]);

  if (mode !== 'webgl') {
    return <QLogoFallback />;
  }

  return (
    <div
      className="pointer-events-none relative mx-auto h-[clamp(280px,56dvh,580px)] w-[min(98vw,720px)] select-none sm:h-[clamp(360px,62dvh,620px)]"
      style={{ touchAction: 'pan-y' }}
      aria-label="INFINOX 3D copper emblem"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-6 -inset-y-4 rounded-full sm:-inset-10"
        style={{
          background: isDark
            ? 'radial-gradient(circle at 50% 50%, rgba(10,10,10,0) 0%, rgba(10,10,10,0) 20%, rgba(255,106,0,0.16) 36%, rgba(245,168,26,0.10) 47%, rgba(196,72,0,0.08) 58%, rgba(10,10,10,0) 74%)'
            : 'radial-gradient(circle at 50% 50%, rgba(246,247,250,0) 0%, rgba(246,247,250,0) 22%, rgba(255,116,28,0.13) 38%, rgba(235,148,24,0.08) 49%, rgba(180,68,8,0.05) 59%, rgba(246,247,250,0) 74%)',
        }}
      />
      <div
        ref={containerRef}
        className="pointer-events-none relative h-full w-full"
        style={{ touchAction: 'pan-y' }}
      />
    </div>
  );
}
