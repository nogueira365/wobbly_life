import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat } from './types';
import { COLLISION_GROUP_WORLD, WobblyCharacter, makeCollisionGroups } from './WobblyCharacter';

type VillagerMode = 'dance' | 'walk' | 'drum' | 'lagoon';

interface TribalVillager {
  group: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  head: THREE.Group;
  mode: VillagerMode;
  homePos: THREE.Vector3;
  targetPos: THREE.Vector3;
  yaw: number;
  speed: number;
  phase: number;
  orbitAngle: number;
  orbitRadius: number;
  waitTimer: number;
}

/**
 * Builds Bridge 4->5 (x = 229..247) and Island 5 — "🏕️ Ilha da Aldeia Indígena" (center x = 272, z = 0):
 * - Central Bonfire Plaza with flickering flames, rising sparks, village drums & 4 sittable log benches!
 * - 4 Traditional Thatched Ocas (2 walk-in hollow ocas with woven mats & terracotta pottery!)
 * - Village Lagoon with lotus flowers, wooden dock & Rideable Wooden Canoe (C + WASD to paddle!)
 * - 18 Lively Animated Wobbly Villagers with colorful feathered cocares dancing, walking, drumming & waving!
 */
export class TribalIsland {
  public readonly centerX = 272;
  public readonly centerZ = 0;
  public readonly seats: RideSeat[] = [];

  private villagers: TribalVillager[] = [];
  private flames: THREE.Mesh[] = [];
  private fireLight!: THREE.PointLight;
  private sparks: { mesh: THREE.Mesh; speed: number; baseX: number; baseZ: number }[] = [];

