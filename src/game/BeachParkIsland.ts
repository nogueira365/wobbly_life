import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat, WOBBLY_COLORS } from './types';
import { COLLISION_GROUP_WORLD, WobblyCharacter, makeCollisionGroups } from './WobblyCharacter';

type GuestMode = 'swim' | 'walk' | 'sunbathe' | 'splash';

interface ParkGuest {
  group: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  head: THREE.Group;
  mode: GuestMode;
  homePos: THREE.Vector3;
  targetPos: THREE.Vector3;
  yaw: number;
  speed: number;
  phase: number;
  waitTimer: number;
}

interface ParkFloat {
  group: THREE.Group;
  pos: THREE.Vector3;
  yaw: number;
  phase: number;
}

/**
 * Builds "🌊 Ilha do Beach Park" connected to the South edge of Island 3 (x ∈ [109, 163], z ∈ [33, 85]):
 * - "O INSANO" 14m Giant Water Slide (rideable with C -> blazing plunge into the splash pool!)
 * - Twin Rainbow Water Slide (rideable with C -> splashes into the Wave Pool!)
 * - Giant Wave Pool with 2 drivable inflatable tubes (C + WASD)
 * - Acqua Show Splash Tower with an animated Giant Tipping Water Bucket!
 * - 22 Lively Animated Wobbly Guests swimming, strolling, sunbathing, splashing & waving!
 */
export class BeachParkIsland {
  public readonly centerX = 136;
  public readonly centerZ = 59;
  public readonly seats: RideSeat[] = [];

  private guests: ParkGuest[] = [];
  private floats: ParkFloat[] = [];
  private wavePoolMesh!: THREE.Mesh;
  private tippingBucket!: THREE.Group;
  private bucketTimer = 4.0;
  private bucketTipPhase = 0;

