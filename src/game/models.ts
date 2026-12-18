import * as THREE from 'three';
import {
  BALL_RADIUS,
  HALF_L,
  HALF_W,
  POCKETS,
  TABLE_LENGTH,
  TABLE_WIDTH,
} from './physics';
import {
  createBallTexture,
  createContactShadowTexture,
  createFeltBumpTexture,
  createFeltTexture,
  createFloorTexture,
  createLightBeamTexture,
  createWoodRoughnessTexture,
  createWoodTexture,
} from './textures';
import { ClothPreset } from './types';

export interface TableAssets {
  tableGroup: THREE.Group;
  feltMaterial: THREE.MeshStandardMaterial;
  cushionMaterial: THREE.MeshStandardMaterial;
  railMaterial: THREE.MeshPhysicalMaterial;
  lampGroup: THREE.Group;
  lampBulbMaterials: THREE.MeshStandardMaterial[];
  lampBeamMaterials: THREE.MeshBasicMaterial[];
  pocketGlowMaterials: THREE.MeshBasicMaterial[];
  cueGroup: THREE.Group;
  ballMeshes: Map<number, THREE.Mesh>;
  ballShadows: Map<number, THREE.Mesh>;
  ballShadowMaterials: Map<number, THREE.MeshBasicMaterial>;
  dispose: () => void;
}

/**
 * Procedural Billiard-Hall IBL environment scene for PMREMGenerator.
 * Gives glossy phenolic balls and brass trim realistic 3-lamp overhead specular reflections.
 */
export function createHallEnvironmentScene(): { scene: THREE.Scene; dispose: () => void } {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0b0e14);

  const items: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(obj: T): T => {
    items.push(obj);
    return obj;
  };

  // Warm dark room enclosure
  const roomGeo = keep(new THREE.BoxGeometry(12, 7, 10));
  const roomMat = keep(
    new THREE.MeshBasicMaterial({
      color: 0x151922,
      side: THREE.BackSide,
    })
  );
  envScene.add(new THREE.Mesh(roomGeo, roomMat));

  // Subtle floor bounce strip
  const floorBounceGeo = keep(new THREE.PlaneGeometry(8, 5));
  const floorBounceMat = keep(new THREE.MeshBasicMaterial({ color: 0x1e1812 }));
  const floorBounce = new THREE.Mesh(floorBounceGeo, floorBounceMat);
  floorBounce.rotation.x = -Math.PI / 2;
  floorBounce.position.y = -2.4;
  envScene.add(floorBounce);

  // 3 luminous overhead billiard lamp panels (reflected cleanly in every glossy ball!)
  const panelGeo = keep(new THREE.PlaneGeometry(0.9, 0.72));
  const panelMat = keep(new THREE.MeshBasicMaterial({ color: 0xfff0d4, side: THREE.DoubleSide }));
  panelMat.color.multiplyScalar(3.4);
  [-1.5, 0, 1.5].forEach((px) => {
    const p = new THREE.Mesh(panelGeo, panelMat);
    p.rotation.x = Math.PI / 2;
    p.position.set(px, 3.0, 0);
    envScene.add(p);
  });

  // Soft side accent wall panels (warm amber + cool slate separation)
  const accentGeo = keep(new THREE.PlaneGeometry(5.5, 1.4));
  const warmMat = keep(new THREE.MeshBasicMaterial({ color: 0x3b2616, side: THREE.DoubleSide }));
  const warmWall = new THREE.Mesh(accentGeo, warmMat);
  warmWall.position.set(0, 0.4, -4.5);
  envScene.add(warmWall);

  const coolMat = keep(new THREE.MeshBasicMaterial({ color: 0x1c2b42, side: THREE.DoubleSide }));
  const coolWall = new THREE.Mesh(accentGeo, coolMat);
  coolWall.position.set(0, 0.4, 4.5);
  envScene.add(coolWall);

  return {
    scene: envScene,
    dispose: () => items.forEach((i) => i.dispose()),
  };
}

