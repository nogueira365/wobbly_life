import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat } from './types';
import { COLLISION_GROUP_WORLD, WobblyCharacter, makeCollisionGroups } from './WobblyCharacter';

export type MineOreKind = 'diamond' | 'emerald' | 'gold' | 'coal' | 'fossil';

export interface MineableNode {
  id: string;
  kind: MineOreKind;
  label: string;
  reward: number;
  pos: THREE.Vector3;
  group: THREE.Group;
  mined: boolean;
  respawnTimer: number;
}

interface CaveCreature {
  kind: 'spider' | 'bat';
  label: string;
  group: THREE.Group;
  pos: THREE.Vector3;
  homePos: THREE.Vector3;
  yaw: number;
  speed: number;
  phase: number;
  parts: THREE.Object3D[];
  alive: boolean;
  respawnTimer: number;
}

/**
 * Builds Bridge 7->8 (x = 443..461) and Island 8 — "⛏️ Ilha da Caverna Subterrânea" (center x = 486, z = 0):
 * - Wide sloped mine tunnel descending UNDERGROUND to a MASSIVE subterranean cavern (y = -4.2m, 28m x 26m)!
 * - 24 Interactive Mineable Deposits (press F to mine!):
 *   💎 Diamante (+50), 💚 Esmeralda (+40), 🥇 Ouro (+30), 🪨 Carvão (+20), 🦴 Fósseis de Dinossauro (+45)
 * - Bubbling Glowing Underground Lava Pools (step in lava -> comical burn hop!)
 * - 4 Attacking Underground Cave Creatures (2 Giant Spiders + 2 Cave Bats) that chase & attack you!
 *   (Press F close to a creature to knock it out for +35 coins!)
 */
export class MiningCaveIsland {
  public readonly centerX = 486;
  public readonly centerZ = 0;
  public readonly seats: RideSeat[] = [];

