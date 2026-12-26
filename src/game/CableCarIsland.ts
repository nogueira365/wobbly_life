import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat } from './types';
import { COLLISION_GROUP_WORLD, makeCollisionGroups } from './WobblyCharacter';

/**
 * Builds Bridge 10->11 (x = 647..665, z = 0) and Island 11 — "🚡 Ilha do Bondinho" (x ∈ [665, 725], z ∈ [-25, 25]):
 * - Inspired by Bondinho do Pão de Açúcar!
 * - Base Boarding Station at (674, 0, 0) with ticket booth, awning & tourists.
 * - Giant Mountain Peak "Morro do Bondinho" with a flat panoramic lookout terrace at y = 18.0m!
 * - Animated Glass Gondola Cable Car (Bondinho) gliding smoothly on dual steel cables between Base & Summit!
 *   - Pauses 5.5s at Base and 5.5s at Summit so you can board/exit easily (2 seats inside, press C!).
 */
export class CableCarIsland {
  public readonly centerX = 695;
  public readonly centerZ = 0;
  public readonly seats: RideSeat[] = [];

  private gondolaGroup!: THREE.Group;
  private gondolaPos = new THREE.Vector3(677, 1.8, 0);
  private gondolaVel = new THREE.Vector3();
  private readonly startPos = new THREE.Vector3(677.0, 1.8, 0);
  private readonly endPos = new THREE.Vector3(703.5, 18.4, 0);

