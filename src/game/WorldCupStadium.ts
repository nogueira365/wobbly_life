import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat } from './types';
import {
  COLLISION_GROUP_PROP,
  COLLISION_GROUP_WORLD,
  WobblyCharacter,
  makeCollisionGroups
} from './WobblyCharacter';

interface MatchPlayer {
  team: 'brazil' | 'argentina';
  role: 'gk' | 'field';
  group: THREE.Group;
  pos: THREE.Vector3;
  homePos: THREE.Vector3;
  yaw: number;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  kickCooldown: number;
  phase: number;
}

interface SpectatorSeat {
  x: number;
  y: number;
  z: number;
  yaw: number;
  phase: number;
}

/**
 * Builds "🏟️ Estádio da Copa do Mundo" North of the Shopping Mall (x ∈ [-38, 38], z ∈ [-114, -62]):
 * - Playable 46m x 28m World Cup Soccer Field with real physics soccer ball, goal detection, confetti & score!
 * - 10 Animated World Cup Players (5 🇧🇷 Brasil vs 5 🇦🇷 Argentina) actively chasing, passing & shooting the ball!
 * - Massive 4-Tier Stadium Bleachers packed with 144 Seated Cheering Spectators (InstancedMesh = 0 lag!)
 * - Giant Golden World Cup Trophy, Stadium Floodlight Towers & VIP Sittable Bench Seats (C)!
 */
export class WorldCupStadium {
  public readonly centerX = 0;
  public readonly centerZ = -88;
  public readonly seats: RideSeat[] = [];

  // Playable Physics Soccer Ball
  private ballBody!: RAPIER.RigidBody;
  private ballMesh!: THREE.Mesh;
  private goalResetTimer = 0;
  private scoreBrazil = 0;
  private scoreArgentina = 0;
  private crowdCheerTimer = 0;

  // Live Match Players
  private players: MatchPlayer[] = [];