  // Slide states
  private insanoT = 0;
  private insanoSpeed = 0;
  private twinT = 0;
  private twinSpeed = 0;

  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager,
    private readonly helpers: WorldBuilderHelpers,
    private readonly spawnConfetti: (origin: THREE.Vector3, count?: number) => void
  ) {
    this.buildBeachParkBridge();
    this.buildParkBase();
    this.buildInsanoGiantSlide();
    this.buildTwinSlideAndWavePool();
    this.buildAcquaShowBucket();
    this.buildResortLoungersAndPalms();
    this.spawnBeachParkCrowd();
  }

  private buildBeachParkBridge(): void {
    // Sunny Tropical Waterpark Bridge connecting Island 3 (z=25) to Beach Park Island (z=33)
    this.helpers.addStaticBox(136, 0.08, 29.0, 3.2, 0.14, 4.4, '#fef3c7');
    for (const side of [-3.1, 3.1]) {
      this.helpers.addStaticBox(136 + side, 0.85, 29.0, 0.14, 0.45, 4.4, '#0ea5e9');
    }

    // Colorful "BEACH PARK" Gateway Arch at z = 34.0!
    const colMat = new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.4 });
    const sunMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.35 });
    for (const sx of [-4.2, 4.2]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 5.0, 12), colMat);
      p.position.set(136 + sx, 2.5, 34.0);
      p.castShadow = true;
      this.scene.add(p);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(9.4, 1.05, 0.55), sunMat);
    header.position.set(136, 5.05, 34.0);
    header.castShadow = true;
    this.scene.add(header);
  }

  private buildParkBase(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    // 54m x 52m Sunny Tropical Waterpark Island (x: 109..163, z: 33..85)
    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, -1.0, cz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(27, 1.0, 26)
        .setFriction(0.88)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(54, 2, 52),
      new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.85 })
    );
    deck.position.set(cx, -1, cz);
    deck.receiveShadow = true;
    this.scene.add(deck);

    const sandCollar = new THREE.Mesh(
      new THREE.BoxGeometry(60, 1.4, 58),
      new THREE.MeshStandardMaterial({ color: '#f7df99', roughness: 0.9 })
    );
    sandCollar.position.set(cx, -1.55, cz);
    this.scene.add(sandCollar);

    // Perimeter safety railings (open North gateway at x ∈ [132, 140], z = 33.6)
    const railColor = '#0284c7';
    this.helpers.addStaticBox(cx, 0.65, 84.4, 26.4, 0.14, 0.1, railColor);
    this.helpers.addStaticBox(109.6, 0.65, cz, 0.1, 0.14, 25.4, railColor);
    this.helpers.addStaticBox(162.4, 0.65, cz, 0.1, 0.14, 25.4, railColor);
    this.helpers.addStaticBox(120.8, 0.65, 33.6, 11.2, 0.14, 0.1, railColor);
    this.helpers.addStaticBox(151.2, 0.65, 33.6, 11.2, 0.14, 0.1, railColor);
  }

  private buildInsanoGiantSlide(): void {
    // Iconic "O INSANO" 13.5m Towering Yellow & Blue Water Slide on West side (x = 117, z = 44 -> 72)!
    const sx = 117;
    const sz = 44;

    // Towering support structure (height = 12.5m!)
    const towerMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.45 });
    for (const dx of [-1.8, 1.8]) {
      for (const dz of [-1.8, 1.8]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 12.6, 8), towerMat);
        leg.position.set(sx + dx, 6.3, sz + dz);
        leg.castShadow = true;
        this.scene.add(leg);
      }
    }
    // Top Launch Deck (y = 12.5m)
    this.helpers.addStaticBox(sx, 12.4, sz, 2.3, 0.25, 2.3, '#fbbf24');

    // Easy climbable zigzag ramp up to O Insano (or direct bottom-launch teleport seat too!)
    this.helpers.addStaticBox(sx - 3.6, 3.1, sz + 4.5, 1.1, 0.16, 6.8, '#38bdf8', new THREE.Euler(-0.46, 0, 0), 1.0);
    this.helpers.addStaticBox(sx - 3.6, 6.2, sz + 11.5, 1.8, 0.2, 1.8, '#fbbf24');
    this.helpers.addStaticBox(sx - 3.6, 9.3, sz + 5.2, 1.1, 0.16, 6.8, '#ff70a6', new THREE.Euler(0.46, 0, 0), 1.0);

    // Dramatic Steep Giant Blue-and-Yellow Water Slide Chute plunging South into Splash Pool!
    const chuteMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.26, 22.5),
      new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.2 })
    );
    chuteMesh.position.set(sx, 6.4, sz + 11.2);
    chuteMesh.rotation.x = -0.58;
    chuteMesh.castShadow = true;
    this.scene.add(chuteMesh);

    // Side rails along the giant chute
    for (const side of [-1.15, 1.15]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.55, 22.5),
        new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.35 })
      );
      rail.position.set(sx + side, 6.7, sz + 11.2);
      rail.rotation.x = -0.58;
      this.scene.add(rail);
    }

    // Insano Splash Landing Pool at (117, 0, 71)!
    const splashPool = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.16, 13.0),
      new THREE.MeshStandardMaterial({ color: '#22d3ee', roughness: 0.15, transparent: true, opacity: 0.88 })
    );
    splashPool.position.set(sx, 0.1, sz + 26.5);
    this.scene.add(splashPool);

    // Rideable "O INSANO" Seat (available right at the base ladder OR top deck so anyone can ride immediately!)
    const slideStart = new THREE.Vector3(sx, 12.85, sz + 1.8);
    const slideEnd = new THREE.Vector3(sx, 0.65, sz + 21.5);
    const slideDir = slideEnd.clone().sub(slideStart);

    const registerInsanoSeat = (id: string, triggerPos: THREE.Vector3, label: string) => {
      this.seats.push({
        id,
        kind: 'slide',
        label,
        actionHint: 'SEGURA!! Descendo O INSANO em alta velocidade! | Espaço: Pular',
        maxInteractDist: 3.4,
        dismountBoost: 5.5,
        onEnter: () => {
          this.insanoT = 0;
          this.insanoSpeed = 0.22;
        },
        onControl: (forward, _right, sprint, dt) => {
          const accel = 0.42 + (forward > 0 ? 0.25 : 0) + (sprint ? 0.25 : 0);
          this.insanoSpeed = Math.min(1.15, this.insanoSpeed + accel * dt);
          this.insanoT += this.insanoSpeed * dt;
          if (this.insanoT >= 1.0) {
            this.insanoT = 1.0;
            this.audio.playBounce();
            this.spawnConfetti(slideEnd.clone().add(new THREE.Vector3(0, 1.0, 2.0)), 24);
            return true;
          }
          return false;
        },
        onExit: () => {
          this.insanoT = 0;
          this.insanoSpeed = 0;
        },
        getPose: (outPos, outQuat, outVel) => {
          if (this.insanoSpeed <= 0.001) {
            outPos.copy(triggerPos);
            outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
            outVel.set(0, 0, 0);
            return;
          }
          const t = THREE.MathUtils.clamp(this.insanoT, 0, 1);
          outPos.lerpVectors(slideStart, slideEnd, t);
          outQuat.setFromEuler(new THREE.Euler(0.45, Math.PI, 0, 'YXZ'));
          outVel.copy(slideDir).multiplyScalar(this.insanoSpeed);
          if (t >= 0.98) outVel.set(0, 2.5, 8.5);
        }
      });
    };

    registerInsanoSeat('beachpark-insano-top', new THREE.Vector3(sx, 12.85, sz + 1.0), 'Toboágua O INSANO 🌊');
    registerInsanoSeat('beachpark-insano-express', new THREE.Vector3(sx + 3.2, 0.8, sz + 2.5), 'Subir & Descer O INSANO 🌊');
  }

  private buildTwinSlideAndWavePool(): void {
    // 1. Giant Turquoise Wave Pool at (142, 0, 62), 24m wide x 18m deep!
    const px = 142;
    const pz = 62;
    const borderMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
    const rim = new THREE.Mesh(new THREE.BoxGeometry(25.2, 0.14, 19.2), borderMat);
    rim.position.set(px, 0.05, pz);
    this.scene.add(rim);

    this.wavePoolMesh = new THREE.Mesh(
      new THREE.BoxGeometry(23.6, 0.18, 17.6),
      new THREE.MeshStandardMaterial({
        color: '#22d3ee',
        emissive: '#06b6d4',
        emissiveIntensity: 0.18,
        roughness: 0.14,
        transparent: true,
        opacity: 0.88
      })
    );
    this.wavePoolMesh.position.set(px, 0.12, pz);
    this.scene.add(this.wavePoolMesh);

    // 2 Drivable Giant Inflatable Tubes inside the Wave Pool!
    const floatConfigs = [
      { id: 'bp-float-1', label: 'Boia Rosa do Beach Park 🛟', x: 136, z: 62, col: '#ff70a6' },
      { id: 'bp-float-2', label: 'Boia Amarela do Beach Park 🛟', x: 148, z: 65, col: '#ffd93b' }
    ];
    floatConfigs.forEach((fc, idx) => {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.95, 0.34, 12, 24),
        new THREE.MeshStandardMaterial({ color: fc.col, roughness: 0.3 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.castShadow = true;
      g.add(ring);
      const fl: ParkFloat = { group: g, pos: new THREE.Vector3(fc.x, 0.32, fc.z), yaw: 0, phase: idx * 2.0 };
      g.position.copy(fl.pos);
      this.scene.add(g);
      this.floats.push(fl);

      this.seats.push({
        id: fc.id,
        kind: 'stool',
        label: fc.label,
        actionHint: 'W/S e A/D: Navegar na Piscina de Ondas! | C ou Espaço: Sair',
        maxInteractDist: 3.2,
        dismountBoost: 6.4,
        onControl: (forward, right, sprint, dt) => {
          fl.yaw -= right * dt * 2.4;
          if (Math.abs(forward) > 0.05) {
            const spd = (sprint ? 5.5 : 3.4) * forward;
            fl.pos.x = THREE.MathUtils.clamp(fl.pos.x - Math.sin(fl.yaw) * spd * dt, px - 10.5, px + 10.5);
            fl.pos.z = THREE.MathUtils.clamp(fl.pos.z - Math.cos(fl.yaw) * spd * dt, pz - 7.5, pz + 7.5);
          }
        },
        getPose: (outPos, outQuat, outVel) => {
          outPos.set(fl.group.position.x, fl.group.position.y + 0.38, fl.group.position.z);
          outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), fl.yaw);
          outVel.set(0, 0, 0);
        }
      });
    });

    // 2. Twin Rainbow Water Slide plunging from North into the Wave Pool (x = 148, z = 44 -> 54)!
    const tx = 148;
    const tz = 44;
    this.helpers.addStaticBox(tx, 3.0, tz, 2.2, 3.0, 2.0, '#ff70a6');
    const twinChute = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.2, 11.5),
      new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.25 })
    );
    twinChute.position.set(tx, 3.2, tz + 6.0);
    twinChute.rotation.x = -0.52;
    this.scene.add(twinChute);

    const tStart = new THREE.Vector3(tx, 6.2, tz + 1.5);
    const tEnd = new THREE.Vector3(tx, 0.65, tz + 11.5);
    const tDir = tEnd.clone().sub(tStart);
    this.seats.push({
      id: 'beachpark-twin-slide',
      kind: 'slide',
      label: 'Toboágua Arco-Íris 🌈',
      actionHint: 'Descendo na Piscina de Ondas! | Espaço: Pular',
      maxInteractDist: 3.5,
      dismountBoost: 5.5,
      onEnter: () => {
        this.twinT = 0;
        this.twinSpeed = 0.35;
      },
      onControl: (_f, _r, sprint, dt) => {
        this.twinSpeed = Math.min(1.4, this.twinSpeed + (0.65 + (sprint ? 0.3 : 0)) * dt);
        this.twinT += this.twinSpeed * dt;
        if (this.twinT >= 1.0) {
          this.twinT = 1.0;
          this.audio.playBounce();
          this.spawnConfetti(tEnd.clone().add(new THREE.Vector3(0, 1.0, 1.5)), 20);
          return true;
        }
        return false;
      },
      onExit: () => {
        this.twinT = 0;
        this.twinSpeed = 0;
      },
      getPose: (outPos, outQuat, outVel) => {
        if (this.twinSpeed <= 0.001) {
          outPos.set(tx - 2.6, 0.9, tz + 1.5);
          outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
          outVel.set(0, 0, 0);
          return;
        }
        const t = THREE.MathUtils.clamp(this.twinT, 0, 1);
        outPos.lerpVectors(tStart, tEnd, t);
        outQuat.setFromEuler(new THREE.Euler(0.4, Math.PI, 0, 'YXZ'));
        outVel.copy(tDir).multiplyScalar(this.twinSpeed);
        if (t >= 0.98) outVel.set(0, 2.2, 6.8);
      }
    });
  }

  private buildAcquaShowBucket(): void {
    // Classic Beach Park Acqua Show Tower with Giant Tipping Splash Bucket at (133, 0, 46)!
    const ax = 133;
    const az = 46;
    const poleMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.45 });
    for (const sx of [-1.4, 1.4]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 10), poleMat);
      p.position.set(ax + sx, 3.1, az);
      p.castShadow = true;
      this.scene.add(p);
    }

    this.tippingBucket = new THREE.Group();
    this.tippingBucket.position.set(ax, 5.8, az);
    const bucket = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 0.85, 1.65, 16),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 })
    );
    bucket.castShadow = true;
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(1.02, 0.95, 0.35, 16),
      new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.35 })
    );
    this.tippingBucket.add(bucket, stripe);
    this.scene.add(this.tippingBucket);
  }

  private buildResortLoungersAndPalms(): void {
    // 4 Sittable Resort Loungers with umbrellas on South terrace (z = 77.5)
    const colors = ['#ff595e', '#4cc9f0', '#ffd93b', '#2ec4b6'];
    [129, 134, 146, 151].forEach((lx, i) => {
      const lz = 77.5;
      this.helpers.addStaticBox(lx, 0.22, lz, 0.5, 0.18, 1.0, '#ffffff');
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(0.88, 0.1, 1.9),
        new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.6 })
      );
      pad.position.set(lx, 0.42, lz);
      this.scene.add(pad);

      this.seats.push({
        id: `beachpark-lounger-${i}`,
        kind: 'stool',
        label: 'Espreguiçadeira do Beach Park 🌴',
        actionHint: 'Relaxando no resort! | C ou Espaço: Levantar',
        maxInteractDist: 2.6,
        dismountBoost: 5.8,
        getPose: (outPos, outQuat, outVel) => {
          outPos.set(lx, 0.78, lz + 0.1);
          outQuat.setFromEuler(new THREE.Euler(0.24, 0, 0, 'YXZ'));
          outVel.set(0, 0, 0);
        }
      });
    });

    // Tropical Palm Trees around Beach Park perimeter
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#a16207', roughness: 0.85 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.7 });
    const palms = [
      [113, 37],
      [158, 37],
      [158, 56],
      [158, 80],
      [113, 80],
      [136, 82]
    ];
    for (const [px, pz] of palms) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 4.6, 8), trunkMat);
      trunk.position.set(px, 2.3, pz);
      trunk.castShadow = true;
      this.scene.add(trunk);
      for (let f = 0; f < 6; f++) {
        const a = (f / 6) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 2.4), leafMat);
        frond.position.set(px + Math.sin(a) * 1.1, 4.5, pz + Math.cos(a) * 1.1);
        frond.rotation.y = a;
        frond.rotation.x = 0.34;
        this.scene.add(frond);
      }
    }
  }

  private createGuestMesh(colorHex: string, hasRing: boolean): {
    group: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
    leftLeg: THREE.Group;
    rightLeg: THREE.Group;
    head: THREE.Group;
  } {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff' });

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.31, 0.38, 8, 12), bodyMat);
    torso.position.y = 0.72;
    torso.castShadow = true;
    group.add(torso);

    if (hasRing) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.45, 0.14, 8, 16),
        new THREE.MeshStandardMaterial({
          color: WOBBLY_COLORS[Math.floor(Math.random() * WOBBLY_COLORS.length)].hex,
          roughness: 0.3
        })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.62;
      group.add(ring);
    }

    const head = new THREE.Group();
    head.position.set(0, 1.36, 0);
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), bodyMat));
    for (const s of [-1, 1]) {
      const ew = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), whiteMat);
      ew.position.set(s * 0.09, 0.04, -0.22);
      const ep = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), darkMat);
      ep.position.set(s * 0.09, 0.04, -0.26);
      head.add(ew, ep);
    }
    group.add(head);

    const makeArm = (side: number) => {
      const p = new THREE.Group();
      p.position.set(side * 0.36, 0.9, 0);
      const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.32, 6, 8), bodyMat);
      a.position.y = -0.18;
      p.add(a);
      return p;
    };
    const makeLeg = (side: number) => {
      const p = new THREE.Group();
      p.position.set(side * 0.15, 0.42, 0);
      const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.22, 6, 8), bodyMat);
      l.position.y = -0.18;
      p.add(l);
      return p;
    };

    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);
    const leftLeg = makeLeg(-1);
    const rightLeg = makeLeg(1);
    group.add(leftArm, rightArm, leftLeg, rightLeg);

    return { group, leftArm, rightArm, leftLeg, rightLeg, head };
  }

  private spawnBeachParkCrowd(): void {
    const palette = WOBBLY_COLORS.map((c) => c.hex);

    const add = (mode: GuestMode, x: number, z: number, idx: number) => {
      const parts = this.createGuestMesh(palette[idx % palette.length], mode === 'swim');
      parts.group.position.set(x, mode === 'swim' ? -0.35 : 0, z);
      this.scene.add(parts.group);
      this.guests.push({
        ...parts,
        mode,
        homePos: new THREE.Vector3(x, 0, z),
        targetPos: new THREE.Vector3(x, 0, z),
        yaw: Math.random() * Math.PI * 2,
        speed: 1.8 + (idx % 3) * 0.45,
        phase: idx * 0.8,
        waitTimer: Math.random() * 2.0
      });
    };

    // 1. 8 Swimmers bobbing with colorful rings in the Wave Pool!
    const swimmers: [number, number][] = [
      [133, 56], [139, 57], [145, 56], [151, 58],
      [134, 67], [141, 68], [147, 67], [152, 64]
    ];
    swimmers.forEach(([x, z], i) => add('swim', x, z, i));

    // 2. 8 Guests strolling around the waterpark walkways!
    const walkers: [number, number][] = [
      [125, 40], [138, 39], [146, 39], [125, 55],
      [126, 68], [138, 74], [149, 74], [157, 62]
    ];
    walkers.forEach(([x, z], i) => add('walk', x, z, i + 8));

    // 3. 4 Sunbathers relaxing around the south deck!
    [122, 126, 155, 159].forEach((x, i) => add('sunbathe', x, 77.5, i + 16));

    // 4. 2 Excited guests jumping under the Acqua Show Giant Splash Bucket!
    add('splash', 132.2, 47.8, 20);
    add('splash', 133.8, 47.8, 21);
  }

  public update(dt: number, character: WobblyCharacter): void {
    this.elapsed += dt;
    const charPos = character.getPosition();

    // 1. Wave Pool shimmer & drivable floats bobbing
    if (this.wavePoolMesh) {
      this.wavePoolMesh.position.y = 0.12 + Math.sin(this.elapsed * 2.8) * 0.03;
    }
    for (const fl of this.floats) {
      fl.group.position.set(
        fl.pos.x,
        0.32 + Math.sin(this.elapsed * 2.8 + fl.phase) * 0.06,
        fl.pos.z
      );
      fl.group.rotation.y = fl.yaw;
    }

    // 2. Giant Tipping Splash Bucket periodic dump!
    this.bucketTimer -= dt;
    if (this.bucketTimer <= 0) {
      this.bucketTipPhase += dt * 2.4;
      if (this.bucketTipPhase < Math.PI) {
        this.tippingBucket.rotation.x = Math.sin(this.bucketTipPhase) * 2.2;
        if (this.bucketTipPhase > 1.3 && this.bucketTipPhase < 1.55) {
          this.spawnConfetti(new THREE.Vector3(133, 4.5, 47.2), 18);
          if (Math.hypot(charPos.x - 133, charPos.z - 47) < 25) {
            this.audio.playBounce();
          }
        }
      } else {
        this.tippingBucket.rotation.x = 0;
        this.bucketTipPhase = 0;
        this.bucketTimer = 6.0;
      }
    }

    // 3. Animate all 22 Beach Park Wobbly Guests!
    for (const g of this.guests) {
      const t = this.elapsed + g.phase;
      const dist = Math.hypot(charPos.x - g.group.position.x, charPos.z - g.group.position.z);
      const wave = dist < 4.2;

      if (g.mode === 'swim') {
        g.group.position.x = g.homePos.x + Math.sin(t * 0.65) * 1.1;
        g.group.position.z = g.homePos.z + Math.cos(t * 0.55) * 0.9;
        g.group.position.y = -0.32 + Math.sin(t * 3.0) * 0.1;
        g.group.rotation.y = t * 0.4;
        if (!wave) {
          g.leftArm.rotation.z = 0.8 + Math.sin(t * 4.5) * 0.3;
          g.rightArm.rotation.z = -0.8 - Math.sin(t * 4.5) * 0.3;
        }
      } else if (g.mode === 'walk') {
        if (g.waitTimer > 0) {
          g.waitTimer -= dt;
          g.leftLeg.rotation.x *= Math.exp(-8 * dt);
          g.rightLeg.rotation.x *= Math.exp(-8 * dt);
          if (g.waitTimer <= 0) {
            g.targetPos.set(
              THREE.MathUtils.clamp(g.homePos.x + (Math.random() - 0.5) * 8, 121, 159),
              0,
              THREE.MathUtils.clamp(g.homePos.z + (Math.random() - 0.5) * 8, 36, 80)
            );
          }
        } else {
          const dx = g.targetPos.x - g.group.position.x;
          const dz = g.targetPos.z - g.group.position.z;
          const d = Math.hypot(dx, dz);
          if (d < 0.45) {
            g.waitTimer = 1.2 + Math.random() * 2.0;
          } else {
            g.group.position.x += (dx / d) * g.speed * dt;
            g.group.position.z += (dz / d) * g.speed * dt;
            g.yaw = Math.atan2(-dx, -dz);
            g.group.rotation.y = g.yaw;
            const step = Math.sin(t * 7.2);
            g.leftLeg.rotation.x = step * 0.6;
            g.rightLeg.rotation.x = -step * 0.6;
            if (!wave) {
              g.leftArm.rotation.x = -step * 0.5;
              g.rightArm.rotation.x = step * 0.5;
              g.leftArm.rotation.z = 0.14;
              g.rightArm.rotation.z = -0.14;
            }
          }
        }
      } else if (g.mode === 'sunbathe') {
        g.leftLeg.rotation.x = 1.3 + Math.sin(t * 3.0) * 0.12;
        g.rightLeg.rotation.x = 1.3 - Math.sin(t * 3.0) * 0.12;
        g.head.rotation.y = Math.sin(t * 1.4) * 0.35;
      } else {
        const hop = Math.abs(Math.sin(t * 5.2)) * 0.34;
        g.group.position.y = hop;
        g.leftArm.rotation.z = 2.4 + Math.sin(t * 8) * 0.3;
        g.rightArm.rotation.z = -2.4 - Math.sin(t * 8) * 0.3;
      }

      if (wave) {
        g.rightArm.rotation.z = -2.6 + Math.sin(this.elapsed * 12 + g.phase) * 0.35;
        g.rightArm.rotation.x = 0;
      }
    }
  }
}
