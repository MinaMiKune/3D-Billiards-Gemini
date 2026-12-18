import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { audio } from '../game/audio';
import { haptics } from '../game/haptics';
import {
  buildBilliardSceneAssets,
  createHallEnvironmentScene,
  TableAssets,
} from '../game/models';
import {
  BALL_RADIUS,
  computeAimPreview,
  findNearestValidCuePos,
  HALF_L,
  HALF_W,
  isCuePositionValid,
} from '../game/physics';
import {
  CLOTH_PALETTES,
  createFeltTexture,
  createImpactRingTexture,
  createParticleDotTexture,
} from '../game/textures';
import {
  BallGroup,
  BallState,
  CameraPreset,
  ClothPreset,
  LightingPreset,
  VfxEvent,
} from '../game/types';

interface BilliardCanvasProps {
  ballsRef: React.MutableRefObject<BallState[]>;
  aimAngleRef: React.MutableRefObject<number>;
  pullBackRef: React.MutableRefObject<number>; // 0..1 visual cue pull
  vfxQueueRef?: React.MutableRefObject<VfxEvent[]>;
  canInteract: boolean;
  isShooting: boolean;
  ballInHand: boolean;
  isPlacingCue: boolean;
  isBreakShot: boolean;
  playerGroup: BallGroup | null;
  cameraPreset: CameraPreset;
  lighting: LightingPreset;
  cloth: ClothPreset;
  aimAssist: boolean;
  fineAim: boolean;
  onAimChange: (angle: number) => void;
  onCueBallMove: (x: number, z: number) => void;
  onOrientationChange: (isPortrait: boolean) => void;
}

