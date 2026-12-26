import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { WorldBuilderHelpers } from './SecondIsland';
import { GrabbableProp, RideSeat } from './types';
import { COLLISION_GROUP_WORLD, WobblyCharacter, makeCollisionGroups } from './WobblyCharacter';

export interface DinoBattleState {
  active: boolean;
  playerLives: number;
  dinoLives: number;
  maxLives: number;
  defeated: boolean;
}

export interface DinoBattleCallbacks {
  onMessage: (msg: string) => void;
  onVictory: () => void;
  spawnConfetti: (origin: THREE.Vector3, count?: number) => void;
}

interface LavaRock {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

interface FlyingPtero {
  group: THREE.Group;
  wingL: THREE.Group;
  wingR: THREE.Group;
  radius: number;
  height: number;
  speed: number;
  phase: number;
}

/**
 * Builds Bridge 3->4 (x = 161..179) and Island 4 — "🌋 Ilha dos Dinossauros & Vulcão" (center x = 204, z = 0):
 * - Giant 14m Erupting Volcano with glowing lava crater, lava river, bubbling lava pool & periodic lava rock eruptions!
 * - Animated Giant T-Rex (stomping, tail swaying, jaw chomping!)
 * - Towering Brachiosaurus (long swaying neck!)
 * - Rideable Triceratops (press C to mount & WASD + Shift to ride around Dino Island!)
 * - 2 Flying Pterodactyls soaring around the volcano crater!
 * - Prehistoric jungle trees, Dino Egg Nest, and Volcano Lookout Bench!
 */
export class DinoIsland {
  public readonly centerX = 204;
  public readonly centerZ = 0;
  public readonly seats: RideSeat[] = [];

  private readonly volcanoCenter = new THREE.Vector3(214, 0, -12.5);
  private volcanoLight!: THREE.PointLight;
  private lavaPoolMesh!: THREE.Mesh;
  private lavaRocks: LavaRock[] = [];
  private eruptionTimer = 3.5;

  // T-Rex & 3-Lives Boss Battle state!
  private trexGroup!: THREE.Group;
  private trexJaw!: THREE.Group;
  private trexTail!: THREE.Group;
  private trexLegL!: THREE.Group;
  private trexLegR!: THREE.Group;
  private trexBodyMat!: THREE.MeshStandardMaterial;
  private trexPos = new THREE.Vector3(196, 0, -10);
  private trexYaw = 0;
  private trexWalkPhase = 0;

  private playerLives = 3;
  private dinoLives = 3;
  private readonly maxLives = 3;
  private playerInvulnTimer = 0;
  private dinoInvulnTimer = 0;
  private dinoHitFlashTimer = 0;
  private dinoRespawnTimer = 0;
  private battleActive = false;
  private battleStartedAnnounced = false;

  // Brachiosaurus
  private brachioNeck!: THREE.Group;
  private brachioTail!: THREE.Group;

  // Rideable Triceratops
  private trikeGroup!: THREE.Group;
  private trikePos = new THREE.Vector3(195, 0, 2.5);
  private trikeYaw = -Math.PI / 2;
  private trikeLegs: THREE.Group[] = [];
  private trikeTail!: THREE.Group;
  private trikeWalkPhase = 0;
  private trikeSpeed = 0;

  // Flying Pterodactyls
  private pteros: FlyingPtero[] = [];

  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager,
    private readonly helpers: WorldBuilderHelpers,
    private readonly callbacks: DinoBattleCallbacks
  ) {
    this.buildJurassicBridge();
    this.buildDinoIslandBase();
    this.buildVolcano();
    this.buildTRex();
    this.buildBrachiosaurus();
    this.buildRideableTriceratops();
    this.buildPterodactyls();
    this.buildDinoNestAndLookout();
    this.buildPrehistoricTrees();
    this.spawnBattleAmmo();
  }

  public getBattleState(): DinoBattleState {
    return {
      active: this.battleActive,
      playerLives: this.playerLives,
      dinoLives: this.dinoLives,
      maxLives: this.maxLives,
      defeated: this.dinoLives <= 0
    };
  }

  private spawnBattleAmmo(): void {
    // Throwable balls, crates & barrels scattered on Dino Island for battling the T-Rex!
    this.helpers.spawnProp('basketball', 186, 0.6, -2.5);
    this.helpers.spawnProp('basketball', 187, 0.6, 3.0);
    this.helpers.spawnProp('ball', 193, 0.7, 6.5);
    this.helpers.spawnProp('barrel', 189, 0.7, -5.5);
    this.helpers.spawnProp('crate', 198, 0.6, 8.0);
    this.helpers.spawnProp('basketball', 202, 0.6, 2.5);
  }

  public tryPlayerMeleeAttack(character: WobblyCharacter): boolean {
    if (!this.battleActive || this.dinoLives <= 0 || this.dinoInvulnTimer > 0) return false;
    const charPos = character.getPosition();
    const dist = Math.hypot(charPos.x - this.trexPos.x, charPos.z - this.trexPos.z);
    if (dist > 4.6) return false;

    this.damageTRex(charPos, '💥 Golpe certeiro no T-Rex!');
    return true;
  }

