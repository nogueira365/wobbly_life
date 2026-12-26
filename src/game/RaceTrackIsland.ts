import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat } from './types';
import { COLLISION_GROUP_WORLD, WobblyCharacter, makeCollisionGroups } from './WobblyCharacter';

interface AiRacer {
  name: string;
  color: string;
  group: THREE.Group;
  laneOffset: number;
  baseSpeed: number;
  dist: number;
  finished: boolean;
  phase: number;
}

/**
 * Builds "🏁 Circuito de Corrida Wobbly" South of Island 5 (x ∈ [244, 324], z ∈ [33, 93]):
 * - Full 80m x 60m Asphalt Oval Race Track with red-white curbs, Checkered Start/Finish Arch & Grandstand!
 * - 4-Participant Live 2-Lap Race (3 AI Kart Racers + YOU!):
 *   - Hop into your Yellow Racing Kart (C / touch button) OR press F at the starting grid to start!
 *   - 3... 2... 1... VAI!! countdown -> Race 2 Laps -> Podium Rewards (+100 🪙 for 1st place!) + Confetti!
 */
export class RaceTrackIsland {
  public readonly centerX = 284;
  public readonly centerZ = 63;
  public readonly seats: RideSeat[] = [];

  private trackCurve!: THREE.CatmullRomCurve3;
  private trackLength = 1;
  private readonly totalLaps = 2;

  // 3 AI Racing Opponents
  private aiRacers: AiRacer[] = [];

  // Player's Drivable Racing Kart (4th participant!)
  private readonly kartStartPos = new THREE.Vector3(280, 0.0, 46.2);
  private kartGroup!: THREE.Group;
  private kartPos = new THREE.Vector3(280, 0.0, 46.2);
  private kartYaw = Math.PI / 2; // facing East (+X) along the North straight!
  private kartSpeed = 0;
  private kartVel = new THREE.Vector3();
  private kartWheels: THREE.Mesh[] = [];