  private flagMesh!: THREE.Mesh;
  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly helpers: WorldBuilderHelpers
  ) {
    this.buildCableCarBridge();
    this.buildIslandBase();
    this.buildBaseStation();
    this.buildSugarloafMountainAndSummit();
    this.buildCablesAndGondola();
  }

  private buildCableCarBridge(): void {
    const deckColor = '#e2e8f0';
    const railColor = '#ef4444';

    this.helpers.addStaticBox(649.5, 0.26, 0, 3.15, 0.16, 2.65, deckColor, new THREE.Euler(0, 0, 0.085), 0.95);
    this.helpers.addStaticBox(656.0, 0.52, 0, 3.65, 0.16, 2.65, deckColor, undefined, 0.95);
    this.helpers.addStaticBox(662.5, 0.26, 0, 3.15, 0.16, 2.65, deckColor, new THREE.Euler(0, 0, -0.085), 0.95);

    for (const side of [-2.55, 2.55]) {
      this.helpers.addStaticBox(656.0, 1.05, side, 9.2, 0.42, 0.14, railColor);
    }
  }

  private buildIslandBase(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    // 60m x 50m Scenic Coastal Island (x: 665..725, z: -25..25)
    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, -1.0, cz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(30, 1.0, 25)
        .setFriction(0.88)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const grass = new THREE.Mesh(
      new THREE.BoxGeometry(60, 2, 50),
      new THREE.MeshStandardMaterial({ color: '#65a30d', roughness: 0.86 })
    );
    grass.position.set(cx, -1, cz);
    grass.receiveShadow = true;
    this.scene.add(grass);

    const sand = new THREE.Mesh(
      new THREE.BoxGeometry(66, 1.4, 56),
      new THREE.MeshStandardMaterial({ color: '#f7df99', roughness: 0.9 })
    );
    sand.position.set(cx, -1.55, cz);
    this.scene.add(sand);

    // Perimeter fences (open West gateway at x = 665.6, z ∈ [-3.2, 3.2])
    const fenceColor = '#f8fafc';
    this.helpers.addStaticBox(cx, 0.65, -24.4, 29.4, 0.14, 0.1, fenceColor);
    this.helpers.addStaticBox(cx, 0.65, 24.4, 29.4, 0.14, 0.1, fenceColor);
    this.helpers.addStaticBox(724.4, 0.65, cz, 0.1, 0.14, 24.4, fenceColor);
    this.helpers.addStaticBox(665.6, 0.65, -13.8, 0.1, 0.14, 10.6, fenceColor);
    this.helpers.addStaticBox(665.6, 0.65, 13.8, 0.1, 0.14, 10.6, fenceColor);
  }

  private buildBaseStation(): void {
    // Base Boarding Deck at (674.5, 0.4, 0)
    this.helpers.addStaticBox(673.5, 0.25, 0, 4.2, 0.25, 5.2, '#cbd5e1');
    // Red-and-white station awning roof
    const postMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.6 });
    for (const px of [670.2, 676.8]) {
      for (const pz of [-4.5, 4.5]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 4.8, 8), postMat);
        post.position.set(px, 2.6, pz);
        this.scene.add(post);
      }
    }
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(7.8, 0.35, 10.2),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.5 })
    );
    roof.position.set(673.5, 5.1, 0);
    roof.castShadow = true;
    this.scene.add(roof);

    // Ticket Booth next to station
    this.helpers.addStaticBox(672.5, 1.4, -7.8, 2.0, 1.4, 1.6, '#f8fafc');
    const boothRoof = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 0.35, 3.8),
      new THREE.MeshStandardMaterial({ color: '#ef4444' })
    );
    boothRoof.position.set(672.5, 2.95, -7.8);
    this.scene.add(boothRoof);

    // 3 Waiting Tourists at the Base Station!
    const shirts = ['#38bdf8', '#facc15', '#ec4899'];
    for (let i = 0; i < 3; i++) {
      const npc = new THREE.Group();
      npc.position.set(671.5 + i * 1.4, 0.5, 3.2);
      const torso = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.78, 0.38),
        new THREE.MeshStandardMaterial({ color: shirts[i] })
      );
      torso.position.y = 0.95;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#fde68a' })
      );
      head.position.y = 1.58;
      for (const s of [-0.14, 0.14]) {
        const leg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.09, 0.09, 0.56, 8),
          new THREE.MeshStandardMaterial({ color: '#1e293b' })
        );
        leg.position.set(s, 0.28, 0);
        npc.add(leg);
      }
      npc.add(torso, head);
      this.scene.add(npc);
    }
  }

  private buildSugarloafMountainAndSummit(): void {
    // Dramatic Sugarloaf Mountain ("Morro do Bondinho") centered at (712, 0, 0), summit flat terrace at y = 18.0m!
    const mx = 712;
    const mz = 0;

    // Rocky tapered mountain body
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#57534e',
      roughness: 0.92,
      flatShading: true
    });
    const mtnBase = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 16.5, 18.0, 12), rockMat);
    mtnBase.position.set(mx, 9.0, mz);
    mtnBase.castShadow = true;
    mtnBase.receiveShadow = true;
    this.scene.add(mtnBase);

    // Lush green hillside patches
    const bushMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.85 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bush = new THREE.Mesh(new THREE.SphereGeometry(3.2, 8, 6), bushMat);
      bush.position.set(mx + Math.cos(a) * 12.5, 3.5 + (i % 2) * 3.5, mz + Math.sin(a) * 12.5);
      this.scene.add(bush);
    }

    // Solid Flat Panoramic Summit Lookout Terrace at y = 18.0m (16m x 16m)!
    this.helpers.addStaticBox(mx, 17.6, mz, 8.5, 0.4, 8.5, '#e2e8f0');

    // Summit Boarding Extension towards West cable car arrival (x = 702.5..704.5, y = 17.6)
    this.helpers.addStaticBox(703.2, 17.6, 0, 2.2, 0.4, 3.6, '#cbd5e1');

    // Panoramic Glass Safety Railings around the Summit (open West at z ∈ [-2.8, 2.8] for boarding!)
    const railColor = '#0ea5e9';
    this.helpers.addStaticBox(mx, 18.55, -8.3, 8.4, 0.55, 0.14, railColor);
    this.helpers.addStaticBox(mx, 18.55, 8.3, 8.4, 0.55, 0.14, railColor);
    this.helpers.addStaticBox(mx + 8.3, 18.55, mz, 0.14, 0.55, 8.4, railColor);
    this.helpers.addStaticBox(mx - 8.3, 18.55, -5.6, 0.14, 0.55, 2.8, railColor);
    this.helpers.addStaticBox(mx - 8.3, 18.55, 5.6, 0.14, 0.55, 2.8, railColor);

    // 2 Panoramic Lookout Benches at Summit (sittable with C!)
    for (const bz of [-5.2, 5.2]) {
      this.helpers.addStaticBox(mx + 5.2, 18.34, bz, 0.45, 0.34, 1.4, '#92400e');
      this.seats.push({
        id: `summit-bench-${bz}`,
        kind: 'stool',
        label: 'Mirante do Bondinho 🚡',
        actionHint: 'Curtindo a vista do alto do Morro! | C ou Espaço: Levantar',
        maxInteractDist: 2.8,
        dismountBoost: 5.0,
        getPose: (outPos, outQuat, outVel) => {
          outPos.set(mx + 5.2, 18.88, bz);
          outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
          outVel.set(0, 0, 0);
        }
      });
    }

    // Summit Flagpole!
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.1, 5.2, 8),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', metalness: 0.6 })
    );
    pole.position.set(mx + 6.2, 20.6, 0);
    this.flagMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 1.3, 0.06),
      new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.5 })
    );
    this.flagMesh.position.set(mx + 7.3, 22.5, 0);
    this.scene.add(pole, this.flagMesh);
  }

  private buildCablesAndGondola(): void {
    // Dual Parallel Steel Cables from Base Tower -> Summit Tower (3.4m above gondola center)
    const cStart = this.startPos.clone().add(new THREE.Vector3(-1.5, 3.4, 0));
    const cEnd = this.endPos.clone().add(new THREE.Vector3(1.5, 3.4, 0));
    const diff = cEnd.clone().sub(cStart);
    const len = diff.length();

    const cableMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.8, roughness: 0.3 });
    for (const cz of [-0.55, 0.55]) {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, len, 8), cableMat);
      cable.position.copy(cStart).addScaledVector(diff, 0.5);
      cable.position.z += cz;
      cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.clone().normalize());
      this.scene.add(cable);
    }

    // Summit Cable Support Pylon
    const pylonMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.5, roughness: 0.4 });
    for (const pz of [-1.8, 1.8]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 5.2, 0.35), pylonMat);
      post.position.set(705.2, 20.4, pz);
      this.scene.add(post);
    }
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.4, 4.2), pylonMat);
    crossBar.position.set(705.2, 22.8, 0);
    this.scene.add(crossBar);

    // ICONIC PANORAMIC GLASS BONDINHO GONDOLA!
    this.gondolaGroup = new THREE.Group();
    const redMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      roughness: 0.1,
      metalness: 0.25,
      transparent: true,
      opacity: 0.5
    });
    const hangerMat = new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.4, roughness: 0.35 });

    // Floor & lower red body
    const floor = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.25, 2.5), whiteMat);
    floor.position.y = -1.1;
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.85, 2.5), redMat);
    lowerHull.position.y = -0.6;
    lowerHull.castShadow = true;

    // Panoramic glass walls
    const glassBox = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.35, 2.4), glassMat);
    glassBox.position.y = 0.48;

    // Roof + yellow suspension arm & pulley trolley
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.28, 2.6), redMat);
    roof.position.y = 1.25;
    roof.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.1, 0.24), hangerMat);
    arm.position.y = 2.3;
    const trolley = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.38, 1.4), hangerMat);
    trolley.position.y = 3.35;

    this.gondolaGroup.add(floor, lowerHull, glassBox, roof, arm, trolley);
    this.gondolaGroup.position.copy(this.startPos);
    this.scene.add(this.gondolaGroup);

    // 2 Sittable Seats inside the Bondinho (C key to ride up to the 18m mountain summit & back!)
    for (const [idx, ox] of [
      [1, -0.75],
      [2, 0.75]
    ] as const) {
      this.seats.push({
        id: `bondinho-seat-${idx}`,
        kind: 'ferris',
        label: `Bondinho Panorâmico 🚡`,
        actionHint: 'Subindo no Bondinho até o Mirante! | C ou Espaço: Descer',
        maxInteractDist: 4.8,
        dismountBoost: 4.2,
        getPose: (outPos, outQuat, outVel) => {
          outPos.set(this.gondolaPos.x + ox, this.gondolaPos.y - 0.35, this.gondolaPos.z);
          outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0);
          outVel.copy(this.gondolaVel);
        }
      });
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;

    // Smooth 27-second round-trip cycle:
    // 0..5.5s: Pause at Base Station (easy boarding!)
    // 5.5..13.5s: Glide smoothly UP to Mountain Summit!
    // 13.5..19.0s: Pause at Summit Lookout (easy exit!)
    // 19.0..27.0s: Glide smoothly DOWN to Base Station!
    const cycle = this.elapsed % 27.0;
    let alpha = 0;
    if (cycle < 5.5) {
      alpha = 0;
    } else if (cycle < 13.5) {
      const t = (cycle - 5.5) / 8.0;
      alpha = t * t * (3 - 2 * t); // smoothstep
    } else if (cycle < 19.0) {
      alpha = 1;
    } else {
      const t = (cycle - 19.0) / 8.0;
      alpha = 1 - t * t * (3 - 2 * t);
    }

    const prev = this.gondolaPos.clone();
    this.gondolaPos.lerpVectors(this.startPos, this.endPos, alpha);
    // Gentle cable catenary sag
    this.gondolaPos.y -= Math.sin(alpha * Math.PI) * 0.75;
    if (dt > 0.0001) {
      this.gondolaVel.copy(this.gondolaPos).sub(prev).divideScalar(dt);
    }

    if (this.gondolaGroup) {
      this.gondolaGroup.position.copy(this.gondolaPos);
      this.gondolaGroup.rotation.z = Math.sin(this.elapsed * 1.6) * 0.025;
    }
    if (this.flagMesh) {
      this.flagMesh.rotation.y = Math.sin(this.elapsed * 2.6) * 0.25;
    }
  }
}
