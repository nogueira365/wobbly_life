import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat } from './types';
import { COLLISION_GROUP_WORLD, WobblyCharacter, makeCollisionGroups } from './WobblyCharacter';

interface LakeFish {
  group: THREE.Group;
  tail: THREE.Object3D;
  radius: number;
  speed: number;
  phase: number;
  dir: number;
  yBase: number;
}

interface FishCatchSpec {
  label: string;
  reward: number;
  color: string;
}

const FISH_CATALOG: FishCatchSpec[] = [
  { label: '🐟 Tilápia Fresquinha', reward: 15, color: '#94a3b8' },
  { label: '🐠 Peixe-Palhaço', reward: 25, color: '#f97316' },
  { label: '🐡 Peixe-Baiacu', reward: 30, color: '#facc15' },
  { label: '🥇 Peixe Dourado', reward: 45, color: '#fbbf24' },
  { label: '🌈 Peixe Lendário Arco-Íris', reward: 80, color: '#ec4899' }
];

/**
 * Builds "🎣 Lago da Pescaria" connected to the North edge of Island 2 (x ∈ [60, 104], z ∈ [-64, -28]):
 * - Crystal-blue fishing lake with lily pads, lotus flowers, wooden fishing pier & fisherman's cabin!
 * - 14 Visible Animated Fish swimming beneath the surface & occasionally leaping!
 * - Interactive Fishing System (press F near the pier or lake shore!):
 *   1. Press F -> Casts a 3D fishing rod, line & red-white bobber into the lake!
 *   2. Wait 2 seconds for the bobber to dip & splash -> Press F again to reel in a Fish for Coins & Confetti!
 */
export class FishingLake {
  public readonly centerX = 82;
  public readonly centerZ = -46;
  public readonly seats: RideSeat[] = [];

  private fishList: LakeFish[] = [];
  private fishingState: 'idle' | 'waiting' | 'biting' = 'idle';
  private biteTimer = 0;
  private fishCaughtCount = 0;