  // Rideable Wooden Canoe on the Village Lagoon
  private canoeGroup!: THREE.Group;
  private canoePos = new THREE.Vector3(261.5, 0.24, 13.5);
  private canoeYaw = 0.5;
  private readonly lagoonCenter = new THREE.Vector3(261.5, 0.08, 13.5);

  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly helpers: WorldBuilderHelpers
  ) {
    this.buildVillageBridge();
    this.buildTribalIslandBase();
    this.buildCentralBonfire();
    this.buildOcas();
    this.buildCanoeLagoon();
    this.buildCraftsAndTrees();
    this.spawnVillagers();
  }

  private buildVillageBridge(): void {
    // Rustic bamboo & wood bridge connecting Island 4 (x=229) to Island 5 (x=247)
    const deckColor = '#c28b52';
    const trimColor = '#8d5b2d';

    this.helpers.addStaticBox(
      231.5,
      0.26,
      0,
      3.15,
      0.16,
      2.65,
      deckColor,
      new THREE.Euler(0, 0, 0.085),
      0.95
    );
    this.helpers.addStaticBox(238.0, 0.52, 0, 3.65, 0.16, 2.65, deckColor, undefined, 0.95);
    this.helpers.addStaticBox(
      244.5,
      0.26,
      0,
      3.15,
      0.16,
      2.65,
      deckColor,
      new THREE.Euler(0, 0, -0.085),
      0.95
    );

    const plankMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.88 });
    for (let x = 229.4; x <= 246.6; x += 0.95) {
      const distFromMid = Math.abs(x - 238);
      const y = distFromMid < 3.5 ? 0.69 : Math.max(0.14, 0.69 - (distFromMid - 3.5) * 0.085);
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 5.1), plankMat);
      plank.position.set(x, y, 0);
      plank.receiveShadow = true;
      this.scene.add(plank);
    }

    for (const side of [-2.55, 2.55]) {
      this.helpers.addStaticBox(238.0, 1.05, side, 9.2, 0.42, 0.12, '#b45309');
      for (const px of [230.5, 235.5, 240.5, 245.5]) {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.26, 3.6, 8),
          new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 })
        );
        pillar.position.set(px, -1.1, side);
        pillar.castShadow = true;
        this.scene.add(pillar);
      }
    }

    // Colorful feathered bamboo bridge towers
    const bambooMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.7 });
    const featherColors = ['#ef4444', '#fbbf24', '#22c55e', '#38bdf8'];
    for (const tx of [233.5, 242.5]) {
      for (const tz of [-2.6, 2.6]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 5.2, 10), bambooMat);
        post.position.set(tx, 2.5, tz);
        post.castShadow = true;
        this.scene.add(post);

        for (let f = 0; f < 3; f++) {
          const feather = new THREE.Mesh(
            new THREE.ConeGeometry(0.16, 0.65, 5),
            new THREE.MeshStandardMaterial({ color: featherColors[f % featherColors.length] })
          );
          feather.position.set(tx, 5.25, tz);
          feather.rotation.z = (f - 1) * 0.42;
          this.scene.add(feather);
        }
      }
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 5.6, 8), bambooMat);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(tx, 4.65, 0);
      this.scene.add(bar);
    }
  }

  private buildTribalIslandBase(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, -1.0, cz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(25, 1.0, 25)
        .setFriction(0.85)
        .setRestitution(0.08)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const grassMesh = new THREE.Mesh(
      new THREE.BoxGeometry(50, 2, 50),
      new THREE.MeshStandardMaterial({ color: '#65a30d', roughness: 0.88 })
    );
    grassMesh.position.set(cx, -1, cz);
    grassMesh.receiveShadow = true;
    this.scene.add(grassMesh);

    const sandMesh = new THREE.Mesh(
      new THREE.BoxGeometry(56, 1.4, 56),
      new THREE.MeshStandardMaterial({ color: '#f7df99', roughness: 0.9 })
    );
    sandMesh.position.set(cx, -1.55, cz);
    sandMesh.receiveShadow = true;
    this.scene.add(sandMesh);

    // Warm earthen central village plaza circle + dirt path from bridge
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(11.5, 11.8, 0.06, 36),
      new THREE.MeshStandardMaterial({ color: '#d6a76c', roughness: 0.92 })
    );
    plaza.position.set(cx, 0.02, cz);
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    const entryPath = new THREE.Mesh(
      new THREE.BoxGeometry(50, 0.05, 4.4),
      new THREE.MeshStandardMaterial({ color: '#d6a76c', roughness: 0.92 })
    );
    entryPath.position.set(cx, 0.018, 0);
    entryPath.receiveShadow = true;
    this.scene.add(entryPath);

    // Natural timber perimeter fences (open West & East gateways at z ∈ [-3.2, 3.2])
    const fenceColor = '#b45309';
    const postColor = '#78350f';
    const minX = cx - 24.4;
    const maxX = cx + 24.4;
    const minZ = -24.4;
    const maxZ = 24.4;

    // South fence split around Race Track gateway (x ∈ [268.5, 275.5])!
    this.helpers.addStaticBox(cx, 0.65, minZ, 24.4, 0.12, 0.08, fenceColor);
    this.helpers.addStaticBox(258.0, 0.65, maxZ, 10.4, 0.12, 0.08, fenceColor);
    this.helpers.addStaticBox(286.0, 0.65, maxZ, 10.4, 0.12, 0.08, fenceColor);
    this.helpers.addStaticBox(maxX, 0.65, -13.8, 0.08, 0.12, 10.6, fenceColor);
    this.helpers.addStaticBox(maxX, 0.65, 13.8, 0.08, 0.12, 10.6, fenceColor);
    this.helpers.addStaticBox(minX, 0.65, -13.8, 0.08, 0.12, 10.6, fenceColor);
    this.helpers.addStaticBox(minX, 0.65, 13.8, 0.08, 0.12, 10.6, fenceColor);

    const southRaceTrail = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.05, 16),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.85 })
    );
    southRaceTrail.position.set(272, 0.018, 17);
    this.scene.add(southRaceTrail);

    for (let i = -22; i <= 22; i += 4) {
      this.helpers.addStaticBox(cx + i, 0.5, minZ, 0.14, 0.5, 0.14, postColor);
      if (cx + i < 268.5 || cx + i > 275.5) {
        this.helpers.addStaticBox(cx + i, 0.5, maxZ, 0.14, 0.5, 0.14, postColor);
      }
      if (Math.abs(i) >= 4) {
        this.helpers.addStaticBox(maxX, 0.5, i, 0.14, 0.5, 0.14, postColor);
        this.helpers.addStaticBox(minX, 0.5, i, 0.14, 0.5, 0.14, postColor);
      }
    }

    // Welcoming Painted Wooden Village Arch at x = 249.2
    const archMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.8 });
    const redMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5 });
    for (const zSign of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 4.8, 10), archMat);
      col.position.set(249.2, 2.4, zSign * 3.2);
      col.castShadow = true;
      this.scene.add(col);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.9, 7.2), redMat);
    header.position.set(249.2, 4.75, 0);
    header.castShadow = true;
    this.scene.add(header);
  }

  private buildCentralBonfire(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    // Ring of river stones around the fire
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.9, flatShading: true });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), stoneMat);
      st.position.set(cx + Math.cos(a) * 1.45, 0.18, cz + Math.sin(a) * 1.45);
      this.scene.add(st);
    }

    // Crossed wooden firewood logs
    const logMat = new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.9 });
    for (let i = 0; i < 4; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.0, 8), logMat);
      log.position.set(cx, 0.28, cz);
      log.rotation.z = Math.PI / 2 - 0.25;
      log.rotation.y = (i / 4) * Math.PI;
      this.scene.add(log);
    }

    // Animated 3D Flames!
    const flameColors = ['#ff4500', '#f97316', '#facc15'];
    flameColors.forEach((col, i) => {
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.85 - i * 0.2, 2.1 - i * 0.3, 7),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 1.3,
          transparent: true,
          opacity: 0.9
        })
      );
      flame.position.set(cx, 1.05 - i * 0.1, cz);
      this.scene.add(flame);
      this.flames.push(flame);
    });

    // Rising glowing fire sparks
    const sparkMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 1.5
    });
    for (let i = 0; i < 12; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), sparkMat);
      const sx = cx + (Math.random() - 0.5) * 1.0;
      const sz = cz + (Math.random() - 0.5) * 1.0;
      sp.position.set(sx, 0.8 + Math.random() * 3.0, sz);
      this.scene.add(sp);
      this.sparks.push({ mesh: sp, speed: 1.2 + Math.random() * 1.1, baseX: sx, baseZ: sz });
    }

    this.fireLight = new THREE.PointLight('#ff8c00', 4.0, 22, 1.2);
    this.fireLight.position.set(cx, 2.6, cz);
    this.scene.add(this.fireLight);

    // 4 Sittable Wooden Log Benches arranged around the bonfire!
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const bx = cx + Math.cos(a) * 4.2;
      const bz = cz + Math.sin(a) * 4.2;
      const benchYaw = Math.atan2(cx - bx, cz - bz) + Math.PI;

      this.helpers.addStaticBox(
        bx,
        0.34,
        bz,
        1.15,
        0.34,
        0.4,
        '#8d5b2d',
        new THREE.Euler(0, benchYaw, 0)
      );

      this.seats.push({
        id: `tribal-bonfire-log-${i}`,
        kind: 'stool',
        label: 'Banco da Fogueira 🔥',
        actionHint: 'Aproveite a fogueira e a dança da aldeia! | C ou Espaço: Sair',
        maxInteractDist: 2.8,
        dismountBoost: 5.8,
        getPose: (outPos, outQuat, outVel) => {
          outPos.set(bx, 0.86, bz);
          outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), benchYaw);
          outVel.set(0, 0, 0);
        }
      });
    }

    // Village Drums next to the plaza!
    const drumMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.7 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.8 });
    const drumCoords = [
      [cx - 5.5, cz - 2.5],
      [cx + 5.5, cz - 2.5],
      [cx - 5.5, cz + 2.5],
      [cx + 5.5, cz + 2.5]
    ];
    for (const [dx, dz] of drumCoords) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.32, 0.72, 12), drumMat);
      drum.position.set(dx, 0.36, dz);
      drum.castShadow = true;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.04, 12), skinMat);
      top.position.set(dx, 0.73, dz);
      this.scene.add(drum, top);
    }
  }

  private buildOcas(): void {
    // 2 Large Walk-in Ocas (using hollow buildings + giant domed straw thatched roofs!)
    const walkInOcas = [
      { x: 263, z: -15.5, color: '#d6a76c' },
      { x: 277, z: -16.0, color: '#c28b52' }
    ];

    const strawMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.92,
      flatShading: true
    });
    const bandMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.6 });

    for (const oca of walkInOcas) {
      this.helpers.addHollowBuilding({
        x: oca.x,
        z: oca.z,
        hx: 3.8,
        height: 3.4,
        hz: 3.4,
        wallColor: oca.color,
        floorColor: '#a16207',
        doorOffsetX: 0,
        doorWidth: 2.2,
        doorHeight: 2.5,
        doorColor: '#78350f'
      });

      // Traditional domed thatched straw roof on top!
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(5.1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
        strawMat
      );
      dome.scale.set(1.0, 0.78, 0.94);
      dome.position.set(oca.x, 3.15, oca.z);
      dome.castShadow = true;
      this.scene.add(dome);

      // Decorative woven mat & ceramic vases inside each walk-in Oca!
      const mat = new THREE.Mesh(
        new THREE.CylinderGeometry(2.0, 2.0, 0.05, 16),
        new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.9 })
      );
      mat.position.set(oca.x, 0.09, oca.z);
      this.scene.add(mat);

      const vase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.36, 0.72, 12),
        new THREE.MeshStandardMaterial({ color: '#c2410c', roughness: 0.7 })
      );
      vase.position.set(oca.x - 2.3, 0.36, oca.z - 2.1);
      this.scene.add(vase);
    }

    // 2 Traditional Rounded Conical Ocas on East side!
    const roundOcas = [
      [287, -9.5],
      [286, 12.5]
    ];
    for (const [ox, oz] of roundOcas) {
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(ox, 2.2, oz)
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.cylinder(2.2, 3.6).setCollisionGroups(
          makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)
        ),
        body
      );

      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(3.4, 3.8, 2.2, 16),
        new THREE.MeshStandardMaterial({ color: '#c28b52', roughness: 0.88 })
      );
      base.position.set(ox, 1.1, oz);
      base.castShadow = true;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.6, 0.35, 16), bandMat);
      band.position.set(ox, 1.8, oz);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 3.8, 16), strawMat);
      roof.position.set(ox, 4.1, oz);
      roof.castShadow = true;
      const door = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 2.0, 0.25),
        new THREE.MeshStandardMaterial({ color: '#292524' })
      );
      door.position.set(ox - 3.55, 1.0, oz);
      door.rotation.y = Math.PI / 2;
      this.scene.add(base, band, roof, door);
    }
  }

  private buildCanoeLagoon(): void {
    // Village Canoe Lagoon on South-West of Island 5 (x = 261.5, z = 13.5)!
    const lx = this.lagoonCenter.x;
    const lz = this.lagoonCenter.z;

    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(6.4, 6.6, 0.14, 28),
      new THREE.MeshStandardMaterial({
        color: '#22d3ee',
        roughness: 0.18,
        metalness: 0.1,
        transparent: true,
        opacity: 0.88
      })
    );
    water.position.set(lx, 0.08, lz);
    water.receiveShadow = true;
    this.scene.add(water);

    // River stones & lotus pads around lagoon
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.9, flatShading: true });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), stoneMat);
      stone.scale.set(1.2, 0.65, 1.1);
      stone.position.set(lx + Math.cos(a) * 6.5, 0.18, lz + Math.sin(a) * 6.5);
      this.scene.add(stone);
    }

    // Wooden Canoe Dock on North edge of lagoon
    this.helpers.addStaticBox(lx, 0.18, lz - 5.8, 1.4, 0.18, 1.6, '#92400e');

    // Rideable Wooden Canoe!
    this.canoeGroup = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.72 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.55 });
    const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.52, 2.2, 6, 12), woodMat);
    hull.rotation.x = Math.PI / 2;
    hull.scale.set(1.15, 1, 0.55);
    hull.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.12, 2.0), trimMat);
    stripe.position.y = 0.18;
    const paddle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.9, 6), woodMat);
    paddle.rotation.z = Math.PI / 2 - 0.35;
    paddle.position.set(0.3, 0.35, -0.2);
    this.canoeGroup.add(hull, stripe, paddle);
    this.canoeGroup.position.copy(this.canoePos);
    this.scene.add(this.canoeGroup);

    this.seats.push({
      id: 'tribal-canoe',
      kind: 'stool',
      label: 'Canoa da Aldeia 🛶',
      actionHint: 'W/S e A/D: Remar pela lagoa! | C ou Espaço: Sair',
      maxInteractDist: 3.4,
      dismountBoost: 6.4,
      onControl: (forward, right, sprint, dt) => {
        this.canoeYaw -= right * dt * 2.3;
        if (Math.abs(forward) > 0.05) {
          const spd = (sprint ? 5.2 : 3.2) * forward;
          const nx = this.canoePos.x - Math.sin(this.canoeYaw) * spd * dt;
          const nz = this.canoePos.z - Math.cos(this.canoeYaw) * spd * dt;
          if (Math.hypot(nx - lx, nz - lz) < 4.9) {
            this.canoePos.x = nx;
            this.canoePos.z = nz;
          }
        }
      },
      getPose: (outPos, outQuat, outVel) => {
        outPos.set(this.canoeGroup.position.x, this.canoeGroup.position.y + 0.45, this.canoeGroup.position.z);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.canoeYaw);
        outVel.set(0, 0, 0);
      }
    });
  }

  private buildCraftsAndTrees(): void {
    // Terracotta pottery display near center
    const potMat = new THREE.MeshStandardMaterial({ color: '#c2410c', roughness: 0.72 });
    const potCoords = [
      [256, -6.5],
      [257.2, -7.2],
      [281, -3.5],
      [278, 8.5]
    ];
    for (const [px, pz] of potCoords) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 0.78, 12), potMat);
      pot.position.set(px, 0.39, pz);
      pot.castShadow = true;
      this.scene.add(pot);
    }

    // Lush Tropical Trees around Island 5 edges
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 });
    const leafColors = ['#15803d', '#16a34a', '#4d7c0f'];
    const treeCoords = [
      [251, -19],
      [251, -10],
      [292, -19],
      [292, -5.5],
      [292, 19],
      [274, 20],
      [252, 20]
    ];

    treeCoords.forEach(([x, z], idx) => {
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(x, 1.4, z)
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.cylinder(1.4, 0.38).setCollisionGroups(
          makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)
        ),
        body
      );

      const group = new THREE.Group();
      group.position.set(x, 0, z);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.42, 3.0, 8), trunkMat);
      trunk.position.y = 1.5;
      trunk.castShadow = true;
      group.add(trunk);

      const leafMat = new THREE.MeshStandardMaterial({
        color: leafColors[idx % leafColors.length],
        roughness: 0.8,
        flatShading: true
      });
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.75, 0), leafMat);
      crown.position.y = 3.5;
      crown.castShadow = true;
      group.add(crown);
      this.scene.add(group);
    });
  }

  private createVillagerMesh(idx: number): {
    group: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
    leftLeg: THREE.Group;
    rightLeg: THREE.Group;
    head: THREE.Group;
  } {
    const group = new THREE.Group();
    const skinColors = ['#d99b66', '#c68642', '#e0a96d', '#b87333'];
    const tunicColors = ['#dc2626', '#d97706', '#0d9488', '#eab308', '#991b1b'];
    const featherPalette = ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#f97316'];

    const skinMat = new THREE.MeshStandardMaterial({
      color: skinColors[idx % skinColors.length],
      roughness: 0.55
    });
    const tunicMat = new THREE.MeshStandardMaterial({
      color: tunicColors[idx % tunicColors.length],
      roughness: 0.65
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.25 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 });

    // Torso + tribal belt/tunic
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.4, 8, 14), skinMat);
    torso.position.y = 0.72;
    torso.castShadow = true;
    const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.32, 14), tunicMat);
    tunic.position.y = 0.56;
    group.add(torso, tunic);

    // Head + eyes + colorful feathered cocar (headdress)!
    const head = new THREE.Group();
    head.position.set(0, 1.38, 0);
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), skinMat);
    headMesh.castShadow = true;
    head.add(headMesh);

    for (const side of [-1, 1]) {
      const ew = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), whiteMat);
      ew.position.set(side * 0.095, 0.04, -0.23);
      const ep = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), darkMat);
      ep.position.set(side * 0.095, 0.04, -0.27);
      head.add(ew, ep);

      // Traditional red cheek stripe
      const paint = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.025, 0.02),
        new THREE.MeshStandardMaterial({ color: '#dc2626' })
      );
      paint.position.set(side * 0.14, -0.04, -0.23);
      head.add(paint);
    }

    // Colorful feathered cocar headband!
    const headband = new THREE.Mesh(
      new THREE.TorusGeometry(0.255, 0.038, 8, 18),
      tunicMat
    );
    headband.rotation.x = Math.PI / 2;
    headband.position.y = 0.14;
    head.add(headband);

    const numFeathers = idx % 3 === 0 ? 7 : 5;
    for (let f = 0; f < numFeathers; f++) {
      const frac = (f / (numFeathers - 1)) - 0.5;
      const feather = new THREE.Mesh(
        new THREE.ConeGeometry(0.045, 0.34, 5),
        new THREE.MeshStandardMaterial({
          color: featherPalette[(idx + f) % featherPalette.length],
          roughness: 0.45
        })
      );
      feather.position.set(Math.sin(frac * 2.2) * 0.24, 0.32, 0.06);
      feather.rotation.z = -frac * 1.15;
      head.add(feather);
    }
    group.add(head);

    const makeArm = (side: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.38, 0.92, 0);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.34, 6, 10), skinMat);
      arm.position.y = -0.2;
      arm.castShadow = true;
      pivot.add(arm);
      return pivot;
    };
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);
    group.add(leftArm, rightArm);

    const makeLeg = (side: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.15, 0.42, 0);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.22, 6, 10), skinMat);
      leg.position.y = -0.18;
      leg.castShadow = true;
      pivot.add(leg);
      return pivot;
    };
    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);
    group.add(leftLeg, rightLeg);

    return { group, leftArm, rightArm, leftLeg, rightLeg, head };
  }

  private spawnVillagers(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    const add = (mode: VillagerMode, x: number, z: number, idx: number, orbitAngle = 0) => {
      const parts = this.createVillagerMesh(idx);
      parts.group.position.set(x, 0, z);
      this.scene.add(parts.group);
      this.villagers.push({
        ...parts,
        mode,
        homePos: new THREE.Vector3(x, 0, z),
        targetPos: new THREE.Vector3(x, 0, z),
        yaw: Math.random() * Math.PI * 2,
        speed: 1.7 + (idx % 3) * 0.4,
        phase: idx * 0.85,
        orbitAngle,
        orbitRadius: 6.4,
        waitTimer: Math.random() * 2.0
      });
    };

    // 1. 6 Villagers dancing joyfully in a circle around the Central Bonfire!
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      add('dance', cx + Math.cos(a) * 6.4, cz + Math.sin(a) * 6.4, i, a);
    }

    // 2. 6 Villagers strolling between the ocas & village plaza!
    const walkers: [number, number][] = [
      [258, -8],
      [268, -10],
      [280, -8],
      [282, 4],
      [274, 12],
      [255, 5]
    ];
    walkers.forEach(([x, z], i) => add('walk', x, z, i + 6));

    // 3. 4 Villagers playing the village drums!
    const drummers: [number, number][] = [
      [cx - 6.3, cz - 2.5],
      [cx + 6.3, cz - 2.5],
      [cx - 6.3, cz + 2.5],
      [cx + 6.3, cz + 2.5]
    ];
    drummers.forEach(([x, z], i) => add('drum', x, z, i + 12));

    // 4. 2 Villagers relaxing & waving by the Canoe Lagoon!
    add('lagoon', 261.5, 6.8, 16);
    add('lagoon', 268.2, 13.5, 17);
  }

  public update(dt: number, character: WobblyCharacter): void {
    this.elapsed += dt;
    const charPos = character.getPosition();

    // 1. Flickering Central Bonfire flames & rising sparks
    this.flames.forEach((f, i) => {
      const s = 1 + Math.sin(this.elapsed * (9 + i * 3) + i) * 0.16;
      f.scale.set(1 + Math.cos(this.elapsed * 7 + i) * 0.08, s, 1);
      f.rotation.y += dt * (2.5 + i);
    });
    if (this.fireLight) {
      this.fireLight.intensity = 3.8 + Math.sin(this.elapsed * 11) * 0.7;
    }
    for (const sp of this.sparks) {
      sp.mesh.position.y += sp.speed * dt;
      sp.mesh.position.x = sp.baseX + Math.sin(this.elapsed * 3.5 + sp.baseZ) * 0.25;
      if (sp.mesh.position.y > 4.2) {
        sp.mesh.position.y = 0.6;
      }
    }

    // 2. Bobbing Canoe on the Village Lagoon
    if (this.canoeGroup) {
      this.canoeGroup.position.set(
        this.canoePos.x,
        0.24 + Math.sin(this.elapsed * 2.5) * 0.05,
        this.canoePos.z
      );
      this.canoeGroup.rotation.y = this.canoeYaw;
      this.canoeGroup.rotation.z = Math.sin(this.elapsed * 1.9) * 0.04;
    }

    // 3. Animate all 18 Village Wobbly NPCs!
    for (const v of this.villagers) {
      const t = this.elapsed + v.phase;
      const distToPlayer = Math.hypot(
        charPos.x - v.group.position.x,
        charPos.z - v.group.position.z
      );
      const wavingAtPlayer = distToPlayer < 4.2;

      if (v.mode === 'dance') {
        v.orbitAngle += dt * 0.55;
        const x = this.centerX + Math.cos(v.orbitAngle) * v.orbitRadius;
        const z = this.centerZ + Math.sin(v.orbitAngle) * v.orbitRadius;
        const hop = Math.abs(Math.sin(t * 5.2)) * 0.28;
        v.group.position.set(x, hop, z);
        // Face tangent around the bonfire!
        v.group.rotation.y = Math.atan2(Math.sin(v.orbitAngle), -Math.cos(v.orbitAngle));
        const step = Math.sin(t * 5.2);
        v.leftLeg.rotation.x = step * 0.6;
        v.rightLeg.rotation.x = -step * 0.6;
        if (!wavingAtPlayer) {
          v.leftArm.rotation.z = 2.1 + Math.sin(t * 6) * 0.35;
          v.rightArm.rotation.z = -2.1 - Math.sin(t * 6) * 0.35;
        }
      } else if (v.mode === 'walk') {
        if (v.waitTimer > 0) {
          v.waitTimer -= dt;
          v.leftLeg.rotation.x *= Math.exp(-8 * dt);
          v.rightLeg.rotation.x *= Math.exp(-8 * dt);
          if (v.waitTimer <= 0) {
            v.targetPos.set(
              THREE.MathUtils.clamp(v.homePos.x + (Math.random() - 0.5) * 9, 252, 290),
              0,
              THREE.MathUtils.clamp(v.homePos.z + (Math.random() - 0.5) * 9, -20, 20)
            );
          }
        } else {
          const dx = v.targetPos.x - v.group.position.x;
          const dz = v.targetPos.z - v.group.position.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.5) {
            v.waitTimer = 1.4 + Math.random() * 2.2;
          } else {
            const desiredYaw = Math.atan2(-dx, -dz);
            let diff = ((desiredYaw - v.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
            if (diff < -Math.PI) diff += Math.PI * 2;
            v.yaw += diff * Math.min(1, dt * 5);

            v.group.position.x += (dx / d) * v.speed * dt;
            v.group.position.z += (dz / d) * v.speed * dt;
            v.group.rotation.y = v.yaw;

            const step = Math.sin(t * 7.2);
            v.leftLeg.rotation.x = step * 0.62;
            v.rightLeg.rotation.x = -step * 0.62;
            if (!wavingAtPlayer) {
              v.leftArm.rotation.x = -step * 0.5;
              v.rightArm.rotation.x = step * 0.5;
              v.leftArm.rotation.z = 0.14;
              v.rightArm.rotation.z = -0.14;
            }
          }
        }
      } else if (v.mode === 'drum') {
        // Playing the drums rhythmically!
        v.group.rotation.y = Math.atan2(this.centerX - v.homePos.x, this.centerZ - v.homePos.z) + Math.PI;
        if (!wavingAtPlayer) {
          v.leftArm.rotation.x = -0.9 + Math.sin(t * 10) * 0.4;
          v.rightArm.rotation.x = -0.9 - Math.sin(t * 10) * 0.4;
          v.leftArm.rotation.z = 0.1;
          v.rightArm.rotation.z = -0.1;
        }
        v.head.rotation.x = Math.sin(t * 5) * 0.12;
      } else {
        // Relaxing by the lagoon
        v.group.rotation.y = Math.atan2(this.lagoonCenter.x - v.homePos.x, this.lagoonCenter.z - v.homePos.z) + Math.PI;
        v.head.rotation.y = Math.sin(t * 1.5) * 0.35;
      }

      if (wavingAtPlayer) {
        const wave = Math.sin(this.elapsed * 12 + v.phase) * 0.35;
        v.rightArm.rotation.z = -2.6 + wave;
        v.rightArm.rotation.x = 0;
        v.head.rotation.y = Math.sin(this.elapsed * 4) * 0.2;
      }
    }
  }
}