  private damageTRex(hitOrigin: THREE.Vector3, prefixMsg: string): void {
    if (this.dinoLives <= 0 || this.dinoInvulnTimer > 0) return;
    this.dinoLives = Math.max(0, this.dinoLives - 1);
    this.dinoInvulnTimer = 1.4;
    this.dinoHitFlashTimer = 0.35;

    // Knock T-Rex slightly back away from hit
    const pushDir = this.trexPos.clone().sub(hitOrigin);
    pushDir.y = 0;
    if (pushDir.lengthSq() > 0.01) {
      pushDir.normalize();
      this.trexPos.x = THREE.MathUtils.clamp(this.trexPos.x + pushDir.x * 2.4, 182, 224);
      this.trexPos.z = THREE.MathUtils.clamp(this.trexPos.z + pushDir.z * 2.4, -21, 21);
    }

    this.callbacks.spawnConfetti(
      new THREE.Vector3(this.trexPos.x, 3.0, this.trexPos.z),
      this.dinoLives === 0 ? 45 : 16
    );

    if (this.dinoLives <= 0) {
      this.dinoRespawnTimer = 18.0;
      this.audio.playScore();
      this.callbacks.onVictory();
      this.callbacks.onMessage('🏆 VOCÊ DERROTOU O T-REX! (+100 🪙)');
    } else {
      this.audio.playImpact(1.0);
      this.callbacks.onMessage(`${prefixMsg} Restam ${this.dinoLives} vidas!`);
    }
  }

  private damagePlayer(character: WobblyCharacter): void {
    if (this.playerInvulnTimer > 0 || this.dinoLives <= 0) return;
    this.playerLives = Math.max(0, this.playerLives - 1);
    this.playerInvulnTimer = 2.2;
    this.audio.playVolcanoRumble();

    if (character.seatedOn) {
      character.standUp(true, true);
    }

    if (this.playerLives <= 0) {
      // Player defeated -> reset battle & respawn at Dino Island entrance!
      this.playerLives = this.maxLives;
      this.dinoLives = this.maxLives;
      this.trexPos.set(198, 0, -10);
      this.playerInvulnTimer = 2.0;
      character.resetToSpawn(new THREE.Vector3(182.5, 1.8, 0));
      this.callbacks.onMessage('💔 Você perdeu as 3 vidas! Tente derrotar o T-Rex de novo!');
    } else {
      const charPos = character.getPosition();
      const knockDir = charPos.clone().sub(this.trexPos);
      knockDir.y = 0;
      if (knockDir.lengthSq() < 0.01) knockDir.set(-1, 0, 0);
      knockDir.normalize();
      const m = character.torsoBody.mass();
      character.triggerKnockdown(0.95);
      character.torsoBody.applyImpulse(
        { x: knockDir.x * 10.5 * m, y: 6.2 * m, z: knockDir.z * 10.5 * m },
        true
      );
      this.callbacks.onMessage(`🦖 O T-Rex te atacou! Você tem ${this.playerLives} vidas!`);
    }
  }

