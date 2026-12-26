import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { WorldBuilderHelpers } from './SecondIsland';
import { GrabbableProp, RideSeat } from './types';
import { COLLISION_GROUP_WORLD, WobblyCharacter, makeCollisionGroups } from './WobblyCharacter';

interface PoolFloat {
  group: THREE.Group;
  pos: THREE.Vector3;
  yaw: number;
  phase: number;
}

/**
 * Builds "Clube da Piscina Funda" connected to the West edge of Island 1 (x ∈ [-44, -25], z ∈ [-10, 10]):
 * - Real 4.5m-deep tiled swimming pool (water surface at y = -0.15, tiled floor at y = -4.65!)
 * - Real swimming & diving physics (Space to swim up/exit, Shift to dive deep, WASD to swim)
 * - Buoyancy for all props tossed into the pool
 * - 2 Sittable, drivable giant floats (Donut & Swim Ring)
 * - Diving board, underwater steps, glowing underwater lights, and poolside loungers!
 */
export class DeepPool {
  public readonly seats: RideSeat[] = [];

  // Pool water volume bounds
  public readonly poolMinX = -41.0;
  public readonly poolMaxX = -28.0;
  public readonly poolMinZ = -6.5;
  public readonly poolMaxZ = 6.5;
  public readonly waterY = -0.15;
  public readonly floorY = -4.65;

