import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat, ShopItem } from './types';
import { COLLISION_GROUP_WORLD, makeCollisionGroups } from './WobblyCharacter';

/**
 * Builds Bridge 2->3 (x = 93..111) and Island 3 — "Ilha dos Pets & Wobbly Pet Shop" (center x = 136, z = 0):
 * - Wobbly Pet Shop with spinning 3D Paw Sign, outdoor counter & sittable park benches
 * - Poleiro das Calopsitas (Cockatiel Perch Garden)
 * - Parcão (Dog Park with Doghouse & toys)
 * - Arranhador Gigante (Giant Cat Tree Plaza)
 * - Lagoa das Tartarugas (Turtle Pond with lily pads & basking rock)
 */
export class ThirdIsland {
  public readonly centerX = 136;
  public readonly centerZ = 0;
  public readonly seats: RideSeat[] = [];
  public readonly shopItems: ShopItem[] = [];

  private pawSign!: THREE.Group;
  private hangingYarn!: THREE.Group;
  private bunnyGroup!: THREE.Group;
  private hamsterWheel!: THREE.Group;
  private shopAnts: { mesh: THREE.Mesh; baseX: number; baseY: number; phase: number }[] = [];
  private shopFish: { mesh: THREE.Mesh; phase: number }[] = [];
  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly helpers: WorldBuilderHelpers
  ) {
    this.buildConnectingBridge();
    this.buildThirdIslandBase();
    this.buildPetShop();
    this.buildNewPetShopAnimalsAndGoods();
    this.buildCockatielGarden();
    this.buildDogPark();
    this.buildCatTreePlaza();
    this.buildTurtlePond();
    this.buildBenches();
    this.buildTrees();
    this.spawnIslandPetsAndProps();
  }

  private buildConnectingBridge(): void {
    // Connects Island 2 east edge (x = 93) to Island 3 west edge (x = 111) -> 18m span
    const deckColor = '#d99b66';
    const trimColor = '#b0723e';

    this.helpers.addStaticBox(
      95.5,
      0.26,
      0,
      3.15,
      0.16,
      2.65,
      deckColor,
      new THREE.Euler(0, 0, 0.085),
      0.95
    );
    this.helpers.addStaticBox(102.0, 0.52, 0, 3.65, 0.16, 2.65, deckColor, undefined, 0.95);
    this.helpers.addStaticBox(
      108.5,
      0.26,
      0,
      3.15,
      0.16,
      2.65,
      deckColor,
      new THREE.Euler(0, 0, -0.085),
      0.95
    );

    const plankMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.85 });
    for (let x = 93.4; x <= 110.6; x += 0.95) {
      const distFromMid = Math.abs(x - 102);
      const y = distFromMid < 3.5 ? 0.69 : Math.max(0.14, 0.69 - (distFromMid - 3.5) * 0.085);
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 5.1), plankMat);
      plank.position.set(x, y, 0);
      plank.receiveShadow = true;
      this.scene.add(plank);
    }

    // Bridge side safety guardrails (teal!)
    for (const side of [-2.55, 2.55]) {
      this.helpers.addStaticBox(102.0, 1.05, side, 9.2, 0.42, 0.12, '#2ec4b6');
      for (const px of [94.5, 99.5, 104.5, 109.5]) {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.28, 3.6, 10),
          new THREE.MeshStandardMaterial({ color: '#7c4d2b', roughness: 0.85 })
        );
        pillar.position.set(px, -1.1, side);
        pillar.castShadow = true;
        this.scene.add(pillar);
      }
    }

    // Twin Pet Bridge Suspension Towers (teal & coral)
    const towerMat = new THREE.MeshStandardMaterial({ color: '#14b8a6', roughness: 0.45 });
    const coralMat = new THREE.MeshStandardMaterial({ color: '#ff924c', roughness: 0.4 });
    const cableMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });

    for (const tx of [97.5, 106.5]) {
      for (const tz of [-2.6, 2.6]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.46, 5.8, 0.46), towerMat);
        post.position.set(tx, 2.7, tz);
        post.castShadow = true;
        this.scene.add(post);

        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), coralMat);
        cap.position.set(tx, 5.7, tz);
        this.scene.add(cap);
      }
      const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 5.6), coralMat);
      crossbar.position.set(tx, 4.9, 0);
      crossbar.castShadow = true;
      this.scene.add(crossbar);
    }

    for (const tz of [-2.55, 2.55]) {
      this.addCable(new THREE.Vector3(92.8, 1.35, tz), new THREE.Vector3(97.5, 5.4, tz), cableMat);
      this.addCable(new THREE.Vector3(97.5, 5.4, tz), new THREE.Vector3(102.0, 2.8, tz), cableMat);
      this.addCable(new THREE.Vector3(102.0, 2.8, tz), new THREE.Vector3(106.5, 5.4, tz), cableMat);
      this.addCable(new THREE.Vector3(106.5, 5.4, tz), new THREE.Vector3(111.2, 1.35, tz), cableMat);
    }

    const flagColors = ['#2ec4b6', '#ff924c', '#ffd93b', '#ff70a6', '#8ac926', '#4cc9f0'];
    for (let i = 0; i < 9; i++) {
      const t = (i + 0.5) / 9;
      const fx = THREE.MathUtils.lerp(97.7, 106.3, t);
      const sag = Math.sin(t * Math.PI) * 0.65;
      const flag = new THREE.Mesh(
        new THREE.ConeGeometry(0.24, 0.45, 3),
        new THREE.MeshStandardMaterial({ color: flagColors[i % flagColors.length], roughness: 0.5 })
      );
      flag.rotation.x = Math.PI;
      flag.position.set(fx, 4.7 - sag, 0);
      this.scene.add(flag);
    }
  }

  private addCable(a: THREE.Vector3, b: THREE.Vector3, mat: THREE.Material): void {
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const vec = b.clone().sub(a);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, vec.length(), 8), mat);
    cyl.position.copy(mid);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vec.normalize());
    this.scene.add(cyl);
  }

  private buildThirdIslandBase(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    // Grassy Island 3 ground (50m x 50m -> x: 111..161, z: -25..25)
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
      new THREE.MeshStandardMaterial({ color: '#7ce063', roughness: 0.85 })
    );
    grassMesh.position.set(cx, -1, cz);
    grassMesh.receiveShadow = true;
    this.scene.add(grassMesh);

    const sandMesh = new THREE.Mesh(
      new THREE.BoxGeometry(56, 1.4, 56),
      new THREE.MeshStandardMaterial({ color: '#f7df99', roughness: 0.9 })
    );
    sandMesh.position.set(cx, -1.55, cz);
    sandMesh.receiveShadow = true;
    this.scene.add(sandMesh);

    // Warm cream garden paths connecting bridge -> Pet Shop -> 4 habitats -> Dino Bridge!
    const pathMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.82 });
    const mainWalk = new THREE.Mesh(new THREE.BoxGeometry(50, 0.06, 4.4), pathMat);
    mainWalk.position.set(cx, 0.02, 0);
    mainWalk.receiveShadow = true;
    this.scene.add(mainWalk);

    const northSouthWalk = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.06, 30), pathMat);
    northSouthWalk.position.set(cx - 1, 0.02, -1);
    northSouthWalk.receiveShadow = true;
    this.scene.add(northSouthWalk);

    // Central cozy pastel Pet Plaza circle
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(8.2, 8.5, 0.07, 32),
      new THREE.MeshStandardMaterial({ color: '#d1fae5', roughness: 0.8 })
    );
    plaza.position.set(cx - 1, 0.024, 0);
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    // Perimeter wooden fences (open West gateway at x = 111.6, z ∈ [-3.2, 3.2])
    const fenceColor = '#d49a6a';
    const postColor = '#a97142';
    const minX = cx - 24.4;
    const maxX = cx + 24.4;
    const minZ = -24.4;
    const maxZ = 24.4;

    // North fence split around Zoo Bridge gateway (x ∈ [119, 127])
    this.helpers.addStaticBox(115.3, 0.65, minZ, 3.7, 0.12, 0.08, fenceColor);
    this.helpers.addStaticBox(143.7, 0.65, minZ, 16.7, 0.12, 0.08, fenceColor);
    // South fence split around Beach Park Bridge gateway (x ∈ [131, 141])
    this.helpers.addStaticBox(121.3, 0.65, maxZ, 9.7, 0.12, 0.08, fenceColor);
    this.helpers.addStaticBox(150.7, 0.65, maxZ, 9.7, 0.12, 0.08, fenceColor);
    // East fence split around Jurassic Bridge gateway (z = -24.4..-3.2 and z = 3.2..24.4)
    this.helpers.addStaticBox(maxX, 0.65, -13.8, 0.08, 0.12, 10.6, fenceColor);
    this.helpers.addStaticBox(maxX, 0.65, 13.8, 0.08, 0.12, 10.6, fenceColor);
    this.helpers.addStaticBox(minX, 0.65, -13.8, 0.08, 0.12, 10.6, fenceColor);
    this.helpers.addStaticBox(minX, 0.65, 13.8, 0.08, 0.12, 10.6, fenceColor);

    for (let i = -22; i <= 22; i += 4) {
      if (cx + i < 119 || cx + i > 127) {
        this.helpers.addStaticBox(cx + i, 0.5, minZ, 0.14, 0.5, 0.14, postColor);
      }
      if (Math.abs(i) >= 6) {
        this.helpers.addStaticBox(cx + i, 0.5, maxZ, 0.14, 0.5, 0.14, postColor);
      }
      if (Math.abs(i) >= 4) {
        this.helpers.addStaticBox(maxX, 0.5, i, 0.14, 0.5, 0.14, postColor);
        this.helpers.addStaticBox(minX, 0.5, i, 0.14, 0.5, 0.14, postColor);
      }
    }

    // Prehistoric Stone & Torch pillars on Island 3 East gateway leading to Dino Island!
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.9 });
    const flameMat = new THREE.MeshStandardMaterial({
      color: '#f97316',
      emissive: '#ea580c',
      emissiveIntensity: 1.1
    });
    for (const zSign of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.8, 0.65), stoneMat);
      p.position.set(maxX - 0.6, 1.9, zSign * 3.1);
      p.castShadow = true;
      this.scene.add(p);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.65, 6), flameMat);
      flame.position.set(maxX - 0.6, 4.1, zSign * 3.1);
      this.scene.add(flame);
    }

    // Welcoming Pet Island Gateway Arch at x = 113.2
    const archMat = new THREE.MeshStandardMaterial({ color: '#2ec4b6', roughness: 0.45 });
    const topMat = new THREE.MeshStandardMaterial({ color: '#ff924c', roughness: 0.4 });
    for (const zSign of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 4.6, 12), archMat);
      col.position.set(113.2, 2.3, zSign * 3.1);
      col.castShadow = true;
      this.scene.add(col);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.9, 7.0), topMat);
    header.position.set(113.2, 4.75, 0);
    header.castShadow = true;
    this.scene.add(header);
  }

  private buildPetShop(): void {
    // Cozy "Wobbly Pet Shop" on North-Center of Island 3 (x = 135, z = -15.5)
    const px = 135;
    const pz = -15.5;

    // Wooden patio deck in front
    const patio = new THREE.Mesh(
      new THREE.BoxGeometry(14.5, 0.14, 7.8),
      new THREE.MeshStandardMaterial({ color: '#f3d5b5', roughness: 0.85 })
    );
    patio.position.set(px, 0.07, pz + 6.4);
    patio.receiveShadow = true;
    this.scene.add(patio);

    // Main mint-and-cream building (walk-in hollow interior!)
    this.helpers.addHollowBuilding({
      x: px,
      z: pz,
      hx: 5.8,
      height: 5.4,
      hz: 3.6,
      wallColor: '#ecfdf5',
      floorColor: '#fef3c7',
      doorOffsetX: 0,
      doorWidth: 2.5,
      doorHeight: 2.8,
      doorColor: '#b45309',
      doubleDoor: true
    });
    this.helpers.addStaticBox(px, 5.65, pz, 6.2, 0.36, 3.9, '#2ec4b6');
    this.helpers.addStaticBox(px, 6.65, pz - 0.3, 3.8, 0.85, 2.4, '#fffbeb');
    this.helpers.addStaticBox(px, 7.65, pz - 0.3, 4.2, 0.28, 2.7, '#ff924c');

    // Mint-White-Coral striped awning
    const awningColors = ['#2ec4b6', '#ffffff', '#ff924c'];
    for (let i = 0; i < 9; i++) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(1.22, 0.16, 2.0),
        new THREE.MeshStandardMaterial({ color: awningColors[i % 3], roughness: 0.55 })
      );
      stripe.position.set(px - 4.88 + i * 1.22, 3.1, pz + 4.4);
      stripe.rotation.x = 0.24;
      stripe.castShadow = true;
      this.scene.add(stripe);
    }

    // Bright display windows
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 0.25,
      roughness: 0.18
    });
    for (const wx of [px - 3.6, px + 3.6]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.85, 0.14), glassMat);
      win.position.set(wx, 1.8, pz + 3.62);
      this.scene.add(win);
    }

    // --- WOBBLY PET SHOP INTERIOR ---
    // Indoor reception & checkout counter at back
    this.helpers.addStaticBox(px, 0.54, pz - 2.35, 3.0, 0.54, 0.65, '#2ec4b6');
    // Colorful pet supply shelves on back wall
    this.helpers.addStaticBox(px, 2.15, pz - 3.25, 3.4, 0.1, 0.35, '#fbbf24');
    const bagColors = ['#ff595e', '#4cc9f0', '#ffd93b', '#9b5de5', '#8ac926'];
    bagColors.forEach((col, idx) => {
      const bag = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.62, 0.28),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 })
      );
      bag.position.set(px - 2.4 + idx * 1.2, 2.55, pz - 3.22);
      bag.castShadow = true;
      this.scene.add(bag);
    });

    // Cozy indoor pet cushion area (left side) with a welcoming indoor cockatiel & cat!
    const petRug = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.6, 0.06, 20),
      new THREE.MeshStandardMaterial({ color: '#fbcfe8', roughness: 0.85 })
    );
    petRug.position.set(px - 3.6, 0.1, pz + 0.5);
    this.scene.add(petRug);
    this.helpers.spawnProp('cockatiel', px - 3.9, 0.55, pz + 0.3);
    this.helpers.spawnProp('cat', px - 3.1, 0.55, pz + 0.8);

    // Grooming tub & cozy sittable waiting sofa on right side!
    this.helpers.addStaticBox(px + 3.8, 0.45, pz - 1.5, 1.05, 0.45, 0.72, '#38bdf8');
    const sofaX = px + 3.7;
    const sofaZ = pz + 1.1;
    this.helpers.addStaticBox(sofaX, 0.35, sofaZ, 0.55, 0.35, 1.25, '#ff924c');
    this.helpers.addStaticBox(sofaX + 0.42, 0.72, sofaZ, 0.15, 0.44, 1.25, '#f97316');
    this.seats.push({
      id: 'petshop-indoor-sofa',
      kind: 'stool',
      label: 'Sofá do Pet Shop',
      actionHint: 'Brinque com os pets lá dentro! | C ou Espaço: Levantar',
      maxInteractDist: 2.6,
      dismountBoost: 5.5,
      getPose: (outPos, outQuat, outVel) => {
        outPos.set(sofaX - 0.1, 0.86, sofaZ);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
        outVel.set(0, 0, 0);
      }
    });

    // Outdoor pet-treats counter with colorful bowls
    this.helpers.addStaticBox(px - 3.6, 0.55, pz + 4.8, 1.9, 0.55, 0.72, '#fbbf24');
    const bowlColors = ['#ef4444', '#3b82f6', '#22c55e'];
    bowlColors.forEach((col, i) => {
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.26, 0.14, 12),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 })
      );
      bowl.position.set(px - 4.3 + i * 0.85, 1.17, pz + 4.8);
      this.scene.add(bowl);
    });

    // Giant spinning 3D Paw Print Sign on the roof!
    const pawGroup = new THREE.Group();
    pawGroup.position.set(px, 9.35, pz + 0.4);
    const pawMat = new THREE.MeshStandardMaterial({ color: '#ff70a6', roughness: 0.4 });
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.34, 20), pawMat);
    pad.rotation.x = Math.PI / 2;
    pad.scale.set(1.15, 1, 0.9);
    pad.position.set(0, -0.35, 0);
    pad.castShadow = true;
    pawGroup.add(pad);

    const toeCoords = [
      [-1.05, 0.45],
      [-0.38, 0.92],
      [0.38, 0.92],
      [1.05, 0.45]
    ];
    for (const [tx, ty] of toeCoords) {
      const toe = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.34, 16), pawMat);
      toe.rotation.x = Math.PI / 2;
      toe.position.set(tx, ty, 0);
      toe.castShadow = true;
      pawGroup.add(toe);
    }
    this.pawSign = pawGroup;
    this.scene.add(pawGroup);
  }

  private buildCockatielGarden(): void {
    // Poleiro das Calopsitas (Cockatiel Perch Garden) on East-North (x = 150, z = -10.5)
    const bx = 150;
    const bz = -10.5;

    // Bright pastel circular garden pad
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.4, 0.08, 24),
      new THREE.MeshStandardMaterial({ color: '#fef9c3', roughness: 0.8 })
    );
    pad.position.set(bx, 0.03, bz);
    pad.receiveShadow = true;
    this.scene.add(pad);

    // Central wooden bird perch tree (solid trunk + perch platforms!)
    this.helpers.addStaticBox(bx, 1.45, bz, 0.28, 1.45, 0.28, '#a16207');
    // Lower & upper perch platforms where cockatiels can hop and perch!
    this.helpers.addStaticBox(bx - 1.1, 1.15, bz, 1.0, 0.1, 0.35, '#fbbf24');
    this.helpers.addStaticBox(bx + 1.1, 1.85, bz + 0.2, 1.0, 0.1, 0.35, '#38bdf8');
    this.helpers.addStaticBox(bx, 2.85, bz, 0.95, 0.1, 0.95, '#ff70a6');

    // Decorative colorful perch rings
    const ringMat = new THREE.MeshStandardMaterial({ color: '#2ec4b6', roughness: 0.4 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 8, 20), ringMat);
    ring.position.set(bx - 1.4, 1.75, bz);
    this.scene.add(ring);
  }

  private buildDogPark(): void {
    // Parcão (Dog Park) on West-South of Island 3 (x = 123.5, z = 11.5)
    const dx = 123.5;
    const dz = 11.5;

    // Soft bright turf patch
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(10.5, 0.08, 9.5),
      new THREE.MeshStandardMaterial({ color: '#86efac', roughness: 0.85 })
    );
    pad.position.set(dx, 0.03, dz);
    pad.receiveShadow = true;
    this.scene.add(pad);

    // Cute Red-Roofed Wooden Doghouse (Casinha de Cachorro)
    const hx = dx - 2.6;
    const hz = dz + 1.8;
    this.helpers.addStaticBox(hx, 0.85, hz, 1.15, 0.85, 1.25, '#f5deb3');
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(1.95, 1.15, 4),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.55 })
    );
    roof.position.set(hx, 2.22, hz);
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    this.scene.add(roof);

    // Dark arched doorway on front of doghouse
    const doorway = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 1.1, 0.12),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9 })
    );
    doorway.position.set(hx, 0.58, hz - 1.25);
    this.scene.add(doorway);

    // Cute white dog bone emblem above doorway
    const boneMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 });
    const boneBar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.08), boneMat);
    boneBar.position.set(hx, 1.38, hz - 1.28);
    this.scene.add(boneBar);
    for (const bxOff of [-0.26, 0.26]) {
      for (const byOff of [-0.05, 0.05]) {
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), boneMat);
        knob.position.set(hx + bxOff, 1.38 + byOff, hz - 1.28);
        this.scene.add(knob);
      }
    }

    // Playful red fire hydrant in corner
    const hydrant = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.24, 0.78, 12),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 })
    );
    hydrant.position.set(dx + 3.4, 0.39, dz - 2.6);
    hydrant.castShadow = true;
    this.scene.add(hydrant);
  }

  private buildCatTreePlaza(): void {
    // Arranhador Gigante (Giant Cat Tree) on Center-South (x = 136, z = 13.0)
    const cx = 136;
    const cz = 13.0;

    // Cozy lavender carpet pad
    const carpet = new THREE.Mesh(
      new THREE.CylinderGeometry(4.3, 4.5, 0.08, 24),
      new THREE.MeshStandardMaterial({ color: '#f5d0fe', roughness: 0.85 })
    );
    carpet.position.set(cx, 0.03, cz);
    carpet.receiveShadow = true;
    this.scene.add(carpet);

    // Multi-level cat tower base, sisal scratching posts & cozy platforms!
    this.helpers.addStaticBox(cx, 0.18, cz, 1.7, 0.18, 1.5, '#f472b6');
    this.helpers.addStaticBox(cx - 0.9, 0.9, cz, 0.22, 0.72, 0.22, '#d6a76c');
    this.helpers.addStaticBox(cx + 0.9, 1.35, cz, 0.22, 1.18, 0.22, '#d6a76c');

    // Step 1 & Top Cozy Cat Bed Platform
    this.helpers.addStaticBox(cx - 0.9, 1.68, cz, 0.85, 0.12, 0.85, '#fbcfe8');
    this.helpers.addStaticBox(cx + 0.9, 2.58, cz, 0.95, 0.14, 0.95, '#f9a8d4');

    // Hanging swaying pink yarn ball!
    this.hangingYarn = new THREE.Group();
    this.hangingYarn.position.set(cx + 0.9, 2.45, cz - 0.65);
    const string = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.018, 0.75, 6),
      new THREE.MeshStandardMaterial({ color: '#ffffff' })
    );
    string.position.y = -0.38;
    const yarn = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 14, 12),
      new THREE.MeshStandardMaterial({ color: '#ec4899', roughness: 0.7 })
    );
    yarn.position.y = -0.82;
    yarn.castShadow = true;
    this.hangingYarn.add(string, yarn);
    this.scene.add(this.hangingYarn);
  }

  private buildTurtlePond(): void {
    // Lagoa das Tartarugas (Turtle Pond) on East-South (x = 149.5, z = 10.5)
    const tx = 149.5;
    const tz = 10.5;

    // Shallow crystal-blue pond water visual
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 4.6, 0.12, 28),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        roughness: 0.18,
        metalness: 0.1,
        transparent: true,
        opacity: 0.88
      })
    );
    water.position.set(tx, 0.07, tz);
    water.receiveShadow = true;
    this.scene.add(water);

    // Decorative rounded garden stones around the pond edge
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.85, flatShading: true });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48 + (i % 3) * 0.12, 0), stoneMat);
      stone.scale.set(1.2, 0.65, 1.1);
      stone.position.set(tx + Math.cos(a) * 4.55, 0.18, tz + Math.sin(a) * 4.55);
      stone.castShadow = true;
      this.scene.add(stone);
    }

    // Flat sunny basking rock in the middle of the pond!
    this.helpers.addStaticBox(tx, 0.22, tz, 1.15, 0.22, 0.95, '#cbd5e1');

    // Green Lily Pads + Pink Lotus Flowers!
    const lilyMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.6 });
    const lotusMat = new THREE.MeshStandardMaterial({ color: '#f472b6', roughness: 0.4 });
    const lilyCoords = [
      [tx - 2.2, tz - 1.5],
      [tx + 2.3, tz - 1.8],
      [tx - 1.9, tz + 2.1],
      [tx + 2.1, tz + 1.9]
    ];
    for (const [lx, lz] of lilyCoords) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.04, 14), lilyMat);
      pad.position.set(lx, 0.15, lz);
      this.scene.add(pad);

      const flower = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.22, 6), lotusMat);
      flower.rotation.x = Math.PI;
      flower.position.set(lx, 0.27, lz);
      this.scene.add(flower);
    }
  }

  private buildBenches(): void {
    // 2 Sittable Wooden Park Benches on the Pet Shop Plaza!
    const benchConfigs: { x: number; z: number; yaw: number; label: string }[] = [
      { x: 129.0, z: -4.2, yaw: Math.PI, label: 'Banco do Pet Shop' },
      { x: 141.0, z: -4.2, yaw: Math.PI, label: 'Banco do Pet Shop' }
    ];

    const woodMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.7 });
    const legMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5 });

    benchConfigs.forEach((cfg, idx) => {
      // Physics base collider
      this.helpers.addStaticBox(cfg.x, 0.34, cfg.z, 1.25, 0.34, 0.42, '#d97706');

      // Backrest & legs visual
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.58, 0.12), woodMat);
      back.position.set(cfg.x, 0.86, cfg.z - 0.34);
      back.castShadow = true;
      this.scene.add(back);

      for (const sx of [-1.05, 1.05]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.65, 0.72), legMat);
        leg.position.set(cfg.x + sx, 0.32, cfg.z);
        this.scene.add(leg);
      }

      // Register as sittable RideSeat!
      this.seats.push({
        id: `petshop-bench-${idx}`,
        kind: 'stool',
        label: cfg.label,
        actionHint: 'Relaxe e segure seus pets no colo! | C ou Espaço: Levantar',
        maxInteractDist: 2.8,
        dismountBoost: 6.0,
        getPose: (outPos, outQuat, outVel) => {
          outPos.set(cfg.x, 0.86, cfg.z + 0.06);
          outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), cfg.yaw);
          outVel.set(0, 0, 0);
        }
      });
    });
  }

  private buildTrees(): void {
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#8d5b4c', roughness: 0.9 });
    const leafColors = ['#43aa8b', '#52b788', '#8ac926', '#f472b6'];
    const coords = [
      [116, -19],
      [116, -9],
      [148, -20],
      [157, -18],
      [157, -5.5],
      [157, 19],
      [116, 20]
    ];

    coords.forEach(([x, z], idx) => {
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(x, 1.2, z)
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.cylinder(1.2, 0.38).setCollisionGroups(
          makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)
        ),
        body
      );

      const group = new THREE.Group();
      group.position.set(x, 0, z);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.4, 8), trunkMat);
      trunk.position.y = 1.2;
      trunk.castShadow = true;
      group.add(trunk);

      const leafMat = new THREE.MeshStandardMaterial({
        color: leafColors[idx % leafColors.length],
        roughness: 0.8,
        flatShading: true
      });
      const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.55, 0), leafMat);
      crown1.position.set(0, 3.1, 0);
      crown1.castShadow = true;
      const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1, 0), leafMat);
      crown2.position.set(0.55, 3.85, -0.3);
      crown2.castShadow = true;
      group.add(crown1, crown2);
      this.scene.add(group);
    });
  }

  private spawnIslandPetsAndProps(): void {
    // 1. Calopsitas (Cockatiels) at the Cockatiel Perch Garden!
    this.helpers.spawnProp('cockatiel', 148.9, 1.55, -10.5);
    this.helpers.spawnProp('cockatiel', 151.1, 2.25, -10.3);

    // 2. Cachorros (Dogs) at the Dog Park!
    this.helpers.spawnProp('dog', 124.2, 0.55, 10.6);
    this.helpers.spawnProp('dog', 126.2, 0.55, 12.6);
    this.helpers.spawnProp('ball', 125.0, 0.7, 9.2);

    // 3. Gatos (Cats) at the Giant Cat Tree!
    this.helpers.spawnProp('cat', 135.1, 2.1, 13.0);
    this.helpers.spawnProp('cat', 137.4, 0.55, 11.4);

    // 4. Tartarugas (Turtles) at the Turtle Pond!
    this.helpers.spawnProp('turtle', 149.5, 0.7, 10.5);
    this.helpers.spawnProp('turtle', 147.8, 0.55, 11.8);

    // Extra pet-shop patio stool
    this.helpers.spawnProp('stool', 138.8, 0.45, -10.5);
  }

  private buildNewPetShopAnimalsAndGoods(): void {
    // 1. 🐰 COELHO (Fluffy White Bunny hopping in patio hutch at x = 129.4, z = -10.2) — R$ 10!
    {
      const bx = 129.4;
      const bz = -10.2;
      this.helpers.addStaticBox(bx, 0.42, bz, 1.05, 0.42, 0.85, '#d97706');
      const whiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.65 });
      const pinkMat = new THREE.MeshStandardMaterial({ color: '#f9a8d4', roughness: 0.5 });
      const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });

      this.bunnyGroup = new THREE.Group();
      this.bunnyGroup.position.set(bx, 0.84, bz);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), whiteMat);
      body.scale.set(0.95, 0.9, 1.25);
      body.position.y = 0.24;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), whiteMat);
      head.position.set(0, 0.46, 0.24);
      const tail = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), whiteMat);
      tail.position.set(0, 0.22, -0.34);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), pinkMat);
      nose.position.set(0, 0.45, 0.43);
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.26, 4, 6), whiteMat);
        ear.position.set(s * 0.09, 0.72, 0.22);
        ear.rotation.z = -s * 0.14;
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), eyeMat);
        eye.position.set(s * 0.1, 0.5, 0.39);
        this.bunnyGroup.add(ear, eye);
      }
      this.bunnyGroup.add(body, head, tail, nose);
      this.scene.add(this.bunnyGroup);

      this.shopItems.push({
        id: 'petshop-rabbit',
        label: 'Coelho Fofo 🐰 (R$ 10)',
        price: 10,
        pos: new THREE.Vector3(bx, 1.0, bz + 1.0),
        kind: 'prop',
        propKinds: ['cat']
      });
    }

    // 2. 🐹 HAMSTER NA RODINHA (Inside on counter left: x = 132.4, z = -17.6) — R$ 10!
    {
      const hx = 132.4;
      const hz = -17.6;
      const glassMat = new THREE.MeshStandardMaterial({
        color: '#e0f2fe',
        roughness: 0.1,
        transparent: true,
        opacity: 0.42
      });
      const tank = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 0.75), glassMat);
      tank.position.set(hx, 1.5, hz);
      this.scene.add(tank);

      this.hamsterWheel = new THREE.Group();
      this.hamsterWheel.position.set(hx, 1.48, hz);
      const wheel = new THREE.Mesh(
        new THREE.TorusGeometry(0.28, 0.04, 8, 16),
        new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.4 })
      );
      const hamBody = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.65 })
      );
      hamBody.position.set(0, -0.18, 0);
      this.hamsterWheel.add(wheel, hamBody);
      this.scene.add(this.hamsterWheel);

      this.shopItems.push({
        id: 'petshop-hamster',
        label: 'Hamster na Rodinha 🐹 (R$ 10)',
        price: 10,
        pos: new THREE.Vector3(hx, 1.0, hz + 1.2),
        kind: 'prop',
        propKinds: ['duck']
      });
    }

    // 3. 🐜 FORMIGUEIRO DE VIDRO COM FORMIGAS (Inside on counter center: x = 135.0, z = -17.6) — R$ 10!
    {
      const ax = 135.0;
      const az = -17.6;
      const sandBlock = new THREE.Mesh(
        new THREE.BoxGeometry(1.25, 0.85, 0.24),
        new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.9, transparent: true, opacity: 0.75 })
      );
      sandBlock.position.set(ax, 1.52, az);
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(1.34, 0.94, 0.3),
        new THREE.MeshStandardMaterial({ color: '#1e293b', wireframe: true })
      );
      frame.position.set(ax, 1.52, az);
      this.scene.add(sandBlock, frame);

      const antMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 });
      for (let i = 0; i < 8; i++) {
        const ant = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 6), antMat);
        ant.scale.set(1.5, 0.8, 0.9);
        const bx = ax - 0.42 + (i % 4) * 0.28;
        const by = 1.25 + Math.floor(i / 4) * 0.45;
        ant.position.set(bx, by, az + 0.14);
        this.scene.add(ant);
        this.shopAnts.push({ mesh: ant, baseX: bx, baseY: by, phase: i * 1.1 });
      }

      this.shopItems.push({
        id: 'petshop-ants',
        label: 'Formigueiro com Formigas 🐜 (R$ 10)',
        price: 10,
        pos: new THREE.Vector3(ax, 1.0, az + 1.2),
        kind: 'prop',
        propKinds: ['ball']
      });
    }

    // 4. 🐠 PEIXES NO AQUÁRIO DO PET SHOP (Inside on counter right: x = 137.4, z = -17.6) — R$ 10!
    {
      const fx = 137.4;
      const fz = -17.6;
      const waterBox = new THREE.Mesh(
        new THREE.BoxGeometry(1.35, 0.9, 0.75),
        new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.15, transparent: true, opacity: 0.5 })
      );
      waterBox.position.set(fx, 1.54, fz);
      this.scene.add(waterBox);

      const fishCols = ['#f97316', '#facc15', '#ec4899'];
      for (let i = 0; i < 3; i++) {
        const fish = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 8, 6),
          new THREE.MeshStandardMaterial({ color: fishCols[i], roughness: 0.3 })
        );
        fish.scale.set(1.5, 0.85, 0.65);
        fish.position.set(fx, 1.38 + i * 0.16, fz);
        this.scene.add(fish);
        this.shopFish.push({ mesh: fish, phase: i * 2.1 });
      }

      this.shopItems.push({
        id: 'petshop-fish',
        label: 'Peixinho de Aquário 🐠 (R$ 10)',
        price: 10,
        pos: new THREE.Vector3(fx, 1.0, fz + 1.2),
        kind: 'prop',
        propKinds: ['turtle']
      });
    }

    // 5. 🦜 GAIOLAS PARA VENDER (Display stand on East patio: x = 140.4, z = -10.2) — R$ 10!
    {
      const gx = 140.4;
      const gz = -10.2;
      this.helpers.addStaticBox(gx, 0.42, gz, 1.35, 0.42, 0.75, '#b45309');
      const cageColors = ['#facc15', '#38bdf8', '#f472b6'];
      for (let i = 0; i < 3; i++) {
        const cx = gx - 0.85 + i * 0.85;
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.34, 0.12, 10),
          new THREE.MeshStandardMaterial({ color: cageColors[i], roughness: 0.4 })
        );
        base.position.set(cx, 0.9, gz);
        const bars = new THREE.Mesh(
          new THREE.CylinderGeometry(0.3, 0.3, 0.65, 10),
          new THREE.MeshStandardMaterial({ color: '#e2e8f0', wireframe: true })
        );
        bars.position.set(cx, 1.28, gz);
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(0.3, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2),
          new THREE.MeshStandardMaterial({ color: cageColors[i], wireframe: true })
        );
        dome.position.set(cx, 1.6, gz);
        this.scene.add(base, bars, dome);
      }

      this.shopItems.push({
        id: 'petshop-cage',
        label: 'Gaiola para Pet 🦜 (R$ 10)',
        price: 10,
        pos: new THREE.Vector3(gx, 1.0, gz + 1.0),
        kind: 'prop',
        propKinds: ['cockatiel']
      });
    }

    // 6. 🦴 RAÇÃO PARA PETS (Stacked Premium Pet Food Bags on front patio: x = 135.0, z = -9.6) — R$ 10!
    {
      const rx = 135.0;
      const rz = -9.6;
      const bagCols = ['#ef4444', '#22c55e', '#3b82f6', '#f59e0b'];
      for (let i = 0; i < 4; i++) {
        const bag = new THREE.Mesh(
          new THREE.BoxGeometry(0.55, 0.82, 0.34),
          new THREE.MeshStandardMaterial({ color: bagCols[i], roughness: 0.65 })
        );
        bag.position.set(rx - 0.95 + i * 0.64, 0.55, rz);
        bag.castShadow = true;
        this.scene.add(bag);
      }
      // Pet food bowl filled with kibble!
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.34, 0.16, 12),
        new THREE.MeshStandardMaterial({ color: '#ec4899', roughness: 0.4 })
      );
      bowl.position.set(rx, 0.22, rz + 0.58);
      this.scene.add(bowl);

      this.shopItems.push({
        id: 'petshop-food',
        label: 'Ração Premium para Pets 🦴 (R$ 10)',
        price: 10,
        pos: new THREE.Vector3(rx, 1.0, rz + 0.9),
        kind: 'prop',
        propKinds: ['burger', 'cake']
      });
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;
    if (this.pawSign) {
      this.pawSign.rotation.y += dt * 0.95;
    }
    if (this.hangingYarn) {
      this.hangingYarn.rotation.z = Math.sin(this.elapsed * 2.6) * 0.25;
    }
    if (this.bunnyGroup) {
      this.bunnyGroup.position.y = 0.84 + Math.abs(Math.sin(this.elapsed * 4.2)) * 0.22;
      this.bunnyGroup.rotation.y = Math.sin(this.elapsed * 1.1) * 0.45;
    }
    if (this.hamsterWheel) {
      this.hamsterWheel.rotation.z += dt * 5.2;
    }
    for (const a of this.shopAnts) {
      a.mesh.position.x = a.baseX + Math.sin(this.elapsed * 2.4 + a.phase) * 0.14;
      a.mesh.position.y = a.baseY + Math.cos(this.elapsed * 1.9 + a.phase) * 0.08;
    }
    for (const f of this.shopFish) {
      f.mesh.position.x = 137.4 + Math.sin(this.elapsed * 1.8 + f.phase) * 0.42;
      f.mesh.position.z = -17.6 + Math.cos(this.elapsed * 1.4 + f.phase) * 0.2;
    }
  }
}
