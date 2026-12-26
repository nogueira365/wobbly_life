import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat } from './types';
import { COLLISION_GROUP_WORLD, makeCollisionGroups } from './WobblyCharacter';

interface SkyCockatiel {
  group: THREE.Group;
  wingL: THREE.Group;
  wingR: THREE.Group;
  basePos: THREE.Vector3;
  flyRadius: number;
  phase: number;
}

/**
 * Builds "☁️🦜 Ilha no Céu das 30 Calopsitas" floating high above Island 1 Plaza at (x = 0, y = 44.0, z = 0):
 * - Lush 26m x 26m floating sky island cradled by puffy white clouds!
 * - 30 Animated Cockatiels (perched, hopping across the grass & fluttering above the island!)
 * - 2 Cozy Sittable Armchairs (Poltronas, press C or tap button on tablet!)
 * - 1 Lush Potted Plant right beside the armchairs!
 * - Reachable by Flying Convertible Car, Rocket, Airplane or Sky Parkour!
 */
export class SkyCockatielIsland {
  public readonly centerX = 0;
  public readonly surfaceY = 44.0;
  public readonly centerZ = 0;
  public readonly seats: RideSeat[] = [];

  private cockatiels: SkyCockatiel[] = [];
  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly helpers: WorldBuilderHelpers
  ) {
    this.buildFloatingCloudIsland();
    this.buildTwoArmchairsAndPlant();
    this.spawn30Cockatiels();
  }

  private buildFloatingCloudIsland(): void {
    const cx = this.centerX;
    const sy = this.surfaceY;
    const cz = this.centerZ;

    // Solid 26m x 26m floating grass island collider (top at y = 44.0!)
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
      new THREE.MeshStandardMaterial({ color: '#74d658', roughness: 0.86 })
    );
    grass.position.set(cx, sy - 0.8, cz);
    grass.receiveShadow = true;
    this.scene.add(grass);

    // Puffy white clouds cradling the underside & edges of the floating Sky Island!
    const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rx = Math.cos(a) * 13.8;
      const rz = Math.sin(a) * 13.8;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(2.8 + (i % 3) * 0.65, 10, 8), cloudMat);
      puff.scale.set(1.25, 0.68, 1.25);
      puff.position.set(cx + rx, sy - 1.55, cz + rz);
      this.scene.add(puff);
    }
    const baseCloud = new THREE.Mesh(new THREE.BoxGeometry(27.5, 1.2, 27.5), cloudMat);
    baseCloud.position.set(cx, sy - 2.1, cz);
    this.scene.add(baseCloud);

    // Cozy soft cream rug in the middle for the 2 Armchairs & Plant
    const rug = new THREE.Mesh(
      new THREE.CylinderGeometry(5.2, 5.2, 0.06, 28),
      new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.88 })
    );
    rug.position.set(cx, sy + 0.03, cz);
    this.scene.add(rug);
  }

  private buildTwoArmchairsAndPlant(): void {
    const cx = this.centerX;
    const sy = this.surfaceY;
    const cz = this.centerZ;

    // 2 Cozy Plush Armchairs (Poltronas) side-by-side, both sittable with C / tablet button!
    const chairs = [
      { x: cx - 2.2, z: cz - 1.2, color: '#ec4899', label: 'Poltrona Rosa do Céu 🛋️' },
      { x: cx + 2.2, z: cz - 1.2, color: '#38bdf8', label: 'Poltrona Azul do Céu 🛋️' }
    ];

    chairs.forEach((ch, idx) => {
      // Seat cushion, backrest, and 2 armrests
      this.helpers.addStaticBox(ch.x, sy + 0.42, ch.z, 0.78, 0.42, 0.72, ch.color);
      this.helpers.addStaticBox(ch.x, sy + 1.05, ch.z - 0.58, 0.78, 0.65, 0.18, ch.color);
      this.helpers.addStaticBox(ch.x - 0.72, sy + 0.72, ch.z, 0.16, 0.42, 0.72, ch.color);
      this.helpers.addStaticBox(ch.x + 0.72, sy + 0.72, ch.z, 0.16, 0.42, 0.72, ch.color);

      this.seats.push({
        id: `sky-cockatiel-armchair-${idx + 1}`,
        kind: 'stool',
        label: ch.label,
        actionHint: 'Relaxando na Ilha no Céu com 30 Calopsitas! | C ou Espaço: Levantar',
        maxInteractDist: 3.2,
        dismountBoost: 4.5,
        getPose: (outPos, outQuat, outVel) => {
          outPos.set(ch.x, sy + 1.02, ch.z + 0.08);
          outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0);
          outVel.set(0, 0, 0);
        }
      });
    });

    // 1 Lush Potted Plant right between/beside the two armchairs!
    const px = cx;
    const pz = cz - 1.6;
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.46, 0.95, 14),
      new THREE.MeshStandardMaterial({ color: '#c2410c', roughness: 0.75 })
    );
    pot.position.set(px, sy + 0.48, pz);
    pot.castShadow = true;
    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.56, 0.1, 12),
      new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.95 })
    );
    soil.position.set(px, sy + 0.94, pz);
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.11, 1.1, 8),
      new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.8 })
    );
    stem.position.set(px, sy + 1.45, pz);

    const leafMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.65 });
    const leafLightMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.65 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.42, 8, 6),
        i % 2 === 0 ? leafMat : leafLightMat
      );
      leaf.scale.set(1.2, 0.45, 0.85);
      leaf.position.set(px + Math.cos(a) * 0.48, sy + 1.78 + (i % 2) * 0.24, pz + Math.sin(a) * 0.48);
      leaf.rotation.y = -a;
      this.scene.add(leaf);
    }
    const topLeaf = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), leafLightMat);
    topLeaf.position.set(px, sy + 2.25, pz);
    this.scene.add(pot, soil, stem, topLeaf);
  }

  private createCockatiel(scale: number): { group: THREE.Group; wingL: THREE.Group; wingR: THREE.Group } {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.45 });
    const headMat = new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.45 });
    const wingMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 });
    const cheekMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.4 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), bodyMat);
    body.scale.set(0.9, 1.1, 1.25);
    body.position.y = 0.26;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), headMat);
    head.position.set(0, 0.52, -0.1);
    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(0.05, 0.13, 5),
      new THREE.MeshStandardMaterial({ color: '#94a3b8' })
    );
    beak.rotation.x = -Math.PI / 2;
    beak.position.set(0, 0.5, -0.28);

    // Cute yellow crest!
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.2 - i * 0.03, 5), headMat);
      f.position.set(0, 0.7, -0.1 + i * 0.045);
      f.rotation.x = -0.35 - i * 0.18;
      group.add(f);
    }
    for (const s of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), cheekMat);
      cheek.position.set(s * 0.14, 0.48, -0.14);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), eyeMat);
      eye.position.set(s * 0.13, 0.56, -0.18);
      group.add(cheek, eye);
    }

    const wingL = new THREE.Group();
    wingL.position.set(-0.2, 0.3, 0);
    const wl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.055, 0.28), wingMat);
    wl.position.x = -0.16;
    wingL.add(wl);

    const wingR = new THREE.Group();
    wingR.position.set(0.2, 0.3, 0);
    const wr = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.055, 0.28), wingMat);
    wr.position.x = 0.16;
    wingR.add(wr);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.48, 5), wingMat);
    tail.rotation.x = Math.PI * 0.58;
    tail.position.set(0, 0.16, 0.35);

    group.add(body, head, beak, wingL, wingR, tail);
    group.scale.setScalar(scale);
    return { group, wingL, wingR };
  }

  private spawn30Cockatiels(): void {
    const cx = this.centerX;
    const sy = this.surfaceY;
    const cz = this.centerZ;
    const perchMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.85 });

    // 22 Hopping & Perched Cockatiels around the Sky Island + 8 Flying Cockatiels circling above = 30 Cockatiels!
    for (let i = 0; i < 30; i++) {
      const isFlyer = i >= 22;
      const scale = 1.2 + (i % 3) * 0.2;
      const bird = this.createCockatiel(scale);

      if (isFlyer) {
        const fi = i - 22;
        this.scene.add(bird.group);
        this.cockatiels.push({
          ...bird,
          basePos: new THREE.Vector3(cx, sy + 3.2 + (fi % 4) * 0.9, cz),
          flyRadius: 5.5 + (fi % 4) * 1.9,
          phase: fi * 0.82
        });
      } else {
        const ring = i < 10 ? 6.2 : 9.8;
        const idxInRing = i < 10 ? i : i - 10;
        const countInRing = i < 10 ? 10 : 12;
        const a = (idxInRing / countInRing) * Math.PI * 2;
        const bx = cx + Math.cos(a) * ring;
        const bz = cz + Math.sin(a) * ring;

        // Every 3rd ground cockatiel gets a cute wooden perch!
        let by = sy;
        if (i % 3 === 0) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.3, 6), perchMat);
          post.position.set(bx, sy + 0.65, bz);
          const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.0, 6), perchMat);
          bar.rotation.z = Math.PI / 2;
          bar.position.set(bx, sy + 1.28, bz);
          this.scene.add(post, bar);
          by = sy + 1.32;
        }

        bird.group.position.set(bx, by, bz);
        bird.group.rotation.y = a + Math.PI / 2;
        this.scene.add(bird.group);
        this.cockatiels.push({
          ...bird,
          basePos: new THREE.Vector3(bx, by, bz),
          flyRadius: 0,
          phase: i * 0.7
        });
      }
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;
    for (const c of this.cockatiels) {
      if (c.flyRadius > 0) {
        const a = this.elapsed * 0.9 + c.phase;
        c.group.position.set(
          c.basePos.x + Math.cos(a) * c.flyRadius,
          c.basePos.y + Math.sin(this.elapsed * 2.5 + c.phase) * 0.45,
          c.basePos.z + Math.sin(a) * c.flyRadius
        );
        c.group.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a)) + Math.PI;
        const flap = Math.sin(this.elapsed * 14 + c.phase) * 0.65;
        c.wingL.rotation.z = flap;
        c.wingR.rotation.z = -flap;
      } else {
        const hop = Math.abs(Math.sin(this.elapsed * 3.6 + c.phase)) * 0.22;
        c.group.position.y = c.basePos.y + hop;
        const flap = Math.sin(this.elapsed * 7.5 + c.phase) * 0.24;
        c.wingL.rotation.z = flap;
        c.wingR.rotation.z = -flap;
      }
    }
  }
}
