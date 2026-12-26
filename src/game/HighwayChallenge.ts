import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat } from './types';
import { COLLISION_GROUP_WORLD, WobblyCharacter, makeCollisionGroups } from './WobblyCharacter';

interface TrafficVehicle {
  group: THREE.Group;
  x: number;
  z: number;
  dir: 1 | -1;
  speed: number;
  halfLen: number;
  halfWidth: number;
}

export interface HighwayChallengeCallbacks {
  onMessage: (msg: string) => void;
  onFinish: (coinsReward: number) => void;
  spawnConfetti: (origin: THREE.Vector3, count?: number) => void;
}

/**
 * Builds "🛣️ Desafio da Estrada Maluca" connected to the South edge of Island 2 (x ∈ [46, 90], z ∈ [25, 61]):
 * - Massive 6-lane asphalt highway (44m wide) with dashed lane lines & central safe median
 * - 18 colorful 3D vehicles (sports cars, taxis, sedans, trucks & buses) zooming across all 6 lanes!
 * - Timed Crossing Challenge: cross from Start (z = 27) to Checkered Finish (z = 56.5) as fast as you can!
 * - Getting hit by a car launches you in comical ragdoll and resets you to the Start Line to try again!
 */
export class HighwayChallenge {
  public readonly seats: RideSeat[] = [];

  private readonly minX = 46;
  private readonly maxX = 90;
  private readonly centerX = 68;
  private readonly startZ = 27.2;
  private readonly finishZ = 56.2;

