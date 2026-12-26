import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { GrabbableProp, PropKind, RideSeat } from './types';
import { COLLISION_GROUP_WORLD, makeCollisionGroups } from './WobblyCharacter';

interface FerrisCabin {
  angleOffset: number;
  body: RAPIER.RigidBody;
  group: THREE.Group;
}

interface CarouselHorse {
  group: THREE.Group;
  angle: number;
  phase: number;
  baseY: number;
}

export interface HollowBuildingOptions {
  x: number;
  z: number;
  hx: number;
  height: number;
  hz: number;
  wallColor: string;
  floorColor: string;
  doorOffsetX?: number;
  doorWidth?: number;
  doorHeight?: number;
  doorColor?: string;
  doubleDoor?: boolean;
}

export interface WorldBuilderHelpers {
  addStaticBox: (
    x: number,
    y: number,
    z: number,
    hx: number,
    hy: number,
    hz: number,
    color: string,
    rotEuler?: THREE.Euler,
    friction?: number
  ) => THREE.Mesh;
  addHollowBuilding: (opts: HollowBuildingOptions) => void;
  spawnProp: (kind: PropKind, x: number, y: number, z: number) => GrabbableProp;
}

/**
 * Builds the colorful Suspension Bridge (x = 25..43) and Island 2 (center x = 68, z = 0):
 * - Wobbly Bistrô Restaurant (patio, tables, umbrellas, spinning rooftop burger sign, food props)
 * - Amusement Park (rideable Ferris Wheel, spinning Carousel with bobbing horses, Giant Slide + Ball Pit, Can-Knockdown Booth)
 */
export class SecondIsland {
  public readonly centerX = 68;
  public readonly centerZ = 0;

  public readonly seats: RideSeat[] = [];

  // Animated landmarks & rides
  private burgerSign!: THREE.Group;

  // Ferris Wheel
  private ferrisWheelHub!: THREE.Group;
  private ferrisCabins: FerrisCabin[] = [];
  private readonly ferrisCenter = new THREE.Vector3(83, 8.2, -10.5);
  private readonly ferrisRadius = 6.2;
  private ferrisAngle = 0;
  private ferrisSpeed = 0.28;
  private ferrisTargetSpeed = 0.28;

  // Carousel
  private carouselBody!: RAPIER.RigidBody;
  private carouselGroup!: THREE.Group;
  private carouselHorses: CarouselHorse[] = [];
  private carouselAngle = 0;
  private carouselSpeed = 0.65;
  private carouselTargetSpeed = 0.65;
  private readonly carouselCenter = new THREE.Vector3(61.5, 0.32, 11.5);

  // Swing seat (physics pendulum!)
  private swingSeatBody!: RAPIER.RigidBody;
  private swingSeatMesh!: THREE.Mesh;
  private swingRopeLeft!: THREE.Mesh;
  private swingRopeRight!: THREE.Mesh;
  private readonly swingTopLeft = new THREE.Vector3(73.2, 4.4, 2.2);
  private readonly swingTopRight = new THREE.Vector3(73.2, 4.4, 3.8);
  private swingFacingSign = 1;