  // 3D Visual Fishing Rod + Line + Bobber
  private rodGroup!: THREE.Group;
  private bobberGroup!: THREE.Group;
  private bobberPos = new THREE.Vector3(82, 0.25, -45);
  private lineMesh!: THREE.Mesh;

  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager,
    private readonly helpers: WorldBuilderHelpers,
    private readonly spawnConfetti: (origin: THREE.Vector3, count?: number) => void,
    private readonly onMessage: (msg: string) => void
  ) {
    this.buildLakeBridge();
    this.buildLakeIslandAndWater();
    this.buildPierCabinAndBenches();
    this.spawn14LakeFish();
    this.buildFishingRodAndBobber();
  }

  private buildLakeBridge(): void {
    // Cozy Timber Bridge connecting Island 2 North (x = 82, z = -25) -> Fishing Lake South (z = -28)
    this.helpers.addStaticBox(82, 0.08, -26.5, 3.0, 0.14, 2.0, '#b45309');
    for (const sx of [-2.9, 2.9]) {
      this.helpers.addStaticBox(82 + sx, 0.72, -26.5, 0.14, 0.36, 2.0, '#78350f');
    }
  }

  private buildLakeIslandAndWater(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    // 44m x 36m Lush Nature Lake Island (x: 60..104, z: -64..-28)
    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, -1.0, cz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(22, 1.0, 18)
        .setFriction(0.88)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const grass = new THREE.Mesh(
      new THREE.BoxGeometry(44, 2, 36),
      new THREE.MeshStandardMaterial({ color: '#4d7c0f', roughness: 0.9 })
    );
    grass.position.set(cx, -1, cz);
    grass.receiveShadow = true;
    this.scene.add(grass);

    const sand = new THREE.Mesh(
      new THREE.BoxGeometry(48, 1.4, 40),
      new THREE.MeshStandardMaterial({ color: '#f7df99', roughness: 0.9 })
    );
    sand.position.set(cx, -1.55, cz);
    this.scene.add(sand);

    // Crystal-Clear Sparkling Fishing Lake! (radius 13m at (82, 0.12, -46))
    const lakeBed = new THREE.Mesh(
      new THREE.CylinderGeometry(13.6, 13.8, 0.1, 32),
      new THREE.MeshStandardMaterial({ color: '#0369a1', roughness: 0.9 })
    );
    lakeBed.position.set(cx, 0.06, cz);
    const lakeWater = new THREE.Mesh(
      new THREE.CylinderGeometry(13.2, 13.2, 0.16, 32),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        roughness: 0.12,
        metalness: 0.15,
        transparent: true,
        opacity: 0.72
      })
    );
    lakeWater.position.set(cx, 0.14, cz);
    this.scene.add(lakeBed, lakeWater);

    // Floating Lily Pads & Pink Lotus Flowers!
    const padMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.7 });
    const flowerMat = new THREE.MeshStandardMaterial({ color: '#f472b6', roughness: 0.4 });
    const pads = [
      [cx - 8.5, cz - 4.0],
      [cx - 7.2, cz - 5.2],
      [cx + 8.0, cz + 3.5],
      [cx + 9.2, cz + 2.2],
      [cx + 5.5, cz - 8.5],
      [cx - 6.0, cz + 7.8]
    ];
    for (const [px, pz] of pads) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.05, 12), padMat);
      pad.position.set(px, 0.24, pz);
      const lotus = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), flowerMat);
      lotus.position.set(px, 0.34, pz);
      this.scene.add(pad, lotus);
    }

    // Perimeter wooden fences (open South gateway at x ∈ [78.5, 85.5], z = -28.6)
    const fenceColor = '#78350f';
    this.helpers.addStaticBox(cx, 0.65, -63.4, 21.4, 0.14, 0.1, fenceColor);
    this.helpers.addStaticBox(60.6, 0.65, cz, 0.1, 0.14, 17.4, fenceColor);
    this.helpers.addStaticBox(103.4, 0.65, cz, 0.1, 0.14, 17.4, fenceColor);
    this.helpers.addStaticBox(69.5, 0.65, -28.6, 9.0, 0.14, 0.1, fenceColor);
    this.helpers.addStaticBox(94.5, 0.65, -28.6, 9.0, 0.14, 0.1, fenceColor);
  }

  private buildPierCabinAndBenches(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    // Wooden Fishing Pier jutting right into the Lake (x = 82, z = -28..-42)!
    this.helpers.addStaticBox(cx, 0.32, -35.5, 2.4, 0.32, 6.8, '#92400e');
    // Pier wooden pilings
    const postMat = new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.9 });
    for (const px of [cx - 2.1, cx + 2.1]) {
      for (const pz of [-31, -35, -39, -42]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.3, 8), postMat);
        post.position.set(px, 0.55, pz);
        this.scene.add(post);
      }
    }

    // 2 Sittable Fishing Stools right at the end of the Pier (press C to sit & F to fish!)
    for (const sx of [cx - 1.2, cx + 1.2]) {
      this.helpers.addStaticBox(sx, 0.84, -41.2, 0.35, 0.22, 0.35, '#d97706');
      this.seats.push({
        id: `fishing-stool-${sx}`,
        kind: 'stool',
        label: 'Banquinho de Pesca 🎣',
        actionHint: 'Sentado no píer! Aperte F para pescar peixes! | C ou Espaço: Levantar',
        maxInteractDist: 2.6,
        dismountBoost: 4.8,
        getPose: (outPos, outQuat, outVel) => {
          outPos.set(sx, 1.18, -41.2);
          outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
          outVel.set(0, 0, 0);
        }
      });
    }

    // Cozy Fisherman's Bait & Tackle Cabin on the West shore (x = 66, z = -34)
    this.helpers.addStaticBox(66, 1.6, -34, 3.0, 1.6, 2.6, '#b45309');
    const cabinRoof = new THREE.Mesh(
      new THREE.ConeGeometry(4.6, 2.0, 4),
      new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.7 })
    );
    cabinRoof.rotation.y = Math.PI / 4;
    cabinRoof.position.set(66, 4.2, -34);
    cabinRoof.castShadow = true;
    this.scene.add(cabinRoof);

    // Nature Pine Trees around the Lake!
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.85 });
    for (const [tx, tz] of [
      [65, -58],
      [99, -58],
      [99, -34],
      [82, -61],
      [64, -46],
      [100, -46]
    ]) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 3.2, 8), trunkMat);
      trunk.position.set(tx, 1.6, tz);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(2.1, 4.2, 8), leafMat);
      crown.position.set(tx, 4.4, tz);
      this.scene.add(trunk, crown);
    }
  }

  private spawn14LakeFish(): void {
    const colors = ['#f97316', '#facc15', '#38bdf8', '#ec4899', '#ef4444', '#a855f7', '#22c55e'];
    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.3 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), mat);
      body.scale.set(0.55, 0.85, 1.65);

      const tail = new THREE.Group();
      tail.position.z = 0.4;
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.36, 4), mat);
      fin.rotation.x = -Math.PI / 2;
      fin.position.z = 0.14;
      tail.add(fin);

      g.add(body, tail);
      this.scene.add(g);

      this.fishList.push({
        group: g,
        tail,
        radius: 3.0 + (i % 6) * 1.55,
        speed: (0.35 + (i % 4) * 0.14) * (i % 2 === 0 ? 1 : -1),
        phase: i * 0.9,
        dir: i % 2 === 0 ? 1 : -1,
        yBase: 0.24 + (i % 3) * 0.04
      });
    }
  }

  private buildFishingRodAndBobber(): void {
    // Visible 3D Fishing Rod held out over the water when fishing!
    this.rodGroup = new THREE.Group();
    const rodPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.055, 3.2, 8),
      new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.6 })
    );
    rodPole.position.set(0, 1.2, -1.2);
    rodPole.rotation.x = -0.75;
    this.rodGroup.add(rodPole);
    this.rodGroup.visible = false;
    this.scene.add(this.rodGroup);

    // Red-and-White Floating Fishing Bobber!
    this.bobberGroup = new THREE.Group();
    const topRed = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.3 })
    );
    topRed.position.y = 0.08;
    const botWhite = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 })
    );
    botWhite.position.y = -0.05;
    this.bobberGroup.add(topRed, botWhite);
    this.bobberGroup.visible = false;
    this.scene.add(this.bobberGroup);

    // Fishing Line cylinder connecting Rod Tip -> Bobber
    this.lineMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 1.0, 5),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 })
    );
    this.lineMesh.visible = false;
    this.scene.add(this.lineMesh);
  }

  /**
   * Called when the player presses F! Returns coin reward if a fish was caught,
   * 0 if line was cast/reeled without fish, or null if player is not at the Fishing Lake!
   */
  public tryFishAt(charPos: THREE.Vector3, facingYaw: number): number | null {
    const distToLake = Math.hypot(charPos.x - this.centerX, charPos.z - this.centerZ);
    if (distToLake > 21.5) return null;

    if (this.fishingState === 'idle') {
      // Cast the fishing line into the lake in front of the player (or toward center of lake)!
      this.fishingState = 'waiting';
      this.biteTimer = 1.8 + Math.random() * 1.4;
      const toCenter = new THREE.Vector3(this.centerX - charPos.x, 0, this.centerZ - charPos.z);
      if (toCenter.lengthSq() > 0.1) toCenter.normalize();
      else toCenter.set(Math.sin(facingYaw), 0, Math.cos(facingYaw));

      this.bobberPos.set(
        THREE.MathUtils.clamp(charPos.x + toCenter.x * 5.2, this.centerX - 11, this.centerX + 11),
        0.26,
        THREE.MathUtils.clamp(charPos.z + toCenter.z * 5.2, this.centerZ - 11, this.centerZ + 11)
      );

      this.rodGroup.visible = true;
      this.bobberGroup.visible = true;
      this.lineMesh.visible = true;
      this.audio.playBounce();
      this.onMessage('🎣 Linha jogada no lago! Espere a boia afundar e aperte F!');
      return 0;
    }

    if (this.fishingState === 'biting') {
      // CATCH A FISH!!
      this.fishingState = 'idle';
      this.rodGroup.visible = false;
      this.bobberGroup.visible = false;
      this.lineMesh.visible = false;

      const roll = Math.random();
      const caught =
        roll > 0.88
          ? FISH_CATALOG[4]
          : roll > 0.68
            ? FISH_CATALOG[3]
            : roll > 0.45
              ? FISH_CATALOG[2]
              : roll > 0.22
                ? FISH_CATALOG[1]
                : FISH_CATALOG[0];

      this.fishCaughtCount++;
      this.audio.playScore();
      this.spawnConfetti(this.bobberPos.clone().add(new THREE.Vector3(0, 1.0, 0)), 26);
      this.onMessage(
        `🎣 Você pescou: ${caught.label}! (+${caught.reward} moedas | Total: ${this.fishCaughtCount} peixes)`
      );
      return caught.reward;
    }

    // Reeled in slightly early before bite
    this.fishingState = 'idle';
    this.rodGroup.visible = false;
    this.bobberGroup.visible = false;
    this.lineMesh.visible = false;
    this.onMessage('🎣 Puxou cedo demais! Aperte F para jogar a linha de novo!');
    return 0;
  }

  public update(dt: number, character: WobblyCharacter): void {
    this.elapsed += dt;

    // 1. Animate all 14 Swimming Fish in the Lake!
    for (const f of this.fishList) {
      const a = this.elapsed * f.speed + f.phase;
      const fx = this.centerX + Math.cos(a) * f.radius;
      const fz = this.centerZ + Math.sin(a) * f.radius;
      // Occasional playful fish leap out of the water!
      const leapWave = Math.sin(this.elapsed * 0.9 + f.phase * 2.1);
      const jumpY = leapWave > 0.92 ? (leapWave - 0.92) * 14.0 : 0;
      f.group.position.set(fx, f.yBase + jumpY, fz);
      f.group.rotation.y = Math.atan2(-Math.sin(a) * f.dir, Math.cos(a) * f.dir) + Math.PI;
      f.tail.rotation.y = Math.sin(this.elapsed * 10 + f.phase) * 0.45;
    }

    // 2. Update active fishing state & 3D rod/bobber!
    if (this.fishingState !== 'idle') {
      const charPos = character.getPosition();
      const dist = Math.hypot(charPos.x - this.centerX, charPos.z - this.centerZ);
      if (dist > 23) {
        // Auto-cancel if player walks away from the lake
        this.fishingState = 'idle';
        this.rodGroup.visible = false;
        this.bobberGroup.visible = false;
        this.lineMesh.visible = false;
        return;
      }

      if (this.fishingState === 'waiting') {
        this.biteTimer -= dt;
        if (this.biteTimer <= 0) {
          this.fishingState = 'biting';
          this.audio.playBounce();
          this.onMessage('🐟 PEIXE NA LINHA! Aperte F AGORA para puxar!');
        }
      }

      // Orient rod from player toward bobber
      const dirX = this.bobberPos.x - charPos.x;
      const dirZ = this.bobberPos.z - charPos.z;
      const yaw = Math.atan2(-dirX, -dirZ);
      this.rodGroup.position.set(charPos.x, charPos.y + 0.1, charPos.z);
      this.rodGroup.rotation.y = yaw;

      // Bobber bobs gently when waiting, splashes excitedly when biting!
      const bobY =
        this.fishingState === 'biting'
          ? 0.16 + Math.sin(this.elapsed * 24) * 0.16
          : 0.25 + Math.sin(this.elapsed * 4.2) * 0.05;
      this.bobberGroup.position.set(this.bobberPos.x, bobY, this.bobberPos.z);

      // Connect rod tip to bobber with fishing line
      const tipLocal = new THREE.Vector3(0, 2.35, -2.25).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      const tipWorld = tipLocal.add(this.rodGroup.position);
      const bobWorld = this.bobberGroup.position;
      const diff = bobWorld.clone().sub(tipWorld);
      const len = Math.max(0.05, diff.length());
      this.lineMesh.position.copy(tipWorld).addScaledVector(diff, 0.5);
      this.lineMesh.scale.set(1, len, 1);
      this.lineMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
    }
  }
}