  private vehicles: TrafficVehicle[] = [];
  private challengeRunning = false;
  private challengeCompleted = false;
  private challengeTimer = 0;
  private bestTime: number | null = null;
  private hitResetTimer = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager,
    private readonly helpers: WorldBuilderHelpers,
    private readonly callbacks: HighwayChallengeCallbacks
  ) {
    this.buildHighwayDeck();
    this.buildStartAndFinishGates();
    this.spawnTraffic();
  }

  public getChallengeHudText(): string | null {
    if (!this.challengeRunning) return null;
    const best = this.bestTime !== null ? `  |  Recorde: ${this.bestTime.toFixed(1)}s` : '';
    return `⏱️ ${this.challengeTimer.toFixed(1)}s — Corra (Shift) e desvie dos carros!${best}`;
  }

  private buildHighwayDeck(): void {
    // Solid 44m x 36.5m highway ground slab flush with Island 2 (y = 0.0, z = 25..61.5)
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(this.centerX, -1.0, 43.25)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(22.2, 1.0, 18.4)
        .setFriction(0.9)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      body
    );

    // Dark asphalt road surface
    const road = new THREE.Mesh(
      new THREE.BoxGeometry(44.4, 2.0, 36.8),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.88 })
    );
    road.position.set(this.centerX, -1.0, 43.25);
    road.receiveShadow = true;
    this.scene.add(road);

    // Sidewalks at Start (z = 25..28.2) & Finish (z = 55.6..61.4)
    const walkMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.8 });
    const startWalk = new THREE.Mesh(new THREE.BoxGeometry(44.4, 0.08, 3.2), walkMat);
    startWalk.position.set(this.centerX, 0.03, 26.6);
    startWalk.receiveShadow = true;
    const finishWalk = new THREE.Mesh(new THREE.BoxGeometry(44.4, 0.08, 5.8), walkMat);
    finishWalk.position.set(this.centerX, 0.03, 58.5);
    finishWalk.receiveShadow = true;
    this.scene.add(startWalk, finishWalk);

    // Safe Central Median Island at z = 41.8 (green grass + curb!)
    const median = new THREE.Mesh(
      new THREE.BoxGeometry(44.0, 0.12, 2.2),
      new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.85 })
    );
    median.position.set(this.centerX, 0.05, 41.8);
    median.receiveShadow = true;
    this.scene.add(median);

    // Crisp White Dashed Lane Markings between lanes!
    const dashMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
    const dividerZs = [32.2, 36.2, 47.4, 51.4];
    for (const dz of dividerZs) {
      for (let x = this.minX + 2; x <= this.maxX - 2; x += 4.0) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.03, 0.18), dashMat);
        dash.position.set(x, 0.02, dz);
        this.scene.add(dash);
      }
    }

    // Yellow Road Edge Lines
    const yellowMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.5 });
    for (const yz of [28.3, 40.5, 43.1, 55.5]) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(44.0, 0.03, 0.2), yellowMat);
      line.position.set(this.centerX, 0.02, yz);
      this.scene.add(line);
    }

    // Checkered Finish Line strip at z = 56.2!
    const blackMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.7 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 });
    for (let i = 0; i < 22; i++) {
      const sq = new THREE.Mesh(
        new THREE.BoxGeometry(2.0, 0.04, 1.1),
        i % 2 === 0 ? whiteMat : blackMat
      );
      sq.position.set(this.minX + 1.0 + i * 2.0, 0.06, this.finishZ);
      this.scene.add(sq);
    }

    // Back safety railing on Finish Platform so players don't walk off the south edge
    this.helpers.addStaticBox(this.centerX, 0.55, 61.3, 22.0, 0.55, 0.14, '#f59e0b');
  }

  private buildStartAndFinishGates(): void {
    // 1. Start Gate Arch at (67, 0, 26.2) with glowing green GO lights!
    const poleMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.45 });
    const greenMat = new THREE.MeshStandardMaterial({
      color: '#22c55e',
      emissive: '#16a34a',
      emissiveIntensity: 0.9
    });
    for (const xOff of [-4.2, 4.2]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 4.4, 10), poleMat);
      p.position.set(67 + xOff, 2.2, 26.2);
      p.castShadow = true;
      this.scene.add(p);
    }
    const startBar = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.8, 0.45), greenMat);
    startBar.position.set(67, 4.35, 26.2);
    this.scene.add(startBar);

    // 2. Finish Victory Arch & Winner Bench at (67, 0, 58.6)!
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 0.4,
      metalness: 0.55,
      roughness: 0.28
    });
    for (const xOff of [-4.2, 4.2]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.6, 10), goldMat);
      p.position.set(67 + xOff, 2.3, 57.6);
      p.castShadow = true;
      this.scene.add(p);
    }
    const finishBar = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.85, 0.48), goldMat);
    finishBar.position.set(67, 4.55, 57.6);
    this.scene.add(finishBar);

    // Sittable Winner Bench on Finish Platform!
    this.helpers.addStaticBox(67, 0.34, 59.6, 1.5, 0.34, 0.45, '#f59e0b');
    this.seats.push({
      id: 'highway-winner-bench',
      kind: 'stool',
      label: 'Banco dos Campeões da Estrada 🏆',
      actionHint: 'Você venceu a Estrada Maluca! | C ou Espaço: Levantar',
      maxInteractDist: 2.9,
      dismountBoost: 6.0,
      getPose: (outPos, outQuat, outVel) => {
        outPos.set(67, 0.86, 59.6);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0); // face back toward highway!
        outVel.set(0, 0, 0);
      }
    });
  }

  private createVehicleMesh(
    type: 'car' | 'sports' | 'truck' | 'bus',
    color: string
  ): { group: THREE.Group; halfLen: number; halfWidth: number } {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.15 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#bae6fd', roughness: 0.15, metalness: 0.25 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.85 });
    const headLightMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#facc15',
      emissiveIntensity: 1.4
    });
    const tailLightMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#dc2626',
      emissiveIntensity: 1.2
    });

    let len = 3.2;
    let width = 1.65;

    if (type === 'bus') {
      len = 5.6;
      width = 1.9;
      const hull = new THREE.Mesh(new THREE.BoxGeometry(len, 1.95, width), bodyMat);
      hull.position.y = 1.32;
      hull.castShadow = true;
      const win = new THREE.Mesh(new THREE.BoxGeometry(len - 0.35, 0.65, width + 0.04), glassMat);
      win.position.y = 1.65;
      group.add(hull, win);
    } else if (type === 'truck') {
      len = 4.6;
      width = 1.8;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.45, width), bodyMat);
      cab.position.set(1.45, 1.08, 0);
      cab.castShadow = true;
      const cargo = new THREE.Mesh(
        new THREE.BoxGeometry(2.9, 1.75, width + 0.06),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 })
      );
      cargo.position.set(-0.8, 1.25, 0);
      cargo.castShadow = true;
      const wind = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.6, width - 0.2), glassMat);
      wind.position.set(2.2, 1.35, 0);
      group.add(cab, cargo, wind);
    } else if (type === 'sports') {
      len = 3.4;
      width = 1.72;
      const base = new THREE.Mesh(new THREE.BoxGeometry(len, 0.65, width), bodyMat);
      base.position.y = 0.65;
      base.castShadow = true;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.48, width - 0.25), glassMat);
      cabin.position.set(-0.15, 1.15, 0);
      const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.1, width), bodyMat);
      spoiler.position.set(-1.55, 1.12, 0);
      group.add(base, cabin, spoiler);
    } else {
      len = 3.1;
      width = 1.65;
      const base = new THREE.Mesh(new THREE.BoxGeometry(len, 0.78, width), bodyMat);
      base.position.y = 0.72;
      base.castShadow = true;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.62, width - 0.2), bodyMat);
      cabin.position.set(-0.1, 1.35, 0);
      cabin.castShadow = true;
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.42, width - 0.16), glassMat);
      win.position.set(-0.1, 1.38, 0);
      group.add(base, cabin, win);
    }

    // 4 wheels
    const wheelX = len * 0.34;
    const wheelZ = width * 0.5;
    for (const wx of [-wheelX, wheelX]) {
      for (const wz of [-wheelZ, wheelZ]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12), wheelMat);
        w.rotation.x = Math.PI / 2;
        w.position.set(wx, 0.36, wz);
        group.add(w);
      }
    }

    // Headlights (+X front) & Taillights (-X rear)
    for (const lz of [-width * 0.32, width * 0.32]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.26), headLightMat);
      hl.position.set(len * 0.5 + 0.02, 0.75, lz);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.26), tailLightMat);
      tl.position.set(-len * 0.5 - 0.02, 0.75, lz);
      group.add(hl, tl);
    }

    return { group, halfLen: len * 0.5, halfWidth: width * 0.5 };
  }

  private spawnTraffic(): void {
    // 6 Bustling Lanes (3 cars per lane = 18 vehicles!)
    const lanes: {
      z: number;
      dir: 1 | -1;
      speed: number;
      types: ('car' | 'sports' | 'truck' | 'bus')[];
      colors: string[];
    }[] = [
      { z: 30.2, dir: 1, speed: 10.5, types: ['car', 'car', 'truck'], colors: ['#ef4444', '#facc15', '#3b82f6'] },
      { z: 34.2, dir: -1, speed: 12.8, types: ['sports', 'car', 'car'], colors: ['#ff70a6', '#22c55e', '#f97316'] },
      { z: 38.2, dir: 1, speed: 11.4, types: ['bus', 'car', 'sports'], colors: ['#fbbf24', '#9b5de5', '#38bdf8'] },
      // Express Lanes after the safe central median!
      { z: 45.4, dir: -1, speed: 15.2, types: ['sports', 'car', 'sports'], colors: ['#ef4444', '#2ec4b6', '#facc15'] },
      { z: 49.4, dir: 1, speed: 13.8, types: ['truck', 'sports', 'car'], colors: ['#3b82f6', '#ff595e', '#8ac926'] },
      { z: 53.4, dir: -1, speed: 16.5, types: ['sports', 'bus', 'sports'], colors: ['#a855f7', '#fb923c', '#38bdf8'] }
    ];

    const span = this.maxX - this.minX; // 44m
    for (const lane of lanes) {
      for (let i = 0; i < 3; i++) {
        const type = lane.types[i % lane.types.length];
        const color = lane.colors[i % lane.colors.length];
        const { group, halfLen, halfWidth } = this.createVehicleMesh(type, color);
        const startX = this.minX + ((i + 0.35) / 3) * span;
        group.position.set(startX, 0, lane.z);
        group.rotation.y = lane.dir > 0 ? 0 : Math.PI;
        this.scene.add(group);

        this.vehicles.push({
          group,
          x: startX,
          z: lane.z,
          dir: lane.dir,
          speed: lane.speed,
          halfLen,
          halfWidth
        });
      }
    }
  }

  public update(dt: number, character: WobblyCharacter): void {
    const charPos = character.getPosition();

    // 1. Move all 18 Vehicles continuously across the 6 lanes!
    for (const v of this.vehicles) {
      v.x += v.dir * v.speed * dt;
      if (v.dir > 0 && v.x > this.maxX + 2.5) {
        v.x = this.minX - 2.5;
      } else if (v.dir < 0 && v.x < this.minX - 2.5) {
        v.x = this.maxX + 2.5;
      }
      v.group.position.x = v.x;
    }

    // 2. Auto-reset back to Start Line shortly after getting hit by a car
    if (this.hitResetTimer > 0) {
      this.hitResetTimer -= dt;
      if (this.hitResetTimer <= 0) {
        character.resetToSpawn(new THREE.Vector3(67, 1.5, 25.5));
        this.challengeRunning = false;
        this.challengeTimer = 0;
      }
      return;
    }

    // 3. Challenge Start / Timer / Victory Logic
    const inHighwayX = charPos.x >= this.minX && charPos.x <= this.maxX;
    if (inHighwayX && charPos.z >= this.startZ && charPos.z < this.finishZ && charPos.y < 3.5) {
      if (!this.challengeRunning) {
        this.challengeRunning = true;
        this.challengeCompleted = false;
        this.challengeTimer = 0;
        this.callbacks.onMessage('🚦 VAI! Atravesse as 6 pistas bem rápido (Shift)!');
      }
      this.challengeTimer += dt;
    } else if (inHighwayX && charPos.z >= this.finishZ && this.challengeRunning && !this.challengeCompleted) {
      this.challengeCompleted = true;
      this.challengeRunning = false;
      const timeSec = this.challengeTimer;
      if (this.bestTime === null || timeSec < this.bestTime) {
        this.bestTime = timeSec;
      }
      const fastBonus = timeSec < 10.0;
      const reward = fastBonus ? 100 : 60;
      this.audio.playScore();
      this.callbacks.spawnConfetti(new THREE.Vector3(charPos.x, charPos.y + 1.5, charPos.z), 45);
      this.callbacks.onFinish(reward);
      this.callbacks.onMessage(
        `🏆 DESAFIO COMPLETO em ${timeSec.toFixed(1)}s! (+${reward} 🪙${fastBonus ? ' Bônus Relâmpago!' : ''})`
      );
    } else if (!inHighwayX || charPos.z < 24.5) {
      this.challengeRunning = false;
      this.challengeTimer = 0;
    }

    // 4. Car Collision Check!
    if (inHighwayX && charPos.y < 2.2 && !character.seatedOn) {
      for (const v of this.vehicles) {
        if (
          Math.abs(charPos.x - v.x) < v.halfLen + 0.42 &&
          Math.abs(charPos.z - v.z) < v.halfWidth + 0.35
        ) {
          this.audio.playImpact(1.0);
          const m = character.torsoBody.mass();
          character.triggerKnockdown(1.1);
          character.torsoBody.applyImpulse(
            { x: v.dir * 14.0 * m, y: 8.5 * m, z: -3.5 * m },
            true
          );
          this.hitResetTimer = 1.15;
          this.challengeRunning = false;
          this.callbacks.onMessage('🚗 BATEU! Voltando para a largada — tente mais rápido!');
          break;
        }
      }
    }
  }
}
