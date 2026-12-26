import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat } from './types';
import { COLLISION_GROUP_WORLD, WobblyCharacter, makeCollisionGroups } from './WobblyCharacter';

interface MovingPlatform {
  body: RAPIER.RigidBody;
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  axis: THREE.Vector3;
  amplitude: number;
  speed: number;
  phase: number;
}

interface SkyBouncePad {
  pos: THREE.Vector3;
  radius: number;
  impulseY: number;
  ringMesh: THREE.Mesh;
}

interface ParkourCheckpoint {
  index: number;
  pos: THREE.Vector3;
  ringMesh: THREE.Mesh;
  activated: boolean;
}

export interface ParkourCallbacks {
  onCheckpoint: (index: number) => void;
  onFinish: () => void;
  spawnConfetti: (origin: THREE.Vector3, count?: number) => void;
}

/**
 * Epic 5-stage Sky Parkour rising from Island 1 (x = -17, z = 4) all the way up to y = 40.5m in the clouds!
 * - Stage 1: Rainbow Staircase (y = 0.8 .. 9.5m)
 * - Stage 2: Moving Sky Platforms & Balance Beam (y = 9.5 .. 18.5m)
 * - Stage 3: Giant Sky Bounce Pads (y = 18.5 .. 29.0m)
 * - Stage 4: Fluffy Cloud Islands & Spinning Sky Disc (y = 29.0 .. 38.5m)
 * - Stage 5: Cloud Summit Victory Island (y = 40.5m) with Golden Trophy & 2 Sittable Cloud Thrones!
 */
export class SkyParkour {
  public readonly seats: RideSeat[] = [];

  private movingPlatforms: MovingPlatform[] = [];
  private bouncePads: SkyBouncePad[] = [];
  private checkpoints: ParkourCheckpoint[] = [];
  private latestCheckpointPos: THREE.Vector3 | null = null;

  private skySpinnerBody!: RAPIER.RigidBody;
  private skySpinnerMesh!: THREE.Group;
  private skySpinnerAngle = 0;

