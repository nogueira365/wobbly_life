import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat } from './types';
import { COLLISION_GROUP_WORLD, makeCollisionGroups } from './WobblyCharacter';

interface SkyBudgie {
  group: THREE.Group;
  wingL: THREE.Group;
  wingR: THREE.Group;
  basePos: THREE.Vector3;
  flyRadius: number;
  phase: number;
}

/**
 * Builds "🪜🦜 Ilha dos Periquitos Australianos no Céu" connected to Bridge 1->2 North (x = 34, z = -14.5):
 * - Ground Entry Terrace at (34, 0, -14.5) connected directly to the middle of Bridge 1->2!
 * - Tall 6-Flight Walkable Rainbow/Golden Switchback Staircase climbing smoothly from y = 0 all the way up to y = 38.0m!
 * - Lush 26m x 26m Floating Cloud Sky Island at y = 38.0m with:
 *   - 24 Vibrant Animated Australian Parakeets (Periquitos Australianos: green/yellow, sky-blue/white, turquoise & golden!)
 *   - Wooden bird perches, seed feeders, sky benches (C / tablet button) & puffy white clouds!
 */
export class SkyBudgieIsland {
  public readonly centerX = 34;
  public readonly surfaceY = 38.0;
  public readonly centerZ = -14.5;
  public readonly seats: RideSeat[] = [];