export function buildBilliardSceneAssets(
  scene: THREE.Scene,
  maxAnisotropy: number,
  initialCloth: ClothPreset
): TableAssets {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Floor plane grounded below table legs
  const floorTex = track(createFloorTexture(maxAnisotropy));
  const floorGeo = track(new THREE.PlaneGeometry(16, 16));
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.72,
      metalness: 0.05,
    })
  );
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = -0.82;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // Table base shadow grounding on floor
  const tableFloorShadowGeo = track(new THREE.PlaneGeometry(3.8, 2.3));
  const contactTex = track(createContactShadowTexture());
  const tableFloorShadowMat = track(
    new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    })
  );
  const tableFloorShadow = new THREE.Mesh(tableFloorShadowGeo, tableFloorShadowMat);
  tableFloorShadow.rotation.x = -Math.PI / 2;
  tableFloorShadow.position.y = -0.8;
  scene.add(tableFloorShadow);

  // Composite Pool Table Group (multi-part architectural build)
  const tableGroup = new THREE.Group();
  scene.add(tableGroup);

  const feltTex = track(createFeltTexture(initialCloth, maxAnisotropy));
  const feltBumpTex = track(createFeltBumpTexture(maxAnisotropy));
  const feltMaterial = track(
    new THREE.MeshStandardMaterial({
      map: feltTex,
      bumpMap: feltBumpTex,
      bumpScale: 0.0022,
      roughness: 0.9,
      metalness: 0.02,
    })
  );

  // 1. Slate Bed (y = 0)
  const bedGeo = track(new THREE.BoxGeometry(TABLE_LENGTH + 0.09, 0.04, TABLE_WIDTH + 0.09));
  const bedMesh = new THREE.Mesh(bedGeo, feltMaterial);
  bedMesh.position.y = -0.02;
  bedMesh.receiveShadow = true;
  tableGroup.add(bedMesh);

  // 2. Cloth Cushion Bumpers (broken into 6 segments around pocket mouths)
  const cushionMaterial = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#13583B'),
      bumpMap: feltBumpTex,
      bumpScale: 0.0018,
      roughness: 0.86,
      metalness: 0.02,
    })
  );
  const syncCushionColor = (preset: ClothPreset) => {
    const map: Record<ClothPreset, number> = {
      emerald: 0x13583b,
      sapphire: 0x134574,
      burgundy: 0x621a28,
    };
    cushionMaterial.color.setHex(map[preset]);
  };
  syncCushionColor(initialCloth);

  const cH = 0.038;
  const cY = 0.019;
  const cD = 0.036;
  const topLen = HALF_L - 0.072 - 0.062;
  const topCenter = (0.062 + (HALF_L - 0.072)) * 0.5;
  const sideLen = TABLE_WIDTH - 0.072 * 2;

  const addCushion = (w: number, d: number, x: number, z: number) => {
    const geo = track(new THREE.BoxGeometry(w, cH, d));
    const mesh = new THREE.Mesh(geo, cushionMaterial);
    mesh.position.set(x, cY, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    tableGroup.add(mesh);
  };
  // Top (-Z) & Bottom (+Z) cushion segments
  addCushion(topLen, cD, -topCenter, -HALF_W - cD * 0.5);
  addCushion(topLen, cD, topCenter, -HALF_W - cD * 0.5);
  addCushion(topLen, cD, -topCenter, HALF_W + cD * 0.5);
  addCushion(topLen, cD, topCenter, HALF_W + cD * 0.5);
  // Left (-X) & Right (+X) cushion segments
  addCushion(cD, sideLen, -HALF_L - cD * 0.5, 0);
  addCushion(cD, sideLen, HALF_L + cD * 0.5, 0);

  // 3. Mahogany Outer Hardwood Rails
  const woodTex = track(createWoodTexture(maxAnisotropy));
  const woodRoughTex = track(createWoodRoughnessTexture(maxAnisotropy));
  const woodMat = track(
    new THREE.MeshPhysicalMaterial({
      map: woodTex,
      roughnessMap: woodRoughTex,
      roughness: 0.34,
      metalness: 0.04,
      clearcoat: 0.72,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.2,
    })
  );

  const railThickness = 0.115;
  const railHeight = 0.052;
  const railY = 0.018;

  const addRail = (w: number, d: number, x: number, z: number) => {
    const geo = track(new THREE.BoxGeometry(w, railHeight, d));
    const mesh = new THREE.Mesh(geo, woodMat);
    mesh.position.set(x, railY, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    tableGroup.add(mesh);
  };
  const outerL = TABLE_LENGTH + railThickness * 2 + 0.04;
  addRail(outerL, railThickness, 0, -HALF_W - cD - railThickness * 0.5 + 0.008);
  addRail(outerL, railThickness, 0, HALF_W + cD + railThickness * 0.5 - 0.008);
  addRail(railThickness, TABLE_WIDTH + 0.06, -HALF_L - cD - railThickness * 0.5 + 0.008, 0);
  addRail(railThickness, TABLE_WIDTH + 0.06, HALF_L + cD + railThickness * 0.5 - 0.008, 0);

  // 4. Pearl-Brass Diamond Sights along the hardwood rails
  const brassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4a853,
      roughness: 0.24,
      metalness: 0.88,
    })
  );
  const diamondGeo = track(new THREE.OctahedronGeometry(0.007, 0));
  const addSight = (x: number, z: number) => {
    const s = new THREE.Mesh(diamondGeo, brassMat);
    s.scale.set(1.1, 0.35, 1.1);
    s.position.set(x, railY + railHeight * 0.5 + 0.001, z);
    tableGroup.add(s);
  };
  const sightXs = [-0.9525, -0.635, -0.3175, 0.3175, 0.635, 0.9525];
  const longRailZ = HALF_W + cD + railThickness * 0.46;
  sightXs.forEach((sx) => {
    addSight(sx, -longRailZ);
    addSight(sx, longRailZ);
  });
  const sightZs = [-0.3175, 0, 0.3175];
  const shortRailX = HALF_L + cD + railThickness * 0.46;
  sightZs.forEach((sz) => {
    addSight(-shortRailX, sz);
    addSight(shortRailX, sz);
  });

  // 5. Six Pockets: Deep Dark Liners + Cast Brass Pocket Plates
  const pocketWellMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x070809,
      roughness: 0.95,
      metalness: 0.0,
    })
  );
  const pocketLipMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1512,
      roughness: 0.65,
      metalness: 0.15,
    })
  );

  const pocketGlowMaterials: THREE.MeshBasicMaterial[] = [];
  const pocketGlowGeo = track(new THREE.RingGeometry(0.048, 0.088, 28));

  POCKETS.forEach((p) => {
    const wellGeo = track(new THREE.CylinderGeometry(p.radius * 0.95, p.radius * 0.78, 0.08, 24));
    const well = new THREE.Mesh(wellGeo, pocketWellMat);
    well.position.set(p.x, -0.038, p.z);
    tableGroup.add(well);

    const rimGeo = track(
      new THREE.TorusGeometry(p.radius * 0.96, 0.011, 10, 24, p.isCorner ? Math.PI * 1.45 : Math.PI * 1.15)
    );
    const rim = new THREE.Mesh(rimGeo, brassMat);
    rim.rotation.x = Math.PI / 2;
    if (p.isCorner) {
      const ang = Math.atan2(p.z, p.x);
      rim.rotation.z = ang - Math.PI * 0.72;
    } else {
      rim.rotation.z = p.z < 0 ? Math.PI * 0.93 : -Math.PI * 0.07;
    }
    rim.position.set(p.x, 0.038, p.z);
    rim.castShadow = true;
    tableGroup.add(rim);

    const collarGeo = track(new THREE.RingGeometry(p.radius * 0.85, p.radius * 1.05, 24));
    const collar = new THREE.Mesh(collarGeo, pocketLipMat);
    collar.rotation.x = -Math.PI / 2;
    collar.position.set(p.x, 0.002, p.z);
    tableGroup.add(collar);

    const glowMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xf4c76b,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    pocketGlowMaterials.push(glowMat);
    const glowMesh = new THREE.Mesh(pocketGlowGeo, glowMat);
    glowMesh.rotation.x = -Math.PI / 2;
    glowMesh.position.set(p.x, 0.004, p.z);
    tableGroup.add(glowMesh);
  });

  // 6. Table Cabinet Apron & 4 Tapered Hardwood Legs with Brass Feet
  const apronGeo = track(new THREE.BoxGeometry(TABLE_LENGTH + 0.16, 0.14, TABLE_WIDTH + 0.16));
  const apron = new THREE.Mesh(apronGeo, woodMat);
  apron.position.y = -0.1;
  apron.castShadow = true;
  tableGroup.add(apron);

  const legGeo = track(new THREE.CylinderGeometry(0.068, 0.045, 0.65, 16));
  const footGeo = track(new THREE.CylinderGeometry(0.048, 0.052, 0.05, 16));
  const legPositions = [
    [-HALF_L + 0.18, -HALF_W + 0.14],
    [HALF_L - 0.18, -HALF_W + 0.14],
    [-HALF_L + 0.18, HALF_W - 0.14],
    [HALF_L - 0.18, HALF_W - 0.14],
  ];
  legPositions.forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, woodMat);
    leg.position.set(lx, -0.47, lz);
    leg.castShadow = true;
    tableGroup.add(leg);

    const foot = new THREE.Mesh(footGeo, brassMat);
    foot.position.set(lx, -0.795, lz);
    tableGroup.add(foot);
  });

  // 7. Suspended 3-Shade Billiard Lamp (fades smoothly when camera rises directly above it)
  const lampGroup = new THREE.Group();
  lampGroup.position.set(0, 1.48, 0);
  scene.add(lampGroup);

  const lampBarGeo = track(new THREE.CylinderGeometry(0.012, 0.012, 1.65, 12));
  const lampBar = new THREE.Mesh(lampBarGeo, brassMat);
  lampBar.rotation.z = Math.PI / 2;
  lampGroup.add(lampBar);

  const rodGeo = track(new THREE.CylinderGeometry(0.008, 0.008, 0.9, 10));
  [-0.55, 0.55].forEach((rx) => {
    const rod = new THREE.Mesh(rodGeo, brassMat);
    rod.position.set(rx, 0.45, 0);
    lampGroup.add(rod);
  });

  const shadeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0f3b28,
      roughness: 0.25,
      metalness: 0.45,
      side: THREE.DoubleSide,
    })
  );
  const shadeGeo = track(new THREE.ConeGeometry(0.18, 0.14, 24, 1, true));
  const bulbGeo = track(new THREE.SphereGeometry(0.042, 16, 12));
  const beamGeo = track(new THREE.ConeGeometry(0.68, 1.38, 28, 1, true));
  const beamTex = track(createLightBeamTexture());
  const lampBulbMaterials: THREE.MeshStandardMaterial[] = [];
  const lampBeamMaterials: THREE.MeshBasicMaterial[] = [];

  [-0.68, 0, 0.68].forEach((sx) => {
    const shade = new THREE.Mesh(shadeGeo, shadeMat);
    shade.position.set(sx, -0.05, 0);
    lampGroup.add(shade);

    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(0.18, 0.007, 8, 24)), brassMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(sx, -0.12, 0);
    lampGroup.add(rim);

    const bulbMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xfff5d6,
        emissive: 0xffd28a,
        emissiveIntensity: 2.2,
        roughness: 0.2,
      })
    );
    lampBulbMaterials.push(bulbMat);
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(sx, -0.08, 0);
    lampGroup.add(bulb);

    const beamMat = track(
      new THREE.MeshBasicMaterial({
        map: beamTex,
        color: 0xffd599,
        transparent: true,
        opacity: 0.1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    lampBeamMaterials.push(beamMat);
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(sx, -0.81, 0);
    lampGroup.add(beam);
  });

  // 8. 16 Phenolic Billiard Balls + Contact Shadow Discs
  const ballGeo = track(new THREE.SphereGeometry(BALL_RADIUS, 32, 24));
  const shadowPlaneGeo = track(new THREE.PlaneGeometry(BALL_RADIUS * 2.85, BALL_RADIUS * 2.85));
  const ballMeshes = new Map<number, THREE.Mesh>();
  const ballShadows = new Map<number, THREE.Mesh>();
  const ballShadowMaterials = new Map<number, THREE.MeshBasicMaterial>();

  for (let id = 0; id <= 15; id++) {
    const tex = track(createBallTexture(id, maxAnisotropy));
    const mat = track(
      new THREE.MeshPhysicalMaterial({
        map: tex,
        roughness: 0.08,
        metalness: 0.02,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.35,
      })
    );
    const mesh = new THREE.Mesh(ballGeo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    ballMeshes.set(id, mesh);

    const sMat = track(
      new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      })
    );
    const sMesh = new THREE.Mesh(shadowPlaneGeo, sMat);
    sMesh.rotation.x = -Math.PI / 2;
    sMesh.position.y = 0.0015;
    scene.add(sMesh);
    ballShadows.set(id, sMesh);
    ballShadowMaterials.set(id, sMat);
  }

  // 9. Multi-part 3D Cue Stick (Tip at origin extending toward -X)
  const cueGroup = new THREE.Group();
  scene.add(cueGroup);

  const tipMat = track(new THREE.MeshStandardMaterial({ color: 0x2a6696, roughness: 0.85 }));
  const ferruleMat = track(new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.3 }));
  const shaftMat = track(
    new THREE.MeshStandardMaterial({ color: 0xe6cda5, roughness: 0.32, metalness: 0.03 })
  );
  const buttMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x2b1710,
      roughness: 0.24,
      clearcoat: 0.7,
    })
  );

  // Align cylinder along X axis (tip at x = 0, butt at x = -1.45)
  const addCuePart = (
    rFront: number,
    rBack: number,
    len: number,
    centerX: number,
    mat: THREE.Material
  ) => {
    const g = track(new THREE.CylinderGeometry(rFront, rBack, len, 16));
    g.rotateZ(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat);
    m.position.x = centerX;
    m.castShadow = true;
    cueGroup.add(m);
  };

  addCuePart(0.0062, 0.0064, 0.008, -0.004, tipMat); // Blue chalked tip
  addCuePart(0.0064, 0.0068, 0.022, -0.019, ferruleMat); // Ivory ferrule
  addCuePart(0.0068, 0.0105, 0.72, -0.39, shaftMat); // Maple shaft
  addCuePart(0.0106, 0.0108, 0.028, -0.764, brassMat); // Brass joint collar
  addCuePart(0.0108, 0.0155, 0.66, -1.108, buttMat); // Rosewood butt

  return {
    tableGroup,
    feltMaterial,
    cushionMaterial,
    railMaterial: woodMat,
    lampGroup,
    lampBulbMaterials,
    lampBeamMaterials,
    pocketGlowMaterials,
    cueGroup,
    ballMeshes,
    ballShadows,
    ballShadowMaterials,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