  private trophyGroup!: THREE.Group;
  private finishPos = new THREE.Vector3(-4.0, 41.2, -1.0);
  private hasFinished = false;
  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager,
    private readonly helpers: WorldBuilderHelpers,
    private readonly callbacks: ParkourCallbacks
  ) {
    this.buildStartGate();
    this.buildStage1RainbowSteps();
    this.buildStage2MovingPlatforms();
    this.buildStage3BouncePads();
    this.buildStage4CloudIslands();
    this.buildStage5CloudSummit();
  }

  public getLatestCheckpointPos(): THREE.Vector3 | null {
    return this.latestCheckpointPos ? this.latestCheckpointPos.clone() : null;
  }

  private addPlatform(
    x: number,
    y: number,
    z: number,
    hx: number,
    hy: number,
    hz: number,
    color: string
  ): THREE.Mesh {
    return this.helpers.addStaticBox(x, y, z, hx, hy, hz, color, undefined, 1.0);
  }

  private addMovingPlatform(
    x: number,
    y: number,
    z: number,
    hx: number,
    hy: number,
    hz: number,
    color: string,
    axis: THREE.Vector3,
    amplitude: number,
    speed: number,
    phase = 0
  ): void {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy, hz)
        .setFriction(1.25)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      body
    );

    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2),
      new THREE.MeshStandardMaterial({ color, roughness: 0.45 })
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    this.movingPlatforms.push({
      body,
      mesh,
      basePos: new THREE.Vector3(x, y, z),
      axis: axis.clone().normalize(),
      amplitude,
      speed,
      phase
    });
  }

  private addBouncePad(x: number, y: number, z: number, radius: number, impulseY: number): void {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.22, radius)
        .setRestitution(1.1)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      body
    );

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(radius + 0.15, radius + 0.25, 0.44, 24),
      new THREE.MeshStandardMaterial({ color: '#9b5de5', roughness: 0.4 })
    );
    base.position.set(x, y, z);
    base.castShadow = true;
    base.receiveShadow = true;
    this.scene.add(base);

    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(radius - 0.18, radius - 0.18, 0.48, 24),
      new THREE.MeshStandardMaterial({
        color: '#2ec4b6',
        emissive: '#14b8a6',
        emissiveIntensity: 0.35,
        roughness: 0.35
      })
    );
    pad.position.set(x, y + 0.02, z);
    this.scene.add(pad);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.55, 0.09, 8, 22),
      new THREE.MeshStandardMaterial({
        color: '#ffd93b',
        emissive: '#f59e0b',
        emissiveIntensity: 0.5
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, y + 0.28, z);
    this.scene.add(ring);

    this.bouncePads.push({
      pos: new THREE.Vector3(x, y + 0.24, z),
      radius,
      impulseY,
      ringMesh: ring
    });
  }

  private addCheckpoint(index: number, x: number, y: number, z: number): void {
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#ffd93b',
      emissive: '#f59e0b',
      emissiveIntensity: 0.55,
      roughness: 0.3
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.11, 10, 24), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, y + 0.16, z);
    this.scene.add(ring);

    this.checkpoints.push({
      index,
      pos: new THREE.Vector3(x, y + 1.2, z),
      ringMesh: ring,
      activated: false
    });
  }

  private buildStartGate(): void {
    // Eye-catching Rainbow Parkour Start Arch at (-16.5, 0, 5.5) on Island 1!
    const sx = -16.5;
    const sz = 5.5;
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#9b5de5', roughness: 0.45 });
    const topMat = new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.35 });

    for (const xSign of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 4.2, 12), pillarMat);
      col.position.set(sx + xSign * 2.1, 2.1, sz);
      col.castShadow = true;
      this.scene.add(col);

      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), topMat);
      star.position.set(sx + xSign * 2.1, 4.45, sz);
      this.scene.add(star);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.72, 0.42), topMat);
    beam.position.set(sx, 4.05, sz);
    beam.castShadow = true;
    this.scene.add(beam);

    // First entry step pad right under the arch
    this.addPlatform(sx, 0.45, sz - 1.4, 1.8, 0.45, 1.4, '#ff595e');
  }

  private buildStage1RainbowSteps(): void {
    // Stage 1: Spiraling Rainbow Staircase from y = 1.4m up to y = 9.4m!
    const rainbow = ['#ff595e', '#ff924c', '#ffd93b', '#8ac926', '#2ec4b6', '#4cc9f0', '#9b5de5', '#ff70a6'];
    const steps: [number, number, number][] = [
      [-16.5, 1.5, 1.0],
      [-16.5, 2.6, -2.5],
      [-16.5, 3.7, -6.0],
      [-14.5, 4.8, -9.2],
      [-11.0, 5.9, -10.8],
      [-7.2, 7.0, -10.8],
      [-3.5, 8.1, -10.2],
      [0.2, 9.2, -9.5]
    ];

    steps.forEach(([x, y, z], i) => {
      this.addPlatform(x, y, z, 1.55, 0.28, 1.55, rainbow[i % rainbow.length]);
    });

    // Checkpoint 1 Deck at (4.5, 9.8, -9.5)
    this.addPlatform(4.5, 9.8, -9.5, 2.4, 0.32, 2.4, '#ffffff');
    this.addCheckpoint(1, 4.5, 10.12, -9.5);
  }

  private buildStage2MovingPlatforms(): void {
    // Stage 2: Moving Sky Platforms & Narrow Balance Beam (y = 10.6 -> 18.6m)
    this.addMovingPlatform(
      9.2,
      10.8,
      -9.5,
      1.65,
      0.26,
      1.65,
      '#4cc9f0',
      new THREE.Vector3(0, 0, 1),
      2.4,
      1.35,
      0
    );
    this.addPlatform(13.2, 12.0, -6.5, 1.6, 0.28, 1.6, '#ffd93b');
    this.addMovingPlatform(
      13.2,
      13.2,
      -1.8,
      1.65,
      0.26,
      1.65,
      '#ff70a6',
      new THREE.Vector3(1, 0, 0),
      2.6,
      1.45,
      1.2
    );
    this.addPlatform(13.2, 14.3, 3.0, 1.7, 0.28, 1.7, '#8ac926');

    // Fun Balance Beam Bridge leading South-West!
    this.addPlatform(9.0, 15.2, 5.8, 3.2, 0.22, 0.72, '#ff924c');
    this.addPlatform(4.2, 16.2, 6.2, 1.65, 0.28, 1.65, '#9b5de5');
    this.addMovingPlatform(
      -0.2,
      17.4,
      6.2,
      1.65,
      0.26,
      1.65,
      '#2ec4b6',
      new THREE.Vector3(0, 1, 0),
      1.35,
      1.6,
      0.6
    );

    // Checkpoint 2 Deck at (-4.8, 18.6, 6.2)
    this.addPlatform(-4.8, 18.6, 6.2, 2.5, 0.34, 2.5, '#ffffff');
    this.addCheckpoint(2, -4.8, 18.94, 6.2);
  }

  private buildStage3BouncePads(): void {
    // Stage 3: Giant Sky Trampoline Bounce Chain (y = 18.9 -> 29.0m)!
    // Bounce Pad 1 right on Checkpoint 2's west edge -> launches up +4.8m!
    this.addBouncePad(-9.2, 18.9, 6.2, 2.0, 16.5);

    // Landing Deck 1 at (-12.5, 23.2, 2.0) + Bounce Pad 2!
    this.addPlatform(-12.5, 23.2, 2.0, 2.5, 0.34, 2.5, '#ffca3a');
    this.addBouncePad(-12.5, 23.6, -2.5, 2.0, 17.5);

    // Checkpoint 3 Cloud Deck at (-11.0, 28.4, -7.2)
    this.addPlatform(-11.0, 28.4, -7.2, 2.7, 0.38, 2.7, '#f8fafc');
    this.addCheckpoint(3, -11.0, 28.78, -7.2);
  }

  private buildStage4CloudIslands(): void {
    // Stage 4: Fluffy Cloud Platforms & Giant Spinning Golden Sky Disc (y = 29.4 -> 38.6m)!
    const addCloudPlatform = (x: number, y: number, z: number, radius = 1.9) => {
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z)
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.cylinder(0.32, radius)
          .setFriction(1.0)
          .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
        body
      );

      const cloudMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.85,
        flatShading: true
      });
      const top = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.9, 0.64, 16), cloudMat);
      top.position.set(x, y, z);
      top.castShadow = true;
      top.receiveShadow = true;
      this.scene.add(top);

      // Decorative fluffy cloud puffs underneath
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const puff = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.52, 8, 8), cloudMat);
        puff.position.set(x + Math.cos(a) * radius * 0.55, y - 0.35, z + Math.sin(a) * radius * 0.55);
        this.scene.add(puff);
      }
    };

    addCloudPlatform(-6.5, 29.6, -8.8, 1.85);
    addCloudPlatform(-2.0, 30.8, -8.5, 1.85);

    // Spinning Golden Sky Disc at (3.5, 32.0, -7.0)!
    this.skySpinnerBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(3.5, 32.0, -7.0)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.3, 3.2)
        .setFriction(1.15)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      this.skySpinnerBody
    );

    this.skySpinnerMesh = new THREE.Group();
    this.skySpinnerMesh.position.set(3.5, 32.0, -7.0);
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.3, 0.6, 24),
      new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.35, metalness: 0.25 })
    );
    disc.castShadow = true;
    disc.receiveShadow = true;
    const starStripe = new THREE.Mesh(
      new THREE.BoxGeometry(6.0, 0.64, 0.5),
      new THREE.MeshStandardMaterial({ color: '#ff595e', roughness: 0.4 })
    );
    this.skySpinnerMesh.add(disc, starStripe);
    this.scene.add(this.skySpinnerMesh);

    // Final ascending cloud steps up to the Summit!
    addCloudPlatform(5.5, 33.4, -2.2, 1.9);
    addCloudPlatform(4.5, 34.7, 2.2, 1.9);
    addCloudPlatform(1.2, 36.0, 4.8, 1.9);
    addCloudPlatform(-2.8, 37.3, 5.2, 1.9);
    addCloudPlatform(-5.8, 38.6, 3.4, 2.0);
  }

  private buildStage5CloudSummit(): void {
    // Stage 5: HUGE Golden & Cloud Victory Sky Island at (-4.0, 40.0, -1.0)!
    const cx = -4.0;
    const cy = 40.0;
    const cz = -1.0;

    const summitBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, cy, cz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.55, 5.4)
        .setFriction(0.95)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      summitBody
    );

    const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85, flatShading: true });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.3, metalness: 0.55 });

    const deck = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 5.0, 1.1, 28), cloudMat);
    deck.position.set(cx, cy, cz);
    deck.castShadow = true;
    deck.receiveShadow = true;
    this.scene.add(deck);

    // Golden rim ring around the Sky Summit
    const rim = new THREE.Mesh(new THREE.TorusGeometry(5.3, 0.18, 10, 32), goldMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(cx, cy + 0.55, cz);
    this.scene.add(rim);

    // Giant fluffy clouds underneath the summit
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(2.1, 10, 8), cloudMat);
      puff.position.set(cx + Math.cos(a) * 3.8, cy - 0.9, cz + Math.sin(a) * 3.8);
      this.scene.add(puff);
    }

    // Giant Spinning Golden Victory Trophy in the center!
    this.trophyGroup = new THREE.Group();
    this.trophyGroup.position.set(cx, cy + 1.8, cz);
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 0.7, 14), goldMat);
    pedestal.position.y = -0.9;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.85, 12), goldMat);
    stem.position.y = -0.15;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.35, 0.95, 16), goldMat);
    cup.position.y = 0.65;
    cup.castShadow = true;
    const starTop = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#f59e0b',
        emissiveIntensity: 0.6
      })
    );
    starTop.position.y = 1.55;
    this.trophyGroup.add(pedestal, stem, cup, starTop);
    this.scene.add(this.trophyGroup);

    // 2 Sittable Golden Cloud Thrones overlooking all 3 islands & the beach!
    for (const side of [-1, 1]) {
      const tx = cx + side * 3.2;
      const tz = cz - 1.2;
      this.helpers.addStaticBox(tx, cy + 0.9, tz, 0.62, 0.36, 0.58, '#fbbf24');
      this.helpers.addStaticBox(tx, cy + 1.65, tz - 0.45, 0.62, 0.6, 0.14, '#f59e0b');

      this.seats.push({
        id: `sky-throne-${side}`,
        kind: 'stool',
        label: 'Trono do Topo do Céu 👑',
        actionHint: 'Vista panorâmica das 3 ilhas e da praia! | C ou Espaço: Sair',
        maxInteractDist: 2.8,
        dismountBoost: 8.5,
        getPose: (outPos, outQuat, outVel) => {
          outPos.set(tx, cy + 1.52, tz + 0.05);
          outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
          outVel.set(0, 0, 0);
        }
      });
    }
  }

  public update(dt: number, character: WobblyCharacter): void {
    this.elapsed += dt;

    // 1. Update Moving Platforms
    for (const mp of this.movingPlatforms) {
      const offset = Math.sin(this.elapsed * mp.speed + mp.phase) * mp.amplitude;
      const nx = mp.basePos.x + mp.axis.x * offset;
      const ny = mp.basePos.y + mp.axis.y * offset;
      const nz = mp.basePos.z + mp.axis.z * offset;
      mp.body.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
      mp.mesh.position.set(nx, ny, nz);
    }

    // 2. Rotate Golden Sky Disc
    if (this.skySpinnerBody && this.skySpinnerMesh) {
      this.skySpinnerAngle += dt * 0.85;
      const q = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        this.skySpinnerAngle
      );
      this.skySpinnerBody.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
      this.skySpinnerMesh.quaternion.copy(q);
    }

    // 3. Spin Victory Trophy
    if (this.trophyGroup) {
      this.trophyGroup.rotation.y += dt * 1.1;
      this.trophyGroup.position.y = 41.8 + Math.sin(this.elapsed * 2.4) * 0.18;
    }

    // 4. Check Sky Bounce Pads
    const charPos = character.getPosition();
    if (!character.seatedOn) {
      for (const pad of this.bouncePads) {
        pad.ringMesh.scale.setScalar(1 + Math.sin(this.elapsed * 5) * 0.06);
        const distXZ = Math.hypot(charPos.x - pad.pos.x, charPos.z - pad.pos.z);
        if (distXZ < pad.radius && Math.abs(charPos.y - (pad.pos.y + 0.65)) < 0.75) {
          const v = character.torsoBody.linvel();
          if (v.y < 3.0) {
            character.launchUpward(pad.impulseY);
            this.callbacks.spawnConfetti(pad.pos.clone(), 12);
          }
        }
      }
    }

    // 5. Check Checkpoints
    for (const cp of this.checkpoints) {
      cp.ringMesh.rotation.z = this.elapsed * 1.6;
      const dist = charPos.distanceTo(cp.pos);
      if (dist < 2.2 && (!cp.activated || !this.latestCheckpointPos?.equals(cp.pos))) {
        cp.activated = true;
        this.latestCheckpointPos = cp.pos.clone();
        const mat = cp.ringMesh.material as THREE.MeshStandardMaterial;
        mat.color.set('#22c55e');
        mat.emissive.set('#16a34a');
        this.audio.playSit(true);
        this.callbacks.spawnConfetti(cp.pos.clone(), 16);
        this.callbacks.onCheckpoint(cp.index);
      }
    }

    // 6. Check Cloud Summit Victory!
    if (!this.hasFinished && charPos.distanceTo(this.finishPos) < 4.5) {
      this.hasFinished = true;
      this.latestCheckpointPos = new THREE.Vector3(-4.0, 41.8, 1.5);
      this.audio.playScore();
      this.callbacks.spawnConfetti(this.finishPos.clone().add(new THREE.Vector3(0, 1.5, 0)), 48);
      this.callbacks.onFinish();
    }
  }
}
