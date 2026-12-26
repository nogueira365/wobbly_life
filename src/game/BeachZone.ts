import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat, WOBBLY_COLORS } from './types';
import { COLLISION_GROUP_WORLD, WobblyCharacter, makeCollisionGroups } from './WobblyCharacter';

type BeachNpcMode = 'walk' | 'swim' | 'sunbathe' | 'play';

interface BeachNpc {
  group: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  head: THREE.Group;
  mode: BeachNpcMode;
  homePos: THREE.Vector3;
  targetPos: THREE.Vector3;
  yaw: number;
  speed: number;
  phase: number;
  waitTimer: number;
}

/**
 * Builds "Praia Wobbly" connected to the South edge of Island 1 (x ∈ [-24, 24], z ∈ [25, 56]):
 * - Golden sand beach sloping smoothly into a walkable shallow turquoise ocean swimming zone!
 * - Wooden pier, Beach Kiosk, Beach Volleyball net, Palm Trees, Sandcastles, Umbrellas
 * - Sittable Beach Loungers & Giant Floating Flamingo Ring (C to sit!)
 * - 20 lively animated Wobbly NPCs walking, sunbathing, playing, swimming & waving!
 */
export class BeachZone {
  public readonly seats: RideSeat[] = [];

  private npcs: BeachNpc[] = [];
  private foamStrip!: THREE.Mesh;
  private floatRingGroup!: THREE.Group;
  private readonly floatRingBase = new THREE.Vector3(-4.5, -1.58, 47.5);
  private elapsed = 0;
  private wasPlayerInWater = false;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager,
    private readonly helpers: WorldBuilderHelpers
  ) {
    this.buildBeachTerrain();
    this.buildEntranceArchAndBoardwalk();
    this.buildPalmTrees();
    this.buildBeachKiosk();
    this.buildVolleyballCourt();
    this.buildPierAndBuoys();
    this.buildLoungersAndUmbrellas();
    this.buildSandcastles();
    this.buildFloatingRing();
    this.spawnBeachCrowd();
    this.spawnBeachProps();
  }

  private getSandHeightAt(z: number): number {
    if (z <= 34.0) return 0.0;
    if (z >= 44.0) return -2.25;
    const t = (z - 34.0) / 10.0;
    return -2.25 * t;
  }

  private buildBeachTerrain(): void {
    // 1. Upper flat golden sand beach (z = 25..34, y = 0.0)
    const upperBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(0, -1.0, 29.5)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(24.2, 1.0, 4.6)
        .setFriction(0.85)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      upperBody
    );
    const upperMesh = new THREE.Mesh(
      new THREE.BoxGeometry(48.4, 2.0, 9.2),
      new THREE.MeshStandardMaterial({ color: '#f9e29c', roughness: 0.92 })
    );
    upperMesh.position.set(0, -1.0, 29.5);
    upperMesh.receiveShadow = true;
    this.scene.add(upperMesh);

    // 2. Smooth sandy slope down into the ocean (z = 34..44, y = 0.0 -> -2.25)
    const slopeAngle = Math.atan2(2.25, 10.0); // ~0.221 rad
    const slopeLen = Math.hypot(10.0, 2.25);
    this.helpers.addStaticBox(
      0,
      -1.125 - 0.3,
      39.0,
      24.2,
      0.3,
      slopeLen * 0.5 + 0.15,
      '#f5d57a',
      new THREE.Euler(slopeAngle, 0, 0),
      0.85
    );

    // 3. Walkable shallow sandy seabed (z = 44..56.5, top surface at y = -2.25)
    const seabedBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(0, -2.55, 50.25)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(24.2, 0.3, 6.5)
        .setFriction(0.8)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      seabedBody
    );
    const seabedMesh = new THREE.Mesh(
      new THREE.BoxGeometry(48.4, 0.6, 13.0),
      new THREE.MeshStandardMaterial({ color: '#e9c46a', roughness: 0.95 })
    );
    seabedMesh.position.set(0, -2.55, 50.25);
    seabedMesh.receiveShadow = true;
    this.scene.add(seabedMesh);

    // 4. Sparkling white animated shoreline foam strip right where ocean meets sand (z ≈ 41.3, y = -1.58)
    this.foamStrip = new THREE.Mesh(
      new THREE.BoxGeometry(48.0, 0.05, 0.9),
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.72,
        roughness: 0.3
      })
    );
    this.foamStrip.position.set(0, -1.58, 41.3);
    this.scene.add(this.foamStrip);

    // Low wooden side fences on upper dry sand edges so players stay on the beach
    this.helpers.addStaticBox(-24.0, 0.45, 32.0, 0.12, 0.45, 7.2, '#d49a6a');
    this.helpers.addStaticBox(24.0, 0.45, 32.0, 0.12, 0.45, 7.2, '#d49a6a');
  }

  private buildEntranceArchAndBoardwalk(): void {
    // Wooden boardwalk planks leading from Island 1 South path onto the beach!
    const boardMat = new THREE.MeshStandardMaterial({ color: '#d99b66', roughness: 0.85 });
    for (let z = 24.4; z <= 33.4; z += 0.95) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.06, 0.65), boardMat);
      plank.position.set(0, 0.03, z);
      plank.receiveShadow = true;
      this.scene.add(plank);
    }

    // Festive Tropical Beach Arch at z = 25.0!
    const postMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.75 });
    const signMat = new THREE.MeshStandardMaterial({ color: '#ff70a6', roughness: 0.45 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.4 });

    for (const xSign of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 4.4, 10), postMat);
      post.position.set(xSign * 4.2, 2.2, 25.0);
      post.castShadow = true;
      this.scene.add(post);

      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), trimMat);
      orb.position.set(xSign * 4.2, 4.55, 25.0);
      this.scene.add(orb);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.85, 0.45), signMat);
    header.position.set(0, 4.35, 25.0);
    header.castShadow = true;
    this.scene.add(header);

    // Colorful surfboards stuck into the sand near the entrance!
    const surfColors = ['#4cc9f0', '#ffd93b', '#ff595e', '#2ec4b6'];
    const surfCoords: [number, number, number][] = [
      [-5.6, 26.2, 0.2],
      [-6.5, 26.5, -0.15],
      [5.8, 26.2, -0.18],
      [6.7, 26.6, 0.14]
    ];
    surfCoords.forEach(([sx, sz, tilt], i) => {
      const board = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.32, 1.55, 6, 12),
        new THREE.MeshStandardMaterial({ color: surfColors[i % surfColors.length], roughness: 0.35 })
      );
      board.scale.set(1, 1, 0.24);
      board.position.set(sx, 0.95, sz);
      board.rotation.z = tilt;
      board.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.25;
      board.castShadow = true;
      this.scene.add(board);
    });
  }

  private buildPalmTrees(): void {
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#a16207', roughness: 0.85 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.7 });
    const cocoMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 });

    const palmCoords: [number, number, number][] = [
      [-21, 27, 0.2],
      [-18, 35, -0.18],
      [-9, 26.5, 0.12],
      [9, 26.5, -0.15],
      [20, 27.5, -0.22],
      [21, 35.5, 0.18]
    ];

    for (const [px, pz, lean] of palmCoords) {
      const baseY = this.getSandHeightAt(pz);
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(px, baseY + 1.5, pz)
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.cylinder(1.5, 0.32).setCollisionGroups(
          makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)
        ),
        body
      );

      const palm = new THREE.Group();
      palm.position.set(px, baseY, pz);

      // Curved segmented trunk
      let curX = 0;
      let curY = 0;
      for (let s = 0; s < 5; s++) {
        const seg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24 - s * 0.02, 0.28 - s * 0.02, 1.0, 8),
          trunkMat
        );
        seg.position.set(curX, curY + 0.45, 0);
        seg.rotation.z = lean * (s + 1) * 0.22;
        seg.castShadow = true;
        palm.add(seg);
        curX -= Math.sin(seg.rotation.z) * 0.72;
        curY += 0.88;
      }

      // Lush palm fronds & coconuts at crown
      const crown = new THREE.Group();
      crown.position.set(curX, curY + 0.1, 0);
      for (let f = 0; f < 6; f++) {
        const angle = (f / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 2.35), leafMat);
        frond.position.set(Math.sin(angle) * 1.05, -0.12, Math.cos(angle) * 1.05);
        frond.rotation.y = angle;
        frond.rotation.x = 0.35;
        frond.castShadow = true;
        crown.add(frond);
      }
      for (let c = 0; c < 3; c++) {
        const ca = (c / 3) * Math.PI * 2;
        const coco = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), cocoMat);
        coco.position.set(Math.cos(ca) * 0.25, -0.25, Math.sin(ca) * 0.25);
        crown.add(coco);
      }
      palm.add(crown);
      this.scene.add(palm);
    }
  }

  private buildBeachKiosk(): void {
    // Cozy Tropical Beach Bar / Quiosque de Coco at (13.5, 0, 29.5)
    const kx = 13.5;
    const kz = 29.5;

    // Counter & corner bamboo posts
    this.helpers.addStaticBox(kx, 0.55, kz, 2.2, 0.55, 1.15, '#d97706');
    for (const sx of [-2.0, 2.0]) {
      for (const sz of [-0.95, 0.95]) {
        this.helpers.addStaticBox(kx + sx, 1.85, kz + sz, 0.12, 1.85, 0.12, '#a16207');
      }
    }

    // Tropical thatched-style colorful roof
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(3.4, 1.45, 6),
      new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.85, flatShading: true })
    );
    roof.position.set(kx, 4.35, kz);
    roof.castShadow = true;
    this.scene.add(roof);

    // Cold drinks on the kiosk counter!
    this.helpers.spawnProp('soda', kx - 0.9, 1.35, kz);
    this.helpers.spawnProp('soda', kx + 0.1, 1.35, kz);
    this.helpers.spawnProp('cake', kx + 1.0, 1.35, kz);
    this.helpers.spawnProp('stool', kx - 0.8, 0.45, kz + 2.0);
    this.helpers.spawnProp('stool', kx + 0.8, 0.45, kz + 2.0);
  }

  private buildVolleyballCourt(): void {
    // Beach Volleyball Net at (-12.5, 0, 32.5)
    const vx = -12.5;
    const vz = 32.5;

    for (const side of [-3.4, 3.4]) {
      this.helpers.addStaticBox(vx + side, 1.3, vz, 0.1, 1.3, 0.1, '#ffffff');
    }

    const netMesh = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 1.05, 0.06),
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        wireframe: true,
        transparent: true,
        opacity: 0.85
      })
    );
    netMesh.position.set(vx, 2.0, vz);
    this.scene.add(netMesh);

    const topTape = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.1, 0.1),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 })
    );
    topTape.position.set(vx, 2.52, vz);
    this.scene.add(topTape);

    // Bouncy beach balls right on the court!
    this.helpers.spawnProp('ball', vx - 0.8, 0.8, vz - 2.0);
    this.helpers.spawnProp('ball', vx + 1.1, 0.8, vz + 2.2);
  }

  private buildPierAndBuoys(): void {
    // Walkable Wooden Pier extending over the ocean on East side (x = 16.5, z = 36..51)!
    const px = 16.5;
    this.helpers.addStaticBox(px, -0.05, 43.5, 1.9, 0.16, 7.6, '#b45309');

    // Wooden pilings into the seabed
    const postMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 });
    for (let pz = 37; pz <= 50.5; pz += 3.2) {
      for (const sx of [-1.6, 1.6]) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 2.8, 8), postMat);
        piling.position.set(px + sx, -1.25, pz);
        piling.castShadow = true;
        this.scene.add(piling);
      }
    }

    // Swimming safety buoy line along the deep end (z = 55.6) + invisible safety barriers!
    const buoyColors = ['#ef4444', '#ffffff'];
    for (let bx = -22; bx <= 22; bx += 2.75) {
      const buoy = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 10, 10),
        new THREE.MeshStandardMaterial({
          color: buoyColors[Math.abs(Math.round(bx)) % 2],
          roughness: 0.35
        })
      );
      buoy.position.set(bx, -1.58, 55.5);
      this.scene.add(buoy);
    }

    // Invisible safety walls at the edges of the swimming zone so players stay inside the bay
    const barrierGroup = makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff);
    const barriers: [number, number, number, number, number, number][] = [
      [0, -1.0, 56.2, 24.5, 2.2, 0.4],
      [-24.3, -1.0, 48.0, 0.4, 2.2, 8.6],
      [24.3, -1.0, 48.0, 0.4, 2.2, 8.6]
    ];
    for (const [bx, by, bz, hx, hy, hz] of barriers) {
      const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(bx, by, bz));
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(hx, hy, hz).setCollisionGroups(barrierGroup),
        b
      );
    }
  }

  private buildLoungersAndUmbrellas(): void {
    // 4 Sittable Beach Loungers (Espreguiçadeiras) with colorful umbrellas!
    const configs: { x: number; z: number; color: string }[] = [
      { x: -4.2, z: 32.0, color: '#ff595e' },
      { x: -1.6, z: 32.0, color: '#4cc9f0' },
      { x: 4.0, z: 32.0, color: '#ffd93b' },
      { x: 6.6, z: 32.0, color: '#2ec4b6' }
    ];

    configs.forEach((cfg, idx) => {
      const y = this.getSandHeightAt(cfg.z);
      // Lounger base & reclined backrest
      this.helpers.addStaticBox(cfg.x, y + 0.22, cfg.z, 0.48, 0.18, 1.05, '#ffffff');
      const cushion = new THREE.Mesh(
        new THREE.BoxGeometry(0.86, 0.1, 1.95),
        new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.65 })
      );
      cushion.position.set(cfg.x, y + 0.42, cfg.z);
      cushion.castShadow = true;
      this.scene.add(cushion);

      const back = new THREE.Mesh(
        new THREE.BoxGeometry(0.86, 0.62, 0.12),
        new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.65 })
      );
      back.position.set(cfg.x, y + 0.65, cfg.z - 0.85);
      back.rotation.x = -0.45;
      this.scene.add(back);

      // Pair umbrella between every two loungers
      if (idx % 2 === 0) {
        const ux = cfg.x + 1.3;
        const uz = cfg.z - 0.6;
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.05, 2.8, 8),
          new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 })
        );
        pole.position.set(ux, y + 1.4, uz);
        const canopy = new THREE.Mesh(
          new THREE.ConeGeometry(2.05, 0.72, 8),
          new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.5 })
        );
        canopy.position.set(ux, y + 2.7, uz);
        canopy.castShadow = true;
        this.scene.add(pole, canopy);
      }

      // Register as sittable beach lounger!
      this.seats.push({
        id: `beach-lounger-${idx}`,
        kind: 'stool',
        label: 'Espreguiçadeira da Praia',
        actionHint: 'Tomando sol na praia! | C ou Espaço: Levantar',
        maxInteractDist: 2.6,
        dismountBoost: 5.8,
        getPose: (outPos, outQuat, outVel) => {
          outPos.set(cfg.x, y + 0.78, cfg.z - 0.15);
          outQuat.setFromEuler(new THREE.Euler(0.28, Math.PI, 0, 'YXZ'));
          outVel.set(0, 0, 0);
        }
      });
    });

    // Extra decorative colorful beach towels along the sand
    const towelCoords: [number, number, string][] = [
      [-15.5, 38.0, '#ff70a6'],
      [-8.5, 37.8, '#9b5de5'],
      [1.8, 37.5, '#ff924c'],
      [10.2, 37.8, '#8ac926']
    ];
    for (const [tx, tz, col] of towelCoords) {
      const ty = this.getSandHeightAt(tz);
      const towel = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.04, 2.1),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 })
      );
      towel.position.set(tx, ty + 0.06, tz);
      towel.rotation.x = 0.22;
      towel.receiveShadow = true;
      this.scene.add(towel);
    }
  }

  private buildSandcastles(): void {
    const sandMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.9 });
    const flagMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 });
    const coords = [
      [-2.5, 36.8],
      [8.5, 36.5]
    ];

    for (const [sx, sz] of coords) {
      const sy = this.getSandHeightAt(sz);
      const group = new THREE.Group();
      group.position.set(sx, sy, sz);

      const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.65, 1.3), sandMat);
      base.position.y = 0.32;
      base.castShadow = true;
      group.add(base);

      for (const cx of [-0.55, 0.55]) {
        for (const cz of [-0.55, 0.55]) {
          const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.95, 10), sandMat);
          tower.position.set(cx, 0.48, cz);
          tower.castShadow = true;
          group.add(tower);
        }
      }

      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 0.65, 6),
        new THREE.MeshStandardMaterial({ color: '#ffffff' })
      );
      pole.position.y = 0.95;
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.04), flagMat);
      flag.position.set(0.16, 1.15, 0);
      group.add(pole, flag);
      this.scene.add(group);
    }
  }

  private buildFloatingRing(): void {
    // Giant Sittable Pink Inflatable Flamingo / Swim Ring bobbing in the shallow water!
    this.floatRingGroup = new THREE.Group();
    this.floatRingGroup.position.copy(this.floatRingBase);

    const pinkMat = new THREE.MeshStandardMaterial({ color: '#ff70a6', roughness: 0.3 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.3, 12, 24), pinkMat);
    ring.rotation.x = Math.PI / 2;
    ring.castShadow = true;
    this.floatRingGroup.add(ring);

    // Cute flamingo neck & head on front of ring!
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.9, 10), pinkMat);
    neck.position.set(0, 0.48, -0.82);
    neck.rotation.x = -0.25;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), pinkMat);
    head.position.set(0, 0.92, -0.95);
    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(0.09, 0.24, 8),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.3 })
    );
    beak.rotation.x = -Math.PI / 2 - 0.35;
    beak.position.set(0, 0.88, -1.18);
    this.floatRingGroup.add(neck, head, beak);
    this.scene.add(this.floatRingGroup);

    let ringYaw = Math.PI;
    this.seats.push({
      id: 'beach-flamingo-float',
      kind: 'stool',
      label: 'Boia Flamingo Gigante',
      actionHint: 'W/S e A/D: Navegar na água! | C ou Espaço: Sair',
      maxInteractDist: 3.1,
      dismountBoost: 6.8,
      onControl: (forward, right, sprint, dt) => {
        ringYaw -= right * dt * 2.2;
        if (Math.abs(forward) > 0.05) {
          const spd = (sprint ? 5.2 : 3.2) * forward;
          this.floatRingBase.x = THREE.MathUtils.clamp(
            this.floatRingBase.x - Math.sin(ringYaw) * spd * dt,
            -21,
            13
          );
          this.floatRingBase.z = THREE.MathUtils.clamp(
            this.floatRingBase.z - Math.cos(ringYaw) * spd * dt,
            43.2,
            53.8
          );
        }
      },
      getPose: (outPos, outQuat, outVel) => {
        const p = this.floatRingGroup.position;
        outPos.set(p.x, p.y + 0.36, p.z);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ringYaw);
        outVel.set(0, 0, 0);
      }
    });
  }

  private createWobblyNpcMesh(
    colorHex: string,
    hasSwimRing: boolean,
    hasSunglasses: boolean
  ): {
    group: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
    leftLeg: THREE.Group;
    rightLeg: THREE.Group;
    head: THREE.Group;
  } {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.25 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25 });

    // Torso
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.4, 8, 14), bodyMat);
    torso.position.y = 0.72;
    torso.castShadow = true;
    group.add(torso);

    // Colorful swim shorts / belt
    const shortsColor = WOBBLY_COLORS[Math.floor(Math.random() * WOBBLY_COLORS.length)].hex;
    const shorts = new THREE.Mesh(
      new THREE.CylinderGeometry(0.335, 0.335, 0.22, 14),
      new THREE.MeshStandardMaterial({ color: shortsColor, roughness: 0.55 })
    );
    shorts.position.y = 0.52;
    group.add(shorts);

    // Optional inflatable swim ring around waist!
    if (hasSwimRing) {
      const ringColors = ['#ff595e', '#ffd93b', '#4cc9f0', '#ff70a6', '#8ac926'];
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.45, 0.14, 10, 18),
        new THREE.MeshStandardMaterial({
          color: ringColors[Math.floor(Math.random() * ringColors.length)],
          roughness: 0.3
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.62;
      group.add(ring);
    }

    // Head
    const head = new THREE.Group();
    head.position.set(0, 1.38, 0);
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), bodyMat);
    headMesh.castShadow = true;
    head.add(headMesh);

    if (hasSunglasses) {
      const shadeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.15, metalness: 0.4 });
      const lensL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.05), shadeMat);
      lensL.position.set(-0.09, 0.03, -0.25);
      const lensR = lensL.clone();
      lensR.position.x = 0.09;
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.04), shadeMat);
      bridge.position.set(0, 0.04, -0.25);
      head.add(lensL, lensR, bridge);
    } else {
      for (const side of [-1, 1]) {
        const ew = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), whiteMat);
        ew.position.set(side * 0.095, 0.04, -0.23);
        const ep = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), darkMat);
        ep.position.set(side * 0.095, 0.04, -0.27);
        head.add(ew, ep);
      }
    }

    // Cute sun hat on ~half of beachgoers!
    if (Math.random() > 0.45) {
      const hatMat = new THREE.MeshStandardMaterial({
        color: Math.random() > 0.5 ? '#fde047' : '#ff70a6',
        roughness: 0.6
      });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 14), hatMat);
      brim.position.y = 0.2;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.18, 12), hatMat);
      top.position.y = 0.29;
      head.add(brim, top);
    }
    group.add(head);

    // Arms
    const makeArm = (side: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.38, 0.92, 0);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.34, 6, 10), bodyMat);
      arm.position.y = -0.2;
      arm.castShadow = true;
      pivot.add(arm);
      return pivot;
    };
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);
    group.add(leftArm, rightArm);

    // Legs
    const makeLeg = (side: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.15, 0.42, 0);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.22, 6, 10), bodyMat);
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

  private spawnBeachCrowd(): void {
    const palette = WOBBLY_COLORS.map((c) => c.hex);

    const addNpc = (
      mode: BeachNpcMode,
      x: number,
      z: number,
      idx: number,
      yaw = Math.random() * Math.PI * 2
    ) => {
      const color = palette[idx % palette.length];
      const parts = this.createWobblyNpcMesh(color, mode === 'swim', idx % 3 === 0);
      const y = mode === 'swim' ? -2.25 : this.getSandHeightAt(z);
      parts.group.position.set(x, y, z);
      parts.group.rotation.y = yaw;
      this.scene.add(parts.group);

      this.npcs.push({
        ...parts,
        mode,
        homePos: new THREE.Vector3(x, y, z),
        targetPos: new THREE.Vector3(x, y, z),
        yaw,
        speed: mode === 'walk' ? 1.8 + (idx % 3) * 0.45 : 1.1,
        phase: idx * 0.9,
        waitTimer: Math.random() * 2.5
      });
    };

    // 1. 8 Strolling beachgoers walking along the sand & boardwalk!
    const walkers: [number, number][] = [
      [-16, 29],
      [-7, 28],
      [2, 29.5],
      [9, 31],
      [-11, 37],
      [-1, 35.5],
      [7, 38],
      [18, 32]
    ];
    walkers.forEach(([x, z], i) => addNpc('walk', x, z, i));

    // 2. 5 Swimmers bobbing & splashing happily in the shallow turquoise ocean!
    const swimmers: [number, number][] = [
      [-16, 47],
      [-9, 50.5],
      [1.5, 48.5],
      [8.5, 46.5],
      [11.5, 51.5]
    ];
    swimmers.forEach(([x, z], i) => addNpc('swim', x, z, i + 8));

    // 3. 4 Sunbathers relaxing on the beach towels!
    const sunbathers: [number, number][] = [
      [-15.5, 38.0],
      [-8.5, 37.8],
      [1.8, 37.5],
      [10.2, 37.8]
    ];
    sunbathers.forEach(([x, z], i) => addNpc('sunbathe', x, z, i + 13, Math.PI));

    // 4. 3 Playful beachgoers bouncing near the volleyball net, sandcastle & kiosk!
    addNpc('play', -14.2, 31.0, 17, 0.2);
    addNpc('play', -10.8, 34.2, 18, Math.PI - 0.2);
    addNpc('play', 13.5, 32.8, 19, Math.PI);
  }

  private spawnBeachProps(): void {
    // Extra beach balls & giant rubber duck floating near shore!
    this.helpers.spawnProp('ball', 2.5, 0.7, 34.5);
    this.helpers.spawnProp('duck', -1.2, -1.2, 44.5);
    this.helpers.spawnProp('duck', 6.5, -1.2, 45.5);
  }

  public update(dt: number, character: WobblyCharacter): void {
    this.elapsed += dt;
    const charPos = character.getPosition();

    // 1. Animate shoreline foam & floating flamingo ring
    if (this.foamStrip) {
      this.foamStrip.position.z = 41.3 + Math.sin(this.elapsed * 2.2) * 0.45;
    }
    if (this.floatRingGroup) {
      this.floatRingGroup.position.set(
        this.floatRingBase.x,
        this.floatRingBase.y + Math.sin(this.elapsed * 2.6) * 0.08,
        this.floatRingBase.z
      );
      this.floatRingGroup.rotation.z = Math.sin(this.elapsed * 1.9) * 0.06;
    }

    // 2. Playful water splash & gentle buoyancy when player wades into the beach ocean!
    const inBeachWater =
      !character.seatedOn &&
      Math.abs(charPos.x) < 24.5 &&
      charPos.z > 41.4 &&
      charPos.z < 56.2 &&
      charPos.y < -1.1;

    if (inBeachWater && !this.wasPlayerInWater) {
      this.audio.playPetSound('turtle'); // cute water splash bloop!
    }
    this.wasPlayerInWater = inBeachWater;

    // 3. Animate all 20 Beach Wobbly NPCs!
    for (const npc of this.npcs) {
      const t = this.elapsed + npc.phase;
      const distToPlayer = Math.hypot(
        charPos.x - npc.group.position.x,
        charPos.z - npc.group.position.z
      );
      const wavingAtPlayer = distToPlayer < 4.0;

      if (npc.mode === 'walk') {
        if (npc.waitTimer > 0) {
          npc.waitTimer -= dt;
          // Idle gentle bob
          npc.leftLeg.rotation.x *= Math.exp(-8 * dt);
          npc.rightLeg.rotation.x *= Math.exp(-8 * dt);
          if (npc.waitTimer <= 0) {
            npc.targetPos.set(
              THREE.MathUtils.clamp(npc.homePos.x + (Math.random() - 0.5) * 11, -21, 21),
              0,
              THREE.MathUtils.clamp(npc.homePos.z + (Math.random() - 0.5) * 8, 26.5, 40.2)
            );
          }
        } else {
          const dx = npc.targetPos.x - npc.group.position.x;
          const dz = npc.targetPos.z - npc.group.position.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.45) {
            npc.waitTimer = 1.2 + Math.random() * 2.4;
          } else {
            const desiredYaw = Math.atan2(-dx, -dz);
            let diff = ((desiredYaw - npc.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
            if (diff < -Math.PI) diff += Math.PI * 2;
            npc.yaw += diff * Math.min(1, dt * 5);

            npc.group.position.x += (dx / d) * npc.speed * dt;
            npc.group.position.z += (dz / d) * npc.speed * dt;
            npc.group.position.y = this.getSandHeightAt(npc.group.position.z);
            npc.group.rotation.y = npc.yaw;

            // Playful Wobbly walk cycle!
            const step = Math.sin(t * 7.5);
            npc.leftLeg.rotation.x = step * 0.65;
            npc.rightLeg.rotation.x = -step * 0.65;
            npc.group.rotation.z = step * 0.08;
            if (!wavingAtPlayer) {
              npc.leftArm.rotation.x = -step * 0.55;
              npc.rightArm.rotation.x = step * 0.55;
              npc.leftArm.rotation.z = 0.15;
              npc.rightArm.rotation.z = -0.15;
            }
          }
        }
      } else if (npc.mode === 'swim') {
        // Bobbing happily in the turquoise water with swim ring!
        const bob = Math.sin(t * 2.8) * 0.12;
        npc.group.position.x = npc.homePos.x + Math.sin(t * 0.55) * 1.4;
        npc.group.position.z = npc.homePos.z + Math.cos(t * 0.48) * 1.1;
        npc.group.position.y = -2.25 + bob;
        npc.group.rotation.y = t * 0.35;
        npc.leftLeg.rotation.x = Math.sin(t * 6) * 0.4;
        npc.rightLeg.rotation.x = -Math.sin(t * 6) * 0.4;
        if (!wavingAtPlayer) {
          npc.leftArm.rotation.z = 0.8 + Math.sin(t * 4.5) * 0.35;
          npc.rightArm.rotation.z = -0.8 - Math.sin(t * 4.5) * 0.35;
        }
      } else if (npc.mode === 'sunbathe') {
        // Sitting relaxed on beach towels kicking feet!
        npc.group.position.y = this.getSandHeightAt(npc.homePos.z) - 0.18;
        npc.leftLeg.rotation.x = 1.32 + Math.sin(t * 3.5) * 0.15;
        npc.rightLeg.rotation.x = 1.32 - Math.sin(t * 3.5) * 0.15;
        npc.head.rotation.y = Math.sin(t * 1.3) * 0.35;
        if (!wavingAtPlayer) {
          npc.leftArm.rotation.z = 0.35;
          npc.rightArm.rotation.z = -0.35;
        }
      } else {
        // Bouncing & cheering near volleyball / kiosk!
        const hop = Math.abs(Math.sin(t * 4.2)) * 0.32;
        npc.group.position.y = this.getSandHeightAt(npc.homePos.z) + hop;
        npc.leftArm.rotation.z = 2.4 + Math.sin(t * 8) * 0.35;
        npc.rightArm.rotation.z = -2.4 - Math.sin(t * 8) * 0.35;
        npc.leftLeg.rotation.x = hop * 1.1;
        npc.rightLeg.rotation.x = -hop * 0.8;
      }

      // Friendly wave whenever player walks close to any beachgoer!
      if (wavingAtPlayer) {
        const wave = Math.sin(this.elapsed * 12 + npc.phase) * 0.35;
        npc.rightArm.rotation.z = -2.6 + wave;
        npc.rightArm.rotation.x = 0;
        npc.head.rotation.y = Math.sin(this.elapsed * 4) * 0.2;
      }
    }
  }
}