  private waterSurface!: THREE.Mesh;
  private floats: PoolFloat[] = [];
  private readonly divingTipPos = new THREE.Vector3(-39.2, 1.85, 0);
  private elapsed = 0;
  private wasPlayerInPool = false;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager,
    private readonly helpers: WorldBuilderHelpers
  ) {
    this.buildPoolStructure();
    this.buildUnderwaterSteps();
    this.buildDivingBoard();
    this.buildPoolFloats();
    this.buildPoolsideDecor();
    this.spawnPoolToys();
  }

  public isPointInWater(pos: THREE.Vector3): boolean {
    return (
      pos.x > this.poolMinX &&
      pos.x < this.poolMaxX &&
      pos.z > this.poolMinZ &&
      pos.z < this.poolMaxZ &&
      pos.y < this.waterY + 0.15 &&
      pos.y > this.floorY - 0.5
    );
  }

  private addDeckWall(
    x: number,
    z: number,
    hx: number,
    hz: number,
    topColor = '#f1f5f9',
    wallColor = '#38bdf8'
  ): void {
    const height = 5.2; // top at y = 0.0, bottom at y = -5.2
    const hy = height * 0.5;
    const cy = -hy;

    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(x, cy, z)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy, hz)
        .setFriction(0.85)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      body
    );

    // Tiled blue basin wall
    const wallMesh = new THREE.Mesh(
      new THREE.BoxGeometry(hx * 2, height, hz * 2),
      new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.45 })
    );
    wallMesh.position.set(x, cy, z);
    wallMesh.receiveShadow = true;
    this.scene.add(wallMesh);

    // Clean white resort tile deck top cap
    const topCap = new THREE.Mesh(
      new THREE.BoxGeometry(hx * 2 + 0.04, 0.14, hz * 2 + 0.04),
      new THREE.MeshStandardMaterial({ color: topColor, roughness: 0.6 })
    );
    topCap.position.set(x, -0.05, z);
    topCap.receiveShadow = true;
    topCap.castShadow = true;
    this.scene.add(topCap);
  }

  private buildPoolStructure(): void {
    // 1. Four thick resort deck walls forming the 13m x 13m deep pool basin!
    // East deck (connects seamlessly to Island 1 at x = -25)
    this.addDeckWall(-26.5, 0, 1.5, 10.0);
    // West deck (diving board side)
    this.addDeckWall(-42.5, 0, 1.5, 10.0);
    // North deck
    this.addDeckWall(-34.5, -8.25, 6.5, 1.75);
    // South deck
    this.addDeckWall(-34.5, 8.25, 6.5, 1.75);

    // 2. Deep tiled pool floor at y = -4.65 (4.5m deep!)
    const floorBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(-34.5, this.floorY - 0.3, 0)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(6.8, 0.3, 6.8)
        .setFriction(0.85)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      floorBody
    );

    const floorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(13.2, 0.6, 13.2),
      new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.45 })
    );
    floorMesh.position.set(-34.5, this.floorY - 0.3, 0);
    floorMesh.receiveShadow = true;
    this.scene.add(floorMesh);

    // Bright mosaic tile lane stripes on the deep floor so you can see how deep it is!
    const stripeMat = new THREE.MeshStandardMaterial({
      color: '#7dd3fc',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.25,
      roughness: 0.3
    });
    for (const sz of [-3.5, 0, 3.5]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.05, 0.42), stripeMat);
      stripe.position.set(-34.5, this.floorY + 0.03, sz);
      this.scene.add(stripe);
    }

    // 3. Crystal-clear translucent turquoise pool water surface!
    const waterGeo = new THREE.PlaneGeometry(13.0, 13.0, 14, 14);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#06b6d4',
      emissiveIntensity: 0.18,
      roughness: 0.12,
      metalness: 0.08,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide
    });
    this.waterSurface = new THREE.Mesh(waterGeo, waterMat);
    this.waterSurface.position.set(-34.5, this.waterY, 0);
    this.scene.add(this.waterSurface);

    // Underwater glow via emissive water & stripes (keeps WebGL shader super lightweight!)

    // Outer perimeter safety railings on North, South & West deck edges
    const railColor = '#0ea5e9';
    this.helpers.addStaticBox(-34.5, 0.55, -9.85, 9.4, 0.1, 0.08, railColor);
    this.helpers.addStaticBox(-34.5, 0.55, 9.85, 9.4, 0.1, 0.08, railColor);
    this.helpers.addStaticBox(-43.85, 0.55, 0, 0.08, 0.1, 9.85, railColor);

    // Welcoming Pool Club Entrance Arch at x = -25.2!
    const archMat = new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.4 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.35 });
    for (const zSign of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.2, 12), archMat);
      col.position.set(-25.2, 2.1, zSign * 3.8);
      col.castShadow = true;
      this.scene.add(col);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), yellowMat);
      orb.position.set(-25.2, 4.35, zSign * 3.8);
      this.scene.add(orb);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.8, 8.2), yellowMat);
    header.position.set(-25.2, 4.2, 0);
    header.castShadow = true;
    this.scene.add(header);
  }

  private buildUnderwaterSteps(): void {
    // Wide tiled underwater steps on the East wall (x = -28 -> -30.8, z ∈ [-2.2, 2.2])
    // Easy to walk down into the water OR swim up and climb right back out!
    const stepCount = 6;
    for (let i = 0; i < stepCount; i++) {
      const sx = -28.25 - i * 0.46;
      const sy = -0.35 - i * 0.42;
      this.helpers.addStaticBox(sx, sy, 0, 0.28, 0.16, 2.2, i % 2 === 0 ? '#bae6fd' : '#7dd3fc');
    }

    // Stainless-steel pool handrails flanking the steps
    const railMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.7, roughness: 0.25 });
    for (const sz of [-2.15, 2.15]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.4, 8), railMat);
      post.position.set(-27.6, 0.55, sz);
      this.scene.add(post);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.6, 8), railMat);
      bar.position.set(-28.7, 0.35, sz);
      bar.rotation.z = 1.02;
      this.scene.add(bar);
    }
  }

  private buildDivingBoard(): void {
    // Raised Diving Platform & Springboard on West Deck (x = -42.2 -> -39.2, z = 0)!
    this.helpers.addStaticBox(-42.2, 0.8, 0, 0.9, 0.8, 1.1, '#0284c7');
    // Easy ramp up to diving platform from South (+Z)
    this.helpers.addStaticBox(
      -42.2,
      0.8,
      2.3,
      0.75,
      0.14,
      1.65,
      '#38bdf8',
      new THREE.Euler(-0.48, 0, 0),
      1.0
    );
    // Springy diving board jutting out over the deep pool!
    this.helpers.addStaticBox(-40.3, 1.66, 0, 1.45, 0.08, 0.48, '#ffffff');
    // Blue traction pad at the tip
    const tipPad = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.04, 0.86),
      new THREE.MeshStandardMaterial({ color: '#ff595e', roughness: 0.5 })
    );
    tipPad.position.set(-39.15, 1.76, 0);
    this.scene.add(tipPad);
  }

  private buildPoolFloats(): void {
    // 1. Giant Pink Frosted Donut Float with colorful sprinkles!
    const donutGroup = new THREE.Group();
    const doughMat = new THREE.MeshStandardMaterial({ color: '#f4a261', roughness: 0.55 });
    const icingMat = new THREE.MeshStandardMaterial({ color: '#ff70a6', roughness: 0.3 });

    const dough = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.36, 14, 28), doughMat);
    dough.rotation.x = Math.PI / 2;
    dough.castShadow = true;
    const icing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.32, 12, 28), icingMat);
    icing.rotation.x = Math.PI / 2;
    icing.position.y = 0.08;
    donutGroup.add(dough, icing);

    const sprinkleColors = ['#ffd93b', '#4cc9f0', '#ffffff', '#8ac926', '#9b5de5'];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = 0.85 + (i % 2) * 0.2;
      const sp = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.05, 0.06),
        new THREE.MeshStandardMaterial({ color: sprinkleColors[i % sprinkleColors.length] })
      );
      sp.position.set(Math.cos(a) * r, 0.39, Math.sin(a) * r);
      sp.rotation.y = a + 0.7;
      donutGroup.add(sp);
    }

    const donutFloat: PoolFloat = {
      group: donutGroup,
      pos: new THREE.Vector3(-33.0, this.waterY + 0.06, -2.2),
      yaw: 0,
      phase: 0
    };
    donutGroup.position.copy(donutFloat.pos);
    this.scene.add(donutGroup);
    this.floats.push(donutFloat);
    this.registerFloatSeat(donutFloat, 'pool-donut-float', 'Boia Donut Gigante 🍩');

    // 2. Giant Striped Rainbow / Cyan-Yellow Inflatable Swim Ring!
    const ringGroup = new THREE.Group();
    const cyanMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.28 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.28 });
    const mainRing = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.34, 14, 28), cyanMat);
    mainRing.rotation.x = Math.PI / 2;
    mainRing.castShadow = true;
    ringGroup.add(mainRing);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.355, 0.055, 8, 16), yellowMat);
      band.position.set(Math.cos(a) * 0.92, 0, Math.sin(a) * 0.92);
      band.rotation.y = -a + Math.PI / 2;
      ringGroup.add(band);
    }

    const ringFloat: PoolFloat = {
      group: ringGroup,
      pos: new THREE.Vector3(-36.5, this.waterY + 0.06, 2.4),
      yaw: Math.PI / 2,
      phase: 2.1
    };
    ringGroup.position.copy(ringFloat.pos);
    this.scene.add(ringGroup);
    this.floats.push(ringFloat);
    this.registerFloatSeat(ringFloat, 'pool-ring-float', 'Boia Gigante da Piscina 🛟');
  }

  private registerFloatSeat(fl: PoolFloat, id: string, label: string): void {
    this.seats.push({
      id,
      kind: 'stool',
      label,
      actionHint: 'W/S e A/D: Navegar na piscina | C ou Espaço: Mergulhar!',
      maxInteractDist: 3.1,
      dismountBoost: 6.5,
      onControl: (forward, right, sprint, dt) => {
        fl.yaw -= right * dt * 2.4;
        if (Math.abs(forward) > 0.05) {
          const spd = (sprint ? 5.0 : 3.2) * forward;
          fl.pos.x = THREE.MathUtils.clamp(
            fl.pos.x - Math.sin(fl.yaw) * spd * dt,
            this.poolMinX + 1.3,
            this.poolMaxX - 1.3
          );
          fl.pos.z = THREE.MathUtils.clamp(
            fl.pos.z - Math.cos(fl.yaw) * spd * dt,
            this.poolMinZ + 1.3,
            this.poolMaxZ - 1.3
          );
        }
      },
      getPose: (outPos, outQuat, outVel) => {
        outPos.set(fl.group.position.x, fl.group.position.y + 0.36, fl.group.position.z);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), fl.yaw);
        outVel.set(0, 0, 0);
      }
    });
  }

  private buildPoolsideDecor(): void {
    // 2 Sittable Poolside Loungers on the North Deck!
    const colors = ['#ff595e', '#ffd93b'];
    [-37.5, -31.5].forEach((lx, idx) => {
      const lz = -8.2;
      this.helpers.addStaticBox(lx, 0.22, lz, 0.5, 0.18, 1.0, '#ffffff');
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(0.88, 0.1, 1.9),
        new THREE.MeshStandardMaterial({ color: colors[idx], roughness: 0.6 })
      );
      pad.position.set(lx, 0.42, lz);
      this.scene.add(pad);

      this.seats.push({
        id: `pool-lounger-${idx}`,
        kind: 'stool',
        label: 'Espreguiçadeira da Piscina',
        actionHint: 'Relaxando na beira da piscina! | C ou Espaço: Levantar',
        maxInteractDist: 2.6,
        dismountBoost: 5.8,
        getPose: (outPos, outQuat, outVel) => {
          outPos.set(lx, 0.78, lz - 0.1);
          outQuat.setFromEuler(new THREE.Euler(0.25, Math.PI, 0, 'YXZ'));
          outVel.set(0, 0, 0);
        }
      });
    });

    // Poolside Umbrella between the loungers
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 2.8, 8),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0' })
    );
    pole.position.set(-34.5, 1.4, -8.5);
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(2.1, 0.7, 8),
      new THREE.MeshStandardMaterial({ color: '#2ec4b6', roughness: 0.5 })
    );
    canopy.position.set(-34.5, 2.75, -8.5);
    canopy.castShadow = true;
    this.scene.add(pole, canopy);
  }

  private spawnPoolToys(): void {
    // Floating beach balls & rubber ducks inside the pool!
    this.helpers.spawnProp('ball', -32.0, 0.4, 2.8);
    this.helpers.spawnProp('ball', -37.5, 0.4, -2.8);
    this.helpers.spawnProp('duck', -34.5, 0.4, 0.2);
    this.helpers.spawnProp('duck', -38.0, 0.4, 0.5);
  }

  public update(
    dt: number,
    character: WobblyCharacter,
    props: GrabbableProp[],
    swimUpHeld: boolean,
    diveDownHeld: boolean
  ): boolean {
    this.elapsed += dt;

    // 1. Animate water ripple & pool floats
    if (this.waterSurface) {
      this.waterSurface.position.y = this.waterY + Math.sin(this.elapsed * 2.4) * 0.035;
    }
    for (const fl of this.floats) {
      fl.group.position.set(
        fl.pos.x,
        this.waterY + 0.06 + Math.sin(this.elapsed * 2.8 + fl.phase) * 0.07,
        fl.pos.z
      );
      fl.group.rotation.y = fl.yaw;
      fl.group.rotation.z = Math.sin(this.elapsed * 2.1 + fl.phase) * 0.05;
    }

    // 2. Diving board spring launch!
    const charPos = character.getPosition();
    if (!character.seatedOn) {
      const distTip = Math.hypot(
        charPos.x - this.divingTipPos.x,
        charPos.z - this.divingTipPos.z
      );
      if (distTip < 0.85 && Math.abs(charPos.y - (this.divingTipPos.y + 0.55)) < 0.75) {
        const v = character.torsoBody.linvel();
        if (v.y < 2.5) {
          character.launchUpward(12.2);
          character.torsoBody.applyImpulse(
            { x: 4.5 * character.torsoBody.mass(), y: 0, z: 0 },
            true
          );
        }
      }
    }

    // 3. Real Swimming & Diving Physics for the player inside the 4.5m-deep pool!
    const inPool = !character.seatedOn && this.isPointInWater(charPos);
    if (inPool) {
      if (!this.wasPlayerInPool) {
        this.audio.playPetSound('turtle'); // splash!
      }

      const v = character.torsoBody.linvel();
      const totalMass = character.torsoBody.mass() + character.headBody.mass();

      // Buoyancy counteracts gravity so you float smoothly in the deep pool!
      const depth = this.waterY - charPos.y;
      let targetVy = THREE.MathUtils.clamp(depth * 1.4, -0.8, 1.8);
      if (swimUpHeld) {
        // Swim strongly upward — and pop out cleanly at the surface!
        targetVy = charPos.y > this.waterY - 0.65 ? 8.2 : 5.4;
      } else if (diveDownHeld) {
        // Dive down to explore the 4.5m deep bottom!
        targetVy = -4.8;
      }

      const swimForceY = totalMass * 18.5 + (targetVy - v.y) * totalMass * 7.5;
      character.torsoBody.addForce({ x: 0, y: swimForceY, z: 0 }, true);

      // Gentle water drag on horizontal velocity so swimming feels smooth
      character.torsoBody.setLinvel(
        { x: v.x * (1 - 1.8 * dt), y: v.y, z: v.z * (1 - 1.8 * dt) },
        true
      );
    }
    this.wasPlayerInPool = inPool;

    // 4. Buoyancy for ALL props tossed into the pool (balls, ducks, toys float!)
    for (const prop of props) {
      const p = prop.body.translation();
      if (
        p.x > this.poolMinX &&
        p.x < this.poolMaxX &&
        p.z > this.poolMinZ &&
        p.z < this.poolMaxZ &&
        p.y < this.waterY + 0.1
      ) {
        const pv = prop.body.linvel();
        const submerge = Math.min(1.5, Math.max(0, this.waterY + 0.1 - p.y));
        const m = prop.body.mass();
        const floatImpulseY = (m * 24.5 * submerge - pv.y * m * 3.8) * dt;
        prop.body.applyImpulse({ x: -pv.x * m * 1.2 * dt, y: floatImpulseY, z: -pv.z * m * 1.2 * dt }, true);
      }
    }

    return inPool;
  }
}