  // Giant Slide ride state
  private slideT = 0;
  private slideSpeed = 0;

  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly helpers: WorldBuilderHelpers
  ) {
    this.buildConnectingBridge();
    this.buildSecondIslandBase();
    this.buildRestaurant();
    this.buildFerrisWheel();
    this.buildCarousel();
    this.buildGiantSlideAndBallPit();
    this.buildCarnivalBooth();
    this.buildParkSwing();
    this.buildSecondIslandTrees();
    this.spawnSecondIslandProps();
  }

  private buildConnectingBridge(): void {
    // Bridge connects Island 1 east edge (x = 25) to Island 2 west edge (x = 43) -> 18m span
    // Smooth slight arch using 3 sections so Wobbly hover-spring walks seamlessly across!
    const deckColor = '#d99b66';
    const trimColor = '#b0723e';

    // Approach ramp from Island 1 (x = 24.5 .. 30.5)
    this.helpers.addStaticBox(
      27.5,
      0.26,
      0,
      3.15,
      0.16,
      2.65,
      deckColor,
      new THREE.Euler(0, 0, 0.085),
      0.95
    );
    // Center flat deck (x = 30.5 .. 37.5)
    this.helpers.addStaticBox(34.0, 0.52, 0, 3.65, 0.16, 2.65, deckColor, undefined, 0.95);
    // Descent ramp to Island 2 (x = 37.5 .. 43.5)
    this.helpers.addStaticBox(
      40.5,
      0.26,
      0,
      3.15,
      0.16,
      2.65,
      deckColor,
      new THREE.Euler(0, 0, -0.085),
      0.95
    );

    // Decorative wooden plank stripes along bridge
    const plankMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.85 });
    for (let x = 25.4; x <= 42.6; x += 0.95) {
      const distFromMid = Math.abs(x - 34);
      const y = distFromMid < 3.5 ? 0.69 : Math.max(0.14, 0.69 - (distFromMid - 3.5) * 0.085);
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 5.1), plankMat);
      plank.position.set(x, y, 0);
      plank.receiveShadow = true;
      this.scene.add(plank);
    }

    // Bridge side safety guardrails (solid physics colliders! Open 4.4m gap on North rail at x ∈ [31.8, 36.2] for Sky Budgie Stairs!)
    this.helpers.addStaticBox(28.3, 1.05, -2.55, 3.5, 0.42, 0.12, '#e63946');
    this.helpers.addStaticBox(39.7, 1.05, -2.55, 3.5, 0.42, 0.12, '#e63946');
    this.helpers.addStaticBox(34.0, 1.05, 2.55, 9.2, 0.42, 0.12, '#e63946');
    for (const side of [-2.55, 2.55]) {
      // Wooden support posts into the ocean
      for (const px of [26.5, 31.5, 36.5, 41.5]) {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.28, 3.6, 10),
          new THREE.MeshStandardMaterial({ color: '#7c4d2b', roughness: 0.85 })
        );
        pillar.position.set(px, -1.1, side);
        pillar.castShadow = true;
        this.scene.add(pillar);
      }
    }

    // Twin iconic Suspension Bridge Towers (red & yellow Wobbly style!)
    const towerMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.45 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.4 });
    const cableMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });

    for (const tx of [29.5, 38.5]) {
      for (const tz of [-2.6, 2.6]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.46, 5.8, 0.46), towerMat);
        post.position.set(tx, 2.7, tz);
        post.castShadow = true;
        this.scene.add(post);

        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), goldMat);
        cap.position.set(tx, 5.7, tz);
        this.scene.add(cap);
      }
      // Crossbar overhead arch
      const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 5.6), goldMat);
      crossbar.position.set(tx, 4.9, 0);
      crossbar.castShadow = true;
      this.scene.add(crossbar);
    }

    // Main suspension cables connecting towers & bridge ends
    for (const tz of [-2.55, 2.55]) {
      this.addCable(new THREE.Vector3(24.8, 1.35, tz), new THREE.Vector3(29.5, 5.4, tz), cableMat);
      this.addCable(new THREE.Vector3(29.5, 5.4, tz), new THREE.Vector3(34.0, 2.8, tz), cableMat);
      this.addCable(new THREE.Vector3(34.0, 2.8, tz), new THREE.Vector3(38.5, 5.4, tz), cableMat);
      this.addCable(new THREE.Vector3(38.5, 5.4, tz), new THREE.Vector3(43.2, 1.35, tz), cableMat);
    }

    // Festive colorful bunting flags hanging between the bridge towers!
    const flagColors = ['#ffd93b', '#4cc9f0', '#ff595e', '#2ec4b6', '#9b5de5', '#ff924c'];
    for (let i = 0; i < 9; i++) {
      const t = (i + 0.5) / 9;
      const fx = THREE.MathUtils.lerp(29.7, 38.3, t);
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

  private buildSecondIslandBase(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    // Main grassy Island 2 ground (50m x 50m -> x: 43..93, z: -25..25)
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
      new THREE.MeshStandardMaterial({ color: '#78d65e', roughness: 0.85 })
    );
    grassMesh.position.set(cx, -1, cz);
    grassMesh.receiveShadow = true;
    this.scene.add(grassMesh);

    // Sandy beach collar
    const sandMesh = new THREE.Mesh(
      new THREE.BoxGeometry(56, 1.4, 56),
      new THREE.MeshStandardMaterial({ color: '#f7df99', roughness: 0.9 })
    );
    sandMesh.position.set(cx, -1.55, cz);
    sandMesh.receiveShadow = true;
    this.scene.add(sandMesh);

    // Warm boardwalk/plaza pathways connecting bridge 1 -> restaurant -> amusement park -> bridge 2
    const pathMat = new THREE.MeshStandardMaterial({ color: '#f4e4c1', roughness: 0.82 });
    const mainWalk = new THREE.Mesh(new THREE.BoxGeometry(50, 0.06, 4.4), pathMat);
    mainWalk.position.set(cx, 0.02, 0);
    mainWalk.receiveShadow = true;
    this.scene.add(mainWalk);

    const northSouthWalk = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.06, 36), pathMat);
    northSouthWalk.position.set(cx - 8, 0.02, 0);
    northSouthWalk.receiveShadow = true;
    this.scene.add(northSouthWalk);

    // Amusement park festive plaza pad (pink/cream star area)
    const parkPad = new THREE.Mesh(
      new THREE.CylinderGeometry(13.5, 13.8, 0.07, 36),
      new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.8 })
    );
    parkPad.position.set(cx + 9, 0.022, 2);
    parkPad.receiveShadow = true;
    this.scene.add(parkPad);

    // Perimeter safety fences (with 6m open gateway on WEST side at x = 43.6, z ∈ [-3, 3] for the bridge!)
    const fenceColor = '#d49a6a';
    const postColor = '#a97142';
    const minX = cx - 24.4;
    const maxX = cx + 24.4;
    const minZ = -24.4;
    const maxZ = 24.4;

    // North fence split around Fishing Lake gateway (x ∈ [78.5, 85.5]); South fence split around Highway gateway (x ∈ [62, 72])!
    this.helpers.addStaticBox(61.05, 0.65, minZ, 17.45, 0.12, 0.08, fenceColor);
    this.helpers.addStaticBox(88.95, 0.65, minZ, 3.45, 0.12, 0.08, fenceColor);
    this.helpers.addStaticBox(52.8, 0.65, maxZ, 9.2, 0.12, 0.08, fenceColor);
    this.helpers.addStaticBox(82.2, 0.65, maxZ, 10.2, 0.12, 0.08, fenceColor);
    // East fence split around Pet Island bridge gateway (z = -24.4..-3.2 and z = 3.2..24.4)
    this.helpers.addStaticBox(maxX, 0.65, -13.8, 0.08, 0.12, 10.6, fenceColor);
    this.helpers.addStaticBox(maxX, 0.65, 13.8, 0.08, 0.12, 10.6, fenceColor);
    // West fence split around bridge gateway (z = -24.4..-3.2 and z = 3.2..24.4)
    this.helpers.addStaticBox(minX, 0.65, -13.8, 0.08, 0.12, 10.6, fenceColor);
    this.helpers.addStaticBox(minX, 0.65, 13.8, 0.08, 0.12, 10.6, fenceColor);

    for (let i = -22; i <= 22; i += 4) {
      if (cx + i < 78.5 || cx + i > 85.5) {
        this.helpers.addStaticBox(cx + i, 0.5, minZ, 0.14, 0.5, 0.14, postColor);
      }
      if (cx + i < 62 || cx + i > 72) {
        this.helpers.addStaticBox(cx + i, 0.5, maxZ, 0.14, 0.5, 0.14, postColor);
      }
      if (Math.abs(i) >= 4) {
        this.helpers.addStaticBox(maxX, 0.5, i, 0.14, 0.5, 0.14, postColor);
        this.helpers.addStaticBox(minX, 0.5, i, 0.14, 0.5, 0.14, postColor);
      }
    }

    // East bridge entrance gateway pillars leading to Island 3 (Pet Island!)
    const petGateMat = new THREE.MeshStandardMaterial({ color: '#2ec4b6', roughness: 0.45 });
    const petOrbMat = new THREE.MeshStandardMaterial({ color: '#ff924c', roughness: 0.4 });
    for (const zSign of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 3.6, 12), petGateMat);
      p.position.set(maxX - 0.6, 1.8, zSign * 3.0);
      p.castShadow = true;
      this.scene.add(p);

      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), petOrbMat);
      orb.position.set(maxX - 0.6, 3.75, zSign * 3.0);
      this.scene.add(orb);
    }

    // Welcoming colorful Park Gateway Arch right at the Island 2 bridge entrance (x = 45.2)!
    const archMat = new THREE.MeshStandardMaterial({ color: '#9b5de5', roughness: 0.45 });
    const topMat = new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.4 });
    for (const zSign of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 4.6, 12), archMat);
      col.position.set(45.2, 2.3, zSign * 3.1);
      col.castShadow = true;
      this.scene.add(col);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.9, 7.0), topMat);
    header.position.set(45.2, 4.75, 0);
    header.castShadow = true;
    this.scene.add(header);
  }

  private buildRestaurant(): void {
    // Cozy "Wobbly Bistrô" Restaurant on the North-West of Island 2 (x = 57, z = -15.5)
    const rx = 57.5;
    const rz = -16.5;

    // Warm cream patio deck in front of the restaurant
    const patio = new THREE.Mesh(
      new THREE.BoxGeometry(14.5, 0.14, 9.2),
      new THREE.MeshStandardMaterial({ color: '#e9c496', roughness: 0.85 })
    );
    patio.position.set(rx, 0.07, rz + 7.2);
    patio.receiveShadow = true;
    this.scene.add(patio);

    // Main restaurant building (walk-in hollow interior!)
    this.helpers.addHollowBuilding({
      x: rx,
      z: rz,
      hx: 5.8,
      height: 5.6,
      hz: 3.6,
      wallColor: '#fff3e0',
      floorColor: '#f5d5a8',
      doorOffsetX: 0,
      doorWidth: 2.5,
      doorHeight: 2.8,
      doorColor: '#7f4f24',
      doubleDoor: true
    });
    // Terracotta roof trim & upper cozy attic
    this.helpers.addStaticBox(rx, 5.8, rz, 6.2, 0.35, 3.9, '#e76f51');
    this.helpers.addStaticBox(rx, 6.8, rz - 0.3, 3.8, 0.9, 2.4, '#ffead0');
    this.helpers.addStaticBox(rx, 7.85, rz - 0.3, 4.2, 0.28, 2.7, '#e76f51');

    // Classic green-white-red Italian/Bistro striped awning across front
    const awningColors = ['#2a9d8f', '#ffffff', '#e76f51'];
    for (let i = 0; i < 9; i++) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(1.22, 0.16, 2.0),
        new THREE.MeshStandardMaterial({ color: awningColors[i % 3], roughness: 0.55 })
      );
      stripe.position.set(rx - 4.88 + i * 1.22, 3.15, rz + 4.4);
      stripe.rotation.x = 0.24;
      stripe.castShadow = true;
      this.scene.add(stripe);
    }

    // Large glowing restaurant windows
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#fbbf24',
      emissiveIntensity: 0.35,
      roughness: 0.2
    });
    for (const wx of [rx - 3.6, rx + 3.6]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 0.14), glassMat);
      win.position.set(wx, 1.8, rz + 3.62);
      this.scene.add(win);
    }

    // --- WOBBLY BISTRÔ INTERIOR ---
    // Back kitchen serving counter + menu chalkboard!
    this.helpers.addStaticBox(rx, 0.55, rz - 2.45, 3.6, 0.55, 0.72, '#d4a373');
    const menuBoard = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.35, 0.1),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 })
    );
    menuBoard.position.set(rx, 2.75, rz - 3.38);
    this.scene.add(menuBoard);

    // Fresh gourmet food on the indoor kitchen counter!
    this.helpers.spawnProp('burger', rx - 1.6, 1.35, rz - 2.45);
    this.helpers.spawnProp('cake', rx, 1.38, rz - 2.45);
    this.helpers.spawnProp('soda', rx + 1.4, 1.35, rz - 2.45);

    // 2 Cozy Indoor Dining Tables (left & right) with sittable cushioned booths!
    for (const side of [-1, 1]) {
      const txIn = rx + side * 3.55;
      const tzIn = rz + 0.65;
      this.helpers.addStaticBox(txIn, 0.46, tzIn, 0.95, 0.46, 0.75, '#ffffff');
      this.helpers.spawnProp(side < 0 ? 'burger' : 'cake', txIn, 1.18, tzIn);

      for (const zSide of [-1, 1]) {
        const bz = tzIn + zSide * 1.25;
        this.helpers.addStaticBox(txIn, 0.34, bz, 0.9, 0.34, 0.36, '#2a9d8f');
        this.seats.push({
          id: `bistro-indoor-${side}-${zSide}`,
          kind: 'stool',
          label: 'Mesa do Wobbly Bistrô',
          actionHint: 'Bom apetite! | C ou Espaço: Levantar',
          maxInteractDist: 2.5,
          dismountBoost: 5.5,
          getPose: (outPos, outQuat, outVel) => {
            outPos.set(txIn, 0.86, bz);
            outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), zSide < 0 ? Math.PI : 0);
            outVel.set(0, 0, 0);
          }
        });
      }
    }

    // Outdoor serving counter right next to the window!
    this.helpers.addStaticBox(rx + 3.6, 0.55, rz + 4.8, 2.0, 0.55, 0.72, '#d4a373');

    // Giant spinning Rooftop Gourmet Burger Sign!
    const burgerGroup = new THREE.Group();
    burgerGroup.position.set(rx, 9.45, rz + 0.5);
    const bunMat = new THREE.MeshStandardMaterial({ color: '#f4a261', roughness: 0.65 });
    const pattyMat = new THREE.MeshStandardMaterial({ color: '#6b3e26', roughness: 0.8 });
    const cheeseMat = new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.45 });
    const lettuceMat = new THREE.MeshStandardMaterial({ color: '#52b788', roughness: 0.7 });

    const bottomBun = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.15, 0.42, 18), bunMat);
    bottomBun.position.y = -0.55;
    const patty = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.32, 0.38, 18), pattyMat);
    patty.position.y = -0.15;
    const cheese = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.12, 2.05), cheeseMat);
    cheese.position.y = 0.1;
    cheese.rotation.y = Math.PI / 4;
    const lettuce = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.3, 0.16, 12), lettuceMat);
    lettuce.position.y = 0.24;
    const topBun = new THREE.Mesh(
      new THREE.SphereGeometry(1.28, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      bunMat
    );
    topBun.position.y = 0.32;
    burgerGroup.add(bottomBun, patty, cheese, lettuce, topBun);
    this.burgerSign = burgerGroup;
    this.scene.add(burgerGroup);

    // 3 Outdoor Bistro Dining Tables with colorful Umbrellas!
    const tableCoords: [number, number, string][] = [
      [rx - 4.2, rz + 7.4, '#e63946'],
      [rx, rz + 8.6, '#2a9d8f'],
      [rx + 4.3, rz + 7.6, '#f4a261']
    ];
    for (const [tx, tz, umbrellaColor] of tableCoords) {
      // Solid table physics collider
      const tb = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(tx, 0.48, tz)
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.cylinder(0.48, 0.92).setCollisionGroups(
          makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)
        ),
        tb
      );

      // Pedestal + round white-cloth tabletop
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.26, 0.88, 10),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5 })
      );
      leg.position.set(tx, 0.44, tz);
      leg.castShadow = true;
      const top = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 0.95, 0.14, 20),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.65 })
      );
      top.position.set(tx, 0.92, tz);
      top.castShadow = true;
      top.receiveShadow = true;

      // Tablecloth red trim ring
      const cloth = new THREE.Mesh(
        new THREE.CylinderGeometry(0.96, 0.98, 0.12, 20),
        new THREE.MeshStandardMaterial({ color: umbrellaColor, roughness: 0.7 })
      );
      cloth.position.set(tx, 0.84, tz);

      // Patio Umbrella
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, 2.7, 8),
        new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.4, roughness: 0.4 })
      );
      pole.position.set(tx, 2.2, tz);
      const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(1.75, 0.68, 8),
        new THREE.MeshStandardMaterial({ color: umbrellaColor, roughness: 0.55 })
      );
      canopy.position.set(tx, 3.45, tz);
      canopy.castShadow = true;
      this.scene.add(leg, top, cloth, pole, canopy);
    }
  }

  private buildFerrisWheel(): void {
    // Iconic Giant Rideable Ferris Wheel at (83, 8.2, -10.5)!
    const { x, y, z } = this.ferrisCenter;
    const legMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.45, metalness: 0.25 });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.35, metalness: 0.3 });
    const spokeMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 });

    // Ground boarding platform directly underneath the wheel so players step right into cabins!
    this.helpers.addStaticBox(x, 0.45, z, 2.6, 0.45, 2.8, '#cbd5e1');
    // Gentle boarding ramp from the west side (-X)
    this.helpers.addStaticBox(
      x - 3.6,
      0.42,
      z,
      1.5,
      0.14,
      1.6,
      '#94a3b8',
      new THREE.Euler(0, 0, 0.28)
    );

    // A-frame support legs (front and back along Z)
    for (const zOff of [-1.45, 1.45]) {
      for (const xSign of [-1, 1]) {
        const legVec = new THREE.Vector3(-xSign * 3.2, y, 0);
        const legLen = legVec.length();
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, legLen, 10), legMat);
        leg.position.set(x + xSign * 1.6, y * 0.5, z + zOff);
        leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), legVec.normalize());
        leg.castShadow = true;
        this.scene.add(leg);
      }
    }

    // Center axle
    const axle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 3.4, 16),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 })
    );
    axle.rotation.x = Math.PI / 2;
    axle.position.set(x, y, z);
    this.scene.add(axle);

    // Rotating wheel hub
    this.ferrisWheelHub = new THREE.Group();
    this.ferrisWheelHub.position.set(x, y, z);

    for (const zOff of [-0.95, 0.95]) {
      const outerRim = new THREE.Mesh(
        new THREE.TorusGeometry(this.ferrisRadius, 0.14, 10, 36),
        rimMat
      );
      outerRim.position.z = zOff;
      outerRim.castShadow = true;
      this.ferrisWheelHub.add(outerRim);

      const innerRim = new THREE.Mesh(
        new THREE.TorusGeometry(this.ferrisRadius * 0.55, 0.08, 8, 28),
        spokeMat
      );
      innerRim.position.z = zOff;
      this.ferrisWheelHub.add(innerRim);
    }

    const cabinColors = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#9b5de5', '#ff924c', '#2ec4b6', '#ff70a6'];
    const numCabins = 8;

    for (let i = 0; i < numCabins; i++) {
      const angle = (i / numCabins) * Math.PI * 2;
      // Spokes
      for (const zOff of [-0.95, 0.95]) {
        const spoke = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.06, this.ferrisRadius * 2, 6),
          spokeMat
        );
        spoke.position.z = zOff;
        spoke.rotation.z = angle;
        this.ferrisWheelHub.add(spoke);
      }

      // Rideable kinematic cabin floor!
      const cxPos = x + Math.cos(angle) * this.ferrisRadius;
      const cyPos = y + Math.sin(angle) * this.ferrisRadius - 0.85;
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(cxPos, cyPos, z)
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.82, 0.1, 0.82)
          .setFriction(1.2)
          .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
        body
      );

      // Visual colorful cabin basket (stays upright!)
      const cabGroup = new THREE.Group();
      const cabMat = new THREE.MeshStandardMaterial({
        color: cabinColors[i % cabinColors.length],
        roughness: 0.45
      });
      const floor = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.18, 1.64), cabMat);
      floor.castShadow = true;
      floor.receiveShadow = true;
      cabGroup.add(floor);

      // Low cabin walls (with open entry on front/back so you can walk in easily!)
      const wallL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.65, 1.64), cabMat);
      wallL.position.set(-0.78, 0.36, 0);
      const wallR = wallL.clone();
      wallR.position.x = 0.78;
      cabGroup.add(wallL, wallR);

      // Cozy bench inside cabin
      const bench = new THREE.Mesh(
        new THREE.BoxGeometry(1.42, 0.14, 0.44),
        new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.6 })
      );
      bench.position.set(0, 0.28, -0.35);
      cabGroup.add(bench);

      // Hanger rod + colorful mini canopy
      const hanger = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 0.95, 8),
        spokeMat
      );
      hanger.position.y = 0.78;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.35, 4), cabMat);
      roof.position.y = 1.32;
      roof.rotation.y = Math.PI / 4;
      cabGroup.add(hanger, roof);

      cabGroup.position.set(cxPos, cyPos, z);
      this.scene.add(cabGroup);

      const cabinObj: FerrisCabin = { angleOffset: angle, body, group: cabGroup };
      this.ferrisCabins.push(cabinObj);

      this.seats.push({
        id: `ferris-${i}`,
        kind: 'ferris',
        label: 'Cabine da Roda-Gigante',
        actionHint: 'W/S: Acelerar ou inverter | Shift: Turbo',
        maxInteractDist: 3.1,
        getPose: (outPos, outQuat, outVel) => {
          const a = cabinObj.angleOffset + this.ferrisAngle;
          const p = cabinObj.group.position;
          outPos.set(p.x, p.y + 0.62, p.z - 0.18);
          outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
          outVel.set(
            -Math.sin(a) * this.ferrisRadius * this.ferrisSpeed,
            Math.cos(a) * this.ferrisRadius * this.ferrisSpeed,
            0
          );
        },
        onControl: (forward, _right, sprint) => {
          if (Math.abs(forward) > 0.05) {
            const mult = sprint ? 1.35 : 0.85;
            this.ferrisTargetSpeed = forward * mult;
          } else {
            this.ferrisTargetSpeed = 0.28;
          }
        },
        onExit: () => {
          this.ferrisTargetSpeed = 0.28;
        }
      });
    }

    this.scene.add(this.ferrisWheelHub);
  }

  private buildCarousel(): void {
    // Classic Spinning Merry-Go-Round / Carousel at (61.5, 0.32, 11.5)!
    const { x, y, z } = this.carouselCenter;

    this.carouselBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.28, 4.3)
        .setFriction(1.0)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      this.carouselBody
    );

    this.carouselGroup = new THREE.Group();
    this.carouselGroup.position.set(x, y, z);

    // Base platform
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(4.3, 4.5, 0.56, 28),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 })
    );
    deck.castShadow = true;
    deck.receiveShadow = true;
    this.carouselGroup.add(deck);

    const trim = new THREE.Mesh(
      new THREE.TorusGeometry(4.35, 0.12, 8, 28),
      new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.35 })
    );
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.25;
    this.carouselGroup.add(trim);

    // Central golden column
    const centerPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.85, 4.2, 14),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.35, metalness: 0.3 })
    );
    centerPillar.position.y = 2.2;
    centerPillar.castShadow = true;
    this.carouselGroup.add(centerPillar);

    // Circus striped tent roof (alternating red & white wedges!)
    const wedges = 12;
    const roofGroup = new THREE.Group();
    roofGroup.position.y = 4.3;
    for (let i = 0; i < wedges; i++) {
      const a0 = (i / wedges) * Math.PI * 2;
      const a1 = ((i + 1) / wedges) * Math.PI * 2;
      const shape = new THREE.ConeGeometry(4.75, 1.9, 1, 1, false, a0, a1 - a0);
      const col = i % 2 === 0 ? '#ef4444' : '#ffffff';
      const wedge = new THREE.Mesh(
        shape,
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.5, side: THREE.DoubleSide })
      );
      wedge.position.y = 0.8;
      roofGroup.add(wedge);
    }
    const topper = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 12, 12),
      new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.3, metalness: 0.5 })
    );
    topper.position.y = 1.95;
    roofGroup.add(topper);
    this.carouselGroup.add(roofGroup);

    // 6 Bobbing Pastel Toy Horses!
    const horseColors = ['#ff70a6', '#4cc9f0', '#ffd93b', '#9b5de5', '#2ec4b6', '#ff924c'];
    const poleMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.6, roughness: 0.25 });

    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const hx = Math.cos(angle) * 3.0;
      const hz = Math.sin(angle) * 3.0;

      // Vertical brass pole
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 4.1, 8), poleMat);
      pole.position.set(hx, 2.25, hz);
      this.carouselGroup.add(pole);

      // Cute blocky toy horse facing tangent direction
      const horse = new THREE.Group();
      const hMat = new THREE.MeshStandardMaterial({ color: horseColors[i], roughness: 0.45 });
      const saddleMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 });

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.48, 1.15), hMat);
      body.castShadow = true;
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.52, 0.32), hMat);
      neck.position.set(0, 0.36, -0.42);
      neck.rotation.x = 0.25;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.48), hMat);
      head.position.set(0, 0.56, -0.62);
      const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.12, 0.42), saddleMat);
      saddle.position.y = 0.26;
      horse.add(body, neck, head, saddle);

      const baseY = 1.35;
      horse.position.set(hx, baseY, hz);
      horse.rotation.y = -angle;
      this.carouselGroup.add(horse);

      const horseObj: CarouselHorse = { group: horse, angle, phase: i * 1.1, baseY };
      this.carouselHorses.push(horseObj);

      this.seats.push({
        id: `carousel-horse-${i}`,
        kind: 'carousel',
        label: 'Cavalinho do Carrossel',
        actionHint: 'W/S: Velocidade | Shift: Turbo',
        maxInteractDist: 2.9,
        getPose: (outPos, outQuat, outVel) => {
          const cQuat = new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 1, 0),
            this.carouselAngle
          );
          const localPos = new THREE.Vector3(
            horseObj.group.position.x,
            horseObj.group.position.y + 0.56,
            horseObj.group.position.z
          ).applyQuaternion(cQuat);
          outPos.copy(this.carouselCenter).add(localPos);

          outQuat.setFromAxisAngle(
            new THREE.Vector3(0, 1, 0),
            this.carouselAngle - horseObj.angle
          );

          // Tangential velocity (omega x r)
          outVel.set(
            this.carouselSpeed * localPos.z,
            Math.cos(this.elapsed * 2.8 + horseObj.phase) * 0.28 * 2.8,
            -this.carouselSpeed * localPos.x
          );
        },
        onControl: (forward, _right, sprint) => {
          if (Math.abs(forward) > 0.05) {
            const maxSpd = sprint ? 3.2 : 2.1;
            this.carouselTargetSpeed = forward * maxSpd;
          } else {
            this.carouselTargetSpeed = 0.65;
          }
        },
        onExit: () => {
          this.carouselTargetSpeed = 0.65;
        }
      });
    }

    this.scene.add(this.carouselGroup);
  }

  private buildGiantSlideAndBallPit(): void {
    // Giant Colorful Playground Slide at (77, 0, 12.5) sliding down into a Ball Pit!
    const sx = 78.5;
    const sz = 11.5;

    // Tall yellow tower platform (top at y = 3.6)
    this.helpers.addStaticBox(sx, 1.8, sz, 1.8, 1.8, 1.8, '#ffd93b');

    // Smooth climbable ramp up to the tower from the North (-Z)
    this.helpers.addStaticBox(
      sx,
      1.8,
      sz - 4.8,
      1.25,
      0.16,
      3.5,
      '#ff70a6',
      new THREE.Euler(0.52, 0, 0),
      1.0
    );

    // Slippery giant blue slide chute leading South (+Z) into the ball pit!
    this.helpers.addStaticBox(
      sx,
      1.95,
      sz + 4.3,
      1.15,
      0.14,
      3.35,
      '#38bdf8',
      new THREE.Euler(-0.56, 0, 0),
      0.03 // super slippery!
    );
    // Slide side rails so you stay right on the chute
    for (const side of [-1.2, 1.2]) {
      this.helpers.addStaticBox(
        sx + side,
        2.3,
        sz + 4.3,
        0.12,
        0.35,
        3.35,
        '#0284c7',
        new THREE.Euler(-0.56, 0, 0),
        0.05
      );
    }

    // Colorful Ball Pit enclosure right at the bottom of the slide (z = sz + 9.2 -> ~20.7)!
    const pitX = sx;
    const pitZ = sz + 8.6;
    const pitSize = 2.6;
    this.helpers.addStaticBox(pitX, 0.45, pitZ + pitSize, pitSize, 0.45, 0.2, '#ff595e');
    this.helpers.addStaticBox(pitX - pitSize, 0.45, pitZ, 0.2, 0.45, pitSize, '#ffca3a');
    this.helpers.addStaticBox(pitX + pitSize, 0.45, pitZ, 0.2, 0.45, pitSize, '#8ac926');
    // Low front lip under the slide exit
    this.helpers.addStaticBox(pitX, 0.22, pitZ - pitSize, pitSize, 0.22, 0.2, '#4cc9f0');

    // Soft bright floor mat inside ball pit
    const mat = new THREE.Mesh(
      new THREE.BoxGeometry(pitSize * 2 - 0.2, 0.08, pitSize * 2 - 0.2),
      new THREE.MeshStandardMaterial({ color: '#a855f7', roughness: 0.7 })
    );
    mat.position.set(pitX, 0.05, pitZ);
    mat.receiveShadow = true;
    this.scene.add(mat);

    // Fill the Ball Pit with 16 grabbable, super bouncy colorful pit balls!
    for (let i = 0; i < 16; i++) {
      const bx = pitX + ((i % 4) - 1.5) * 0.95 + (Math.random() - 0.5) * 0.25;
      const bz = pitZ + (Math.floor(i / 4) - 1.5) * 0.95 + (Math.random() - 0.5) * 0.25;
      const by = 0.55 + (i % 3) * 0.45;
      this.helpers.spawnProp('pitball', bx, by, bz);
    }

    // Rideable Giant Slide seat at top of tower -> slides right into the ball pit!
    const slideStart = new THREE.Vector3(sx, 4.05, sz + 1.45);
    const slideEnd = new THREE.Vector3(sx, 0.95, sz + 7.25);
    const slideDir = slideEnd.clone().sub(slideStart);

    this.seats.push({
      id: 'giant-slide',
      kind: 'slide',
      label: 'Escorregador Gigante',
      actionHint: 'W / Shift: Turbo na descida! | Espaço: Pular',
      maxInteractDist: 3.1,
      dismountBoost: 4.5,
      onEnter: () => {
        this.slideT = 0;
        this.slideSpeed = 0.28;
      },
      onControl: (forward, _right, sprint, dt) => {
        const accel = 0.55 + (forward > 0 ? 0.45 : 0) + (sprint ? 0.4 : 0);
        this.slideSpeed = Math.min(1.55, this.slideSpeed + accel * dt);
        this.slideT += this.slideSpeed * dt;
        if (this.slideT >= 1.0) {
          this.slideT = 1.0;
          return true; // auto-launch into ball pit!
        }
        return false;
      },
      onExit: () => {
        this.slideT = 0;
        this.slideSpeed = 0;
      },
      getPose: (outPos, outQuat, outVel) => {
        const t = THREE.MathUtils.clamp(this.slideT, 0, 1);
        outPos.lerpVectors(slideStart, slideEnd, t);
        // Face +Z (down the chute) and lean back happily while sliding!
        outQuat.setFromEuler(new THREE.Euler(0.38, Math.PI, 0, 'YXZ'));
        outVel.copy(slideDir).multiplyScalar(this.slideSpeed);
        if (t >= 0.98) {
          outVel.set(0, 2.2, 6.2);
        }
      }
    });
  }

  private buildCarnivalBooth(): void {
    // Fun "Derruba-Latas" Carnival Game Booth on South-West of Island 2 (x = 50.5, z = 13.5)!
    const bx = 50.5;
    const bz = 14.5;

    // Booth counter + back wall
    this.helpers.addStaticBox(bx, 0.55, bz, 2.5, 0.55, 0.75, '#ff595e');
    this.helpers.addStaticBox(bx, 1.8, bz + 2.3, 2.5, 1.8, 0.25, '#fff1e6');
    // Corner posts
    for (const px of [-2.3, 2.3]) {
      this.helpers.addStaticBox(bx + px, 1.9, bz, 0.14, 1.9, 0.14, '#ffd93b');
    }

    // Striped carnival roof
    for (let i = 0; i < 6; i++) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.92, 0.18, 3.3),
        new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? '#ef4444' : '#ffffff',
          roughness: 0.55
        })
      );
      stripe.position.set(bx - 2.3 + i * 0.92, 3.85, bz + 1.1);
      stripe.rotation.x = 0.14;
      stripe.castShadow = true;
      this.scene.add(stripe);
    }

    // Pyramid of 6 knockable carnival cans on the counter!
    const canPositions = [
      [bx - 0.55, 1.32, bz],
      [bx, 1.32, bz],
      [bx + 0.55, 1.32, bz],
      [bx - 0.28, 1.76, bz],
      [bx + 0.28, 1.76, bz],
      [bx, 2.2, bz]
    ];
    for (const [cx, cy, cz] of canPositions) {
      this.helpers.spawnProp('can', cx, cy, cz);
    }

    // 2 throw balls sitting on a side stool in front of the booth
    this.helpers.spawnProp('basketball', bx - 1.2, 0.5, bz - 2.6);
    this.helpers.spawnProp('ball', bx + 1.2, 0.6, bz - 2.8);
  }

  private buildParkSwing(): void {
    // Real Physics Park Swing Set at (73.2, 0, 3.0)!
    const sx = 73.2;
    const sz = 3.0;
    const frameMat = new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.45 });

    // Top bar static body
    const topBarBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(sx, 4.4, sz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.14, 0.14, 2.2).setCollisionGroups(
        makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)
      ),
      topBarBody
    );

    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 4.4, 10), frameMat);
    topBar.rotation.x = Math.PI / 2;
    topBar.position.set(sx, 4.4, sz);
    topBar.castShadow = true;
    this.scene.add(topBar);

    // A-frame side legs
    for (const zOff of [-2.0, 2.0]) {
      for (const xSign of [-1, 1]) {
        const legVec = new THREE.Vector3(-xSign * 1.4, 4.4, 0);
        const leg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.1, 0.12, legVec.length(), 8),
          frameMat
        );
        leg.position.set(sx + xSign * 0.7, 2.2, sz + zOff);
        leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), legVec.normalize());
        leg.castShadow = true;
        this.scene.add(leg);
      }
    }

    // Dynamic swinging wooden seat attached via Revolute joint around Z axis!
    this.swingSeatBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(sx, 1.35, sz)
        .setAngularDamping(0.35)
        .setLinearDamping(0.2)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.45, 0.08, 0.85)
        .setMass(2.8)
        .setFriction(0.95)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      this.swingSeatBody
    );

    const jointData = RAPIER.JointData.revolute(
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 3.05, z: 0 },
      { x: 0, y: 0, z: 1 }
    );
    const j = this.world.createImpulseJoint(jointData, topBarBody, this.swingSeatBody, true);
    j.setContactsEnabled(false);

    this.swingSeatMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.16, 1.7),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.6 })
    );
    this.swingSeatMesh.castShadow = true;
    this.scene.add(this.swingSeatMesh);

    const ropeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.5 });
    const ropeGeo = new THREE.CylinderGeometry(0.035, 0.035, 1, 6);
    this.swingRopeLeft = new THREE.Mesh(ropeGeo, ropeMat);
    this.swingRopeRight = new THREE.Mesh(ropeGeo, ropeMat);
    this.scene.add(this.swingRopeLeft, this.swingRopeRight);

    // Rideable Park Swing seat!
    this.seats.push({
      id: 'park-swing',
      kind: 'swing',
      label: 'Balanço do Parquinho',
      actionHint: 'W/S: Embalar | Shift: Impulso Forte | Espaço: Pular no ar!',
      maxInteractDist: 3.0,
      dismountBoost: 7.4,
      onEnter: (entryYaw) => {
        // Face +X or -X depending on which way the player approached
        const lookX = -Math.sin(entryYaw);
        this.swingFacingSign = lookX >= 0 ? 1 : -1;
      },
      onControl: (forward, _right, sprint, dt) => {
        if (Math.abs(forward) > 0.05) {
          const rot = this.swingSeatBody.rotation();
          const q = new THREE.Quaternion(rot.x, rot.y, rot.z, rot.w);
          // Tangential axis along the swing arc (local +X is forward when swingFacingSign = 1)
          const tangent = new THREE.Vector3(this.swingFacingSign, 0, 0).applyQuaternion(q);
          const pumpStrength = (sprint ? 54 : 36) * forward;
          this.swingSeatBody.wakeUp();
          this.swingSeatBody.applyImpulse(
            {
              x: tangent.x * pumpStrength * dt,
              y: tangent.y * pumpStrength * dt,
              z: 0
            },
            true
          );
        }
        // Keep swing arc fun and controllable (prevent crazy 360 looping)
        const angVel = this.swingSeatBody.angvel();
        if (Math.abs(angVel.z) > 3.6) {
          this.swingSeatBody.setAngvel(
            { x: angVel.x, y: angVel.y, z: Math.sign(angVel.z) * 3.6 },
            true
          );
        }
      },
      getPose: (outPos, outQuat, outVel) => {
        const p = this.swingSeatBody.translation();
        const r = this.swingSeatBody.rotation();
        const v = this.swingSeatBody.linvel();
        const bodyQuat = new THREE.Quaternion(r.x, r.y, r.z, r.w);
        const offset = new THREE.Vector3(0, 0.44, 0).applyQuaternion(bodyQuat);
        outPos.set(p.x + offset.x, p.y + offset.y, p.z + offset.z);

        const faceYaw = this.swingFacingSign > 0 ? -Math.PI / 2 : Math.PI / 2;
        const faceQuat = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          faceYaw
        );
        outQuat.copy(bodyQuat).multiply(faceQuat);
        outVel.set(v.x, v.y, v.z);
      }
    });
  }

  private buildSecondIslandTrees(): void {
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#8d5b4c', roughness: 0.9 });
    const leafColors = ['#43aa8b', '#52b788', '#8ac926', '#ff924c'];
    const coords = [
      [47, -19],
      [47, -9],
      [68, -20],
      [89, -19],
      [89, -5.5],
      [88, 19],
      [48, 21],
      [56, 21]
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
      crown2.position.set(-0.55, 3.85, 0.3);
      crown2.castShadow = true;
      group.add(crown1, crown2);
      this.scene.add(group);
    });
  }

  private spawnSecondIslandProps(): void {
    const rx = 57.5;
    const rz = -16.5;

    // Food served on the Restaurant tables & outdoor counter!
    this.helpers.spawnProp('burger', rx - 4.2, 1.25, rz + 7.4);
    this.helpers.spawnProp('soda', rx - 3.7, 1.25, rz + 7.2);

    this.helpers.spawnProp('cake', rx, 1.28, rz + 8.6);
    this.helpers.spawnProp('soda', rx + 0.55, 1.25, rz + 8.5);

    this.helpers.spawnProp('burger', rx + 4.3, 1.25, rz + 7.6);
    this.helpers.spawnProp('pizza', rx + 3.4, 1.25, rz + 4.8);
    this.helpers.spawnProp('burger', rx + 2.4, 1.25, rz + 4.8);
    this.helpers.spawnProp('cake', rx + 4.4, 1.28, rz + 4.8);

    // Extra bistro stools around the patio
    this.helpers.spawnProp('stool', rx - 5.4, 0.45, rz + 7.4);
    this.helpers.spawnProp('stool', rx + 1.3, 0.45, rz + 8.8);
    this.helpers.spawnProp('stool', rx + 5.5, 0.45, rz + 7.6);

    // Playful giant rubber duck near the carousel!
    this.helpers.spawnProp('duck', 67.5, 0.65, 8.5);
  }

  public update(dt: number): void {
    this.elapsed += dt;

    // 1. Spin rooftop Burger sign
    if (this.burgerSign) {
      this.burgerSign.rotation.y += dt * 0.85;
    }

    // 2. Rotate Rideable Ferris Wheel + keep cabins level!
    this.ferrisSpeed += (this.ferrisTargetSpeed - this.ferrisSpeed) * Math.min(1, dt * 3.5);
    this.ferrisAngle += dt * this.ferrisSpeed;
    this.ferrisWheelHub.rotation.z = this.ferrisAngle;
    for (const cabin of this.ferrisCabins) {
      const a = cabin.angleOffset + this.ferrisAngle;
      const cx = this.ferrisCenter.x + Math.cos(a) * this.ferrisRadius;
      const cy = this.ferrisCenter.y + Math.sin(a) * this.ferrisRadius - 0.85;
      const cz = this.ferrisCenter.z;
      cabin.body.setNextKinematicTranslation({ x: cx, y: cy, z: cz });
      cabin.group.position.set(cx, cy, cz);
    }

    // 3. Spin Carousel turntable + bobbing toy horses!
    this.carouselSpeed += (this.carouselTargetSpeed - this.carouselSpeed) * Math.min(1, dt * 3.2);
    this.carouselAngle += dt * this.carouselSpeed;
    const cQuat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      this.carouselAngle
    );
    this.carouselBody.setNextKinematicRotation({
      x: cQuat.x,
      y: cQuat.y,
      z: cQuat.z,
      w: cQuat.w
    });
    this.carouselGroup.quaternion.copy(cQuat);

    for (const h of this.carouselHorses) {
      h.group.position.y = h.baseY + Math.sin(this.elapsed * 2.8 + h.phase) * 0.28;
    }

    // 4. Sync Park Swing Seat & ropes!
    const sPos = this.swingSeatBody.translation();
    const sRot = this.swingSeatBody.rotation();
    this.swingSeatMesh.position.set(sPos.x, sPos.y, sPos.z);
    this.swingSeatMesh.quaternion.set(sRot.x, sRot.y, sRot.z, sRot.w);

    const seatQuat = new THREE.Quaternion(sRot.x, sRot.y, sRot.z, sRot.w);
    const seatCenter = new THREE.Vector3(sPos.x, sPos.y, sPos.z);
    const leftAttach = new THREE.Vector3(0, 0.08, -0.78).applyQuaternion(seatQuat).add(seatCenter);
    const rightAttach = new THREE.Vector3(0, 0.08, 0.78).applyQuaternion(seatQuat).add(seatCenter);

    this.syncRope(this.swingRopeLeft, this.swingTopLeft, leftAttach);
    this.syncRope(this.swingRopeRight, this.swingTopRight, rightAttach);
  }

  private syncRope(mesh: THREE.Mesh, top: THREE.Vector3, bottom: THREE.Vector3): void {
    const mid = top.clone().add(bottom).multiplyScalar(0.5);
    const vec = bottom.clone().sub(top);
    mesh.position.copy(mid);
    mesh.scale.set(1, Math.max(0.1, vec.length()), 1);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vec.normalize());
  }
}