  // 144 Seated Spectators rendered via InstancedMesh (super fast!)
  private specBodyInst!: THREE.InstancedMesh;
  private specHeadInst!: THREE.InstancedMesh;
  private specSeats: SpectatorSeat[] = [];
  private dummy = new THREE.Object3D();

  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager,
    private readonly helpers: WorldBuilderHelpers,
    private readonly spawnConfetti: (origin: THREE.Vector3, count?: number) => void,
    private readonly onMessage: (msg: string) => void
  ) {
    this.buildStadiumBridge();
    this.buildStadiumBaseAndPitch();
    this.buildGoalsAndTrophy();
    this.buildBleachersAnd144Spectators();
    this.buildFloodlightTowers();
    this.spawnSoccerBall();
    this.spawnWorldCupPlayers();
  }

  private buildStadiumBridge(): void {
    // Grand World Cup Avenue Bridge from Shopping Mall North-East (x = 18.5, z = -54) -> Stadium (z = -62)
    this.helpers.addStaticBox(18.5, 0.08, -58.0, 3.2, 0.14, 4.4, '#e2e8f0');
    for (const sx of [-3.1, 3.1]) {
      this.helpers.addStaticBox(18.5 + sx, 0.78, -58.0, 0.14, 0.38, 4.4, '#16a34a');
    }
  }

  private buildStadiumBaseAndPitch(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    // 76m x 52m Stadium Island Ground (x: -38..38, z: -114..-62)
    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, -1.0, cz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(38, 1.0, 26)
        .setFriction(0.82)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const concrete = new THREE.Mesh(
      new THREE.BoxGeometry(76, 2, 52),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.85 })
    );
    concrete.position.set(cx, -1, cz);
    concrete.receiveShadow = true;
    this.scene.add(concrete);

    // Lush Striped World Cup Grass Pitch (46m x 28m, x: -23..23, z: -102..-74)
    const darkGrass = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.82 });
    const lightGrass = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.82 });
    for (let i = 0; i < 10; i++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.06, 28), i % 2 === 0 ? darkGrass : lightGrass);
      strip.position.set(-20.7 + i * 4.6, 0.03, cz);
      strip.receiveShadow = true;
      this.scene.add(strip);
    }

    // Crisp White Pitch Markings
    const lineMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 });
    const addLine = (x: number, z: number, w: number, d: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), lineMat);
      m.position.set(x, 0.04, z);
      this.scene.add(m);
    };
    addLine(0, cz - 13.8, 46, 0.24); // North touchline
    addLine(0, cz + 13.8, 46, 0.24); // South touchline
    addLine(-22.9, cz, 0.24, 27.8); // West goal line
    addLine(22.9, cz, 0.24, 27.8); // East goal line
    addLine(0, cz, 0.24, 27.8); // Halfway line
    // Penalty boxes
    for (const side of [-1, 1]) {
      addLine(side * 16.5, cz, 0.22, 13.0);
      addLine(side * 19.7, cz - 6.5, 6.4, 0.22);
      addLine(side * 19.7, cz + 6.5, 6.4, 0.22);
    }
    // Center circle ring
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.1, 4.35, 32), lineMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.085, cz);
    this.scene.add(ring);

    // Low Advertising Boards along West & East ends (keeps the ball inside the stadium!)
    this.helpers.addStaticBox(-27.5, 0.65, cz - 9.0, 0.25, 0.65, 6.5, '#1d4ed8');
    this.helpers.addStaticBox(-27.5, 0.65, cz + 9.0, 0.25, 0.65, 6.5, '#1d4ed8');
    this.helpers.addStaticBox(27.5, 0.65, cz - 9.0, 0.25, 0.65, 6.5, '#1d4ed8');
    this.helpers.addStaticBox(27.5, 0.65, cz + 9.0, 0.25, 0.65, 6.5, '#1d4ed8');
  }

  private buildGoalsAndTrophy(): void {
    const cz = this.centerZ;
    const postMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 });
    const netMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.9,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide
    });

    for (const side of [-1, 1]) {
      const gx = side * 23.0;
      const backX = side * 25.4;

      // Posts & Crossbar
      for (const gz of [cz - 3.6, cz + 3.6]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.0, 10), postMat);
        post.position.set(gx, 1.5, gz);
        post.castShadow = true;
        this.scene.add(post);
      }
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 7.4, 10), postMat);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(gx, 3.0, cz);
      bar.castShadow = true;
      this.scene.add(bar);

      // Goal Net Visuals + Back/Side Colliders so the ball catches cleanly inside the net!
      const backNet = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 3.0), netMat);
      backNet.rotation.y = Math.PI / 2;
      backNet.position.set(backX, 1.5, cz);
      const topNet = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 7.2), netMat);
      topNet.rotation.x = Math.PI / 2;
      topNet.position.set((gx + backX) * 0.5, 3.0, cz);
      this.scene.add(backNet, topNet);

      this.helpers.addStaticBox(backX + side * 0.15, 1.5, cz, 0.15, 1.5, 3.7, '#e2e8f0');
    }

    // Giant Golden World Cup Trophy Monument outside South-East entrance (27, 0, -68)!
    const goldMat = new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.65, roughness: 0.25 });
    const baseMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.5 });
    const tBase = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.7, 1.2, 14), baseMat);
    tBase.position.set(28, 0.6, -68);
    const tStem = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.0, 2.2, 12), goldMat);
    tStem.position.set(28, 2.3, -68);
    const tGlobe = new THREE.Mesh(new THREE.SphereGeometry(1.15, 16, 14), goldMat);
    tGlobe.position.set(28, 4.1, -68);
    tGlobe.castShadow = true;
    this.scene.add(tBase, tStem, tGlobe);
  }

  private buildBleachersAnd144Spectators(): void {
    const cz = this.centerZ;
    const stepColor = '#64748b';

    // 4-Tier Concrete Stadium Grandstands along North (z = -104..-112) & South (z = -72..-64, open at x ∈ [14, 23]!)
    for (let tier = 0; tier < 4; tier++) {
      const yH = 0.6 + tier * 0.95;
      const zNorth = cz - 15.8 - tier * 1.9;
      const zSouth = cz + 15.8 + tier * 1.9;

      // North full stand (52m wide!)
      this.helpers.addStaticBox(0, yH * 0.5, zNorth, 26.0, yH * 0.5, 0.95, stepColor);
      // South stand split cleanly around entrance tunnel (x = 18.5)!
      this.helpers.addStaticBox(-6.0, yH * 0.5, zSouth, 19.5, yH * 0.5, 0.95, stepColor);

      // Populate seated spectators along North & South stands!
      for (let sx = -23; sx <= 23; sx += 2.15) {
        this.specSeats.push({
          x: sx,
          y: yH,
          z: zNorth,
          yaw: 0,
          phase: sx * 0.35 + tier * 1.1
        });
      }
      for (let sx = -23; sx <= 11.5; sx += 2.25) {
        this.specSeats.push({
          x: sx,
          y: yH,
          z: zSouth,
          yaw: Math.PI,
          phase: sx * 0.4 + tier * 1.5
        });
      }
    }

    // Render ALL seated spectators in just 2 InstancedMeshes (144+ cheering fans at 60 FPS!)
    const count = this.specSeats.length;
    const bodyGeo = new THREE.BoxGeometry(0.55, 0.72, 0.42);
    const headGeo = new THREE.SphereGeometry(0.26, 8, 8);
    const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.65 });
    const headMat = new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.65 });

    this.specBodyInst = new THREE.InstancedMesh(bodyGeo, bodyMat, count);
    this.specHeadInst = new THREE.InstancedMesh(headGeo, headMat, count);

    const jerseyPalette = ['#facc15', '#16a34a', '#38bdf8', '#ffffff', '#ef4444', '#f97316', '#2563eb'];
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      c.set(jerseyPalette[i % jerseyPalette.length]);
      this.specBodyInst.setColorAt(i, c);
    }
    if (this.specBodyInst.instanceColor) this.specBodyInst.instanceColor.needsUpdate = true;

    this.scene.add(this.specBodyInst, this.specHeadInst);

    // 2 VIP Sittable Bench Seats on the sideline so you can watch the World Cup too (C)!
    for (const bx of [-5.5, 5.5]) {
      const bz = cz + 14.8;
      this.helpers.addStaticBox(bx, 0.34, bz, 1.4, 0.34, 0.42, '#facc15');
      this.seats.push({
        id: `stadium-vip-${bx}`,
        kind: 'stool',
        label: 'Arquibancada VIP da Copa 🏆',
        actionHint: 'Assistindo à Final da Copa do Mundo! | C ou Espaço: Levantar',
        maxInteractDist: 2.8,
        dismountBoost: 5.5,
        getPose: (outPos, outQuat, outVel) => {
          outPos.set(bx, 0.86, bz);
          outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
          outVel.set(0, 0, 0);
        }
      });
    }
  }

  private buildFloodlightTowers(): void {
    const cz = this.centerZ;
    const poleMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.5, roughness: 0.4 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: '#fef9c3',
      emissive: '#fef08a',
      emissiveIntensity: 1.5
    });

    for (const [fx, fz] of [
      [-33, cz - 21],
      [33, cz - 21],
      [-33, cz + 21],
      [33, cz + 21]
    ]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 16, 8), poleMat);
      pole.position.set(fx, 8, fz);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.8, 0.4), glowMat);
      panel.position.set(fx, 16.2, fz);
      panel.lookAt(0, 0, cz);
      this.scene.add(pole, panel);
    }
  }

  private spawnSoccerBall(): void {
    const radius = 0.58;
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(0, 1.2, this.centerZ)
      .setLinearDamping(0.45)
      .setAngularDamping(0.5);
    this.ballBody = this.world.createRigidBody(bodyDesc);
    this.world.createCollider(
      RAPIER.ColliderDesc.ball(radius)
        .setDensity(0.55)
        .setRestitution(0.68)
        .setFriction(0.45)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_PROP, 0xffff)),
      this.ballBody
    );

    this.ballMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(radius, 1),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 })
    );
    this.ballMesh.castShadow = true;
    // Black soccer patches
    const patchMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5 });
    for (const [px, py, pz] of [
      [0, radius * 0.85, 0],
      [0, -radius * 0.85, 0],
      [radius * 0.85, 0, 0],
      [-radius * 0.85, 0, 0],
      [0, 0, radius * 0.85],
      [0, 0, -radius * 0.85]
    ]) {
      const patch = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), patchMat);
      patch.position.set(px, py, pz);
      this.ballMesh.add(patch);
    }
    this.scene.add(this.ballMesh);
  }

  private spawnWorldCupPlayers(): void {
    const cz = this.centerZ;
    const configs: { team: 'brazil' | 'argentina'; role: 'gk' | 'field'; x: number; z: number }[] = [
      // 🇧🇷 BRASIL (defends West goal x = -23, attacks East goal x = +23)
      { team: 'brazil', role: 'gk', x: -21.5, z: cz },
      { team: 'brazil', role: 'field', x: -12, z: cz - 6 },
      { team: 'brazil', role: 'field', x: -12, z: cz + 6 },
      { team: 'brazil', role: 'field', x: -4.5, z: cz - 3 },
      { team: 'brazil', role: 'field', x: -4.5, z: cz + 4 },
      // 🇦🇷 ARGENTINA (defends East goal x = +23, attacks West goal x = -23)
      { team: 'argentina', role: 'gk', x: 21.5, z: cz },
      { team: 'argentina', role: 'field', x: 12, z: cz - 6 },
      { team: 'argentina', role: 'field', x: 12, z: cz + 6 },
      { team: 'argentina', role: 'field', x: 4.5, z: cz - 4 },
      { team: 'argentina', role: 'field', x: 4.5, z: cz + 3 }
    ];

    configs.forEach((cfg, idx) => {
      const g = new THREE.Group();
      const jerseyColor =
        cfg.role === 'gk'
          ? cfg.team === 'brazil'
            ? '#15803d'
            : '#f97316'
          : cfg.team === 'brazil'
            ? '#facc15'
            : '#38bdf8';
      const shortsColor = cfg.team === 'brazil' ? '#1d4ed8' : '#0f172a';

      const torso = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.78, 0.38),
        new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.55 })
      );
      torso.position.y = 1.05;
      torso.castShadow = true;

      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 10, 8),
        new THREE.MeshStandardMaterial({ color: idx % 2 === 0 ? '#f1c27d' : '#fde68a' })
      );
      head.position.y = 1.68;

      const legMat = new THREE.MeshStandardMaterial({ color: shortsColor, roughness: 0.7 });
      const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.65, 8), legMat);
      legL.position.set(-0.15, 0.34, 0);
      const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.65, 8), legMat);
      legR.position.set(0.15, 0.34, 0);

      g.add(torso, head, legL, legR);
      g.position.set(cfg.x, 0, cfg.z);
      this.scene.add(g);

      this.players.push({
        team: cfg.team,
        role: cfg.role,
        group: g,
        pos: new THREE.Vector3(cfg.x, 0, cfg.z),
        homePos: new THREE.Vector3(cfg.x, 0, cfg.z),
        yaw: cfg.team === 'brazil' ? Math.PI / 2 : -Math.PI / 2,
        legL,
        legR,
        kickCooldown: 0,
        phase: idx * 0.9
      });
    });
  }

  private resetBallToKickoff(): void {
    this.ballBody.setTranslation({ x: 0, y: 1.0, z: this.centerZ }, true);
    this.ballBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.ballBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  public update(dt: number, character: WobblyCharacter): void {
    this.elapsed += dt;
    const cz = this.centerZ;

    // 1. Sync soccer ball mesh + gentle kick when the player runs into the ball!
    const bp = this.ballBody.translation();
    const br = this.ballBody.rotation();
    this.ballMesh.position.set(bp.x, bp.y, bp.z);
    this.ballMesh.quaternion.set(br.x, br.y, br.z, br.w);

    const charPos = character.getPosition();
    const distPlayerBall = Math.hypot(charPos.x - bp.x, charPos.z - bp.z);
    if (distPlayerBall < 1.35 && Math.abs(charPos.y - bp.y) < 1.6 && this.goalResetTimer <= 0) {
      // Smooth responsive dribbling / kicking toward where you run!
      const dx = bp.x - charPos.x;
      const dz = bp.z - charPos.z;
      const len = Math.max(0.05, Math.hypot(dx, dz));
      const kickPower = 11.5;
      this.ballBody.setLinvel(
        { x: (dx / len) * kickPower, y: 2.2, z: (dz / len) * kickPower },
        true
      );
    }

    // Keep ball inside pitch bounds (bounce off touchlines if knocked too far)
    if (bp.y < -2 || Math.abs(bp.x) > 29 || Math.abs(bp.z - cz) > 16.5) {
      this.resetBallToKickoff();
    }

    // 2. Goal Detection!
    if (this.goalResetTimer > 0) {
      this.goalResetTimer -= dt;
      if (this.goalResetTimer <= 0) {
        this.resetBallToKickoff();
      }
    } else if (Math.abs(bp.z - cz) < 3.55 && bp.y < 3.1) {
      if (bp.x > 23.1) {
        this.scoreBrazil++;
        this.goalResetTimer = 2.4;
        this.crowdCheerTimer = 4.0;
        this.audio.playScore();
        this.spawnConfetti(new THREE.Vector3(23, 2.5, cz), 38);
        this.onMessage(`⚽ GOOOOOL DO BRASIL! 🇧🇷 ${this.scoreBrazil} x ${this.scoreArgentina} 🇦🇷`);
      } else if (bp.x < -23.1) {
        this.scoreArgentina++;
        this.goalResetTimer = 2.4;
        this.crowdCheerTimer = 4.0;
        this.audio.playScore();
        this.spawnConfetti(new THREE.Vector3(-23, 2.5, cz), 38);
        this.onMessage(`⚽ GOOOOOL DA ARGENTINA! 🇧🇷 ${this.scoreBrazil} x ${this.scoreArgentina} 🇦🇷`);
      }
    }

    // 3. Animate the 10 World Cup Players playing live!
    // Pick closest field player on each team to actively chase the ball
    let closestBr: MatchPlayer | null = null;
    let closestBrD = Infinity;
    let closestAr: MatchPlayer | null = null;
    let closestArD = Infinity;
    for (const p of this.players) {
      if (p.role !== 'field') continue;
      const d = Math.hypot(p.pos.x - bp.x, p.pos.z - bp.z);
      if (p.team === 'brazil' && d < closestBrD) {
        closestBrD = d;
        closestBr = p;
      }
      if (p.team === 'argentina' && d < closestArD) {
        closestArD = d;
        closestAr = p;
      }
    }

    for (const p of this.players) {
      if (p.kickCooldown > 0) p.kickCooldown -= dt;
      let targetX = p.homePos.x;
      let targetZ = p.homePos.z;
      let speed = 4.2;

      if (p.role === 'gk') {
        targetX = p.homePos.x;
        targetZ = THREE.MathUtils.clamp(bp.z, cz - 3.1, cz + 3.1);
        speed = 5.4;
      } else if (p === closestBr || p === closestAr) {
        targetX = bp.x;
        targetZ = bp.z;
        speed = 6.2;
      } else {
        // Support players drift dynamically with the ball
        targetX = THREE.MathUtils.clamp(p.homePos.x + bp.x * 0.35, -20, 20);
        targetZ = THREE.MathUtils.clamp(p.homePos.z + (bp.z - cz) * 0.3, cz - 12, cz + 12);
      }

      const dx = targetX - p.pos.x;
      const dz = targetZ - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.25) {
        const move = Math.min(d, speed * dt);
        p.pos.x += (dx / d) * move;
        p.pos.z += (dz / d) * move;
        p.yaw = Math.atan2(dx, dz);
        const stride = Math.sin(this.elapsed * 11 + p.phase) * 0.55;
        p.legL.rotation.x = stride;
        p.legR.rotation.x = -stride;
      } else {
        p.legL.rotation.x = 0;
        p.legR.rotation.x = 0;
      }

      // Kick ball toward opponent's goal when close!
      const distToBall = Math.hypot(p.pos.x - bp.x, p.pos.z - bp.z);
      if (distToBall < 1.25 && p.kickCooldown <= 0 && this.goalResetTimer <= 0) {
        p.kickCooldown = 1.4;
        const goalX = p.team === 'brazil' ? 23.5 : -23.5;
        const goalZ = cz + (Math.random() - 0.5) * 5.2;
        const kx = goalX - bp.x;
        const kz = goalZ - bp.z;
        const kLen = Math.max(0.1, Math.hypot(kx, kz));
        const power = p.role === 'gk' ? 14.5 : 10.5;
        this.ballBody.setLinvel({ x: (kx / kLen) * power, y: 2.6, z: (kz / kLen) * power }, true);
      }

      p.group.position.set(p.pos.x, 0, p.pos.z);
      p.group.rotation.y = p.yaw;
    }

    // 4. Update 144 Seated Spectators cheering in the stadium stands!
    if (this.crowdCheerTimer > 0) this.crowdCheerTimer = Math.max(0, this.crowdCheerTimer - dt);
    const cheerAmp = this.crowdCheerTimer > 0 ? 0.34 : 0.06;
    const cheerSpeed = this.crowdCheerTimer > 0 ? 11.0 : 2.8;

    for (let i = 0; i < this.specSeats.length; i++) {
      const s = this.specSeats[i];
      const jump = Math.abs(Math.sin(this.elapsed * cheerSpeed + s.phase)) * cheerAmp;

      this.dummy.position.set(s.x, s.y + 0.36 + jump, s.z);
      this.dummy.rotation.set(0, s.yaw, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.specBodyInst.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(s.x, s.y + 0.94 + jump, s.z);
      this.dummy.updateMatrix();
      this.specHeadInst.setMatrixAt(i, this.dummy.matrix);
    }
    this.specBodyInst.instanceMatrix.needsUpdate = true;
    this.specHeadInst.instanceMatrix.needsUpdate = true;
  }
}
