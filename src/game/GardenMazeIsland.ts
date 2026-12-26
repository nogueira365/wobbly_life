import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat } from './types';
import { COLLISION_GROUP_WORLD, WobblyCharacter, makeCollisionGroups } from './WobblyCharacter';

interface Butterfly {
  group: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  center: THREE.Vector3;
  radius: number;
  speed: number;
  phase: number;
}

interface MazeCoin {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  respawnTimer: number;
}

// 7x7 Hedge Maze Layout ('.' = open 4m corridor, '#' = tall hedge wall)
// Multiple loops so players can juke and escape the Monster!
const MAZE_GRID: string[] = [
  '...#...',
  '.#.#.#.',
  '.#...#.',
  '...#...',
  '.#...#.',
  '.#.#.#.',
  '...#...'
];

/**
 * Builds Bridge 6->7 (x = 365..383) and Island 7 — "🌸 Ilha do Jardim das Flores & Labirinto do Monstro" (center x = 413, z = 0):
 * - Massive Blooming Flower Garden (65+ colorful 3D flowers, fluttering butterflies, fountain, cherry trees & benches!)
 * - Huge 28m x 28m Hedge Maze with hidden golden treasure coins inside!
 * - Maze Monster (spooky horned beast with glowing red eyes!) that patrols the maze and relentlessly chases you
 *   around corners when you find it — sprint (Shift) out of the maze to escape!
 */
export class GardenMazeIsland {
  public readonly centerX = 413;
  public readonly centerZ = 0;
  public readonly seats: RideSeat[] = [];

  private readonly mazeOriginX = 407;
  private readonly mazeOriginZ = -14;
  private readonly cellSize = 4.0;
  private readonly gridSize = 7;

  // Maze Monster state
  private monsterGroup!: THREE.Group;
  private monsterArmL!: THREE.Group;
  private monsterArmR!: THREE.Group;
  private monsterLegL!: THREE.Group;
  private monsterLegR!: THREE.Group;
  private monsterPos = new THREE.Vector3(427, 0, -6);
  private monsterYaw = 0;
  private monsterWalkPhase = 0;
  private monsterChasing = false;
  private attackCooldown = 0;
  private patrolTargetCell: [number, number] = [5, 5];