  private readonly caveFloorY = -4.2;
  private nodes: MineableNode[] = [];
  private creatures: CaveCreature[] = [];
  private lavaPools: { x: number; z: number; radius: number; mesh: THREE.Mesh }[] = [];
  private lavaCooldown = 0;
  private creatureAttackCooldown = 0;
  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager,
    private readonly helpers: WorldBuilderHelpers,
    private readonly spawnConfetti: (origin: THREE.Vector3, count?: number) => void,
    private readonly onMessage: (msg: string) => void
  ) {
    this.buildMineBridge();
    this.buildMiningIslandSurfaceAndTunnel();
    this.buildHugeUndergroundCavern();
    this.buildMinecartAndTracks();
    this.spawnMineableDeposits();
    this.spawnCaveCreatures();
  }

  private buildMineBridge(): void {
    const deckColor = '#78350f';
    const railColor = '#475569';

    this.helpers.addStaticBox(445.5, 0.26, 0, 3.15, 0.16, 2.65, deckColor, new THREE.Euler(0, 0, 0.085), 0.95);
    this.helpers.addStaticBox(452.0, 0.52, 0, 3.65, 0.16, 2.65, deckColor, undefined, 0.95);
    this.helpers.addStaticBox(458.5, 0.26, 0, 3.15, 0.16, 2.65, deckColor, new THREE.Euler(0, 0, -0.085), 0.95);

    for (const side of [-2.55, 2.55]) {
      this.helpers.addStaticBox(452.0, 1.05, side, 9.2, 0.42, 0.14, railColor);
      for (const px of [444.5, 449.5, 454.5, 459.5]) {
        const pillar = new THREE.Mesh(
          new THREE.BoxGeometry(0.4, 3.6, 0.4),
          new THREE.MeshStandardMaterial({ color: '#44403c', roughness: 0.9 })
        );
        pillar.position.set(px, -1.1, side);
        this.scene.add(pillar);
      }
    }

    const lampMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 1.5
    });
    for (const lx of [447.5, 456.5]) {
      for (const lz of [-2.55, 2.55]) {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 3.4, 0.32),
          new THREE.MeshStandardMaterial({ color: '#5c3a21' })
        );
        post.position.set(lx, 1.7, lz);
        const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.45, 0.36), lampMat);
        lantern.position.set(lx, 3.55, lz);
        this.scene.add(post, lantern);
      }
    }
  }

  private buildMiningIslandSurfaceAndTunnel(): void {
    // Surface entry terrace on West half of Island 8 (x: 461..476, z: -25..25) — leaves East side OPEN for descending underground tunnel!
    this.helpers.addStaticBox(468.5, -1.0, 0, 7.5, 1.0, 25.0, '#78716c');
    // North & South surface rock banks flanking the descending tunnel (x: 476..511, z: -25..-4.5 and +4.5..+25)
    this.helpers.addStaticBox(493.5, -1.0, -14.75, 17.5, 1.0, 10.25, '#6b6560');
    this.helpers.addStaticBox(493.5, -1.0, 14.75, 17.5, 1.0, 10.25, '#6b6560');

    // Smooth Wide Underground Descending Ramp Tunnel! (x = 475.5 -> 489.5, y = 0.0 -> -4.2m, 7m wide!)
    const rampLen = Math.hypot(14.0, 4.2);
    const rampAngle = Math.atan2(4.2, 14.0); // ~0.291 rad (super easy to walk down & back up!)
    this.helpers.addStaticBox(
      482.5,
      -2.1 - 0.25,
      0,
      rampLen * 0.5 + 0.3,
      0.25,
      3.8,
      '#57534e',
      new THREE.Euler(0, 0, -rampAngle),
      1.0
    );

    // Side walls flanking the descending tunnel so you walk smoothly straight underground
    this.helpers.addStaticBox(482.5, -1.8, -4.1, 7.5, 2.6, 0.35, '#44403c');
    this.helpers.addStaticBox(482.5, -1.8, 4.1, 7.5, 2.6, 0.35, '#44403c');

    // Timber Tunnel Archway at the surface entrance (x = 476.2)!
    const beamMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 });
    for (const bx of [476.2, 480.5, 484.8]) {
      const yTop = bx === 476.2 ? 3.8 : bx === 480.5 ? 2.5 : 1.2;
      for (const bz of [-3.6, 3.6]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.48, 4.4, 0.48), beamMat);
        post.position.set(bx, yTop - 2.2, bz);
        this.scene.add(post);
      }
      const header = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 7.8), beamMat);
      header.position.set(bx, yTop, 0);
      this.scene.add(header);
    }

    // Perimeter fences on surface entrance terrace (open West gateway at x = 461.6, z ∈ [-3.2, 3.2])
    // + Clear sunlit walkway along South bank (z = 19.5, x = 468..511) leading to Island 9 (School)!
    const fenceColor = '#78350f';
    this.helpers.addStaticBox(461.6, 0.65, -13.8, 0.1, 0.14, 10.6, fenceColor);
    this.helpers.addStaticBox(461.6, 0.65, 13.8, 0.1, 0.14, 10.6, fenceColor);
    this.helpers.addStaticBox(486, 0.65, -24.4, 24.4, 0.14, 0.1, fenceColor);
    this.helpers.addStaticBox(486, 0.65, 24.4, 24.4, 0.14, 0.1, fenceColor);

    const eastPath = new THREE.Mesh(
      new THREE.BoxGeometry(43.5, 0.06, 4.0),
      new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 0.85 })
    );
    eastPath.position.set(489.2, 0.02, 19.5);
    eastPath.receiveShadow = true;
    const southLink = new THREE.Mesh(
      new THREE.BoxGeometry(4.0, 0.06, 20.0),
      new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 0.85 })
    );
    southLink.position.set(468.5, 0.02, 10.0);
    southLink.receiveShadow = true;
    this.scene.add(eastPath, southLink);
  }

  private buildHugeUndergroundCavern(): void {
    // MASSIVE SUBTERRANEAN CAVERN at y = -4.2m!
    // Floor spans x ∈ [488, 518] (30m long!), z ∈ [-15, 15] (30m wide!), ceiling at y = +3.2m (7.4m tall inside!)
    const cx = 503;
    const cz = 0;
    const fy = this.caveFloorY; // -4.2

    // Solid Underground Cavern Floor
    this.helpers.addStaticBox(cx, fy - 0.4, cz, 15.5, 0.4, 15.5, '#292524');

    // Thick Underground Rock Walls surrounding the cavern!
    const rockDark = '#1c1917';
    // East back wall (x = 518)
    this.helpers.addStaticBox(518.5, fy + 3.8, cz, 1.0, 4.0, 15.5, rockDark);
    // North wall (z = -15)
    this.helpers.addStaticBox(cx, fy + 3.8, -15.5, 15.5, 4.0, 1.0, rockDark);
    // South wall (z = +15)
    this.helpers.addStaticBox(cx, fy + 3.8, 15.5, 15.5, 4.0, 1.0, rockDark);
    // West wall split cleanly around the wide descending tunnel (z ∈ [-4, +4])!
    this.helpers.addStaticBox(488.2, fy + 3.8, -9.8, 0.8, 4.0, 5.8, rockDark);
    this.helpers.addStaticBox(488.2, fy + 3.8, 9.8, 0.8, 4.0, 5.8, rockDark);

    // Underground Roof / Mountain Peak Overhead (y = +3.2m ceiling + rocky mountain above!)
    this.helpers.addStaticBox(cx, 3.4, cz, 16.0, 0.5, 16.0, '#44403c');
    const mountainMat = new THREE.MeshStandardMaterial({
      color: '#57534e',
      roughness: 0.94,
      flatShading: true
    });
    const peak = new THREE.Mesh(new THREE.ConeGeometry(18.5, 12.0, 9), mountainMat);
    peak.position.set(cx, 9.5, cz);
    peak.castShadow = true;
    this.scene.add(peak);

    // Hanging Stalactites from the underground ceiling!
    const stalMat = new THREE.MeshStandardMaterial({ color: '#44403c', roughness: 0.9, flatShading: true });
    for (let i = 0; i < 14; i++) {
      const sx = 491 + (i % 5) * 6.0 + (Math.random() - 0.5) * 2.0;
      const sz = -11 + Math.floor(i / 5) * 9.5 + (Math.random() - 0.5) * 2.0;
      const h = 1.1 + (i % 3) * 0.55;
      const stal = new THREE.Mesh(new THREE.ConeGeometry(0.45, h, 6), stalMat);
      stal.rotation.x = Math.PI;
      stal.position.set(sx, 2.9 - h * 0.5, sz);
      this.scene.add(stal);
    }

    // Glowing Underground Lava Pools (orange-red incandescent glow!)
    const lavaMat = new THREE.MeshStandardMaterial({
      color: '#ff4500',
      emissive: '#ff5500',
      emissiveIntensity: 1.6,
      roughness: 0.3
    });
    const lavaConfigs = [
      { x: 503.0, z: 0.0, radius: 3.1 },
      { x: 511.5, z: -8.5, radius: 2.6 },
      { x: 511.5, z: 8.5, radius: 2.6 }
    ];
    for (const lc of lavaConfigs) {
      const pool = new THREE.Mesh(new THREE.CylinderGeometry(lc.radius, lc.radius + 0.2, 0.14, 20), lavaMat);
      pool.position.set(lc.x, fy + 0.08, lc.z);
      this.scene.add(pool);
      this.lavaPools.push({ ...lc, mesh: pool });
    }

    // Dramatic Underground Lighting (single warm lava glow; roving playerFillLight lights your path!)
    const lLava = new THREE.PointLight('#ff6b00', 4.5, 32, 1.1);
    lLava.position.set(503, fy + 3.6, 0);
    this.scene.add(lLava);

    // Giant Ancient Dinosaur Fossil Ribcage & Skull embedded in the deep East back wall!
    const boneMat = new THREE.MeshStandardMaterial({ color: '#fef9c3', roughness: 0.65 });
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 12.0, 10), boneMat);
    spine.rotation.x = Math.PI / 2;
    spine.position.set(517.0, fy + 3.6, 0);
    this.scene.add(spine);
    for (let i = -4; i <= 4; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.15, 6, 14, Math.PI), boneMat);
      rib.position.set(517.0, fy + 3.4, i * 1.25);
      rib.rotation.y = Math.PI / 2;
      rib.rotation.z = Math.PI;
      this.scene.add(rib);
    }
    const skull = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.4, 2.3), boneMat);
    skull.position.set(516.8, fy + 3.8, -6.4);
    this.scene.add(skull);
  }

  private buildMinecartAndTracks(): void {
    // Sittable Minecart parked at the surface mine entrance (471, 0, 0)
    const mx = 471.0;
    const mz = 0;
    this.helpers.addStaticBox(mx, 0.55, mz, 1.1, 0.5, 0.85, '#334155');
    const goldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.65, roughness: 0.25 });
    const nugget = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), goldMat);
    nugget.position.set(mx + 0.45, 1.15, mz);
    this.scene.add(nugget);

    this.seats.push({
      id: 'mining-minecart',
      kind: 'stool',
      label: 'Vagão da Mina Subterrânea ⛏️',
      actionHint: 'Desça pelo túnel para minerar e enfrentar os bichos! | C ou Espaço: Sair',
      maxInteractDist: 2.9,
      dismountBoost: 6.0,
      getPose: (outPos, outQuat, outVel) => {
        outPos.set(mx - 0.18, 1.15, mz);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
        outVel.set(0, 0, 0);
      }
    });
  }

  private createOreMesh(kind: MineOreKind): THREE.Group {
    const group = new THREE.Group();
    const rockMat = new THREE.MeshStandardMaterial({ color: '#44403c', roughness: 0.9, flatShading: true });
    const baseRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), rockMat);
    baseRock.scale.set(1.15, 0.72, 1.15);
    baseRock.position.y = 0.35;
    group.add(baseRock);

    if (kind === 'diamond') {
      const mat = new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#06b6d4',
        emissiveIntensity: 1.0,
        roughness: 0.12,
        metalness: 0.35
      });
      for (let i = 0; i < 4; i++) {
        const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.28 + (i % 2) * 0.1, 0), mat);
        c.scale.set(0.75, 1.65, 0.75);
        c.position.set((i - 1.5) * 0.22, 0.82 + (i % 2) * 0.15, ((i % 2) - 0.5) * 0.25);
        c.rotation.z = (i - 1.5) * 0.24;
        group.add(c);
      }
    } else if (kind === 'emerald') {
      const mat = new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#059669',
        emissiveIntensity: 1.0,
        roughness: 0.15,
        metalness: 0.3
      });
      for (let i = 0; i < 4; i++) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.78, 6), mat);
        c.position.set((i - 1.5) * 0.22, 0.78 + (i % 2) * 0.14, ((i % 2) - 0.5) * 0.22);
        c.rotation.z = (i - 1.5) * 0.22;
        group.add(c);
      }
    } else if (kind === 'gold') {
      const mat = new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        emissive: '#d97706',
        emissiveIntensity: 0.6,
        roughness: 0.22,
        metalness: 0.75
      });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const nug = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), mat);
        nug.position.set(Math.cos(a) * 0.36, 0.62 + (i % 2) * 0.22, Math.sin(a) * 0.36);
        group.add(nug);
      }
    } else if (kind === 'coal') {
      // Glossy dark faceted Coal chunks!
      const coalMat = new THREE.MeshStandardMaterial({
        color: '#0f172a',
        roughness: 0.35,
        metalness: 0.25,
        flatShading: true
      });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), coalMat);
        chunk.position.set(Math.cos(a) * 0.34, 0.64 + (i % 2) * 0.2, Math.sin(a) * 0.34);
        group.add(chunk);
      }
    } else {
      const boneMat = new THREE.MeshStandardMaterial({
        color: '#fef9c3',
        emissive: '#fde68a',
        emissiveIntensity: 0.28,
        roughness: 0.55
      });
      const bone1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.15, 8), boneMat);
      bone1.rotation.z = Math.PI / 2 - 0.35;
      bone1.position.set(0, 0.78, 0);
      const knobL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), boneMat);
      knobL.position.set(-0.52, 0.96, 0);
      const knobR = knobL.clone();
      knobR.position.set(0.52, 0.6, 0);
      group.add(bone1, knobL, knobR);
    }

    return group;
  }

  private spawnMineableDeposits(): void {
    const fy = this.caveFloorY;
    const configs: { kind: MineOreKind; label: string; reward: number; x: number; z: number }[] = [
      // 💎 5 Diamonds
      { kind: 'diamond', label: '💎 Diamante', reward: 50, x: 492, z: -12.5 },
      { kind: 'diamond', label: '💎 Diamante', reward: 50, x: 502, z: -12.8 },
      { kind: 'diamond', label: '💎 Diamante', reward: 50, x: 515, z: -4.2 },
      { kind: 'diamond', label: '💎 Diamante', reward: 50, x: 504, z: 12.8 },
      { kind: 'diamond', label: '💎 Diamante', reward: 50, x: 492, z: 12.2 },

      // 💚 5 Emeralds
      { kind: 'emerald', label: '💚 Esmeralda', reward: 40, x: 496, z: -12.5 },
      { kind: 'emerald', label: '💚 Esmeralda', reward: 40, x: 507, z: -12.8 },
      { kind: 'emerald', label: '💚 Esmeralda', reward: 40, x: 515, z: 4.5 },
      { kind: 'emerald', label: '💚 Esmeralda', reward: 40, x: 498, z: 12.6 },
      { kind: 'emerald', label: '💚 Esmeralda', reward: 40, x: 491, z: 7.5 },

      // 🥇 5 Gold Veins
      { kind: 'gold', label: '🥇 Ouro', reward: 30, x: 491, z: -7.5 },
      { kind: 'gold', label: '🥇 Ouro', reward: 30, x: 498, z: -6.8 },
      { kind: 'gold', label: '🥇 Ouro', reward: 30, x: 508, z: -3.2 },
      { kind: 'gold', label: '🥇 Ouro', reward: 30, x: 498, z: 7.0 },
      { kind: 'gold', label: '🥇 Ouro', reward: 30, x: 508, z: 3.4 },

      // 🪨 5 Coal Deposits (Carvão!)
      { kind: 'coal', label: '🪨 Carvão', reward: 20, x: 490, z: -4.8 },
      { kind: 'coal', label: '🪨 Carvão', reward: 20, x: 490, z: 4.8 },
      { kind: 'coal', label: '🪨 Carvão', reward: 20, x: 495, z: -9.8 },
      { kind: 'coal', label: '🪨 Carvão', reward: 20, x: 495, z: 9.8 },
      { kind: 'coal', label: '🪨 Carvão', reward: 20, x: 504, z: -6.5 },

      // 🦴 4 Dinosaur Bone Fossils
      { kind: 'fossil', label: '🦴 Fóssil de Dinossauro', reward: 45, x: 514.5, z: -1.5 },
      { kind: 'fossil', label: '🦴 Fóssil de Dinossauro', reward: 45, x: 514.5, z: 1.8 },
      { kind: 'fossil', label: '🦴 Fóssil de Dinossauro', reward: 45, x: 503, z: 7.5 },
      { kind: 'fossil', label: '🦴 Fóssil de Dinossauro', reward: 45, x: 509, z: 12.2 }
    ];

    configs.forEach((cfg, idx) => {
      const group = this.createOreMesh(cfg.kind);
      group.position.set(cfg.x, fy, cfg.z);
      this.scene.add(group);

      this.nodes.push({
        id: `ore-${idx}`,
        kind: cfg.kind,
        label: cfg.label,
        reward: cfg.reward,
        pos: new THREE.Vector3(cfg.x, fy + 0.7, cfg.z),
        group,
        mined: false,
        respawnTimer: 0
      });
    });
  }

  private spawnCaveCreatures(): void {
    const fy = this.caveFloorY;

    // 2 Giant Glowing-Eye Cave Spiders!
    const spiderStarts = [
      new THREE.Vector3(497, fy, -5.5),
      new THREE.Vector3(508, fy, 6.2)
    ];
    spiderStarts.forEach((home, i) => {
      const group = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: '#1e1b4b', roughness: 0.65 });
      const eyeMat = new THREE.MeshStandardMaterial({
        color: '#ff0000',
        emissive: '#ef4444',
        emissiveIntensity: 1.8
      });

      const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), bodyMat);
      abdomen.position.set(0, 0.72, 0.45);
      const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), bodyMat);
      thorax.position.set(0, 0.65, -0.35);
      group.add(abdomen, thorax);

      for (const s of [-0.18, -0.06, 0.06, 0.18]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), eyeMat);
        eye.position.set(s, 0.75, -0.74);
        group.add(eye);
      }

      const legs: THREE.Object3D[] = [];
      for (const side of [-1, 1]) {
        for (let l = 0; l < 4; l++) {
          const legPivot = new THREE.Group();
          legPivot.position.set(side * 0.35, 0.6, -0.45 + l * 0.3);
          const seg = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.1), bodyMat);
          seg.position.set(side * 0.42, -0.22, 0);
          seg.rotation.z = -side * 0.55;
          legPivot.add(seg);
          group.add(legPivot);
          legs.push(legPivot);
        }
      }

      group.position.copy(home);
      this.scene.add(group);
      this.creatures.push({
        kind: 'spider',
        label: '🕷️ Aranha da Caverna',
        group,
        pos: home.clone(),
        homePos: home.clone(),
        yaw: 0,
        speed: 3.9,
        phase: i * 2.1,
        parts: legs,
        alive: true,
        respawnTimer: 0
      });
    });

    // 2 Swooping Glowing-Eye Cave Bats!
    const batStarts = [
      new THREE.Vector3(504, fy + 2.1, -6.5),
      new THREE.Vector3(499, fy + 2.1, 7.5)
    ];
    batStarts.forEach((home, i) => {
      const group = new THREE.Group();
      const batMat = new THREE.MeshStandardMaterial({ color: '#3b0764', roughness: 0.6 });
      const eyeMat = new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#f97316',
        emissiveIntensity: 1.7
      });

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), batMat);
      group.add(body);
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.25, 4), batMat);
        ear.position.set(s * 0.16, 0.32, 0);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), eyeMat);
        eye.position.set(s * 0.12, 0.08, -0.28);
        group.add(ear, eye);
      }

      const wingL = new THREE.Group();
      wingL.position.set(-0.28, 0.05, 0);
      const wL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 0.45), batMat);
      wL.position.x = -0.48;
      wingL.add(wL);

      const wingR = new THREE.Group();
      wingR.position.set(0.28, 0.05, 0);
      const wR = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.05, 0.45), batMat);
      wR.position.x = 0.48;
      wingR.add(wR);
      group.add(wingL, wingR);

      group.position.copy(home);
      this.scene.add(group);
      this.creatures.push({
        kind: 'bat',
        label: '🦇 Morcego da Caverna',
        group,
        pos: home.clone(),
        homePos: home.clone(),
        yaw: 0,
        speed: 4.3,
        phase: i * 1.7,
        parts: [wingL, wingR],
        alive: true,
        respawnTimer: 0
      });
    });
  }

  public findBestMineableNode(charPos: THREE.Vector3): MineableNode | null {
    let best: MineableNode | null = null;
    let bestDist = 3.2;
    for (const node of this.nodes) {
      if (node.mined) continue;
      const d = Math.hypot(charPos.x - node.pos.x, charPos.z - node.pos.z);
      if (d < bestDist && Math.abs(charPos.y - node.pos.y) < 2.4) {
        bestDist = d;
        best = node;
      }
    }
    return best;
  }

  public tryMineAt(charPos: THREE.Vector3): MineableNode | null {
    const node = this.findBestMineableNode(charPos);
    if (!node) return null;

    node.mined = true;
    node.respawnTimer = 22.0;
    node.group.visible = false;

    this.audio.playImpact(0.75);
    this.audio.playBuy();
    this.spawnConfetti(node.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), 22);
    return node;
  }

  public tryHitCaveCreature(charPos: THREE.Vector3): { label: string; reward: number } | null {
    for (const c of this.creatures) {
      if (!c.alive) continue;
      const d = Math.hypot(charPos.x - c.pos.x, charPos.z - c.pos.z);
      if (d < 3.4 && Math.abs(charPos.y - c.pos.y) < 2.8) {
        c.alive = false;
        c.respawnTimer = 20.0;
        c.group.visible = false;
        this.audio.playImpact(0.95);
        this.audio.playBuy();
        this.spawnConfetti(c.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 24);
        return { label: c.label, reward: 35 };
      }
    }
    return null;
  }

  public update(dt: number, character: WobblyCharacter): void {
    this.elapsed += dt;
    this.lavaCooldown = Math.max(0, this.lavaCooldown - dt);
    this.creatureAttackCooldown = Math.max(0, this.creatureAttackCooldown - dt);
    const charPos = character.getPosition();

    // 1. Update mineable deposits
    for (const node of this.nodes) {
      if (node.mined) {
        node.respawnTimer -= dt;
        if (node.respawnTimer <= 0) {
          node.mined = false;
          node.group.visible = true;
        }
      } else {
        const pulse = 1 + Math.sin(this.elapsed * 3.2 + node.pos.x) * 0.035;
        node.group.scale.setScalar(pulse);
      }
    }

    // 2. Bubbling Lava Pools + Burn Hop if player steps in lava!
    for (const lp of this.lavaPools) {
      lp.mesh.scale.setScalar(1 + Math.sin(this.elapsed * 3.0 + lp.x) * 0.03);
      if (
        this.lavaCooldown <= 0 &&
        !character.seatedOn &&
        Math.abs(charPos.y - (this.caveFloorY + 0.7)) < 1.1 &&
        Math.hypot(charPos.x - lp.x, charPos.z - lp.z) < lp.radius - 0.2
      ) {
        this.lavaCooldown = 1.6;
        character.launchUpward(11.5);
        this.onMessage('🔥 AI! Cuidado com a lava subterrânea!');
      }
    }

    // 3. Attacking Underground Cave Creatures (Spiders & Bats!)
    const playerInCavern = charPos.x > 487.5 && charPos.x < 518.5 && Math.abs(charPos.z) < 15.5 && charPos.y < 1.5;

    for (const c of this.creatures) {
      if (!c.alive) {
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) {
          c.alive = true;
          c.pos.copy(c.homePos);
          c.group.visible = true;
        }
        continue;
      }

      const t = this.elapsed + c.phase;
      let targetX = c.homePos.x + Math.cos(t * 0.8) * 3.5;
      let targetZ = c.homePos.z + Math.sin(t * 0.8) * 3.5;

      const distToPlayer = Math.hypot(charPos.x - c.pos.x, charPos.z - c.pos.z);
      if (playerInCavern && distToPlayer < 14.0) {
        targetX = charPos.x;
        targetZ = charPos.z;
      }

      const dx = targetX - c.pos.x;
      const dz = targetZ - c.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.35) {
        c.pos.x = THREE.MathUtils.clamp(c.pos.x + (dx / d) * c.speed * dt, 489.5, 516.5);
        c.pos.z = THREE.MathUtils.clamp(c.pos.z + (dz / d) * c.speed * dt, -13.5, 13.5);
        c.yaw = Math.atan2(-dx, -dz);
      }

      // Creature animations
      if (c.kind === 'spider') {
        c.group.position.set(c.pos.x, this.caveFloorY + Math.abs(Math.sin(t * 10)) * 0.08, c.pos.z);
        c.parts.forEach((leg, idx) => {
          leg.rotation.y = Math.sin(t * 14 + idx) * 0.35;
        });
      } else {
        const yHover = this.caveFloorY + 1.5 + Math.sin(t * 4.2) * 0.45;
        c.pos.y = yHover;
        c.group.position.set(c.pos.x, yHover, c.pos.z);
        const flap = Math.sin(t * 15) * 0.7;
        c.parts[0].rotation.z = flap;
        c.parts[1].rotation.z = -flap;
      }
      c.group.rotation.y = c.yaw;

      // Attack player if close!
      if (playerInCavern && distToPlayer < 1.85 && this.creatureAttackCooldown <= 0 && !character.seatedOn) {
        this.creatureAttackCooldown = 2.4;
        this.audio.playImpact(0.9);
        const push = charPos.clone().sub(c.pos);
        push.y = 0;
        if (push.lengthSq() < 0.01) push.set(-1, 0, 0);
        push.normalize();
        const m = character.torsoBody.mass();
        character.triggerKnockdown(0.95);
        character.torsoBody.applyImpulse(
          { x: push.x * 9.5 * m, y: 5.5 * m, z: push.z * 9.5 * m },
          true
        );
        this.onMessage(`${c.label} te atacou! Aperte F perto para derrotá-lo!`);
      }
    }
  }
}