// Module-scope reusable math helpers (zero GC inside animation loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _targetUp = new THREE.Vector3();
const _ndc = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
const _feltPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BALL_RADIUS);
const _intersect = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export const BilliardCanvas: React.FC<BilliardCanvasProps> = ({
  ballsRef,
  aimAngleRef,
  pullBackRef,
  vfxQueueRef,
  canInteract,
  isShooting,
  ballInHand,
  isPlacingCue,
  isBreakShot,
  playerGroup,
  cameraPreset,
  lighting,
  cloth,
  aimAssist,
  fineAim,
  onAimChange,
  onCueBallMove,
  onOrientationChange,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Sync props into mutable refs for zero-teardown 60fps loop
  const stateRef = useRef({
    canInteract,
    isShooting,
    ballInHand,
    isPlacingCue,
    isBreakShot,
    playerGroup,
    cameraPreset,
    lighting,
    cloth,
    aimAssist,
    fineAim,
    onAimChange,
    onCueBallMove,
    onOrientationChange,
  });
  stateRef.current = {
    canInteract,
    isShooting,
    ballInHand,
    isPlacingCue,
    isBreakShot,
    playerGroup,
    cameraPreset,
    lighting,
    cloth,
    aimAssist,
    fineAim,
    onAimChange,
    onCueBallMove,
    onOrientationChange,
  };

  const assetsRef = useRef<TableAssets | null>(null);
  const lightsRef = useRef<{
    scene: THREE.Scene;
    renderer: THREE.WebGLRenderer;
    keyLight: THREE.DirectionalLight;
    spotLights: THREE.SpotLight[];
    hemi: THREE.HemisphereLight;
    rimLight: THREE.DirectionalLight;
    bloomPass: UnrealBloomPass | null;
  } | null>(null);

  const applyLightingPreset = (
    preset: LightingPreset,
    lr: NonNullable<typeof lightsRef.current>,
    assets: TableAssets
  ) => {
    // Lacquered mahogany rails: glossy under the dim/warm presets, but the bright
    // white "championship" preset must drop clearcoat + env reflection — otherwise
    // the overhead white key light turns the rail top into a white-hot hotspot
    // that the bloom pass blows out into a large white glare.
    const railMat = assets.railMaterial;
    if (preset === 'championship') {
      railMat.clearcoat = 0;
      railMat.clearcoatRoughness = 0.6;
      railMat.roughness = 0.92;
      railMat.envMapIntensity = 0.12;
    } else {
      railMat.clearcoat = 0.72;
      railMat.clearcoatRoughness = 0.16;
      railMat.roughness = 0.34;
      railMat.envMapIntensity = 1.2;
    }
    railMat.needsUpdate = true;

    if (preset === 'club') {
      // Warm Golden Mahogany Parlor
      lr.scene.background = new THREE.Color(0x160e09);
      lr.scene.fog = new THREE.FogExp2(0x160e09, 0.068);
      lr.scene.environmentIntensity = 0.65;
      lr.renderer.toneMappingExposure = 1.08;
      if (lr.bloomPass) {
        lr.bloomPass.strength = 0.62;
        lr.bloomPass.threshold = 0.62;
      }

      lr.keyLight.color.setHex(0xffd296);
      lr.keyLight.intensity = 2.4;
      lr.keyLight.position.set(0.58, 1.85, 0.62);

      lr.spotLights.forEach((sp) => {
        sp.color.setHex(0xffc272);
        sp.intensity = 3.1;
        sp.angle = 0.72;
        sp.penumbra = 0.68;
        sp.decay = 1.15;
      });

      lr.hemi.color.setHex(0xffd7a3);
      lr.hemi.groundColor.setHex(0x3a2010);
      lr.hemi.intensity = 0.58;

      lr.rimLight.color.setHex(0xffa458);
      lr.rimLight.intensity = 0.95;

      assets.lampBulbMaterials.forEach((m) => {
        m.color.setHex(0xffebbf);
        m.emissive.setHex(0xffb454);
        m.emissiveIntensity = 2.9;
      });
      assets.lampBeamMaterials.forEach((m) => {
        m.color.setHex(0xffc87a);
        m.opacity = 0.11;
      });
    } else if (preset === 'championship') {
      // Crisp 5800K Broadcast Arena Daylight — tuned against blow-out on device:
      // low white key + matte rails keep cloth/rails inside range, bloom only kisses bulbs
      lr.scene.background = new THREE.Color(0x1b2836);
      lr.scene.fog = new THREE.FogExp2(0x1b2836, 0.025);
      lr.scene.environmentIntensity = 0.85;
      lr.renderer.toneMappingExposure = 1.0;
      if (lr.bloomPass) {
        lr.bloomPass.strength = 0.25;
        lr.bloomPass.threshold = 0.9;
      }

      lr.keyLight.color.setHex(0xffffff);
      lr.keyLight.intensity = 1.2;
      lr.keyLight.position.set(0.32, 2.35, 0.38);

      lr.spotLights.forEach((sp) => {
        sp.color.setHex(0xf4f9ff);
        sp.intensity = 2.8;
        sp.angle = 0.96;
        sp.penumbra = 0.85;
        sp.decay = 0.9;
      });

      lr.hemi.color.setHex(0xe8f3ff);
      lr.hemi.groundColor.setHex(0x4a5b6e);
      lr.hemi.intensity = 0.8;

      lr.rimLight.color.setHex(0xbbe2ff);
      lr.rimLight.intensity = 1.0;

      assets.lampBulbMaterials.forEach((m) => {
        m.color.setHex(0xffffff);
        m.emissive.setHex(0xd6ecff);
        m.emissiveIntensity = 2.6;
      });
      assets.lampBeamMaterials.forEach((m) => {
        m.color.setHex(0xdceeff);
        m.opacity = 0.06;
      });
    } else {
      // Midnight Jazz Noir: dramatic 3-cone overhead pools + deep indigo-black hall + cool rim
      lr.scene.background = new THREE.Color(0x030408);
      lr.scene.fog = new THREE.FogExp2(0x030408, 0.165);
      lr.scene.environmentIntensity = 0.26;
      lr.renderer.toneMappingExposure = 0.98;
      if (lr.bloomPass) {
        lr.bloomPass.strength = 0.8;
        lr.bloomPass.threshold = 0.58;
      }

      lr.keyLight.color.setHex(0xffb56b);
      lr.keyLight.intensity = 1.05;
      lr.keyLight.position.set(0.62, 1.65, 0.55);

      lr.spotLights.forEach((sp) => {
        sp.color.setHex(0xffaa4c);
        sp.intensity = 5.4;
        sp.angle = 0.56;
        sp.penumbra = 0.52;
        sp.decay = 1.35;
      });

      lr.hemi.color.setHex(0x283c66);
      lr.hemi.groundColor.setHex(0x06040a);
      lr.hemi.intensity = 0.2;

      lr.rimLight.color.setHex(0x5288ff);
      lr.rimLight.intensity = 1.75;

      assets.lampBulbMaterials.forEach((m) => {
        m.color.setHex(0xffdca8);
        m.emissive.setHex(0xff8e2b);
        m.emissiveIntensity = 2.4;
      });
      assets.lampBeamMaterials.forEach((m) => {
        m.color.setHex(0xffaa44);
        m.opacity = 0.17;
      });
    }
  };

  // Update cloth texture dynamically when cloth preset changes
  useEffect(() => {
    const assets = assetsRef.current;
    const lr = lightsRef.current;
    if (!assets || !lr) return;
    const oldMap = assets.feltMaterial.map;
    assets.feltMaterial.map = createFeltTexture(cloth, lr.renderer.capabilities.getMaxAnisotropy());
    assets.feltMaterial.needsUpdate = true;
    oldMap?.dispose();

    const cushionColors: Record<ClothPreset, number> = {
      emerald: 0x13583b,
      sapphire: 0x134574,
      burgundy: 0x621a28,
    };
    assets.cushionMaterial.color.setHex(cushionColors[cloth]);
  }, [cloth]);

  // Update simulated lighting preset dynamically
  useEffect(() => {
    const lr = lightsRef.current;
    const assets = assetsRef.current;
    if (!lr || !assets) return;
    applyLightingPreset(lighting, lr, assets);
  }, [lighting]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.85)
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x160e09);
    scene.fog = new THREE.FogExp2(0x160e09, 0.068);

    const hallEnv = createHallEnvironmentScene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(hallEnv.scene, 0.04);
    scene.environment = envRT.texture;
    hallEnv.dispose();
    pmrem.dispose();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 30);

    const isPortraitInit = width < height;
    stateRef.current.onOrientationChange(isPortraitInit);
    if (isPortraitInit) {
      camera.position.set(-1.35, 2.75, 0);
      camera.up.set(1, 0, 0);
    } else {
      camera.position.set(0, 2.05, 1.38);
      camera.up.set(0, 1, 0);
    }
    const currentLook = new THREE.Vector3(0, 0, 0);
    camera.lookAt(currentLook);

    // 5-Light Billiard Rig (Grazing Shadow Key + 3 Overhead Shade SpotLights + Hemi + Rim)
    const hemi = new THREE.HemisphereLight(0xffd7a3, 0x3a2010, 0.58);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffd296, 2.4);
    keyLight.position.set(0.58, 1.85, 0.62);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.radius = 2.6;
    keyLight.shadow.camera.near = 0.4;
    keyLight.shadow.camera.far = 5.5;
    keyLight.shadow.camera.left = -1.55;
    keyLight.shadow.camera.right = 1.55;
    keyLight.shadow.camera.top = 0.92;
    keyLight.shadow.camera.bottom = -0.92;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.012;
    scene.add(keyLight);

    const spotLights: THREE.SpotLight[] = [-0.68, 0, 0.68].map((sx, idx) => {
      const sp = new THREE.SpotLight(0xffc272, 3.1, 6.2, 0.72, 0.68, 1.15);
      sp.position.set(sx, 1.44, 0);
      sp.target.position.set(sx * 0.85, 0, 0);
      if (idx === 1 && !isSoftwareGl) {
        sp.castShadow = true;
        sp.shadow.mapSize.set(1024, 1024);
        sp.shadow.camera.near = 0.5;
        sp.shadow.camera.far = 3.2;
        sp.shadow.bias = -0.0006;
        sp.shadow.normalBias = 0.015;
      }
      scene.add(sp);
      scene.add(sp.target);
      return sp;
    });

    const rimLight = new THREE.DirectionalLight(0xffa458, 0.95);
    rimLight.position.set(-1.6, 1.35, -1.45);
    scene.add(rimLight);

    // Optional Post-Processing Composer (Bloom + ACES Output) on Hardware WebGL
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    let renderPass: RenderPass | null = null;
    let outputPass: OutputPass | null = null;
    let composerRT: THREE.WebGLRenderTarget | null = null;

    if (!isSoftwareGl) {
      const maxSamples = renderer.capabilities.maxSamples || 0;
      composerRT = new THREE.WebGLRenderTarget(
        Math.max(1, Math.floor(width * renderer.getPixelRatio())),
        Math.max(1, Math.floor(height * renderer.getPixelRatio())),
        {
          type: THREE.HalfFloatType,
          samples: renderer.capabilities.isWebGL2 ? Math.min(2, maxSamples) : 0,
        }
      );
      composer = new EffectComposer(renderer, composerRT);
      renderPass = new RenderPass(scene, camera);
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        0.62,
        0.55,
        0.62
      );
      outputPass = new OutputPass();
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(outputPass);
    }

    const assets = buildBilliardSceneAssets(
      scene,
      renderer.capabilities.getMaxAnisotropy(),
      stateRef.current.cloth
    );
    assetsRef.current = assets;
    lightsRef.current = {
      scene,
      renderer,
      keyLight,
      spotLights,
      hemi,
      rimLight,
      bloomPass,
    };
    applyLightingPreset(stateRef.current.lighting, lightsRef.current, assets);

    // Aiming Guide Overlays (3D lines + Ghost Ball + Validity Ring)
    const aimGroup = new THREE.Group();
    scene.add(aimGroup);

    const aimLineMat = new THREE.LineDashedMaterial({
      color: 0xffffff,
      dashSize: 0.032,
      gapSize: 0.02,
      transparent: true,
      opacity: 0.85,
    });
    const aimLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(1, 0, 0),
    ]);
    const aimLine = new THREE.Line(aimLineGeo, aimLineMat);
    aimGroup.add(aimLine);

    const targetLineMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
    });
    const targetLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(1, 0, 0),
    ]);
    const targetLine = new THREE.Line(targetLineGeo, targetLineMat);
    aimGroup.add(targetLine);

    const deflectLineMat = new THREE.LineBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.65,
    });
    const deflectLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(1, 0, 0),
    ]);
    const deflectLine = new THREE.Line(deflectLineGeo, deflectLineMat);
    aimGroup.add(deflectLine);

    const ghostGeo = new THREE.RingGeometry(BALL_RADIUS * 0.72, BALL_RADIUS * 1.02, 28);
    const ghostMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const ghostRing = new THREE.Mesh(ghostGeo, ghostMat);
    ghostRing.rotation.x = -Math.PI / 2;
    ghostRing.position.y = 0.003;
    aimGroup.add(ghostRing);

    const ballInHandRingGeo = new THREE.RingGeometry(BALL_RADIUS * 1.25, BALL_RADIUS * 1.6, 32);
    const ballInHandRingMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const ballInHandRing = new THREE.Mesh(ballInHandRingGeo, ballInHandRingMat);
    ballInHandRing.rotation.x = -Math.PI / 2;
    ballInHandRing.position.y = 0.0035;
    scene.add(ballInHandRing);

    // Pooled Impact Shockwave Rings (Cue strike + Ball-to-Ball collision VFX)
    const vfxTex = createImpactRingTexture();
    const vfxGeo = new THREE.PlaneGeometry(0.16, 0.16);
    interface VfxSlot {
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      age: number;
      duration: number;
      maxScale: number;
      active: boolean;
    }
    const vfxPool: VfxSlot[] = Array.from({ length: 10 }, () => {
      const mat = new THREE.MeshBasicMaterial({
        map: vfxTex,
        color: 0xffe4a0,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(vfxGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, mat, age: 0, duration: 0.28, maxScale: 1, active: false };
    });

    // Pooled Impact Spark Particles (short-lived glowing dots bursting on cue strike / collisions)
    const sparkTex = createParticleDotTexture();
    const sparkGeo = new THREE.PlaneGeometry(0.045, 0.045);
    interface SparkSlot {
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      vx: number;
      vz: number;
      age: number;
      life: number;
      size: number;
      active: boolean;
    }
    const sparkPool: SparkSlot[] = Array.from({ length: 72 }, () => {
      const mat = new THREE.MeshBasicMaterial({
        map: sparkTex,
        color: 0xffe4a0,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, mat, vx: 0, vz: 0, age: 0, life: 0.4, size: 1, active: false };
    });

    const spawnSparks = (x: number, z: number, kind: VfxEvent['kind'], impulse: number) => {
      const count =
        kind === 'cue'
          ? 12 + Math.round(impulse * 8)
          : kind === 'cushion'
          ? 6 + Math.round(impulse * 5)
          : 8 + Math.round(Math.min(1, impulse) * 9);
      const color = kind === 'cue' ? 0x9be7ff : kind === 'cushion' ? 0xd6efff : 0xffd98a;
      const speedScale =
        kind === 'cue'
          ? 0.42 + impulse * 0.75
          : kind === 'cushion'
          ? 0.22 + impulse * 0.5
          : 0.3 + Math.min(1, impulse) * 0.75;
      let spawned = 0;
      for (const sp of sparkPool) {
        if (spawned >= count) break;
        if (sp.active) continue;
        const ang = Math.random() * Math.PI * 2;
        const spd = speedScale * (0.35 + Math.random() * 0.95);
        sp.active = true;
        sp.age = 0;
        sp.life = 0.32 + Math.random() * 0.26;
        sp.vx = Math.cos(ang) * spd;
        sp.vz = Math.sin(ang) * spd;
        sp.size = 0.55 + Math.random() * 0.85;
        sp.mat.color.setHex(color);
        sp.mat.opacity = 1;
        sp.mesh.position.set(
          x + Math.cos(ang) * 0.012,
          0.006 + Math.random() * 0.012,
          z + Math.sin(ang) * 0.012
        );
        sp.mesh.scale.setScalar(sp.size);
        sp.mesh.visible = true;
        spawned++;
      }
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pointer / Touch Interaction for Aiming & Ball-in-Hand Placement
    let dragging = false;
    let draggingCueBall = false;
    let downX = 0;
    let downY = 0;
    let prevAngle = 0;
    let lastPocketSnap = false;

    const getTablePoint = (clientX: number, clientY: number): THREE.Vector3 | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_ndc, camera);
      const hit = _raycaster.ray.intersectPlane(_feltPlane, _intersect);
      return hit ? _intersect : null;
    };

    const onPointerDown = (e: PointerEvent) => {
      audio.unlock();
      if (!stateRef.current.canInteract || stateRef.current.isShooting) return;
      renderer.domElement.setPointerCapture(e.pointerId);
      dragging = true;
      downX = e.clientX;
      downY = e.clientY;

      const pt = getTablePoint(e.clientX, e.clientY);
      const cue = ballsRef.current.find((b) => b.id === 0);
      if (!pt || !cue) return;

      if (stateRef.current.isPlacingCue) {
        draggingCueBall = true;
        const clamped = findNearestValidCuePos(
          ballsRef.current,
          pt.x,
          pt.z,
          stateRef.current.isBreakShot
        );
        stateRef.current.onCueBallMove(clamped.x, clamped.z);
        haptics.aimPocketSnap();
        return;
      }

      draggingCueBall = false;
      prevAngle = Math.atan2(pt.z - cue.z, pt.x - cue.x);
      if (!stateRef.current.fineAim) {
        stateRef.current.onAimChange(prevAngle);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragging || !stateRef.current.canInteract || stateRef.current.isShooting) return;
      const pt = getTablePoint(e.clientX, e.clientY);
      const cue = ballsRef.current.find((b) => b.id === 0);
      if (!pt || !cue) return;

      if (draggingCueBall && stateRef.current.isPlacingCue) {
        const clamped = findNearestValidCuePos(
          ballsRef.current,
          pt.x,
          pt.z,
          stateRef.current.isBreakShot
        );
        stateRef.current.onCueBallMove(clamped.x, clamped.z);
        return;
      }

      const rawAngle = Math.atan2(pt.z - cue.z, pt.x - cue.x);
      if (stateRef.current.fineAim) {
        // Fine precision aiming: relative horizontal/vertical drag delta
        const dx = e.clientX - downX;
        const dy = e.clientY - downY;
        downX = e.clientX;
        downY = e.clientY;
        const delta = (dx - dy * 0.5) * 0.0022;
        stateRef.current.onAimChange(aimAngleRef.current + delta);
      } else {
        // Smooth direct angle tracking
        let diff = rawAngle - prevAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        prevAngle = rawAngle;
        stateRef.current.onAimChange(rawAngle);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      draggingCueBall = false;
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);

    // Resize observer for Portrait <-> Landscape & real-device visualViewport responsiveness
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.visualViewport?.width || window.innerWidth;
      const h = container.clientHeight || window.visualViewport?.height || window.innerHeight;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer?.setSize(w, h);
      bloomPass?.resolution.set(w, h);
      stateRef.current.onOrientationChange(w < h);
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    window.visualViewport?.addEventListener('resize', handleResize);
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // WebGL Context Lost / Restored Safety
    const onContextLost = (ev: Event) => {
      ev.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    // Main Render Loop (syncs 3D meshes to physics state + smooth damped camera)
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      const st = stateRef.current;
      const balls = ballsRef.current;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const isPortrait = w < h;
      const aspect = w / Math.max(1, h);

      // 1. Update all 16 ball transforms & dynamic contact shadows
      const shadowShiftX = -keyLight.position.x * 0.0065;
      const shadowShiftZ = -keyLight.position.z * 0.0065;
      for (const b of balls) {
        const mesh = assets.ballMeshes.get(b.id);
        const shadow = assets.ballShadows.get(b.id);
        const shadowMat = assets.ballShadowMaterials.get(b.id);
        if (!mesh || !shadow || !shadowMat) continue;

        if (b.pocketed && b.dropProgress >= 1) {
          mesh.visible = false;
          shadow.visible = false;
        } else {
          mesh.visible = true;
          mesh.position.set(b.x, b.y, b.z);
          mesh.quaternion.set(b.qx, b.qy, b.qz, b.qw);

          const fade = b.pocketed ? Math.max(0, 1 - b.dropProgress) : 1;
          shadow.visible = fade > 0.02;
          shadow.position.set(b.x + shadowShiftX, 0.0015, b.z + shadowShiftZ);
          shadow.scale.setScalar(0.6 + fade * 0.4);
          shadowMat.opacity = 0.74 * fade;
        }
      }

      // 1b. Drain VFX queue & animate shockwave rings / spark bursts / pocket glow ripples
      if (vfxQueueRef && vfxQueueRef.current.length > 0) {
        const queued = vfxQueueRef.current.splice(0, vfxQueueRef.current.length);
        for (const ev of queued) {
          if (ev.kind === 'pocket' && ev.pocketIndex !== undefined) {
            const pMat = assets.pocketGlowMaterials[ev.pocketIndex];
            if (pMat) {
              pMat.color.setHex(0xffe08a);
              pMat.opacity = 1;
            }
          } else {
            const impulse = Math.max(0, Math.min(1, ev.impulse));
            const slot = vfxPool.find((s) => !s.active);
            if (slot) {
              slot.active = true;
              slot.age = 0;
              slot.duration = ev.kind === 'cue' ? 0.5 : ev.kind === 'cushion' ? 0.38 : 0.46;
              slot.maxScale =
                ev.kind === 'cue'
                  ? 1.7 + impulse * 1.3
                  : ev.kind === 'cushion'
                  ? 1.0 + impulse * 1.0
                  : 1.4 + impulse * 1.6;
              slot.mat.color.setHex(
                ev.kind === 'cue' ? 0x9be7ff : ev.kind === 'cushion' ? 0xd6efff : 0xffe09a
              );
              slot.mat.opacity = 0.95;
              slot.mesh.position.set(ev.x, 0.0045, ev.z);
              slot.mesh.scale.setScalar(0.35);
              slot.mesh.visible = true;
            }
            spawnSparks(ev.x, ev.z, ev.kind, impulse);
          }
        }
      }

      for (const slot of vfxPool) {
        if (!slot.active) continue;
        slot.age += delta;
        const p = slot.age / slot.duration;
        if (p >= 1) {
          slot.active = false;
          slot.mesh.visible = false;
        } else {
          const ease = 1 - Math.pow(1 - p, 3);
          slot.mesh.scale.setScalar(0.35 + ease * slot.maxScale);
          slot.mat.opacity = Math.pow(1 - p, 1.2) * 0.95;
        }
      }

      for (const sp of sparkPool) {
        if (!sp.active) continue;
        sp.age += delta;
        const p = sp.age / sp.life;
        if (p >= 1) {
          sp.active = false;
          sp.mesh.visible = false;
        } else {
          const drag = Math.exp(-delta * 4.2);
          sp.vx *= drag;
          sp.vz *= drag;
          sp.mesh.position.x += sp.vx * delta;
          sp.mesh.position.z += sp.vz * delta;
          sp.mesh.scale.setScalar(sp.size * (1 - p * 0.65));
          sp.mat.opacity = Math.pow(1 - p, 1.35);
        }
      }

      for (const pMat of assets.pocketGlowMaterials) {
        if (pMat.opacity > 0.005) {
          pMat.opacity *= Math.exp(-delta * 3.2);
          if (pMat.opacity < 0.005) pMat.opacity = 0;
        }
      }

      const cueBall = balls.find((b) => b.id === 0);
      const showAim =
        !st.isShooting && !st.isPlacingCue && cueBall && !cueBall.pocketed && st.canInteract;

      // 2. Cue Stick & Aiming Guide update
      if (showAim && cueBall) {
        const angle = aimAngleRef.current;
        const dirX = Math.cos(angle);
        const dirZ = Math.sin(angle);
        const pullOffset = 0.038 + pullBackRef.current * 0.34;

        assets.cueGroup.visible = true;
        assets.cueGroup.position.set(
          cueBall.x - dirX * pullOffset,
          BALL_RADIUS + 0.018,
          cueBall.z - dirZ * pullOffset
        );
        assets.cueGroup.rotation.set(0, -angle, -0.055);

        if (st.aimAssist) {
          const preview = computeAimPreview(
            balls,
            angle,
            st.playerGroup,
            st.isBreakShot
          );
          aimGroup.visible = true;
          const lineY = BALL_RADIUS * 0.48;
          const posAttr = aimLineGeo.attributes.position as THREE.BufferAttribute;
          posAttr.setXYZ(0, cueBall.x, lineY, cueBall.z);
          posAttr.setXYZ(1, preview.ghostX, lineY, preview.ghostZ);
          posAttr.needsUpdate = true;
          aimLine.computeLineDistances();

          ghostRing.position.set(preview.ghostX, 0.003, preview.ghostZ);
          ghostMat.color.setHex(
            preview.hitType === 'ball'
              ? preview.isLegalTarget
                ? 0xffffff
                : 0xf87171
              : 0x94a3b8
          );

          if (preview.hitType === 'ball' && preview.targetBallId !== null) {
            targetLine.visible = true;
            deflectLine.visible = true;

            const tPos = targetLineGeo.attributes.position as THREE.BufferAttribute;
            const projLen = preview.isLegalTarget ? 0.58 : 0.25;
            tPos.setXYZ(0, preview.hitX, lineY, preview.hitZ);
            tPos.setXYZ(
              1,
              preview.hitX + preview.targetDirX * projLen,
              lineY,
              preview.hitZ + preview.targetDirZ * projLen
            );
            tPos.needsUpdate = true;
            targetLineMat.color.setHex(preview.isLegalTarget ? 0x38bdf8 : 0xf87171);

            const dPos = deflectLineGeo.attributes.position as THREE.BufferAttribute;
            dPos.setXYZ(0, preview.ghostX, lineY, preview.ghostZ);
            dPos.setXYZ(
              1,
              preview.ghostX + preview.cueDeflectX * 0.24,
              lineY,
              preview.ghostZ + preview.cueDeflectZ * 0.24
            );
            dPos.needsUpdate = true;

            // Subtle pocket snap haptic cue
            if (preview.isLegalTarget && !lastPocketSnap) {
              lastPocketSnap = true;
              haptics.aimPocketSnap();
            }
          } else {
            lastPocketSnap = false;
            targetLine.visible = false;
            deflectLine.visible = false;
          }
        } else {
          aimGroup.visible = false;
        }
      } else {
        assets.cueGroup.visible = false;
        aimGroup.visible = false;
      }

      // 3. Ball-in-hand indicator ring (shown during Step 1 placement)
      if (st.isPlacingCue && !st.isShooting && cueBall && st.canInteract) {
        ballInHandRing.visible = true;
        ballInHandRing.position.set(cueBall.x, 0.0035, cueBall.z);
        const valid = isCuePositionValid(balls, cueBall.x, cueBall.z, st.isBreakShot);
        ballInHandRingMat.color.setHex(valid ? 0x34d399 : 0xf87171);
      } else {
        ballInHandRing.visible = false;
      }

      // 4. Adaptive Portrait/Landscape Camera Choreography (exact FOV + HUD-margin fit)
      const tanHalfFov = 0.404026; // tan(21 deg) for 42 deg vertical FOV
      const fullTan = 2 * tanHalfFov; // ~0.808
      const tableOuterL = 2.94;
      const tableOuterW = 1.64;

      if (st.cameraPreset === 'shooter' && cueBall && !cueBall.pocketed && !st.isShooting) {
        const ang = aimAngleRef.current;
        const distBack = isPortrait ? 1.15 : 0.92;
        const camH = isPortrait ? 0.56 : 0.42;
        _targetPos.set(
          cueBall.x - Math.cos(ang) * distBack,
          camH,
          cueBall.z - Math.sin(ang) * distBack
        );
        _targetLook.set(
          cueBall.x + Math.cos(ang) * 0.65,
          0.02,
          cueBall.z + Math.sin(ang) * 0.65
        );
        _targetUp.set(0, 1, 0);
      } else if (st.cameraPreset === 'top') {
        if (isPortrait) {
          // Portrait: vertical space loses ~26% to top header/banner + bottom thumb dock
          const reqV = tableOuterL / 0.72;
          const reqH = tableOuterW / 0.9;
          const hDist = Math.max(reqV / fullTan, reqH / (fullTan * Math.max(0.36, aspect)));
          _targetPos.set(0.02, hDist, 0);
          _targetLook.set(0.02, 0, 0);
          _targetUp.set(1, 0, 0);
        } else {
          // Landscape: top bar + bottom bar take ~22% vertical; right power bar takes ~12% width
          const reqV = tableOuterW / 0.72;
          const reqH = tableOuterL / 0.82;
          const hDist = Math.max(reqV / fullTan, reqH / (fullTan * Math.max(1.0, aspect)));
          _targetPos.set(0.12, hDist, 0);
          _targetLook.set(0.12, 0, 0);
          _targetUp.set(0, 0, -1);
        }
      } else {
        // 'angled' tournament perspective
        if (isPortrait) {
          const reqV = tableOuterL / 0.72;
          const reqH = tableOuterW / 0.88;
          const dist = Math.max(reqV / fullTan, reqH / (fullTan * Math.max(0.36, aspect)));
          _targetPos.set(-dist * 0.34, dist * 0.94, 0);
          _targetLook.set(0.06, 0, 0);
          _targetUp.set(1, 0, 0);
        } else {
          const reqV = tableOuterW / 0.7;
          const reqH = tableOuterL / 0.82;
          const dist = Math.max(reqV / fullTan, reqH / (fullTan * Math.max(1.0, aspect)));
          _targetPos.set(0.12, dist * 0.84, dist * 0.54);
          _targetLook.set(0.12, -0.04, 0.04);
          _targetUp.set(0, 1, 0);
        }
      }

      const dampLambda = 7.5;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, dampLambda, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, dampLambda, delta);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, dampLambda, delta);

      currentLook.x = THREE.MathUtils.damp(currentLook.x, _targetLook.x, dampLambda, delta);
      currentLook.y = THREE.MathUtils.damp(currentLook.y, _targetLook.y, dampLambda, delta);
      currentLook.z = THREE.MathUtils.damp(currentLook.z, _targetLook.z, dampLambda, delta);

      camera.up.x = THREE.MathUtils.damp(camera.up.x, _targetUp.x, dampLambda, delta);
      camera.up.y = THREE.MathUtils.damp(camera.up.y, _targetUp.y, dampLambda, delta);
      camera.up.z = THREE.MathUtils.damp(camera.up.z, _targetUp.z, dampLambda, delta);
      camera.up.normalize();
      camera.lookAt(currentLook);

      // Hide overhead lamp fixture cleanly when camera looks down from above it
      assets.lampGroup.visible = camera.position.y < 1.35;

      // Subtle felt ambient tint reference (unused var avoided)
      void _vec3A;
      void _vec3B;
      void CLOTH_PALETTES;
      void HALF_L;
      void HALF_W;

      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      aimLineGeo.dispose();
      aimLineMat.dispose();
      targetLineGeo.dispose();
      targetLineMat.dispose();
      deflectLineGeo.dispose();
      deflectLineMat.dispose();
      ghostGeo.dispose();
      ghostMat.dispose();
      ballInHandRingGeo.dispose();
      ballInHandRingMat.dispose();
      vfxGeo.dispose();
      vfxTex.dispose();
      vfxPool.forEach((s) => s.mat.dispose());
      sparkGeo.dispose();
      sparkTex.dispose();
      sparkPool.forEach((s) => s.mat.dispose());
      envRT.dispose();
      composer?.dispose();
      composerRT?.dispose();
      bloomPass?.dispose();
      renderPass?.dispose();
      outputPass?.dispose();
      assets.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      assetsRef.current = null;
      lightsRef.current = null;
    };
  }, [aimAngleRef, ballsRef, pullBackRef, vfxQueueRef]);

  return (
    <div
      ref={mountRef}
      className="fixed inset-0 w-full h-full overflow-hidden bg-[#0D1114]"
      style={{ touchAction: 'none' }}
    />
  );
};