  private budgies: SkyBudgie[] = [];
  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly helpers: WorldBuilderHelpers
  ) {
    this.buildBaseEntryAndTallStaircase();
    this.buildFloatingBudgieIsland();
    this.spawn24AustralianParakeets();
  }

  private buildBaseEntryAndTallStaircase(): void {
    const cx = this.centerX; // 34
    const cz = this.centerZ; // -14.5

    // Entry walkway from Bridge 1->2 North (z = -2.5, y = 0.52) down smoothly to Base Terrace (z = -8.5, y = 0.0)!
    this.helpers.addStaticBox(cx, 0.28, -5.5, 2.2, 0.16, 3.2, '#f59e0b', new THREE.Euler(0.08, 0, 0), 0.95);

    // Base Ground Terrace (14m x 14m at y = 0, x: 27..41, z: -21.5..-7.5)
    const baseBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, -1.0, cz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(7.0, 1.0, 7.0)
        .setFriction(0.9)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      baseBody
    );
    const baseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(14, 2, 14),
      new THREE.MeshStandardMaterial({ color: '#65a30d', roughness: 0.88 })
    );
    baseMesh.position.set(cx, -1, cz);
    baseMesh.receiveShadow = true;
    this.scene.add(baseMesh);

    // TALL 6-FLIGHT WALKABLE SWITCHBACK STAIRCASE climbing from y = 0.0 -> y = 38.0m!
    // Each flight climbs ~6.33m over a 10.2m horizontal run (gentle walkable ~31° ramp with landings!)
    const flights = 6;
    const stepH = this.surfaceY / flights; // 6.333m per flight
    const runX = 10.0;
    const rampLen = Math.hypot(runX, stepH);
    const angle = Math.atan2(stepH, runX);
    const flightColors = ['#22c55e', '#38bdf8', '#facc15', '#f97316', '#ec4899', '#a855f7'];

    // 4 Tall Support Sky Pillars framing the staircase tower
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.6 });
    for (const px of [cx - 6.6, cx + 6.6]) {
      for (const pz of [cz - 3.6, cz + 3.6]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, this.surfaceY, 8), pillarMat);
        p.position.set(px, this.surfaceY * 0.5, pz);
        this.scene.add(p);
      }
    }

    for (let i = 0; i < flights; i++) {
      const yStart = i * stepH;
      const yMid = yStart + stepH * 0.5;
      const yEnd = (i + 1) * stepH;
      const goingRight = i % 2 === 0;
      const rampZ = goingRight ? cz + 2.0 : cz - 2.0;

      // Wide walkable inclined ramp (2.8m wide!)
      this.helpers.addStaticBox(
        cx,
        yMid - 0.14,
        rampZ,
        rampLen * 0.5 + 0.35,
        0.16,
        1.45,
        flightColors[i % flightColors.length],
        new THREE.Euler(0, 0, goingRight ? angle : -angle),
        1.0
      );

      // Decorative visual stair steps along the ramp so it looks like a real grand staircase!
      const stepMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 });
      for (let s = 1; s < 10; s++) {
        const frac = s / 10;
        const sx = goingRight ? cx - runX * 0.5 + frac * runX : cx + runX * 0.5 - frac * runX;
        const sy = yStart + frac * stepH;
        const tread = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 2.75), stepMat);
        tread.position.set(sx, sy + 0.02, rampZ);
        this.scene.add(tread);
      }

      // Turnaround Landing Platform at the top of each flight (except the top one, which connects straight to the Sky Island!)
      if (i < flights - 1) {
        const landX = goingRight ? cx + runX * 0.5 + 1.4 : cx - runX * 0.5 - 1.4;
        this.helpers.addStaticBox(landX, yEnd - 0.16, cz, 1.8, 0.18, 3.6, '#fef3c7');
      }
    }
  }

  private buildFloatingBudgieIsland(): void {
    const cx = this.centerX;
    const sy = this.surfaceY; // 38.0
    const cz = this.centerZ;

    // Solid 26m x 26m Floating Sky Island (top surface at y = 38.0m, with open notch on West for top of staircase!)
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, sy - 0.8, cz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(13, 0.8, 13)
        .setFriction(0.92)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      body
    );

    const grass = new THREE.Mesh(
      new THREE.BoxGeometry(26, 1.6, 26),
      new THREE.MeshStandardMaterial({ color: '#4ade80', roughness: 0.85 })
    );
    grass.position.set(cx, sy - 0.8, cz);
    grass.receiveShadow = true;
    this.scene.add(grass);

    // Puffy White Clouds cradling the floating island!
    const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(2.7 + (i % 3) * 0.6, 10, 8), cloudMat);
      puff.scale.set(1.25, 0.65, 1.25);
      puff.position.set(cx + Math.cos(a) * 13.6, sy - 1.5, cz + Math.sin(a) * 13.6);
      this.scene.add(puff);
    }

    // 2 Cozy Sittable Sky Benches (C / tablet button) overlooking the clouds & Australian Parakeets!
    for (const bx of [cx - 3.2, cx + 3.2]) {
      this.helpers.addStaticBox(bx, sy + 0.34, cz + 6.5, 1.25, 0.34, 0.45, '#0284c7');
      this.seats.push({
        id: `sky-budgie-bench-${bx}`,
        kind: 'stool',
        label: 'Banco dos Periquitos no Céu 🦜',
        actionHint: 'Curtindo os Periquitos Australianos no alto do céu! | C ou Espaço: Levantar',
        maxInteractDist: 3.0,
        dismountBoost: 4.5,
        getPose: (outPos, outQuat, outVel) => {
          outPos.set(bx, sy + 0.86, cz + 6.5);
          outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
          outVel.set(0, 0, 0);
        }
      });
    }

    // Bird Seed Feeder Bowl in the center!
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.1, 0.45, 16),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.5 })
    );
    bowl.position.set(cx, sy + 0.22, cz);
    const seeds = new THREE.Mesh(
      new THREE.CylinderGeometry(1.25, 1.25, 0.12, 14),
      new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.9 })
    );
    seeds.position.set(cx, sy + 0.42, cz);
    this.scene.add(bowl, seeds);
  }

  private createAustralianParakeet(
    bodyColor: string,
    headColor: string,
    wingColor: string,
    scale: number
  ): { group: THREE.Group; wingL: THREE.Group; wingR: THREE.Group } {
    // Iconic slender Budgerigar (Periquito Australiano) with striped wing-bars & long slender tail!
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.42 });
    const headMat = new THREE.MeshStandardMaterial({ color: headColor, roughness: 0.42 });
    const wingMat = new THREE.MeshStandardMaterial({ color: wingColor, roughness: 0.5 });
    const barMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.6 });
    const beakMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.35 });

    // Slender oval budgie torso
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), bodyMat);
    body.scale.set(0.85, 1.05, 1.35);
    body.position.y = 0.24;

    // Rounded budgie head (yellow on green budgies, white on blue budgies!)
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), headMat);
    head.position.set(0, 0.46, -0.1);

    // Cute curved budgie beak + blue cere
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.11, 5), beakMat);
    beak.rotation.x = -Math.PI * 0.62;
    beak.position.set(0, 0.43, -0.24);

    // Eyes + cute cheek spots!
    const cheekMat = new THREE.MeshStandardMaterial({ color: '#2563eb' });
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), barMat);
      eye.position.set(s * 0.115, 0.49, -0.16);
      const spot = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), cheekMat);
      spot.position.set(s * 0.12, 0.42, -0.13);
      group.add(eye, spot);
    }

    // Wings with signature dark Australian Parakeet stripes!
    const makeWing = (side: number): THREE.Group => {
      const p = new THREE.Group();
      p.position.set(side * 0.17, 0.28, 0);
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.28), wingMat);
      w.position.x = side * 0.16;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.08), barMat);
      stripe.position.set(side * 0.16, 0.005, 0.04);
      p.add(w, stripe);
      return p;
    };
    const wingL = makeWing(-1);
    const wingR = makeWing(1);

    // Long slender pointed budgie tail!
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.62, 5), bodyMat);
    tail.rotation.x = Math.PI * 0.62;
    tail.position.set(0, 0.14, 0.42);

    group.add(body, head, beak, wingL, wingR, tail);
    group.scale.setScalar(scale);
    return { group, wingL, wingR };
  }

  private spawn24AustralianParakeets(): void {
    const cx = this.centerX;
    const sy = this.surfaceY;
    const cz = this.centerZ;
    const perchMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.85 });

    // Classic Australian Parakeet (Budgie) color morphs!
    const palettes = [
      { body: '#22c55e', head: '#fde047', wing: '#86efac' }, // Classic Green & Yellow!
      { body: '#38bdf8', head: '#ffffff', wing: '#bae6fd' }, // Sky-Blue & White!
      { body: '#14b8a6', head: '#fef08a', wing: '#5eead4' }, // Turquoise & Yellow!
      { body: '#facc15', head: '#fef9c3', wing: '#fde047' }  // Golden Lutino!
    ];

    // 18 Perched/Hopping Budgies + 6 Flying Budgies = 24 Australian Parakeets!
    for (let i = 0; i < 24; i++) {
      const pal = palettes[i % palettes.length];
      const isFlyer = i >= 18;
      const scale = 1.25 + (i % 3) * 0.2;
      const budgie = this.createAustralianParakeet(pal.body, pal.head, pal.wing, scale);

      if (isFlyer) {
        const fi = i - 18;
        this.scene.add(budgie.group);
        this.budgies.push({
          ...budgie,
          basePos: new THREE.Vector3(cx, sy + 3.0 + (fi % 3) * 1.0, cz),
          flyRadius: 5.0 + (fi % 3) * 2.2,
          phase: fi * 1.05
        });
      } else {
        const ring = i < 8 ? 4.2 : 8.5;
        const idxInRing = i < 8 ? i : i - 8;
        const countInRing = i < 8 ? 8 : 10;
        const a = (idxInRing / countInRing) * Math.PI * 2;
        const bx = cx + Math.cos(a) * ring;
        const bz = cz + Math.sin(a) * ring;

        let by = sy;
        if (i % 2 === 0) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 1.35, 6), perchMat);
          post.position.set(bx, sy + 0.68, bz);
          const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6), perchMat);
          bar.rotation.z = Math.PI / 2;
          bar.position.set(bx, sy + 1.32, bz);
          this.scene.add(post, bar);
          by = sy + 1.36;
        }

        budgie.group.position.set(bx, by, bz);
        budgie.group.rotation.y = a + Math.PI / 2;
        this.scene.add(budgie.group);
        this.budgies.push({
          ...budgie,
          basePos: new THREE.Vector3(bx, by, bz),
          flyRadius: 0,
          phase: i * 0.8
        });
      }
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;
    for (const b of this.budgies) {
      if (b.flyRadius > 0) {
        const a = this.elapsed * 1.05 + b.phase;
        b.group.position.set(
          b.basePos.x + Math.cos(a) * b.flyRadius,
          b.basePos.y + Math.sin(this.elapsed * 2.8 + b.phase) * 0.45,
          b.basePos.z + Math.sin(a) * b.flyRadius
        );
        b.group.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a)) + Math.PI;
        const flap = Math.sin(this.elapsed * 16 + b.phase) * 0.68;
        b.wingL.rotation.z = flap;
        b.wingR.rotation.z = -flap;
      } else {
        const hop = Math.abs(Math.sin(this.elapsed * 4.4 + b.phase)) * 0.2;
        b.group.position.y = b.basePos.y + hop;
        const flap = Math.sin(this.elapsed * 8.5 + b.phase) * 0.24;
        b.wingL.rotation.z = flap;
        b.wingR.rotation.z = -flap;
      }
    }
  }
}