  // Race State Machine
  private raceState: 'idle' | 'countdown' | 'racing' | 'finished' = 'idle';
  private countdownTimer = 0;
  private lastCountdownSec = 4;
  private playerLap = 1;
  private playerCheckpoint = 0; // 0 -> 1 (East) -> 2 (South) -> 3 (West) -> Finish!
  private finishOrderCount = 0;
  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager,
    private readonly helpers: WorldBuilderHelpers,
    private readonly spawnConfetti: (origin: THREE.Vector3, count?: number) => void,
    private readonly onMessage: (msg: string) => void,
    private readonly onReward: (coins: number) => void
  ) {
    this.buildRaceBridge();
    this.buildTrackIslandAndCircuit();
    this.buildStartArchPodiumAndStands();
    this.buildFourParticipantsAndKart();
  }

  private buildRaceBridge(): void {
    // Wide Racing Access Bridge from Island 5 South (x = 272, z = 25) -> Race Track North (z = 33)
    this.helpers.addStaticBox(272, 0.08, 29.0, 3.4, 0.14, 4.4, '#475569');
    for (const sx of [-3.3, 3.3]) {
      this.helpers.addStaticBox(272 + sx, 0.78, 29.0, 0.14, 0.38, 4.4, '#ef4444');
    }
  }

  private buildTrackIslandAndCircuit(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    // 80m x 60m Race Track Island Ground (x: 244..324, z: 33..93)
    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, -1.0, cz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(40, 1.0, 30)
        .setFriction(0.88)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const grass = new THREE.Mesh(
      new THREE.BoxGeometry(80, 2, 60),
      new THREE.MeshStandardMaterial({ color: '#4d7c0f', roughness: 0.9 })
    );
    grass.position.set(cx, -1, cz);
    grass.receiveShadow = true;
    this.scene.add(grass);

    // Closed Oval Racing Spline (clockwise: North straight +X -> East curve +Z -> South straight -X -> West curve -Z)
    const pts = [
      new THREE.Vector3(284, 0.06, 44), // Start/Finish North Straight
      new THREE.Vector3(306, 0.06, 44),
      new THREE.Vector3(315, 0.06, 53),
      new THREE.Vector3(315, 0.06, 73), // East Curve
      new THREE.Vector3(306, 0.06, 82),
      new THREE.Vector3(284, 0.06, 82), // South Straight
      new THREE.Vector3(262, 0.06, 82),
      new THREE.Vector3(253, 0.06, 73), // West Curve
      new THREE.Vector3(253, 0.06, 53),
      new THREE.Vector3(262, 0.06, 44)
    ];
    this.trackCurve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.45);
    this.trackLength = this.trackCurve.getLength();

    // Render sleek asphalt road segments & red/white curbs around the oval!
    const asphaltMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.84 });
    const redMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.5 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 });

    const segs = 76;
    const segLen = this.trackLength / segs + 0.55;
    for (let i = 0; i < segs; i++) {
      const u = i / segs;
      const p = this.trackCurve.getPointAt(u);
      const t = this.trackCurve.getTangentAt(u).normalize();
      const yaw = Math.atan2(t.x, t.z);

      const roadSeg = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.08, segLen), asphaltMat);
      roadSeg.position.set(p.x, 0.04, p.z);
      roadSeg.rotation.y = yaw;
      roadSeg.receiveShadow = true;
      this.scene.add(roadSeg);

      // Alternating red & white F1 curbs along inner & outer edges!
      const right = new THREE.Vector3(t.z, 0, -t.x).normalize();
      const curbMat = i % 2 === 0 ? redMat : whiteMat;
      for (const side of [-5.6, 5.6]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.14, segLen), curbMat);
        curb.position.set(p.x + right.x * side, 0.07, p.z + right.z * side);
        curb.rotation.y = yaw;
        this.scene.add(curb);
      }
    }

    // Perimeter outer safety walls (open North at x ∈ [268.5, 275.5], z = 33.6)
    const wallColor = '#e2e8f0';
    this.helpers.addStaticBox(cx, 0.7, 92.4, 39.4, 0.7, 0.2, wallColor);
    this.helpers.addStaticBox(244.6, 0.7, cz, 0.2, 0.7, 29.4, wallColor);
    this.helpers.addStaticBox(323.4, 0.7, cz, 0.2, 0.7, 29.4, wallColor);
    this.helpers.addStaticBox(256.5, 0.7, 33.6, 12.0, 0.7, 0.2, wallColor);
    this.helpers.addStaticBox(299.5, 0.7, 33.6, 23.8, 0.7, 0.2, wallColor);
  }

  private buildStartArchPodiumAndStands(): void {
    // Checkered Start / Finish Arch across the North Straight at (284, 0, 44)!
    const sx = 284;
    const sz = 44;
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff' });
    const blackMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });

    for (const pz of [sz - 6.2, sz + 6.2]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.7, 6.2, 0.7), pillarMat);
      post.position.set(sx, 3.1, pz);
      post.castShadow = true;
      this.scene.add(post);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.35, 13.4), blackMat);
    header.position.set(sx, 6.2, sz);
    this.scene.add(header);

    // Checkered Finish Line painted across asphalt!
    for (let i = 0; i < 10; i++) {
      const sq = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.09, 1.05),
        i % 2 === 0 ? whiteMat : blackMat
      );
      sq.position.set(sx, 0.055, sz - 4.7 + i * 1.05);
      this.scene.add(sq);
    }

    // Winners Podium in the Infield (284, 0, 63) — 1st (Gold), 2nd (Silver), 3rd (Bronze)!
    this.helpers.addStaticBox(284, 0.85, 63, 1.4, 0.85, 1.4, '#facc15');
    this.helpers.addStaticBox(281, 0.55, 63, 1.3, 0.55, 1.4, '#cbd5e1');
    this.helpers.addStaticBox(287, 0.38, 63, 1.3, 0.38, 1.4, '#d97706');

    // Racing Grandstand in the South-Center Infield with cheering fans!
    for (let tier = 0; tier < 3; tier++) {
      this.helpers.addStaticBox(284, 0.4 + tier * 0.6, 54.5 + tier * 1.4, 10, 0.4 + tier * 0.6, 0.65, '#64748b');
    }
  }

  private createKartMesh(colorHex: string, includeDriver: boolean, outWheels?: THREE.Mesh[]): THREE.Group {
    const g = new THREE.Group();
    const paintMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.25, metalness: 0.3 });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 });
    const seatMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 });

    // Forward is +Z in local kart coordinates
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.45, 2.65), paintMat);
    body.position.y = 0.42;
    body.castShadow = true;
    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.36, 0.85), paintMat);
    nose.position.set(0, 0.38, 1.6);
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 0.36), paintMat);
    spoiler.position.set(0, 0.92, -1.22);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.6, 0.55), seatMat);
    seat.position.set(0, 0.72, -0.35);
    g.add(body, nose, spoiler, seat);

    for (const wx of [-0.82, 0.82]) {
      for (const wz of [-0.95, 0.95]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.26, 12), tireMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, 0.32, wz);
        g.add(w);
        if (outWheels) outWheels.push(w);
      }
    }

    if (includeDriver) {
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.35), paintMat);
      torso.position.set(0, 1.05, -0.15);
      const helmet = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.2 })
      );
      helmet.position.set(0, 1.52, -0.15);
      g.add(torso, helmet);
    }

    return g;
  }

  private buildFourParticipantsAndKart(): void {
    // 3 AI Kart Participants lined up on the Starting Grid!
    const aiSpecs = [
      { name: '🔴 Piloto Vermelho', color: '#ef4444', lane: -3.2, speed: 16.5 },
      { name: '🔵 Piloto Azul', color: '#2563eb', lane: -1.1, speed: 18.2 },
      { name: '🟢 Piloto Verde', color: '#16a34a', lane: 1.1, speed: 15.2 }
    ];

    aiSpecs.forEach((sp, i) => {
      const g = this.createKartMesh(sp.color, true);
      this.scene.add(g);
      this.aiRacers.push({
        name: sp.name,
        color: sp.color,
        group: g,
        laneOffset: sp.lane,
        baseSpeed: sp.speed,
        dist: this.trackLength - 4.5,
        finished: false,
        phase: i * 1.4
      });
    });

    // 4th Participant: YOUR Drivable Yellow Racing Kart!
    this.kartGroup = this.createKartMesh('#facc15', false, this.kartWheels);
    this.kartGroup.position.copy(this.kartPos);
    this.kartGroup.rotation.y = this.kartYaw;
    this.scene.add(this.kartGroup);

    this.seats.push({
      id: 'race-player-kart',
      kind: 'carousel',
      label: 'Kart da Corrida 🏎️',
      actionHint: 'WASD: Dirigir | Shift: TURBO! | C ou Espaço: Sair',
      maxInteractDist: 4.2,
      dismountBoost: 5.0,
      onEnter: () => {
        this.audio.playBounce();
        if (this.raceState === 'idle' || this.raceState === 'finished') {
          this.startRace();
        }
      },
      onExit: () => {
        this.kartSpeed *= 0.2;
        this.kartVel.set(0, 0, 0);
      },
      onControl: (forward, right, sprint, dt) => {
        // Freeze kart on grid during 3-2-1 countdown!
        if (this.raceState === 'countdown') {
          this.kartSpeed = 0;
          this.kartVel.set(0, 0, 0);
          return false;
        }
        const maxSpd = sprint ? 25.5 : 18.0;
        if (Math.abs(forward) > 0.1) {
          this.kartSpeed = THREE.MathUtils.lerp(this.kartSpeed, forward * maxSpd, Math.min(1, dt * 7.5));
        } else {
          this.kartSpeed *= Math.pow(0.9, dt * 60);
        }
        if (Math.abs(this.kartSpeed) > 0.4) {
          const dirSign = this.kartSpeed >= 0 ? 1 : -1;
          this.kartYaw -= right * 2.35 * dirSign * dt;
        }
        const prev = this.kartPos.clone();
        this.kartPos.x = THREE.MathUtils.clamp(this.kartPos.x + Math.sin(this.kartYaw) * this.kartSpeed * dt, 246, 322);
        this.kartPos.z = THREE.MathUtils.clamp(this.kartPos.z + Math.cos(this.kartYaw) * this.kartSpeed * dt, 35, 91);
        if (dt > 0.0001) {
          this.kartVel.copy(this.kartPos).sub(prev).divideScalar(dt);
        }
        for (const w of this.kartWheels) {
          w.rotation.x += this.kartSpeed * dt * 2.8;
        }
        return false;
      },
      getPose: (outPos, outQuat, outVel) => {
        outPos.set(this.kartPos.x, this.kartPos.y + 0.95, this.kartPos.z);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.kartYaw);
        outVel.copy(this.kartVel);
      }
    });

    this.resetGridPositions();
  }

  private resetGridPositions(): void {
    this.kartPos.copy(this.kartStartPos);
    this.kartYaw = Math.PI / 2;
    this.kartSpeed = 0;
    for (const ai of this.aiRacers) {
      ai.dist = this.trackLength - 4.0;
      ai.finished = false;
      this.placeAiAtDist(ai);
    }
  }

  private placeAiAtDist(ai: AiRacer): void {
    const wrapped = ((ai.dist % this.trackLength) + this.trackLength) % this.trackLength;
    const u = wrapped / this.trackLength;
    const p = this.trackCurve.getPointAt(u);
    const t = this.trackCurve.getTangentAt(u).normalize();
    const right = new THREE.Vector3(t.z, 0, -t.x).normalize();
    ai.group.position.set(p.x + right.x * ai.laneOffset, 0, p.z + right.z * ai.laneOffset);
    ai.group.rotation.y = Math.atan2(t.x, t.z);
  }

  public canStartRaceAt(pos: THREE.Vector3): boolean {
    if (this.raceState === 'countdown' || this.raceState === 'racing') return false;
    return Math.hypot(pos.x - 282, pos.z - 44) < 12.0;
  }

  public startRace(): void {
    this.resetGridPositions();
    this.raceState = 'countdown';
    this.countdownTimer = 3.2;
    this.lastCountdownSec = 4;
    this.playerLap = 1;
    this.playerCheckpoint = 0;
    this.finishOrderCount = 0;
    this.onMessage('🏁 CORRIDA COM 4 PARTICIPANTES! Prepare-se na largada...');
  }

  public update(dt: number, character: WobblyCharacter): void {
    this.elapsed += dt;

    // Sync player kart mesh
    if (this.kartGroup) {
      this.kartGroup.position.copy(this.kartPos);
      this.kartGroup.rotation.y = this.kartYaw;
    }

    if (this.raceState === 'countdown') {
      this.countdownTimer -= dt;
      const sec = Math.ceil(this.countdownTimer);
      if (sec < this.lastCountdownSec && sec >= 1) {
        this.lastCountdownSec = sec;
        this.audio.playBounce();
        this.onMessage(`🚦 ${sec}...`);
      }
      if (this.countdownTimer <= 0) {
        this.raceState = 'racing';
        this.audio.playScore();
        this.onMessage('🏁 VAI!! Complete 2 voltas no circuito (use Shift para TURBO!)');
      }
      return;
    }

    if (this.raceState !== 'racing') return;

    // 1. Advance all 3 AI Racers!
    const totalRaceDist = this.trackLength * this.totalLaps;
    for (const ai of this.aiRacers) {
      if (ai.finished) continue;
      const waveSpeed = ai.baseSpeed + Math.sin(this.elapsed * 1.4 + ai.phase) * 1.8;
      ai.dist += waveSpeed * dt;
      if (ai.dist >= totalRaceDist + this.trackLength - 4.0) {
        ai.finished = true;
        this.finishOrderCount++;
      }
      this.placeAiAtDist(ai);
    }

    // 2. Track Player's Checkpoints & Laps (works whether driving Kart OR running on foot!)
    const pPos = character.getPosition();
    if (this.playerCheckpoint === 0 && pPos.x > 304 && pPos.z > 50) {
      this.playerCheckpoint = 1; // Passed East Curve!
    } else if (this.playerCheckpoint === 1 && pPos.z > 74 && pPos.x < 292) {
      this.playerCheckpoint = 2; // Passed South Straight!
    } else if (this.playerCheckpoint === 2 && pPos.x < 264 && pPos.z < 70) {
      this.playerCheckpoint = 3; // Passed West Curve!
    } else if (this.playerCheckpoint === 3 && pPos.x > 283 && pPos.z < 52) {
      // Crossed Checkered Finish Line!
      this.playerCheckpoint = 0;
      if (this.playerLap < this.totalLaps) {
        this.playerLap++;
        this.audio.playBounce();
        const place = this.finishOrderCount + 1;
        this.onMessage(`🏁 Volta ${this.playerLap}/${this.totalLaps}! Acelere!`);
        void place;
      } else {
        // FINISHED THE RACE!!
        this.raceState = 'finished';
        const playerPlace = Math.min(4, this.finishOrderCount + 1);
        const rewards = [100, 60, 35, 15];
        const medals = ['🏆 1º LUGAR (CAMPEÃO!)', '🥈 2º LUGAR!', '🥉 3º LUGAR!', '🏁 4º LUGAR!'];
        const reward = rewards[playerPlace - 1];
        this.audio.playScore();
        this.spawnConfetti(pPos.clone().add(new THREE.Vector3(0, 1.5, 0)), playerPlace === 1 ? 45 : 22);
        this.onReward(reward);
        this.onMessage(`${medals[playerPlace - 1]} Corrida encerrada! (+${reward} 🪙)`);
      }
    }
  }
}
