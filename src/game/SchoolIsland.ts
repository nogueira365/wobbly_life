import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat } from './types';
import { COLLISION_GROUP_WORLD, makeCollisionGroups } from './WobblyCharacter';

/**
 * Builds Bridge 8->9 (x = 511..529, z = 19.5) and Island 9 — "🏫 Ilha da Escola Wobbly" (x ∈ [529, 579], z ∈ [-25, 25]):
 * - Big colorful walk-in School Building with chalkboard, teacher, spinning globe, lockers & 6 sittable student desks (C)!
 * - Yellow School Bus parked out front with sittable driver's seat (C)!
 * - School Sports Court with soccer goal & basketballs, plus a waving Brazilian Flag!
 */
export class SchoolIsland {
  public readonly centerX = 554;
  public readonly centerZ = 0;
  public readonly seats: RideSeat[] = [];

  private globeMesh!: THREE.Mesh;
  private flagMesh!: THREE.Mesh;
  private teacherArm!: THREE.Mesh;
  private studentHeads: THREE.Group[] = [];
  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly helpers: WorldBuilderHelpers
  ) {
    this.buildSchoolBridge();
    this.buildIslandBase();
    this.buildSchoolBuilding();
    this.buildSchoolBus();
    this.buildSportsCourtAndFlag();
  }

  private buildSchoolBridge(): void {
    // Bridge connecting Island 8 South-East walkway (x = 511, z = 19.5) to Island 9 (x = 529, z = 19.5)
    const bz = 19.5;
    const deckColor = '#eab308';
    const railColor = '#2563eb';

    this.helpers.addStaticBox(513.5, 0.26, bz, 3.15, 0.16, 2.65, deckColor, new THREE.Euler(0, 0, 0.085), 0.95);
    this.helpers.addStaticBox(520.0, 0.52, bz, 3.65, 0.16, 2.65, deckColor, undefined, 0.95);
    this.helpers.addStaticBox(526.5, 0.26, bz, 3.15, 0.16, 2.65, deckColor, new THREE.Euler(0, 0, -0.085), 0.95);

    for (const side of [-2.55, 2.55]) {
      this.helpers.addStaticBox(520.0, 1.05, bz + side, 9.2, 0.42, 0.14, railColor);
      for (const px of [512.5, 517.5, 522.5, 527.5]) {
        const pillar = new THREE.Mesh(
          new THREE.BoxGeometry(0.36, 3.4, 0.36),
          new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.7 })
        );
        pillar.position.set(px, -1.0, bz + side);
        this.scene.add(pillar);
      }
    }
  }

  private buildIslandBase(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, -1.0, cz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(25, 1.0, 25)
        .setFriction(0.88)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const grass = new THREE.Mesh(
      new THREE.BoxGeometry(50, 2, 50),
      new THREE.MeshStandardMaterial({ color: '#74d658', roughness: 0.86 })
    );
    grass.position.set(cx, -1, cz);
    grass.receiveShadow = true;
    this.scene.add(grass);

    const sand = new THREE.Mesh(
      new THREE.BoxGeometry(56, 1.4, 56),
      new THREE.MeshStandardMaterial({ color: '#f7df99', roughness: 0.9 })
    );
    sand.position.set(cx, -1.55, cz);
    this.scene.add(sand);

    // Paved school courtyard walkways
    const pathMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.8 });
    const entryWalk = new THREE.Mesh(new THREE.BoxGeometry(28, 0.05, 4.2), pathMat);
    entryWalk.position.set(543, 0.02, 19.5);
    const mainWalk = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.05, 24), pathMat);
    mainWalk.position.set(554, 0.02, 8);
    const eastWalk = new THREE.Mesh(new THREE.BoxGeometry(26, 0.05, 4.2), pathMat);
    eastWalk.position.set(566, 0.02, 0);
    this.scene.add(entryWalk, mainWalk, eastWalk);

    // Perimeter fences (open West at z = 19.5 and open East at z = 0 for Zipline Island!)
    const fenceColor = '#f8fafc';
    this.helpers.addStaticBox(cx, 0.65, -24.4, 24.4, 0.14, 0.1, fenceColor);
    this.helpers.addStaticBox(cx, 0.65, 24.4, 24.4, 0.14, 0.1, fenceColor);
    this.helpers.addStaticBox(529.6, 0.65, -4.0, 0.1, 0.14, 20.4, fenceColor);
    this.helpers.addStaticBox(578.4, 0.65, -13.8, 0.1, 0.14, 10.6, fenceColor);
    this.helpers.addStaticBox(578.4, 0.65, 13.8, 0.1, 0.14, 10.6, fenceColor);
  }

  private buildSchoolBuilding(): void {
    // Walk-in Wobbly School at (554, 0, -11), 18m wide x 6.2m tall x 14m deep, doorway facing South (+Z)
    const sx = 554;
    const sz = -11;
    this.helpers.addHollowBuilding({
      x: sx,
      z: sz,
      hx: 9,
      height: 6.2,
      hz: 7,
      wallColor: '#fef3c7',
      floorColor: '#f1f5f9',
      doorWidth: 4.4,
      doorHeight: 3.4,
      doorColor: '#2563eb',
      doubleDoor: true
    });

    // Red School Roof overhang
    const schoolRoof = new THREE.Mesh(
      new THREE.BoxGeometry(19.2, 0.7, 15.2),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.65 })
    );
    schoolRoof.position.set(sx, 6.55, sz);
    schoolRoof.castShadow = true;
    this.scene.add(schoolRoof);

    // Golden School Bell Tower on top of roof!
    const bellTower = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 2.2, 2.6),
      new THREE.MeshStandardMaterial({ color: '#fef9c3', roughness: 0.7 })
    );
    bellTower.position.set(sx, 8.8, sz + 4.5);
    const bellRoof = new THREE.Mesh(
      new THREE.ConeGeometry(2.1, 1.8, 4),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.6 })
    );
    bellRoof.position.set(sx, 10.7, sz + 4.5);
    bellRoof.rotation.y = Math.PI / 4;
    const bell = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 0.65, 10),
      new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.5, roughness: 0.3 })
    );
    bell.position.set(sx, 8.6, sz + 4.5);
    this.scene.add(bellTower, bellRoof, bell);

    // Front colorful awning above school door
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 0.3, 1.6),
      new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.5 })
    );
    awning.position.set(sx, 3.85, sz + 7.7);
    this.scene.add(awning);

    // INSIDE THE CLASSROOM:
    // 1. Giant Green Chalkboard on North wall (z = sz - 6.4)
    const boardFrame = new THREE.Mesh(
      new THREE.BoxGeometry(7.6, 2.6, 0.18),
      new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.8 })
    );
    boardFrame.position.set(sx, 2.5, sz - 6.45);
    const boardGreen = new THREE.Mesh(
      new THREE.BoxGeometry(7.1, 2.2, 0.2),
      new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.9 })
    );
    boardGreen.position.set(sx, 2.5, sz - 6.42);
    // Chalk lines on board
    const chalkMat = new THREE.MeshStandardMaterial({ color: '#f8fafc' });
    for (let i = 0; i < 4; i++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(2.4 + (i % 2) * 1.4, 0.08, 0.04), chalkMat);
      line.position.set(sx - 1.2 + (i % 2) * 2.2, 3.1 - i * 0.42, sz - 6.3);
      this.scene.add(line);
    }
    this.scene.add(boardFrame, boardGreen);

    // 2. Teacher's Desk + Spinning Globe + Animated Teacher!
    this.helpers.addStaticBox(sx + 2.8, 0.5, sz - 4.2, 1.25, 0.5, 0.65, '#b45309');
    const globeStand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.2, 0.25, 8),
      new THREE.MeshStandardMaterial({ color: '#92400e' })
    );
    globeStand.position.set(sx + 3.6, 1.12, sz - 4.2);
    this.globeMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.4 })
    );
    this.globeMesh.position.set(sx + 3.6, 1.46, sz - 4.2);
    this.scene.add(globeStand, this.globeMesh);

    // Animated Teacher standing by chalkboard
    const teacher = new THREE.Group();
    teacher.position.set(sx - 1.2, 0, sz - 4.6);
    const tTorso = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.85, 0.4),
      new THREE.MeshStandardMaterial({ color: '#7c3aed', roughness: 0.6 })
    );
    tTorso.position.y = 1.05;
    const tHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.6 })
    );
    tHead.position.y = 1.72;
    for (const s of [-0.15, 0.15]) {
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.1, 0.65, 8),
        new THREE.MeshStandardMaterial({ color: '#1e293b' })
      );
      leg.position.set(s, 0.32, 0);
      teacher.add(leg);
    }
    this.teacherArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.65, 8),
      new THREE.MeshStandardMaterial({ color: '#7c3aed' })
    );
    this.teacherArm.position.set(0.45, 1.35, 0);
    this.teacherArm.rotation.z = 0.9;
    teacher.add(tTorso, tHead, this.teacherArm);
    this.scene.add(teacher);

    // 3. 6 Student Desks (3 columns x 2 rows) — all 6 chairs are sittable (C)!
    const studentColors = ['#ef4444', '#3b82f6', '#22c55e', '#f97316'];
    let idx = 0;
    for (const colX of [sx - 4.2, sx, sx + 4.2]) {
      for (const rowZ of [sz - 1.2, sz + 2.2]) {
        idx++;
        // Desk
        this.helpers.addStaticBox(colX, 0.45, rowZ - 0.55, 0.85, 0.45, 0.45, '#d97706');
        // Chair
        const chairZ = rowZ + 0.38;
        this.helpers.addStaticBox(colX, 0.28, chairZ, 0.34, 0.28, 0.34, '#3b82f6');

        // Put animated classmates in 3 of the desks, leave 3 open for you to sit!
        if (idx === 1 || idx === 3 || idx === 5) {
          const kid = new THREE.Group();
          kid.position.set(colX, 0.56, chairZ);
          const shirt = new THREE.Mesh(
            new THREE.BoxGeometry(0.5, 0.62, 0.36),
            new THREE.MeshStandardMaterial({ color: studentColors[idx % studentColors.length] })
          );
          shirt.position.y = 0.35;
          const headGroup = new THREE.Group();
          headGroup.position.y = 0.85;
          const head = new THREE.Mesh(
            new THREE.SphereGeometry(0.26, 10, 8),
            new THREE.MeshStandardMaterial({ color: '#fde68a' })
          );
          headGroup.add(head);
          kid.add(shirt, headGroup);
          this.scene.add(kid);
          this.studentHeads.push(headGroup);
        } else {
          this.seats.push({
            id: `school-desk-${idx}`,
            kind: 'stool',
            label: `Carteira Escolar #${idx} 🏫`,
            actionHint: 'Assistindo à aula na Escola Wobbly! | C ou Espaço: Levantar',
            maxInteractDist: 2.5,
            dismountBoost: 5.5,
            getPose: (outPos, outQuat, outVel) => {
              outPos.set(colX, 0.72, chairZ);
              outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
              outVel.set(0, 0, 0);
            }
          });
        }
      }
    }

    // 4. Colorful School Lockers along West wall (x = sx - 8.2)
    const lockerColors = ['#3b82f6', '#ef4444', '#22c55e', '#f59e0b'];
    for (let i = 0; i < 4; i++) {
      this.helpers.addStaticBox(sx - 8.15, 1.1, sz - 3.6 + i * 2.1, 0.42, 1.1, 0.9, lockerColors[i]);
    }
  }

  private buildSchoolBus(): void {
    // Classic Yellow School Bus parked at (540, 0, 9.5) with sittable Driver's Seat (C)!
    const bx = 540;
    const bz = 9.5;
    this.helpers.addStaticBox(bx, 1.35, bz, 3.6, 1.05, 1.35, '#facc15');
    // Hood
    this.helpers.addStaticBox(bx + 4.1, 0.95, bz, 0.85, 0.65, 1.22, '#eab308');

    // Black stripe + windows + wheels
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.7 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#bae6fd', roughness: 0.15, metalness: 0.2 });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9 });

    for (const sz of [-1.37, 1.37]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.22, 0.04), stripeMat);
      stripe.position.set(bx, 1.1, bz + sz);
      const win = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.72, 0.05), glassMat);
      win.position.set(bx, 1.85, bz + sz);
      this.scene.add(stripe, win);
    }
    for (const wx of [bx - 2.3, bx + 2.4]) {
      for (const wz of [bz - 1.25, bz + 1.25]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.36, 14), tireMat);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(wx, 0.52, wz);
        this.scene.add(wheel);
      }
    }

    // Sittable Bus Driver Seat (C)
    this.seats.push({
      id: 'school-bus-seat',
      kind: 'stool',
      label: 'Ônibus Escolar 🚌',
      actionHint: 'Buzinando no Ônibus Escolar! | C ou Espaço: Sair',
      maxInteractDist: 3.6,
      dismountBoost: 6.0,
      getPose: (outPos, outQuat, outVel) => {
        outPos.set(bx + 2.5, 2.55, bz);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
        outVel.set(0, 0, 0);
      }
    });
  }

  private buildSportsCourtAndFlag(): void {
    // School Sports Court at (566, 0, 11.5)
    const cx = 566;
    const cz = 11.5;
    const court = new THREE.Mesh(
      new THREE.BoxGeometry(15, 0.08, 12),
      new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.8 })
    );
    court.position.set(cx, 0.04, cz);
    court.receiveShadow = true;
    const lineMat = new THREE.MeshStandardMaterial({ color: '#ffffff' });
    const midLine = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 11.6), lineMat);
    midLine.position.set(cx, 0.05, cz);
    this.scene.add(court, midLine);

    // Soccer Goal on East end of court
    const goalMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
    const gPost1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.4, 8), goalMat);
    gPost1.position.set(cx + 6.8, 1.2, cz - 2.0);
    const gPost2 = gPost1.clone();
    gPost2.position.set(cx + 6.8, 1.2, cz + 2.0);
    const gBar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.1, 8), goalMat);
    gBar.rotation.x = Math.PI / 2;
    gBar.position.set(cx + 6.8, 2.4, cz);
    this.scene.add(gPost1, gPost2, gBar);

    // Spawn 2 bouncy balls on the school court!
    this.helpers.spawnProp('basketball', cx - 1.5, 1.2, cz);
    this.helpers.spawnProp('ball', cx + 1.5, 1.2, cz + 1.5);

    // Flagpole with Brazilian Flag in front of school (547, 0, 1.5)
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.1, 6.2, 10),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.6, roughness: 0.3 })
    );
    pole.position.set(547, 3.1, 1.5);
    this.flagMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 1.3, 0.06),
      new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.6 })
    );
    this.flagMesh.position.set(548.1, 5.4, 1.5);
    const diamond = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.72, 0.08),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.5 })
    );
    diamond.rotation.z = Math.PI / 4;
    const circle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.1, 12),
      new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.5 })
    );
    circle.rotation.x = Math.PI / 2;
    this.flagMesh.add(diamond, circle);
    this.scene.add(pole, this.flagMesh);
  }

  public update(dt: number): void {
    this.elapsed += dt;
    if (this.globeMesh) {
      this.globeMesh.rotation.y += dt * 0.9;
    }
    if (this.flagMesh) {
      this.flagMesh.rotation.y = Math.sin(this.elapsed * 2.8) * 0.22;
    }
    if (this.teacherArm) {
      this.teacherArm.rotation.z = 0.9 + Math.sin(this.elapsed * 3.5) * 0.35;
    }
    this.studentHeads.forEach((h, i) => {
      h.rotation.y = Math.sin(this.elapsed * 1.4 + i * 1.3) * 0.25;
    });
  }
}