  private flowers: { group: THREE.Group; phase: number }[] = [];
  private butterflies: Butterfly[] = [];
  private mazeCoins: MazeCoin[] = [];
  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager,
    private readonly helpers: WorldBuilderHelpers,
    private readonly onMessage: (msg: string) => void
  ) {
    this.buildFlowerBridge();
    this.buildGardenIslandBase();
    this.buildFlowerGarden();
    this.buildHedgeMaze();
    this.buildMazeMonster();
  }

  public isMonsterChasing(): boolean {
    return this.monsterChasing;
  }

  private cellToWorld(col: number, row: number): THREE.Vector3 {
    return new THREE.Vector3(
      this.mazeOriginX + col * this.cellSize + this.cellSize * 0.5,
      0,
      this.mazeOriginZ + row * this.cellSize + this.cellSize * 0.5
    );
  }

  private worldToCell(x: number, z: number): [number, number] {
    const col = THREE.MathUtils.clamp(
      Math.floor((x - this.mazeOriginX) / this.cellSize),
      0,
      this.gridSize - 1
    );
    const row = THREE.MathUtils.clamp(
      Math.floor((z - this.mazeOriginZ) / this.cellSize),
      0,
      this.gridSize - 1
    );
    return [col, row];
  }

  private isWall(col: number, row: number): boolean {
    if (col < 0 || col >= this.gridSize || row < 0 || row >= this.gridSize) return true;
    return MAZE_GRID[row][col] === '#';
  }

  private findNextBfsCell(
    startCol: number,
    startRow: number,
    goalCol: number,
    goalRow: number
  ): [number, number] {
    if (startCol === goalCol && startRow === goalRow) return [goalCol, goalRow];

    const visited = new Set<string>();
    const parent = new Map<string, [number, number]>();
    const queue: [number, number][] = [[startCol, startRow]];
    visited.add(`${startCol},${startRow}`);

    const dirs: [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ];

    let found = false;
    while (queue.length > 0) {
      const [c, r] = queue.shift()!;
      if (c === goalCol && r === goalRow) {
        found = true;
        break;
      }
      for (const [dc, dr] of dirs) {
        const nc = c + dc;
        const nr = r + dr;
        const key = `${nc},${nr}`;
        if (!this.isWall(nc, nr) && !visited.has(key)) {
          visited.add(key);
          parent.set(key, [c, r]);
          queue.push([nc, nr]);
        }
      }
    }

    if (!found) return [startCol, startRow];

    // Backtrack from goal to find the immediate next step after start
    let cur: [number, number] = [goalCol, goalRow];
    while (true) {
      const p = parent.get(`${cur[0]},${cur[1]}`);
      if (!p) break;
      if (p[0] === startCol && p[1] === startRow) return cur;
      cur = p;
    }
    return [startCol, startRow];
  }

  private buildFlowerBridge(): void {
    // Blooming Pastel Pink & White Garden Bridge (x = 365..383, z = 0)
    const deckColor = '#f8fafc';
    const railColor = '#f472b6';

    this.helpers.addStaticBox(
      367.5,
      0.26,
      0,
      3.15,
      0.16,
      2.65,
      deckColor,
      new THREE.Euler(0, 0, 0.085),
      0.95
    );
    this.helpers.addStaticBox(374.0, 0.52, 0, 3.65, 0.16, 2.65, deckColor, undefined, 0.95);
    this.helpers.addStaticBox(
      380.5,
      0.26,
      0,
      3.15,
      0.16,
      2.65,
      deckColor,
      new THREE.Euler(0, 0, -0.085),
      0.95
    );

    for (const side of [-2.55, 2.55]) {
      this.helpers.addStaticBox(374.0, 1.05, side, 9.2, 0.42, 0.12, railColor);
      for (const px of [366.5, 371.5, 376.5, 381.5]) {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.26, 3.6, 10),
          new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 })
        );
        pillar.position.set(px, -1.1, side);
        this.scene.add(pillar);
      }
    }

    // Floral Bridge Arches
    const archMat = new THREE.MeshStandardMaterial({ color: '#ec4899', roughness: 0.45 });
    for (const tx of [369.5, 378.5]) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.22, 10, 22, Math.PI), archMat);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(tx, 1.8, 0);
      this.scene.add(arch);
    }
  }

  private buildGardenIslandBase(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    // HUGE 60m x 60m Lush Meadow Island (x: 383..443, z: -30..30)
    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, -1.0, cz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(30, 1.0, 30)
        .setFriction(0.85)
        .setRestitution(0.08)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const grassMesh = new THREE.Mesh(
      new THREE.BoxGeometry(60, 2, 60),
      new THREE.MeshStandardMaterial({ color: '#65d654', roughness: 0.85 })
    );
    grassMesh.position.set(cx, -1, cz);
    grassMesh.receiveShadow = true;
    this.scene.add(grassMesh);

    const sandMesh = new THREE.Mesh(
      new THREE.BoxGeometry(66, 1.4, 66),
      new THREE.MeshStandardMaterial({ color: '#f7df99', roughness: 0.9 })
    );
    sandMesh.position.set(cx, -1.55, cz);
    sandMesh.receiveShadow = true;
    this.scene.add(sandMesh);

    // Stone garden pathway from bridge -> Fountain Plaza -> Maze Entrance!
    const pathMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.82 });
    const mainWalk = new THREE.Mesh(new THREE.BoxGeometry(24, 0.06, 4.4), pathMat);
    mainWalk.position.set(395, 0.02, 0);
    mainWalk.receiveShadow = true;
    this.scene.add(mainWalk);

    // White garden picket perimeter fences (open West gateway at x = 383.6, z ∈ [-3.2, 3.2])
    const fenceColor = '#f8fafc';
    const postColor = '#f472b6';
    const minX = cx - 29.4;
    const maxX = cx + 29.4;
    const minZ = -29.4;
    const maxZ = 29.4;

    this.helpers.addStaticBox(cx, 0.65, minZ, 29.4, 0.12, 0.08, fenceColor);
    this.helpers.addStaticBox(cx, 0.65, maxZ, 29.4, 0.12, 0.08, fenceColor);
    // East fence split around Mine Bridge gateway (z = -29.4..-3.2 and z = 3.2..29.4)
    this.helpers.addStaticBox(maxX, 0.65, -16.3, 0.08, 0.12, 13.1, fenceColor);
    this.helpers.addStaticBox(maxX, 0.65, 16.3, 0.08, 0.12, 13.1, fenceColor);
    this.helpers.addStaticBox(minX, 0.65, -16.3, 0.08, 0.12, 13.1, fenceColor);
    this.helpers.addStaticBox(minX, 0.65, 16.3, 0.08, 0.12, 13.1, fenceColor);

    for (let i = -26; i <= 26; i += 4) {
      this.helpers.addStaticBox(cx + i, 0.5, minZ, 0.14, 0.5, 0.14, postColor);
      this.helpers.addStaticBox(cx + i, 0.5, maxZ, 0.14, 0.5, 0.14, postColor);
      if (Math.abs(i) >= 4) {
        this.helpers.addStaticBox(maxX, 0.5, i, 0.14, 0.5, 0.14, postColor);
        this.helpers.addStaticBox(minX, 0.5, i, 0.14, 0.5, 0.14, postColor);
      }
    }
  }

  private buildFlowerGarden(): void {
    // 1. Sparkling Garden Fountain in the West Flower Plaza (x = 395, z = 0)
    const fx = 395;
    const fz = -9.5;
    this.helpers.addStaticBox(fx, 0.35, fz, 2.2, 0.35, 2.2, '#f8fafc');
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(1.85, 1.85, 0.12, 20),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.15, transparent: true, opacity: 0.88 })
    );
    water.position.set(fx, 0.72, fz);
    const spout = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.45, 1.6, 12),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5 })
    );
    spout.position.set(fx, 1.15, fz);
    this.scene.add(water, spout);

    // 2. 70+ Giant Colorful 3D Flowers blooming across the entire Garden!
    const stemMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.8 });
    const centerMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.5 });
    const petalColors = ['#ff595e', '#ff70a6', '#ffd93b', '#9b5de5', '#38bdf8', '#fb923c', '#ffffff'];

    for (let i = 0; i < 72; i++) {
      // Scatter lush flowers around the West Garden & North/South meadows around the Maze!
      let x: number;
      let z: number;
      if (i < 42) {
        x = 385.5 + Math.random() * 19.0;
        z = (Math.random() - 0.5) * 52.0;
        if (Math.abs(z) < 3.0) z += z >= 0 ? 3.5 : -3.5; // keep main walkway clear
        if (Math.hypot(x - fx, z - fz) < 3.2) continue;
      } else {
        x = 407 + Math.random() * 32.0;
        z = (i % 2 === 0 ? 1 : -1) * (16.5 + Math.random() * 10.5);
      }

      const group = new THREE.Group();
      group.position.set(x, 0, z);
      const h = 0.55 + Math.random() * 0.65;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, h, 6), stemMat);
      stem.position.y = h * 0.5;
      group.add(stem);

      const pMat = new THREE.MeshStandardMaterial({
        color: petalColors[i % petalColors.length],
        roughness: 0.45
      });
      const head = new THREE.Group();
      head.position.y = h;
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), centerMat);
      head.add(core);
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        const petal = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), pMat);
        petal.scale.set(1.2, 0.45, 0.85);
        petal.position.set(Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2);
        head.add(petal);
      }
      group.add(head);
      this.scene.add(group);
      this.flowers.push({ group, phase: Math.random() * Math.PI * 2 });
    }

    // 3. Blooming Pink Cherry-Blossom Trees!
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 });
    const blossomMat = new THREE.MeshStandardMaterial({ color: '#f9a8d4', roughness: 0.75, flatShading: true });
    const treeCoords = [
      [388, -22],
      [388, 22],
      [402, -23],
      [402, 23],
      [424, -24],
      [424, 24]
    ];
    for (const [tx, tz] of treeCoords) {
      const group = new THREE.Group();
      group.position.set(tx, 0, tz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.8, 8), trunkMat);
      trunk.position.y = 1.4;
      trunk.castShadow = true;
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1, 0), blossomMat);
      crown.position.y = 3.6;
      crown.castShadow = true;
      group.add(trunk, crown);
      this.scene.add(group);
    }

    // 4. Fluttering Colorful 3D Butterflies!
    const bColors = ['#facc15', '#38bdf8', '#f472b6', '#a855f7', '#fb923c'];
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group();
      const wMat = new THREE.MeshStandardMaterial({ color: bColors[i % bColors.length], side: THREE.DoubleSide });
      const wL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.02, 0.34), wMat);
      wL.position.x = -0.14;
      const wR = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.02, 0.34), wMat);
      wR.position.x = 0.14;
      g.add(wL, wR);
      this.scene.add(g);

      this.butterflies.push({
        group: g,
        wingL: wL,
        wingR: wR,
        center: new THREE.Vector3(390 + (i % 4) * 4.5, 1.8 + (i % 3) * 0.6, (i - 3.5) * 5.2),
        radius: 2.4 + (i % 3) * 0.9,
        speed: 0.9 + (i % 3) * 0.3,
        phase: i * 1.1
      });
    }

    // 5. 2 Sittable Garden Benches (C to sit!)
    for (const bz of [-4.2, 4.2]) {
      const bx = 398.5;
      this.helpers.addStaticBox(bx, 0.34, bz, 1.25, 0.34, 0.42, '#f8fafc');
      this.seats.push({
        id: `garden-bench-${bz}`,
        kind: 'stool',
        label: 'Banco do Jardim 🌸',
        actionHint: 'Aproveite as flores e borboletas! | C ou Espaço: Levantar',
        maxInteractDist: 2.8,
        dismountBoost: 5.8,
        getPose: (outPos, outQuat, outVel) => {
          outPos.set(bx, 0.86, bz);
          outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), bz < 0 ? Math.PI : 0);
          outVel.set(0, 0, 0);
        }
      });
    }
  }

  private buildHedgeMaze(): void {
    // 7x7 Hedge Maze (28m x 28m) at x ∈ [407, 435], z ∈ [-14, 14]
    const ox = this.mazeOriginX;
    const oz = this.mazeOriginZ;
    const cs = this.cellSize;
    const wallH = 2.9;
    const halfH = wallH * 0.5;
    const hedgeColor = '#15803d';
    const trimColor = '#166534';

    // Maze earthen floor pad
    const mazeFloor = new THREE.Mesh(
      new THREE.BoxGeometry(28.4, 0.05, 28.4),
      new THREE.MeshStandardMaterial({ color: '#d6a76c', roughness: 0.9 })
    );
    mazeFloor.position.set(ox + 14, 0.02, 0);
    mazeFloor.receiveShadow = true;
    this.scene.add(mazeFloor);

    // Outer Maze Perimeter Walls (28m x 28m) — OPEN West entrance at z ∈ [-2, +2]!
    // North outer wall (z = -14.3)
    this.helpers.addStaticBox(ox + 14, halfH, oz - 0.35, 14.4, halfH, 0.35, trimColor);
    // South outer wall (z = +14.3)
    this.helpers.addStaticBox(ox + 14, halfH, oz + 28.35, 14.4, halfH, 0.35, trimColor);
    // East outer wall (x = 435.35)
    this.helpers.addStaticBox(ox + 28.35, halfH, 0, 0.35, halfH, 14.4, trimColor);
    // West outer wall split around the 4m entrance at z ∈ [-2, +2]!
    this.helpers.addStaticBox(ox - 0.35, halfH, -8.2, 0.35, halfH, 6.2, trimColor);
    this.helpers.addStaticBox(ox - 0.35, halfH, 8.2, 0.35, halfH, 6.2, trimColor);

    // Rose Archway over the Maze Entrance!
    const roseArch = new THREE.Mesh(
      new THREE.TorusGeometry(2.3, 0.25, 10, 22, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.5 })
    );
    roseArch.rotation.y = Math.PI / 2;
    roseArch.position.set(ox - 0.35, 2.2, 0);
    this.scene.add(roseArch);

    // Internal 7x7 Maze Hedge Blocks!
    for (let row = 0; row < this.gridSize; row++) {
      for (let col = 0; col < this.gridSize; col++) {
        if (MAZE_GRID[row][col] === '#') {
          const pos = this.cellToWorld(col, row);
          this.helpers.addStaticBox(pos.x, halfH, pos.z, cs * 0.46, halfH, cs * 0.46, hedgeColor);
        }
      }
    }

    // Hidden Golden Coins inside the Maze (+25 coins each!) to reward brave explorers!
    const coinMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 0.45,
      metalness: 0.65,
      roughness: 0.25
    });
    const coinGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.1, 16);
    coinGeo.rotateX(Math.PI / 2);

    const coinCells: [number, number][] = [
      [2, 0],
      [6, 0],
      [6, 3],
      [6, 6],
      [2, 6]
    ];
    for (const [c, r] of coinCells) {
      const p = this.cellToWorld(c, r);
      const mesh = new THREE.Mesh(coinGeo, coinMat);
      mesh.position.set(p.x, 1.0, p.z);
      this.scene.add(mesh);
      this.mazeCoins.push({ mesh, pos: new THREE.Vector3(p.x, 1.0, p.z), respawnTimer: 0 });
    }
  }

  private buildMazeMonster(): void {
    // Spooky Horned Purple & Neon-Green Maze Monster!
    this.monsterGroup = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({ color: '#581c87', roughness: 0.6 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: '#4ade80', roughness: 0.65 });
    const hornMat = new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.35 });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: '#ff0000',
      emissive: '#ef4444',
      emissiveIntensity: 1.8
    });
    const toothMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.2 });

    // Hulking monster body
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.55, 1.05), bodyMat);
    torso.position.y = 1.65;
    torso.castShadow = true;
    const belly = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 0.18), bellyMat);
    belly.position.set(0, 1.55, -0.5);
    this.monsterGroup.add(torso, belly);

    // Scary horned head + glowing red eyes + jagged teeth!
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.95, 0.98), bodyMat);
    head.position.set(0, 2.75, -0.05);
    head.castShadow = true;
    this.monsterGroup.add(head);

    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.72, 6), hornMat);
      horn.position.set(side * 0.45, 3.45, -0.05);
      horn.rotation.z = -side * 0.35;
      this.monsterGroup.add(horn);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), eyeMat);
      eye.position.set(side * 0.28, 2.86, -0.55);
      this.monsterGroup.add(eye);
    }

    for (let t = -2; t <= 2; t++) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.2, 4), toothMat);
      tooth.rotation.x = Math.PI;
      tooth.position.set(t * 0.16, 2.45, -0.55);
      this.monsterGroup.add(tooth);
    }

    // Swinging clawed arms
    const makeArm = (side: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.92, 2.15, 0);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.35, 0.42), bodyMat);
      arm.position.y = -0.55;
      arm.castShadow = true;
      pivot.add(arm);
      return pivot;
    };
    this.monsterArmL = makeArm(-1);
    this.monsterArmR = makeArm(1);
    this.monsterGroup.add(this.monsterArmL, this.monsterArmR);

    // Stomping legs
    const makeLeg = (side: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.42, 0.95, 0);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.95, 0.52), bodyMat);
      leg.position.y = -0.45;
      leg.castShadow = true;
      pivot.add(leg);
      return pivot;
    };
    this.monsterLegL = makeLeg(-1);
    this.monsterLegR = makeLeg(1);
    this.monsterGroup.add(this.monsterLegL, this.monsterLegR);

    this.monsterPos.copy(this.cellToWorld(5, 1));
    this.monsterGroup.position.copy(this.monsterPos);
    this.scene.add(this.monsterGroup);
  }

  public update(
    dt: number,
    character: WobblyCharacter,
    onCollectCoin: (amount: number) => void
  ): void {
    this.elapsed += dt;
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    const charPos = character.getPosition();

    // 1. Gently sway flowers & flutter butterflies!
    for (const fl of this.flowers) {
      fl.group.rotation.z = Math.sin(this.elapsed * 2.0 + fl.phase) * 0.08;
    }
    for (const b of this.butterflies) {
      const a = this.elapsed * b.speed + b.phase;
      b.group.position.set(
        b.center.x + Math.cos(a) * b.radius,
        b.center.y + Math.sin(this.elapsed * 3.5 + b.phase) * 0.45,
        b.center.z + Math.sin(a) * b.radius
      );
      b.group.rotation.y = -a;
      const flap = Math.sin(this.elapsed * 16 + b.phase) * 0.7;
      b.wingL.rotation.z = flap;
      b.wingR.rotation.z = -flap;
    }

    // 2. Maze Collectible Coins (+25 each!)
    for (const c of this.mazeCoins) {
      if (c.respawnTimer > 0) {
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) c.mesh.visible = true;
        continue;
      }
      c.mesh.rotation.y += dt * 3.0;
      c.mesh.position.y = 1.0 + Math.sin(this.elapsed * 3.0 + c.pos.x) * 0.14;
      if (Math.hypot(charPos.x - c.pos.x, charPos.z - c.pos.z) < 1.35) {
        c.mesh.visible = false;
        c.respawnTimer = 25;
        this.audio.playBuy();
        onCollectCoin(25);
      }
    }

    // 3. Maze Monster Patrol & Chase AI!
    const playerInMaze =
      charPos.x >= this.mazeOriginX - 0.5 &&
      charPos.x <= this.mazeOriginX + 28.5 &&
      Math.abs(charPos.z) <= 14.5;

    const distToPlayer = Math.hypot(
      charPos.x - this.monsterPos.x,
      charPos.z - this.monsterPos.z
    );

    if (playerInMaze && distToPlayer < 12.5) {
      if (!this.monsterChasing) {
        this.monsterChasing = true;
        this.audio.playVolcanoRumble();
        this.onMessage('👾 VOCÊ ACHOU O MONSTRO DO LABIRINTO! CORRA (SHIFT) PARA FUGIR!');
      }
    } else if (!playerInMaze && this.monsterChasing) {
      this.monsterChasing = false;
      this.onMessage('🌸 Ufa! Você escapou do Monstro do Labirinto!');
    }

    // Choose target position via BFS so the Monster ALWAYS follows maze corridors!
    const [mCol, mRow] = this.worldToCell(this.monsterPos.x, this.monsterPos.z);
    let targetWorld: THREE.Vector3;

    if (this.monsterChasing && playerInMaze) {
      const [pCol, pRow] = this.worldToCell(charPos.x, charPos.z);
      if (mCol === pCol && mRow === pRow) {
        targetWorld = new THREE.Vector3(charPos.x, 0, charPos.z);
      } else {
        const [nextC, nextR] = this.findNextBfsCell(mCol, mRow, pCol, pRow);
        targetWorld = this.cellToWorld(nextC, nextR);
      }
    } else {
      // Patrol between open maze corners!
      const [tCol, tRow] = this.patrolTargetCell;
      if (mCol === tCol && mRow === tRow) {
        const waypoints: [number, number][] = [
          [0, 0],
          [6, 0],
          [6, 6],
          [0, 6],
          [4, 3]
        ];
        this.patrolTargetCell = waypoints[Math.floor(Math.random() * waypoints.length)];
      }
      const [nextC, nextR] = this.findNextBfsCell(
        mCol,
        mRow,
        this.patrolTargetCell[0],
        this.patrolTargetCell[1]
      );
      targetWorld = this.cellToWorld(nextC, nextR);
    }

    const dx = targetWorld.x - this.monsterPos.x;
    const dz = targetWorld.z - this.monsterPos.z;
    const d = Math.hypot(dx, dz);
    const speed = this.monsterChasing ? 5.65 : 3.2;

    if (d > 0.12) {
      this.monsterPos.x += (dx / d) * speed * dt;
      this.monsterPos.z += (dz / d) * speed * dt;
      const desiredYaw = Math.atan2(-dx, -dz);
      let diff = ((desiredYaw - this.monsterYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      this.monsterYaw += diff * Math.min(1, dt * 8);
      this.monsterWalkPhase += dt * (this.monsterChasing ? 10.5 : 6.0);
    }

    // Monster Attack if it catches the player inside the maze!
    if (this.monsterChasing && distToPlayer < 1.95 && this.attackCooldown <= 0) {
      this.attackCooldown = 2.6;
      this.audio.playVolcanoRumble();
      if (character.seatedOn) character.standUp(true, true);
      const push = charPos.clone().sub(this.monsterPos);
      push.y = 0;
      if (push.lengthSq() < 0.01) push.set(-1, 0, 0);
      push.normalize();
      const m = character.torsoBody.mass();
      character.triggerKnockdown(1.1);
      character.torsoBody.applyImpulse(
        { x: push.x * 11.0 * m, y: 6.0 * m, z: push.z * 11.0 * m },
        true
      );
      this.onMessage('👾 O Monstro te atacou! Levante e corra (Shift) para fora do labirinto!');
    }

    // Sync Monster visual animations
    this.monsterGroup.position.set(
      this.monsterPos.x,
      Math.abs(Math.sin(this.monsterWalkPhase)) * 0.16,
      this.monsterPos.z
    );
    this.monsterGroup.rotation.y = this.monsterYaw;
    const stride = Math.sin(this.monsterWalkPhase);
    this.monsterLegL.rotation.x = stride * 0.6;
    this.monsterLegR.rotation.x = -stride * 0.6;
    if (this.monsterChasing) {
      // Arms raised menacingly while chasing!
      this.monsterArmL.rotation.x = -1.6 + stride * 0.35;
      this.monsterArmR.rotation.x = -1.6 - stride * 0.35;
    } else {
      this.monsterArmL.rotation.x = -stride * 0.45;
      this.monsterArmR.rotation.x = stride * 0.45;
    }
  }
}