  private buildJurassicBridge(): void {
    // Rugged wooden Jurassic Bridge (x = 161..179, z = 0)
    const deckColor = '#92400e';
    const trimColor = '#78350f';

    this.helpers.addStaticBox(
      163.5,
      0.26,
      0,
      3.15,
      0.16,
      2.65,
      deckColor,
      new THREE.Euler(0, 0, 0.085),
      0.95
    );
    this.helpers.addStaticBox(170.0, 0.52, 0, 3.65, 0.16, 2.65, deckColor, undefined, 0.95);
    this.helpers.addStaticBox(
      176.5,
      0.26,
      0,
      3.15,
      0.16,
      2.65,
      deckColor,
      new THREE.Euler(0, 0, -0.085),
      0.95
    );

    const plankMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.9 });
    for (let x = 161.4; x <= 178.6; x += 0.95) {
      const distFromMid = Math.abs(x - 170);
      const y = distFromMid < 3.5 ? 0.69 : Math.max(0.14, 0.69 - (distFromMid - 3.5) * 0.085);
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 5.1), plankMat);
      plank.position.set(x, y, 0);
      plank.receiveShadow = true;
      this.scene.add(plank);
    }

    // Wooden safety rails + stone pillars with torches
    for (const side of [-2.55, 2.55]) {
      this.helpers.addStaticBox(170.0, 1.05, side, 9.2, 0.42, 0.12, '#78350f');
      for (const px of [162.5, 167.5, 172.5, 177.5]) {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.28, 3.6, 8),
          new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.9 })
        );
        pillar.position.set(px, -1.1, side);
        pillar.castShadow = true;
        this.scene.add(pillar);
      }
    }

    const stoneMat = new THREE.MeshStandardMaterial({ color: '#44403c', roughness: 0.9 });
    const flameMat = new THREE.MeshStandardMaterial({
      color: '#f97316',
      emissive: '#ea580c',
      emissiveIntensity: 1.2
    });
    for (const tx of [165.5, 174.5]) {
      for (const tz of [-2.6, 2.6]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.2, 0.55), stoneMat);
        post.position.set(tx, 2.5, tz);
        post.castShadow = true;
        this.scene.add(post);

        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.72, 6), flameMat);
        flame.position.set(tx, 5.45, tz);
        this.scene.add(flame);
      }
      const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 5.8), stoneMat);
      crossbar.position.set(tx, 4.6, 0);
      this.scene.add(crossbar);
    }
  }

  private buildDinoIslandBase(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    // Lush prehistoric jungle Island 4 ground (50m x 50m -> x: 179..229, z: -25..25)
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
      new THREE.MeshStandardMaterial({ color: '#4d7c0f', roughness: 0.9 })
    );
    grassMesh.position.set(cx, -1, cz);
    grassMesh.receiveShadow = true;
    this.scene.add(grassMesh);

    // Dark volcanic rock shoreline collar
    const shoreMesh = new THREE.Mesh(
      new THREE.BoxGeometry(56, 1.4, 56),
      new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.95 })
    );
    shoreMesh.position.set(cx, -1.55, cz);
    shoreMesh.receiveShadow = true;
    this.scene.add(shoreMesh);

    // Dirt jungle trail from bridge straight across Dino Island to Village Bridge!
    const trail = new THREE.Mesh(
      new THREE.BoxGeometry(50, 0.06, 4.4),
      new THREE.MeshStandardMaterial({ color: '#a16207', roughness: 0.92 })
    );
    trail.position.set(cx, 0.02, 0);
    trail.receiveShadow = true;
    this.scene.add(trail);

    // Perimeter wooden/stone fences (open West & East gateways at z ∈ [-3.2, 3.2])
    const fenceColor = '#78350f';
    const postColor = '#44403c';
    const minX = cx - 24.4;
    const maxX = cx + 24.4;
    const minZ = -24.4;
    const maxZ = 24.4;

    // North fence split around Dino Park gateway (x ∈ [188.5, 195.5]); South fence split around Shops Island gateway (x ∈ [200.5, 207.5])!
    this.helpers.addStaticBox(184.0, 0.65, minZ, 4.4, 0.14, 0.1, fenceColor);
    this.helpers.addStaticBox(212.0, 0.65, minZ, 16.4, 0.14, 0.1, fenceColor);
    this.helpers.addStaticBox(190.0, 0.65, maxZ, 10.4, 0.14, 0.1, fenceColor);
    this.helpers.addStaticBox(218.0, 0.65, maxZ, 10.4, 0.14, 0.1, fenceColor);
    this.helpers.addStaticBox(maxX, 0.65, -13.8, 0.1, 0.14, 10.6, fenceColor);
    this.helpers.addStaticBox(maxX, 0.65, 13.8, 0.1, 0.14, 10.6, fenceColor);
    this.helpers.addStaticBox(minX, 0.65, -13.8, 0.1, 0.14, 10.6, fenceColor);
    this.helpers.addStaticBox(minX, 0.65, 13.8, 0.1, 0.14, 10.6, fenceColor);

    const northTrail = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.06, 25),
      new THREE.MeshStandardMaterial({ color: '#a16207', roughness: 0.92 })
    );
    northTrail.position.set(192, 0.02, -12.5);
    const southTrail = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.06, 25),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.85 })
    );
    southTrail.position.set(204, 0.02, 12.5);
    this.scene.add(northTrail, southTrail);

    for (let i = -22; i <= 22; i += 4) {
      if (cx + i < 188.5 || cx + i > 195.5) {
        this.helpers.addStaticBox(cx + i, 0.55, minZ, 0.16, 0.55, 0.16, postColor);
      }
      if (cx + i < 200.5 || cx + i > 207.5) {
        this.helpers.addStaticBox(cx + i, 0.55, maxZ, 0.16, 0.55, 0.16, postColor);
      }
      if (Math.abs(i) >= 4) {
        this.helpers.addStaticBox(maxX, 0.55, i, 0.16, 0.55, 0.16, postColor);
        this.helpers.addStaticBox(minX, 0.55, i, 0.16, 0.55, 0.16, postColor);
      }
    }

    // Iconic Jurassic Park-style Wooden Gateway Arch at x = 181.2!
    const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.45 });
    for (const zSign of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 5.2, 10), woodMat);
      col.position.set(181.2, 2.6, zSign * 3.2);
      col.castShadow = true;
      this.scene.add(col);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.05, 7.6), goldMat);
    header.position.set(181.2, 5.2, 0);
    header.castShadow = true;
    this.scene.add(header);
  }

  private buildVolcano(): void {
    // MASSIVE 14m-tall Erupting Volcano at (214, 0, -9.5)!
    const { x, z } = this.volcanoCenter;
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#44403c',
      roughness: 0.92,
      flatShading: true
    });
    const darkRockMat = new THREE.MeshStandardMaterial({
      color: '#292524',
      roughness: 0.95,
      flatShading: true
    });
    const lavaMat = new THREE.MeshStandardMaterial({
      color: '#ff4500',
      emissive: '#ff5500',
      emissiveIntensity: 1.4,
      roughness: 0.35
    });

    // Solid stepped physics colliders matching the volcano cone!
    const tiers: [number, number, number][] = [
      [10.2, 3.5, 1.75],
      [7.6, 3.8, 5.2],
      [5.2, 3.8, 8.8],
      [3.3, 3.4, 12.1]
    ];
    for (const [radius, h, cy] of tiers) {
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(x, cy, z)
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.cylinder(h * 0.5, radius).setCollisionGroups(
          makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)
        ),
        body
      );
    }

    // Main sculpted volcanic cone visual
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 11.2, 14.2, 14, 4), rockMat);
    cone.position.set(x, 7.1, z);
    cone.castShadow = true;
    cone.receiveShadow = true;
    this.scene.add(cone);

    // Jagged dark basalt boulders around base
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5 + (i % 3) * 0.4, 0), darkRockMat);
      boulder.position.set(x + Math.cos(a) * 10.4, 0.8, z + Math.sin(a) * 10.4);
      boulder.castShadow = true;
      this.scene.add(boulder);
    }

    // Glowing crater lava disc at the summit (y = 14.15)!
    const craterLava = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.35, 0.3, 16), lavaMat);
    craterLava.position.set(x, 14.1, z);
    this.scene.add(craterLava);

    // Glowing Lava River cascading down the west-front flank into a Lava Pool!
    const river = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.35, 14.5), lavaMat);
    river.position.set(x - 6.3, 6.9, z + 1.2);
    river.rotation.y = Math.PI / 2 - 0.2;
    river.rotation.x = 0.96;
    this.scene.add(river);

    this.lavaPoolMesh = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.14, 20), lavaMat);
    this.lavaPoolMesh.position.set(x - 10.2, 0.08, z + 2.4);
    this.scene.add(this.lavaPoolMesh);

    // Warm pulsing lava light
    this.volcanoLight = new THREE.PointLight('#ff6b00', 4.5, 34, 1.1);
    this.volcanoLight.position.set(x, 15.8, z);
    this.scene.add(this.volcanoLight);
  }

  private buildTRex(): void {
    // Giant Animated Emerald-Green T-Rex roaming North-West clearing of Dino Island!
    const group = new THREE.Group();
    const greenMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.65 });
    this.trexBodyMat = greenMat;
    const bellyMat = new THREE.MeshStandardMaterial({ color: '#bef264', roughness: 0.7 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.4 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 });

    // Massive angled torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.85, 3.1), greenMat);
    torso.position.set(0, 2.75, 0);
    torso.rotation.x = 0.22;
    torso.castShadow = true;
    const belly = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.45, 2.6), bellyMat);
    belly.position.set(0, 1.95, -0.1);
    belly.rotation.x = 0.22;
    group.add(torso, belly);

    // Big head + chomping lower jaw + sharp white teeth!
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 4.15, -1.85);
    const upperSkull = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.95, 1.85), greenMat);
    upperSkull.castShadow = true;
    headGroup.add(upperSkull);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), eyeMat);
      eye.position.set(side * 0.6, 0.22, -0.25);
      headGroup.add(eye);
      for (let t = 0; t < 4; t++) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 4), whiteMat);
        tooth.rotation.x = Math.PI;
        tooth.position.set(side * 0.46, -0.54, -0.75 + t * 0.32);
        headGroup.add(tooth);
      }
    }

    const jawPivot = new THREE.Group();
    jawPivot.position.set(0, -0.45, 0.45);
    const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.38, 1.65), bellyMat);
    lowerJaw.position.set(0, -0.12, -0.65);
    jawPivot.add(lowerJaw);
    headGroup.add(jawPivot);
    group.add(headGroup);

    // Tiny adorable T-Rex arms!
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.72), greenMat);
      arm.position.set(side * 0.92, 2.55, -1.45);
      arm.rotation.x = 0.45;
      group.add(arm);
    }

    // Massive stomping legs
    const makeLeg = (side: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.72, 2.05, 0.25);
      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.25, 0.85), greenMat);
      thigh.position.y = -0.5;
      thigh.castShadow = true;
      const shin = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.05, 0.58), greenMat);
      shin.position.set(0, -1.45, 0.1);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.3, 1.05), greenMat);
      foot.position.set(0, -1.9, -0.18);
      pivot.add(thigh, shin, foot);
      return pivot;
    };
    this.trexLegL = makeLeg(-1);
    this.trexLegR = makeLeg(1);
    group.add(this.trexLegL, this.trexLegR);

    // Long balancing swaying tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 2.65, 1.45);
    const tail1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 2.1), greenMat);
    tail1.position.set(0, -0.1, 1.0);
    const tail2 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 1.8), greenMat);
    tail2.position.set(0, -0.25, 2.75);
    tailPivot.add(tail1, tail2);
    group.add(tailPivot);

    group.position.set(192, 0, -11);
    this.scene.add(group);

    this.trexGroup = group;
    this.trexJaw = jawPivot;
    this.trexTail = tailPivot;
  }

  private buildBrachiosaurus(): void {
    // Towering Gentle Giant Brachiosaurus (7.5m tall!) at (191, 0, 14)
    const bx = 191;
    const bz = 14;
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.65 });
    const spotMat = new THREE.MeshStandardMaterial({ color: '#5eead4', roughness: 0.6 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });

    const group = new THREE.Group();
    group.position.set(bx, 0, bz);
    group.rotation.y = 0.65;

    const torso = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.0, 3.6), bodyMat);
    torso.position.set(0, 2.9, 0);
    torso.rotation.x = -0.14;
    torso.castShadow = true;
    group.add(torso);

    // 4 tall pillar legs
    for (const sx of [-0.82, 0.82]) {
      for (const sz of [-1.25, 1.25]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 2.4, 10), bodyMat);
        leg.position.set(sx, 1.2, sz);
        leg.castShadow = true;
        group.add(leg);
      }
    }

    // Ultra-long gently swaying neck & cute head!
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 3.6, -1.45);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.58, 4.4, 10), bodyMat);
    neck.position.set(0, 2.0, -0.65);
    neck.rotation.x = -0.3;
    neck.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.68, 1.15), spotMat);
    head.position.set(0, 4.1, -1.45);
    head.castShadow = true;
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), eyeMat);
      eye.position.set(side * 0.38, 4.2, -1.65);
      neckPivot.add(eye);
    }
    neckPivot.add(neck, head);
    group.add(neckPivot);

    // Long swaying tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 2.5, 1.7);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.55, 3.8, 8), bodyMat);
    tail.position.set(0, -0.65, 1.65);
    tail.rotation.x = 1.2;
    tailPivot.add(tail);
    group.add(tailPivot);

    this.scene.add(group);
    this.brachioNeck = neckPivot;
    this.brachioTail = tailPivot;
  }

  private buildRideableTriceratops(): void {
    // Adorable Rideable Triceratops (press C to mount & WASD + Shift to ride!)
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.65 });
    const frillMat = new THREE.MeshStandardMaterial({ color: '#c2410c', roughness: 0.6 });
    const hornMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.35 });
    const saddleMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.5 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.05, 2.15), bodyMat);
    body.position.set(0, 1.15, 0);
    body.castShadow = true;
    group.add(body);

    // Cozy golden saddle on its back!
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 0.85), saddleMat);
    saddle.position.set(0, 1.72, 0.05);
    group.add(saddle);

    // Iconic Bony Frill + Head + 3 Sharp White Horns!
    const frill = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.78, 0.2, 12), frillMat);
    frill.rotation.x = Math.PI / 2 - 0.25;
    frill.position.set(0, 1.48, -1.05);
    frill.castShadow = true;
    group.add(frill);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.72, 1.12), bodyMat);
    head.position.set(0, 1.25, -1.55);
    head.castShadow = true;
    group.add(head);

    // 2 tall brow horns + 1 nose horn
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.78, 8), hornMat);
      horn.rotation.x = -Math.PI / 2 + 0.3;
      horn.position.set(side * 0.34, 1.62, -1.92);
      group.add(horn);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), eyeMat);
      eye.position.set(side * 0.45, 1.38, -1.58);
      group.add(eye);
    }
    const noseHorn = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.42, 8), hornMat);
    noseHorn.rotation.x = -0.35;
    noseHorn.position.set(0, 1.55, -2.05);
    group.add(noseHorn);

    // 4 animated legs
    for (const sx of [-0.52, 0.52]) {
      for (const sz of [-0.68, 0.68]) {
        const pivot = new THREE.Group();
        pivot.position.set(sx, 0.82, sz);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.85, 8), bodyMat);
        leg.position.y = -0.4;
        leg.castShadow = true;
        pivot.add(leg);
        group.add(pivot);
        this.trikeLegs.push(pivot);
      }
    }

    // Swaying tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 1.1, 1.05);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.45, 8), bodyMat);
    tail.rotation.x = Math.PI / 2 + 0.25;
    tail.position.set(0, -0.15, 0.68);
    tailPivot.add(tail);
    group.add(tailPivot);

    group.position.copy(this.trikePos);
    group.rotation.y = this.trikeYaw;
    this.scene.add(group);
    this.trikeGroup = group;
    this.trikeTail = tailPivot;

    // Register as a RIDEABLE DINOSAUR seat!
    this.seats.push({
      id: 'dino-triceratops',
      kind: 'carousel', // straddle saddle pose!
      label: 'Tricerátopo Montável 🦕',
      actionHint: 'W/S: Andar | A/D: Virar | Shift: Corrida Dino! | C ou Espaço: Descer',
      maxInteractDist: 3.4,
      dismountBoost: 7.4,
      onControl: (forward, right, sprint, dt) => {
        this.trikeYaw -= right * dt * 2.1;
        const targetSpd = forward * (sprint ? 10.5 : 6.2);
        this.trikeSpeed += (targetSpd - this.trikeSpeed) * Math.min(1, dt * 6);
        if (Math.abs(this.trikeSpeed) > 0.08) {
          const nextX = this.trikePos.x - Math.sin(this.trikeYaw) * this.trikeSpeed * dt;
          const nextZ = this.trikePos.z - Math.cos(this.trikeYaw) * this.trikeSpeed * dt;
          // Keep inside Dino Island bounds & outside the Volcano cone!
          const distVolc = Math.hypot(nextX - this.volcanoCenter.x, nextZ - this.volcanoCenter.z);
          if (distVolc > 11.4) {
            this.trikePos.x = THREE.MathUtils.clamp(nextX, 181.5, 226.5);
            this.trikePos.z = THREE.MathUtils.clamp(nextZ, -22.5, 22.5);
          }
          this.trikeWalkPhase += dt * Math.abs(this.trikeSpeed) * 1.45;
        }
      },
      onExit: () => {
        this.trikeSpeed = 0;
      },
      getPose: (outPos, outQuat, outVel) => {
        const bounce = Math.abs(Math.sin(this.trikeWalkPhase)) * 0.08;
        outPos.set(this.trikePos.x, 2.28 + bounce, this.trikePos.z);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.trikeYaw);
        outVel.set(
          -Math.sin(this.trikeYaw) * this.trikeSpeed,
          0,
          -Math.cos(this.trikeYaw) * this.trikeSpeed
        );
      }
    });
  }

  private buildPterodactyls(): void {
    const configs = [
      { color: '#9b5de5', radius: 13.5, height: 15.5, speed: 0.65, phase: 0 },
      { color: '#f43f5e', radius: 10.5, height: 18.2, speed: 0.8, phase: Math.PI }
    ];

    for (const cfg of configs) {
      const group = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.5 });
      const beakMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.4 });

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), mat);
      body.scale.set(0.8, 0.65, 1.8);
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.9, 4), mat);
      crest.rotation.x = Math.PI / 2 - 0.2;
      crest.position.set(0, 0.24, 0.25);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.1, 6), beakMat);
      beak.rotation.x = -Math.PI / 2;
      beak.position.set(0, 0.05, -1.15);
      group.add(body, crest, beak);

      const makeWing = (side: number) => {
        const pivot = new THREE.Group();
        pivot.position.set(side * 0.35, 0.08, 0);
        const wing = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.07, 0.85), mat);
        wing.position.set(side * 1.05, 0, 0.05);
        wing.castShadow = true;
        pivot.add(wing);
        return pivot;
      };
      const wingL = makeWing(-1);
      const wingR = makeWing(1);
      group.add(wingL, wingR);

      this.scene.add(group);
      this.pteros.push({
        group,
        wingL,
        wingR,
        radius: cfg.radius,
        height: cfg.height,
        speed: cfg.speed,
        phase: cfg.phase
      });
    }
  }

  private buildDinoNestAndLookout(): void {
    // 1. Dino Egg Nest at (208, 0, 12.5)
    const nx = 208;
    const nz = 12.5;
    const nest = new THREE.Mesh(
      new THREE.TorusGeometry(1.5, 0.42, 10, 18),
      new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.95 })
    );
    nest.rotation.x = Math.PI / 2;
    nest.position.set(nx, 0.25, nz);
    this.scene.add(nest);

    const eggMat = new THREE.MeshStandardMaterial({ color: '#fef9c3', roughness: 0.45 });
    const eggOffsets = [
      [-0.45, -0.35],
      [0.45, -0.25],
      [0, 0.45],
      [-0.1, -0.05]
    ];
    for (const [ex, ez] of eggOffsets) {
      const egg = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), eggMat);
      egg.scale.set(0.82, 1.25, 0.82);
      egg.position.set(nx + ex, 0.55, nz + ez);
      egg.castShadow = true;
      this.scene.add(egg);
    }

    // 2. Volcano Lookout Bench (sittable with C!) at (203.5, 0, 5.2)
    const bx = 203.5;
    const bz = 5.2;
    this.helpers.addStaticBox(bx, 0.34, bz, 1.3, 0.34, 0.44, '#78350f');
    this.seats.push({
      id: 'volcano-lookout-bench',
      kind: 'stool',
      label: 'Mirante do Vulcão 🌋',
      actionHint: 'Assista às erupções do vulcão e aos dinossauros! | C ou Espaço: Sair',
      maxInteractDist: 2.8,
      dismountBoost: 6.0,
      getPose: (outPos, outQuat, outVel) => {
        outPos.set(bx, 0.86, bz);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -0.65); // face volcano!
        outVel.set(0, 0, 0);
      }
    });
  }

  private buildPrehistoricTrees(): void {
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 });
    const leafColors = ['#166534', '#15803d', '#65a30d'];
    const coords = [
      [184, -19],
      [184, -9],
      [196, -21],
      [223, 10],
      [223, 20],
      [212, 21],
      [184, 20]
    ];

    coords.forEach(([x, z], idx) => {
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(x, 1.8, z)
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.cylinder(1.8, 0.42).setCollisionGroups(
          makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)
        ),
        body
      );

      const group = new THREE.Group();
      group.position.set(x, 0, z);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.48, 4.2, 8), trunkMat);
      trunk.position.y = 2.1;
      trunk.castShadow = true;
      group.add(trunk);

      const leafMat = new THREE.MeshStandardMaterial({
        color: leafColors[idx % leafColors.length],
        roughness: 0.8,
        flatShading: true
      });
      for (let f = 0; f < 5; f++) {
        const a = (f / 5) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 2.8), leafMat);
        frond.position.set(Math.sin(a) * 1.15, 4.1, Math.cos(a) * 1.15);
        frond.rotation.y = a;
        frond.rotation.x = 0.28;
        frond.castShadow = true;
        group.add(frond);
      }
      this.scene.add(group);
    });
  }

  private triggerEruption(charPos: THREE.Vector3): void {
    const lavaGeo = new THREE.DodecahedronGeometry(0.42, 0);
    const lavaMat = new THREE.MeshStandardMaterial({
      color: '#ff4500',
      emissive: '#ff6b00',
      emissiveIntensity: 1.5,
      roughness: 0.4
    });

    for (let i = 0; i < 14; i++) {
      const mesh = new THREE.Mesh(lavaGeo, lavaMat);
      mesh.position.set(
        this.volcanoCenter.x + (Math.random() - 0.5) * 2.2,
        14.2,
        this.volcanoCenter.z + (Math.random() - 0.5) * 2.2
      );
      this.scene.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const horiz = 3.5 + Math.random() * 6.5;
      this.lavaRocks.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(angle) * horiz, 9.5 + Math.random() * 7.5, Math.sin(angle) * horiz),
        life: 2.8 + Math.random() * 1.2
      });
    }

    // Play volcano boom when player is near Dino Island!
    if (charPos.x > 145) {
      this.audio.playVolcanoRumble();
    }
  }

  public update(dt: number, character: WobblyCharacter, props: GrabbableProp[]): void {
    this.elapsed += dt;
    this.playerInvulnTimer = Math.max(0, this.playerInvulnTimer - dt);
    this.dinoInvulnTimer = Math.max(0, this.dinoInvulnTimer - dt);
    this.dinoHitFlashTimer = Math.max(0, this.dinoHitFlashTimer - dt);

    const charPos = character.getPosition();
    const playerOnDinoIsland =
      charPos.x > 179.5 && charPos.x < 228.5 && Math.abs(charPos.z) < 24.5;
    this.battleActive = playerOnDinoIsland;

    if (playerOnDinoIsland && !this.battleStartedAnnounced && this.dinoLives > 0) {
      this.battleStartedAnnounced = true;
      this.audio.playVolcanoRumble();
      this.callbacks.onMessage('🦖 CUIDADO! O T-Rex está vindo te atacar! (3 vidas vs 3 vidas)');
    } else if (!playerOnDinoIsland) {
      this.battleStartedAnnounced = false;
    }

    // 1. Pulsing Volcano Lava & Periodic Eruptions!
    if (this.volcanoLight) {
      this.volcanoLight.intensity = 4.2 + Math.sin(this.elapsed * 4.5) * 1.1;
    }
    if (this.lavaPoolMesh) {
      this.lavaPoolMesh.scale.setScalar(1 + Math.sin(this.elapsed * 2.6) * 0.03);
    }

    this.eruptionTimer -= dt;
    if (this.eruptionTimer <= 0) {
      this.eruptionTimer = 6.2 + Math.random() * 2.5;
      this.triggerEruption(charPos);
    }

    for (let i = this.lavaRocks.length - 1; i >= 0; i--) {
      const rock = this.lavaRocks[i];
      rock.life -= dt;
      if (rock.life <= 0 || rock.mesh.position.y < -1) {
        this.scene.remove(rock.mesh);
        this.lavaRocks.splice(i, 1);
        continue;
      }
      rock.vel.y -= 13.5 * dt;
      rock.mesh.position.addScaledVector(rock.vel, dt);
      rock.mesh.rotation.x += dt * 4.5;
      rock.mesh.rotation.z += dt * 3.8;
    }

    // 2. T-Rex Boss AI: Chase & Attack player on Dino Island, or patrol peacefully when player is away!
    if (this.trexGroup) {
      // Flash red when hit!
      if (this.trexBodyMat) {
        this.trexBodyMat.color.set(this.dinoHitFlashTimer > 0 ? '#ef4444' : '#15803d');
      }

      if (this.dinoLives <= 0) {
        // Defeated T-Rex toppled comically on its side!
        this.trexGroup.position.set(this.trexPos.x, 0.85, this.trexPos.z);
        this.trexGroup.rotation.z += (Math.PI / 2 - this.trexGroup.rotation.z) * Math.min(1, dt * 6);
        this.trexJaw.rotation.x = 0.25;
        this.dinoRespawnTimer -= dt;
        if (this.dinoRespawnTimer <= 0) {
          this.dinoLives = this.maxLives;
          this.playerLives = this.maxLives;
          this.trexGroup.rotation.z = 0;
          this.trexPos.set(198, 0, -10);
          if (playerOnDinoIsland) {
            this.callbacks.onMessage('🦖 O T-Rex levantou para a revanche! (3 vidas)');
          }
        }
      } else {
        this.trexGroup.rotation.z *= Math.exp(-8 * dt);

        if (playerOnDinoIsland) {
          // CHASE THE PLAYER!
          const dx = charPos.x - this.trexPos.x;
          const dz = charPos.z - this.trexPos.z;
          const dist = Math.hypot(dx, dz);

          const desiredYaw = Math.atan2(-dx, -dz);
          let diff = ((desiredYaw - this.trexYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
          if (diff < -Math.PI) diff += Math.PI * 2;
          this.trexYaw += diff * Math.min(1, dt * 4.2);

          if (dist > 2.2) {
            const chaseSpeed = 4.35;
            const nx = this.trexPos.x + (dx / dist) * chaseSpeed * dt;
            const nz = this.trexPos.z + (dz / dist) * chaseSpeed * dt;
            const distVolc = Math.hypot(nx - this.volcanoCenter.x, nz - this.volcanoCenter.z);
            if (distVolc > 11.8) {
              this.trexPos.x = THREE.MathUtils.clamp(nx, 182.0, 224.5);
              this.trexPos.z = THREE.MathUtils.clamp(nz, -21.5, 21.5);
            }
          }
          this.trexWalkPhase += dt * 6.5;

          // T-Rex chomp attack if close to player!
          const ridingTrikeFast =
            character.seatedOn?.id === 'dino-triceratops' && Math.abs(this.trikeSpeed) > 5.0;
          if (dist < 3.0) {
            if (ridingTrikeFast) {
              this.damageTRex(this.trikePos, '🦕 Chifrada do Tricerátopo no T-Rex!');
            } else {
              this.damagePlayer(character);
            }
          }

          // Check if any fast-moving thrown prop hit the T-Rex!
          if (this.dinoInvulnTimer <= 0) {
            for (const prop of props) {
              const p = prop.body.translation();
              const pv = prop.body.linvel();
              const speed = Math.hypot(pv.x, pv.y, pv.z);
              if (speed < 4.2) continue;
              const dProp = Math.hypot(p.x - this.trexPos.x, p.z - this.trexPos.z);
              if (dProp < 2.2 && p.y > 0.2 && p.y < 5.2) {
                this.damageTRex(new THREE.Vector3(p.x, p.y, p.z), `🎯 Acertou com ${prop.label}!`);
                break;
              }
            }
          }
        } else {
          // Peaceful patrol when player is on another island
          const a = this.elapsed * 0.35;
          const rx = 194 + Math.cos(a) * 5.2;
          const rz = -10 + Math.sin(a) * 4.5;
          const dx = -Math.sin(a) * 5.2;
          const dz = Math.cos(a) * 4.5;
          this.trexPos.set(rx, 0, rz);
          this.trexYaw = Math.atan2(-dx, -dz);
          this.trexWalkPhase += dt * 4.2;
        }

        this.trexGroup.position.set(
          this.trexPos.x,
          Math.abs(Math.sin(this.trexWalkPhase)) * 0.16,
          this.trexPos.z
        );
        this.trexGroup.rotation.y = this.trexYaw;

        const stride = Math.sin(this.trexWalkPhase);
        this.trexLegL.rotation.x = stride * 0.48;
        this.trexLegR.rotation.x = -stride * 0.48;
        this.trexTail.rotation.y = Math.sin(this.elapsed * 4.0) * 0.3;
        this.trexJaw.rotation.x = playerOnDinoIsland
          ? 0.2 + Math.abs(Math.sin(this.elapsed * 5.5)) * 0.45
          : Math.max(0, Math.sin(this.elapsed * 2.2)) * 0.45;
      }
    }

    // 3. Animate Towering Brachiosaurus swaying neck & tail
    if (this.brachioNeck) {
      this.brachioNeck.rotation.z = Math.sin(this.elapsed * 0.9) * 0.14;
      this.brachioNeck.rotation.x = Math.sin(this.elapsed * 1.3) * 0.12;
      this.brachioTail.rotation.y = Math.sin(this.elapsed * 1.4) * 0.22;
    }

    // 4. Sync Rideable Triceratops visual & walking legs!
    if (this.trikeGroup) {
      const bounce = Math.abs(Math.sin(this.trikeWalkPhase)) * 0.08;
      this.trikeGroup.position.set(this.trikePos.x, bounce, this.trikePos.z);
      this.trikeGroup.rotation.y = this.trikeYaw;
      this.trikeTail.rotation.y = Math.sin(this.elapsed * 3.8) * 0.25;

      const legSwing = Math.sin(this.trikeWalkPhase) * (Math.abs(this.trikeSpeed) > 0.1 ? 0.5 : 0);
      this.trikeLegs.forEach((leg, i) => {
        leg.rotation.x = (i % 2 === 0 ? 1 : -1) * legSwing;
      });
    }

    // 5. Animate Flying Pterodactyls circling the Volcano!
    for (const p of this.pteros) {
      const a = this.elapsed * p.speed + p.phase;
      const px = this.volcanoCenter.x + Math.cos(a) * p.radius;
      const pz = this.volcanoCenter.z + Math.sin(a) * p.radius;
      const py = p.height + Math.sin(this.elapsed * 1.8 + p.phase) * 1.2;
      const dx = -Math.sin(a) * p.radius;
      const dz = Math.cos(a) * p.radius;

      p.group.position.set(px, py, pz);
      p.group.rotation.y = Math.atan2(-dx, -dz);
      const flap = Math.sin(this.elapsed * 7.5 + p.phase) * 0.55;
      p.wingL.rotation.z = flap;
      p.wingR.rotation.z = -flap;
    }
  }
}
