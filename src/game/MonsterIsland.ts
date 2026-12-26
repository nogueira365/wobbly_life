import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { WorldBuilderHelpers } from './SecondIsland';
import { COLLISION_GROUP_WORLD, WobblyCharacter, makeCollisionGroups } from './WobblyCharacter';

interface IslandMonster {
  kind: 'cyclops' | 'slime' | 'ghost' | 'zombie';
  label: string;
  reward: number;
  group: THREE.Group;
  pos: THREE.Vector3;
  homePos: THREE.Vector3;
  yaw: number;
  speed: number;
  phase: number;
  alive: boolean;
  respawnTimer: number;
}

/**
 * Builds "👾 Ilha dos Monstros" on the ground North of Island 6 (x ∈ [308, 372], z ∈ [-93, -33]):
 * - Spooky-fun twilight purple ground, glowing neon-green slime pools, twisted dead trees, glowing pumpkins & Haunted Castle!
 * - 6 Animated Monsters patrolling & playfully chasing you:
 *   1. 👹 Ciclope Gigante (Giant One-Eyed Purple Boss!)
 *   2. 🟢 Slime Gigante Saltitante
 *   3. 👻 2 Fantasmas Flutuantes
 *   4. 🧟 2 Zumbis Verdes
 * - Press F (or tap contextual button ⚔️ Atacar Monstro on tablet) to defeat any monster for +40 🪙 & Confetti!
 */
export class MonsterIsland {
  public readonly centerX = 340;
  public readonly centerZ = -63;

  private monsters: IslandMonster[] = [];
  private attackCooldown = 0;
  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager,
    private readonly helpers: WorldBuilderHelpers,
    private readonly spawnConfetti: (origin: THREE.Vector3, count?: number) => void,
    private readonly onMessage: (msg: string) => void
  ) {
    this.buildMonsterBridge();
    this.buildMonsterIslandBase();
    this.buildHauntedCastleAndSpookyDecor();
    this.spawn6Monsters();
  }

  private buildMonsterBridge(): void {
    // Spooky Purple Stone Bridge connecting Island 6 North (x = 324, z = -25) -> Monster Island (z = -33)
    this.helpers.addStaticBox(324, 0.08, -29.0, 3.2, 0.14, 4.4, '#4c1d95');
    for (const sx of [-3.1, 3.1]) {
      this.helpers.addStaticBox(324 + sx, 0.85, -29.0, 0.14, 0.45, 4.4, '#1e1b4b');
    }

    // Spooky Monster Gate Arch with Glowing Green Eyes!
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#1e1b4b', roughness: 0.9 });
    const glowGreen = new THREE.MeshStandardMaterial({
      color: '#4ade80',
      emissive: '#22c55e',
      emissiveIntensity: 1.6
    });
    for (const sx of [-3.6, 3.6]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.85, 5.4, 0.85), pillarMat);
      p.position.set(324 + sx, 2.7, -33.6);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), glowGreen);
      orb.position.set(324 + sx, 5.7, -33.6);
      this.scene.add(p, orb);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.9, 0.65), pillarMat);
    header.position.set(324, 5.1, -33.6);
    this.scene.add(header);
  }

  private buildMonsterIslandBase(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    // 64m x 60m Spooky Ground Monster Island (x: 308..372, z: -93..-33)
    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, -1.0, cz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(32, 1.0, 30)
        .setFriction(0.88)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const ground = new THREE.Mesh(
      new THREE.BoxGeometry(64, 2, 60),
      new THREE.MeshStandardMaterial({ color: '#312e81', roughness: 0.92 })
    );
    ground.position.set(cx, -1, cz);
    ground.receiveShadow = true;
    this.scene.add(ground);

    const shore = new THREE.Mesh(
      new THREE.BoxGeometry(70, 1.4, 66),
      new THREE.MeshStandardMaterial({ color: '#1e1b4b', roughness: 0.95 })
    );
    shore.position.set(cx, -1.55, cz);
    this.scene.add(shore);

    // Bubbling Glowing Neon-Green Slime Swamp Pools!
    const slimeMat = new THREE.MeshStandardMaterial({
      color: '#4ade80',
      emissive: '#16a34a',
      emissiveIntensity: 0.9,
      roughness: 0.25
    });
    for (const [sx, sz, r] of [
      [322, -52, 5.5],
      [356, -54, 6.0],
      [338, -74, 5.0]
    ]) {
      const pool = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.3, 0.12, 20), slimeMat);
      pool.position.set(sx, 0.07, sz);
      this.scene.add(pool);
    }

    // Perimeter gothic iron fences (open South gateway at x ∈ [320.5, 327.5], z = -33.6)
    const fenceColor = '#1e1b4b';
    this.helpers.addStaticBox(cx, 0.75, -92.4, 31.4, 0.2, 0.12, fenceColor);
    this.helpers.addStaticBox(308.6, 0.75, cz, 0.12, 0.2, 29.4, fenceColor);
    this.helpers.addStaticBox(371.4, 0.75, cz, 0.12, 0.2, 29.4, fenceColor);
    this.helpers.addStaticBox(314.5, 0.75, -33.6, 6.0, 0.2, 0.12, fenceColor);
    this.helpers.addStaticBox(349.5, 0.75, -33.6, 22.0, 0.2, 0.12, fenceColor);
  }

  private buildHauntedCastleAndSpookyDecor(): void {
    // Walk-in Haunted Monster Castle at North end (340, 0, -84)!
    const hx = 340;
    const hz = -84;
    this.helpers.addHollowBuilding({
      x: hx,
      z: hz,
      hx: 8.5,
      height: 6.5,
      hz: 5.5,
      wallColor: '#1e1b4b',
      floorColor: '#312e81',
      doorWidth: 3.8,
      doorHeight: 3.4,
      doorColor: '#581c87',
      doubleDoor: true
    });

    // Twin Pointed Spooky Castle Towers
    const towerMat = new THREE.MeshStandardMaterial({ color: '#3b0764', roughness: 0.85 });
    const spireMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.7 });
    for (const tx of [hx - 8.5, hx + 8.5]) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.2, 10.5, 10), towerMat);
      tower.position.set(tx, 5.25, hz + 4.5);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(2.3, 4.2, 10), spireMat);
      spire.position.set(tx, 12.6, hz + 4.5);
      this.scene.add(tower, spire);
    }

    // Glowing Spooky Pumpkins & Twisted Dead Trees!
    const pumpMat = new THREE.MeshStandardMaterial({
      color: '#f97316',
      emissive: '#ea580c',
      emissiveIntensity: 0.9
    });
    const deadWood = new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.95 });
    for (const [px, pz] of [
      [316, -40],
      [362, -40],
      [314, -70],
      [364, -70],
      [330, -76],
      [350, -76]
    ]) {
      const pump = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 8), pumpMat);
      pump.scale.set(1.15, 0.85, 1.15);
      pump.position.set(px, 0.55, pz);
      const tree = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.42, 4.5, 7), deadWood);
      tree.position.set(px + 2.2, 2.25, pz - 1.5);
      tree.rotation.z = 0.18;
      this.scene.add(pump, tree);
    }
  }

  private spawn6Monsters(): void {
    const glowYellow = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#eab308',
      emissiveIntensity: 1.5
    });
    const glowRed = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#dc2626',
      emissiveIntensity: 1.6
    });

    // 1. 👹 GIANT CYCLOPS MONSTER BOSS (Center: 340, 0, -60)
    {
      const g = new THREE.Group();
      const skin = new THREE.MeshStandardMaterial({ color: '#7e22ce', roughness: 0.75 });
      const hornMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.4 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.8, 1.6), skin);
      body.position.y = 2.6;
      body.castShadow = true;
      const head = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.4, 1.4), skin);
      head.position.y = 4.65;
      const bigEye = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), glowYellow);
      bigEye.position.set(0, 4.7, 0.62);
      for (const s of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.4, 0.8), skin);
        leg.position.set(s * 0.65, 0.7, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.0, 0.55), skin);
        arm.position.set(s * 1.55, 2.8, 0.2);
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.85, 6), hornMat);
        horn.position.set(s * 0.55, 5.6, 0);
        horn.rotation.z = -s * 0.35;
        g.add(leg, arm, horn);
      }
      g.add(body, head, bigEye);
      g.position.set(340, 0, -60);
      this.scene.add(g);
      this.monsters.push({
        kind: 'cyclops',
        label: '👹 Ciclope Gigante',
        reward: 55,
        group: g,
        pos: new THREE.Vector3(340, 0, -60),
        homePos: new THREE.Vector3(340, 0, -60),
        yaw: 0,
        speed: 4.2,
        phase: 0,
        alive: true,
        respawnTimer: 0
      });
    }

    // 2. 🟢 GIANT BOUNCING SLIME MONSTER (East Slime Swamp: 356, 0, -54)
    {
      const g = new THREE.Group();
      const slimeMat = new THREE.MeshStandardMaterial({
        color: '#22c55e',
        emissive: '#15803d',
        emissiveIntensity: 0.5,
        roughness: 0.2,
        transparent: true,
        opacity: 0.82
      });
      const cube = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 2.4), slimeMat);
      cube.position.y = 1.1;
      for (const s of [-0.55, 0.55]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), glowRed);
        eye.position.set(s, 1.45, 1.15);
        g.add(eye);
      }
      g.add(cube);
      g.position.set(356, 0, -54);
      this.scene.add(g);
      this.monsters.push({
        kind: 'slime',
        label: '🟢 Slime Gigante',
        reward: 40,
        group: g,
        pos: new THREE.Vector3(356, 0, -54),
        homePos: new THREE.Vector3(356, 0, -54),
        yaw: 0,
        speed: 4.5,
        phase: 1.5,
        alive: true,
        respawnTimer: 0
      });
    }

    // 3. 👻 2 FLOATING GLOWING GHOSTS!
    const ghostCoords: [number, number][] = [
      [324, -66],
      [356, -72]
    ];
    ghostCoords.forEach(([gx, gz], idx) => {
      const g = new THREE.Group();
      const ghostMat = new THREE.MeshStandardMaterial({
        color: '#e0f2fe',
        emissive: '#38bdf8',
        emissiveIntensity: 0.85,
        transparent: true,
        opacity: 0.72
      });
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.65, 1.0, 6, 12), ghostMat);
      body.position.y = 1.8;
      for (const s of [-0.25, 0.25]) {
        const eye = new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 8, 8),
          new THREE.MeshStandardMaterial({ color: '#0f172a' })
        );
        eye.position.set(s, 2.1, 0.58);
        g.add(eye);
      }
      g.add(body);
      g.position.set(gx, 0, gz);
      this.scene.add(g);
      this.monsters.push({
        kind: 'ghost',
        label: '👻 Fantasma Assustador',
        reward: 40,
        group: g,
        pos: new THREE.Vector3(gx, 0, gz),
        homePos: new THREE.Vector3(gx, 0, gz),
        yaw: 0,
        speed: 5.0,
        phase: idx * 2.2,
        alive: true,
        respawnTimer: 0
      });
    });

    // 4. 🧟 2 GREEN ZOMBIE MONSTERS!
    const zombieCoords: [number, number][] = [
      [325, -48],
      [348, -45]
    ];
    zombieCoords.forEach(([zx, zz], idx) => {
      const g = new THREE.Group();
      const skin = new THREE.MeshStandardMaterial({ color: '#4d7c0f', roughness: 0.8 });
      const shirt = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.8 });
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.15, 0.55), shirt);
      torso.position.y = 1.45;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.72, 0.72), skin);
      head.position.y = 2.4;
      for (const s of [-0.2, 0.2]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), glowRed);
        eye.position.set(s, 2.46, 0.36);
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.9, 0.3), shirt);
        leg.position.set(s * 1.1, 0.45, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.95), skin);
        arm.position.set(s * 2.7, 1.8, 0.52); // Zombie outstretched arms!
        g.add(eye, leg, arm);
      }
      g.add(torso, head);
      g.position.set(zx, 0, zz);
      this.scene.add(g);
      this.monsters.push({
        kind: 'zombie',
        label: '🧟 Zumbi da Ilha',
        reward: 40,
        group: g,
        pos: new THREE.Vector3(zx, 0, zz),
        homePos: new THREE.Vector3(zx, 0, zz),
        yaw: 0,
        speed: 4.4,
        phase: idx * 1.9 + 0.5,
        alive: true,
        respawnTimer: 0
      });
    });
  }

  public tryHitMonster(charPos: THREE.Vector3): { label: string; reward: number } | null {
    for (const m of this.monsters) {
      if (!m.alive) continue;
      const d = Math.hypot(charPos.x - m.pos.x, charPos.z - m.pos.z);
      if (d < 4.6) {
        m.alive = false;
        m.respawnTimer = 12.0;
        m.group.visible = false;
        this.audio.playScore();
        this.spawnConfetti(m.pos.clone().add(new THREE.Vector3(0, 1.8, 0)), 26);
        return { label: m.label, reward: m.reward };
      }
    }
    return null;
  }

  public update(dt: number, character: WobblyCharacter): void {
    this.elapsed += dt;
    if (this.attackCooldown > 0) this.attackCooldown -= dt;

    const charPos = character.getPosition();
    const playerOnIsland =
      charPos.x >= 307 && charPos.x <= 373 && charPos.z <= -32 && charPos.z >= -94 && charPos.y < 10;

    for (const m of this.monsters) {
      if (!m.alive) {
        m.respawnTimer -= dt;
        if (m.respawnTimer <= 0) {
          m.alive = true;
          m.pos.copy(m.homePos);
          m.group.visible = true;
        }
        continue;
      }

      const distPlayer = Math.hypot(charPos.x - m.pos.x, charPos.z - m.pos.z);
      let targetX = m.homePos.x + Math.cos(this.elapsed * 0.65 + m.phase) * 5.0;
      let targetZ = m.homePos.z + Math.sin(this.elapsed * 0.65 + m.phase) * 5.0;

      if (playerOnIsland && distPlayer < 16.5) {
        targetX = charPos.x;
        targetZ = charPos.z;
      }

      const dx = targetX - m.pos.x;
      const dz = targetZ - m.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.3) {
        const move = Math.min(d, m.speed * dt);
        m.pos.x = THREE.MathUtils.clamp(m.pos.x + (dx / d) * move, 311, 369);
        m.pos.z = THREE.MathUtils.clamp(m.pos.z + (dz / d) * move, -90, -36);
        m.yaw = Math.atan2(dx, dz);
      }

      const bounceY =
        m.kind === 'slime'
          ? Math.abs(Math.sin(this.elapsed * 4.5 + m.phase)) * 1.4
          : m.kind === 'ghost'
            ? 0.4 + Math.sin(this.elapsed * 3.0 + m.phase) * 0.35
            : Math.abs(Math.sin(this.elapsed * 6.0 + m.phase)) * 0.14;

      m.group.position.set(m.pos.x, bounceY, m.pos.z);
      m.group.rotation.y = m.yaw;

      // Playful monster tag knockback!
      if (playerOnIsland && distPlayer < 1.85 && this.attackCooldown <= 0) {
        this.attackCooldown = 2.4;
        const pushX = (charPos.x - m.pos.x) / Math.max(0.1, distPlayer);
        const pushZ = (charPos.z - m.pos.z) / Math.max(0.1, distPlayer);
        character.torsoBody.setLinvel({ x: pushX * 9.5, y: 6.5, z: pushZ * 9.5 }, true);
        this.audio.playBounce();
        this.onMessage(`${m.label} te deu um susto! Aperte F para derrotar!`);
      }
    }
  }
}
