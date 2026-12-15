import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { SecondIsland } from './SecondIsland';
import { GrabbableProp, IslandZone, PropKind } from './types';
import {
  COLLISION_GROUP_PROP,
  COLLISION_GROUP_WORLD,
  WobblyCharacter,
  makeCollisionGroups
} from './WobblyCharacter';

interface ConfettiParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotSpeed: THREE.Vector3;
  life: number;
}

export class PlaygroundWorld {
  public props: GrabbableProp[] = [];
  private nextPropId = 1;

  // Dynamic contraptions
  private spinnerBody!: RAPIER.RigidBody;
  private spinnerMesh!: THREE.Group;
  private spinnerAngle = 0;

  private seesawBody!: RAPIER.RigidBody;
  private seesawMesh!: THREE.Mesh;

  private pizzaSign!: THREE.Object3D;
  private oceanMesh!: THREE.Mesh;
  private sunLight!: THREE.DirectionalLight;
  private secondIsland!: SecondIsland;
  private clouds: THREE.Group[] = [];
  private confetti: ConfettiParticle[] = [];

  // Interactive zones
  private readonly trampolineCenter = new THREE.Vector3(10.5, 0.35, 3.5);
  private readonly trampolineRadius = 2.4;

  private readonly hoopCenter = new THREE.Vector3(-12.0, 3.55, -5.2);
  private readonly hoopRadius = 0.86;
  private hoopScore = 0;
  private onScoreChange?: (score: number, label: string) => void;

  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager
  ) {
    this.setupLightingAndSky();
    this.buildIslandBase();
    this.buildBuildings();
    this.buildTreesAndPropsDecor();
    this.buildTrampoline();
    this.buildSeesaw();
    this.buildSpinnerObstacle();
    this.buildRampPlatform();
    this.buildBasketballHoop();
    this.spawnInitialProps();

    // Connect Island 1 to Island 2 (Suspension Bridge + Wobbly Bistrô + Amusement Park!)
    this.secondIsland = new SecondIsland(this.world, this.scene, {
      addStaticBox: this.addStaticBox.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
  }

  public getZoneAt(x: number): IslandZone {
    if (x < 24.8) return 'plaza';
    if (x <= 43.2) return 'bridge';
    return 'amusement';
  }

  public setScoreCallback(cb: (score: number, label: string) => void): void {
    this.onScoreChange = cb;
  }

  public getHoopCenter(): THREE.Vector3 {
    return this.hoopCenter;
  }

  private setupLightingAndSky(): void {
    this.scene.background = new THREE.Color('#74ccff');
    this.scene.fog = new THREE.FogExp2('#8cd8ff', 0.0042);

    const hemi = new THREE.HemisphereLight('#ffffff', '#63b868', 0.85);
    hemi.position.set(0, 30, 0);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff8e6', 1.45);
    sun.position.set(22, 34, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 110;
    const d = 36;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0004;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sunLight = sun;

    // Stylized drifting fluffy clouds across both islands
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.9,
      flatShading: true
    });
    const cloudCoords = [
      [-24, 18, -20],
      [18, 21, -24],
      [28, 17, 10],
      [-28, 19, 14],
      [0, 23, -30],
      [-10, 20, 26],
      [54, 22, -22],
      [78, 24, 14],
      [94, 20, -14]
    ];
    for (const [cx, cy, cz] of cloudCoords) {
      const group = new THREE.Group();
      const puffs = [
        [0, 0, 0, 2.3],
        [-2.0, -0.3, 0.3, 1.7],
        [2.1, -0.25, -0.2, 1.8],
        [0.4, 0.7, 0.4, 1.6]
      ];
      for (const [x, y, z, r] of puffs) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), cloudMat);
        m.position.set(x, y, z);
        group.add(m);
      }
      group.position.set(cx, cy, cz);
      this.clouds.push(group);
      this.scene.add(group);
    }
  }

  private addStaticBox(
    x: number,
    y: number,
    z: number,
    hx: number,
    hy: number,
    hz: number,
    color: string,
    rotEuler?: THREE.Euler,
    friction = 0.8
  ): THREE.Mesh {
    const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z);
    if (rotEuler) {
      const q = new THREE.Quaternion().setFromEuler(rotEuler);
      bodyDesc.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    }
    const body = this.world.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
      .setFriction(friction)
      .setRestitution(0.1)
      .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff));
    this.world.createCollider(colDesc, body);

    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2),
      new THREE.MeshStandardMaterial({ color, roughness: 0.72 })
    );
    mesh.position.set(x, y, z);
    if (rotEuler) mesh.rotation.copy(rotEuler);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    return mesh;
  }

  private buildIslandBase(): void {
    // Main grassy island ground (50x50m)
    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(0, -1.0, 0)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(25, 1.0, 25)
        .setFriction(0.85)
        .setRestitution(0.08)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const grassMat = new THREE.MeshStandardMaterial({ color: '#6fd056', roughness: 0.85 });
    const islandMesh = new THREE.Mesh(new THREE.BoxGeometry(50, 2, 50), grassMat);
    islandMesh.position.set(0, -1, 0);
    islandMesh.receiveShadow = true;
    this.scene.add(islandMesh);

    // Sandy beach collar around island
    const sandMat = new THREE.MeshStandardMaterial({ color: '#f7df99', roughness: 0.9 });
    const sandMesh = new THREE.Mesh(new THREE.BoxGeometry(56, 1.4, 56), sandMat);
    sandMesh.position.set(0, -1.55, 0);
    sandMesh.receiveShadow = true;
    this.scene.add(sandMesh);

    // Central sunny cobblestone plaza circle
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(9.5, 9.8, 0.08, 36),
      new THREE.MeshStandardMaterial({ color: '#f2e8cf', roughness: 0.85 })
    );
    plaza.position.set(0, 0.02, 0);
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    // Colorful plaza center tile ring
    const innerRing = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.2, 0.09, 28),
      new THREE.MeshStandardMaterial({ color: '#ffd166', roughness: 0.75 })
    );
    innerRing.position.set(0, 0.025, 0);
    innerRing.receiveShadow = true;
    this.scene.add(innerRing);

    // Pathways radiating out
    const pathMat = new THREE.MeshStandardMaterial({ color: '#e9dcc0', roughness: 0.85 });
    const pathNS = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.06, 32), pathMat);
    pathNS.position.set(0, 0.015, 0);
    pathNS.receiveShadow = true;
    this.scene.add(pathNS);

    const pathEW = new THREE.Mesh(new THREE.BoxGeometry(42, 0.06, 3.8), pathMat);
    pathEW.position.set(4, 0.015, 0);
    pathEW.receiveShadow = true;
    this.scene.add(pathEW);

    // Turquoise Ocean (expanded to surround both islands!)
    const oceanGeo = new THREE.PlaneGeometry(520, 520, 28, 28);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: '#20b2e8',
      roughness: 0.25,
      metalness: 0.08,
      transparent: true,
      opacity: 0.92
    });
    this.oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    this.oceanMesh.position.set(34, -1.65, 0);
    this.scene.add(this.oceanMesh);

    // Low wooden safety fences along Island 1 edges — with an OPEN GATEWAY on East (z ∈ [-3, +3]) to the Bridge!
    const fenceColor = '#d49a6a';
    const postColor = '#a97142';
    const edge = 24.4;
    for (let i = -22; i <= 22; i += 4) {
      // North & South fence posts
      this.addStaticBox(i, 0.5, -edge, 0.14, 0.5, 0.14, postColor);
      this.addStaticBox(i, 0.5, edge, 0.14, 0.5, 0.14, postColor);
      // West fence posts
      this.addStaticBox(-edge, 0.5, i, 0.14, 0.5, 0.14, postColor);
      // East fence posts (skip bridge opening at z ∈ [-3, 3])
      if (Math.abs(i) >= 4) {
        this.addStaticBox(edge, 0.5, i, 0.14, 0.5, 0.14, postColor);
      }
    }
    this.addStaticBox(0, 0.65, -edge, 24.4, 0.12, 0.08, fenceColor);
    this.addStaticBox(0, 0.65, edge, 24.4, 0.12, 0.08, fenceColor);
    this.addStaticBox(-edge, 0.65, 0, 0.08, 0.12, 24.4, fenceColor);
    // East fence split cleanly around the bridge entrance
    this.addStaticBox(edge, 0.65, -13.8, 0.08, 0.12, 10.6, fenceColor);
    this.addStaticBox(edge, 0.65, 13.8, 0.08, 0.12, 10.6, fenceColor);

    // Bridge entrance gateway pillars on Island 1 East edge
    const gatePillarMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.45 });
    const gateTopMat = new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.4 });
    for (const zSign of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 3.6, 12), gatePillarMat);
      p.position.set(23.8, 1.8, zSign * 3.0);
      p.castShadow = true;
      this.scene.add(p);

      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), gateTopMat);
      orb.position.set(23.8, 3.75, zSign * 3.0);
      this.scene.add(orb);
    }
  }

  private buildBuildings(): void {
    // 1. Wobbly Pizza Shop (North-West)
    const px = -11;
    const pz = -16.5;
    this.addStaticBox(px, 2.6, pz, 4.4, 2.6, 3.2, '#fff1e6');
    // Roof trim
    this.addStaticBox(px, 5.4, pz, 4.7, 0.35, 3.5, '#e63946');

    // Striped Awning
    for (let i = 0; i < 6; i++) {
      const col = i % 2 === 0 ? '#ef4444' : '#ffffff';
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 0.16, 1.6),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 })
      );
      stripe.position.set(px - 3.25 + i * 1.3, 2.9, pz + 3.9);
      stripe.rotation.x = 0.25;
      stripe.castShadow = true;
      this.scene.add(stripe);
    }

    // Door & Window
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 2.2, 0.12),
      new THREE.MeshStandardMaterial({ color: '#6b4423', roughness: 0.7 })
    );
    door.position.set(px - 1.6, 1.1, pz + 3.22);
    this.scene.add(door);

    const windowMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 1.5, 0.12),
      new THREE.MeshStandardMaterial({ color: '#90e0ef', roughness: 0.2, metalness: 0.1 })
    );
    windowMesh.position.set(px + 1.3, 1.65, pz + 3.22);
    this.scene.add(windowMesh);

    // Counter table outside pizza shop
    this.addStaticBox(px + 1.3, 0.5, pz + 4.3, 1.6, 0.5, 0.65, '#f4a261');

    // Giant spinning rooftop Pizza Sign!
    const pizzaGroup = new THREE.Group();
    pizzaGroup.position.set(px, 7.1, pz + 1.5);
    const crust = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.45, 0.22, 20),
      new THREE.MeshStandardMaterial({ color: '#e9a752', roughness: 0.7 })
    );
    crust.rotation.x = Math.PI / 2;
    const cheese = new THREE.Mesh(
      new THREE.CylinderGeometry(1.22, 1.22, 0.24, 20),
      new THREE.MeshStandardMaterial({ color: '#ffd166', roughness: 0.5 })
    );
    cheese.rotation.x = Math.PI / 2;
    pizzaGroup.add(crust, cheese);

    const pepMat = new THREE.MeshStandardMaterial({ color: '#d62828', roughness: 0.5 });
    const pepCoords = [
      [0, 0.45],
      [-0.5, -0.2],
      [0.52, -0.22],
      [-0.4, 0.35],
      [0.42, 0.32],
      [0, -0.55]
    ];
    for (const [rx, ry] of pepCoords) {
      const pep = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.27, 10), pepMat);
      pep.rotation.x = Math.PI / 2;
      pep.position.set(rx, ry, 0);
      pizzaGroup.add(pep);
    }
    this.pizzaSign = pizzaGroup;
    this.scene.add(pizzaGroup);

    // 2. Colorful Toy House (North-East)
    const tx = 11.5;
    const tz = -16.5;
    this.addStaticBox(tx, 2.5, tz, 4.0, 2.5, 3.2, '#a8dadc');
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(5.8, 2.6, 4),
      new THREE.MeshStandardMaterial({ color: '#ff9f1c', roughness: 0.65 })
    );
    roof.position.set(tx, 6.2, tz);
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    this.scene.add(roof);

    const toyDoor = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 2.2, 0.12),
      new THREE.MeshStandardMaterial({ color: '#ff595e', roughness: 0.55 })
    );
    toyDoor.position.set(tx, 1.1, tz + 3.22);
    this.scene.add(toyDoor);
  }

  private buildTreesAndPropsDecor(): void {
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#8d5b4c', roughness: 0.9 });
    const leafColors = ['#43aa8b', '#52b788', '#74c69d'];
    const treePositions = [
      [-20, -18],
      [-20, -6],
      [-20, 12],
      [-16, 19],
      [18, 18],
      [20, 4],
      [20, -12],
      [2, -20]
    ];

    treePositions.forEach(([x, z], idx) => {
      // Static trunk collider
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
      const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), leafMat);
      crown2.position.set(0.6, 3.85, 0.35);
      crown2.castShadow = true;
      group.add(crown1, crown2);
      this.scene.add(group);
    });
  }

  private buildTrampoline(): void {
    const { x, z } = this.trampolineCenter;
    // Frame ring
    const frameBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(x, 0.22, z)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.22, this.trampolineRadius)
        .setRestitution(1.25)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      frameBody
    );

    const outer = new THREE.Mesh(
      new THREE.CylinderGeometry(this.trampolineRadius + 0.15, this.trampolineRadius + 0.25, 0.44, 28),
      new THREE.MeshStandardMaterial({ color: '#ff595e', roughness: 0.45 })
    );
    outer.position.set(x, 0.22, z);
    outer.castShadow = true;
    outer.receiveShadow = true;
    this.scene.add(outer);

    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(this.trampolineRadius - 0.2, this.trampolineRadius - 0.2, 0.48, 28),
      new THREE.MeshStandardMaterial({ color: '#2ec4b6', roughness: 0.4 })
    );
    pad.position.set(x, 0.24, z);
    pad.receiveShadow = true;
    this.scene.add(pad);

    // Center bounce star ring
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, 0.1, 8, 24),
      new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.35 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, 0.49, z);
    this.scene.add(ring);
  }

  private buildSeesaw(): void {
    const sx = 10.5;
    const sz = -6.5;

    // Fulcrum static body
    const fulcrumBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(sx, 0.55, sz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.35, 0.55, 0.85).setCollisionGroups(
        makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)
      ),
      fulcrumBody
    );

    const fulcrumMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.55, 1.1, 6),
      new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.6 })
    );
    fulcrumMesh.position.set(sx, 0.55, sz);
    fulcrumMesh.castShadow = true;
    this.scene.add(fulcrumMesh);

    // Dynamic seesaw plank hinged around Z axis
    this.seesawBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(sx, 1.15, sz)
        .setAngularDamping(1.2)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(3.4, 0.14, 0.72)
        .setDensity(2.2)
        .setFriction(0.95)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      this.seesawBody
    );

    const jointData = RAPIER.JointData.revolute(
      { x: 0, y: 0.55, z: 0 },
      { x: 0, y: -0.05, z: 0 },
      { x: 0, y: 0, z: 1 }
    );
    const joint = this.world.createImpulseJoint(jointData, fulcrumBody, this.seesawBody, true);
    joint.setContactsEnabled(false);

    this.seesawMesh = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.28, 1.44),
      new THREE.MeshStandardMaterial({ color: '#ff924c', roughness: 0.55 })
    );
    this.seesawMesh.castShadow = true;
    this.seesawMesh.receiveShadow = true;
    this.scene.add(this.seesawMesh);
  }

  private buildSpinnerObstacle(): void {
    const cx = 0;
    const cz = -7.2;

    // Central post visual & collider
    this.addStaticBox(cx, 0.55, cz, 0.45, 0.55, 0.45, '#f59e0b');

    // Kinematic rotating sweeper arm
    this.spinnerBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(cx, 0.68, cz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(3.6, 0.24, 0.24)
        .setFriction(0.3)
        .setRestitution(0.9)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      this.spinnerBody
    );

    this.spinnerMesh = new THREE.Group();
    this.spinnerMesh.position.set(cx, 0.68, cz);
    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 7.2, 16),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 })
    );
    bar.rotation.z = Math.PI / 2;
    bar.castShadow = true;
    this.spinnerMesh.add(bar);

    for (const endX of [-3.5, 3.5]) {
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 12),
        new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.35 })
      );
      cap.position.x = endX;
      cap.castShadow = true;
      this.spinnerMesh.add(cap);
    }
    this.scene.add(this.spinnerMesh);
  }

  private buildRampPlatform(): void {
    // Raised stage on South-East side + smooth ramp up to it
    this.addStaticBox(13.5, 0.9, 13.5, 3.6, 0.9, 3.6, '#9b5de5');
    // Ramp leading up from -X direction
    this.addStaticBox(
      7.4,
      0.85,
      13.5,
      3.1,
      0.18,
      2.2,
      '#f15bb5',
      new THREE.Euler(0, 0, 0.29)
    );
  }

  private buildBasketballHoop(): void {
    const hx = this.hoopCenter.x;
    const hz = this.hoopCenter.z;

    // Pole
    this.addStaticBox(hx, 2.25, hz - 1.15, 0.16, 2.25, 0.16, '#334155');
    // Backboard
    this.addStaticBox(hx, 4.15, hz - 0.85, 1.35, 0.9, 0.08, '#ffffff');

    // Red shooter square on backboard
    const sq = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.65, 0.1),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.5 })
    );
    sq.position.set(hx, 4.0, hz - 0.83);
    this.scene.add(sq);

    // Visual Orange Rim (generous arcade diameter for satisfying swishes!)
    const rimMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.82, 0.055, 10, 28),
      new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.35, metalness: 0.3 })
    );
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.set(hx, this.hoopCenter.y + 0.15, hz);
    rimMesh.castShadow = true;
    this.scene.add(rimMesh);

    // Physics rim approximated with 8 small static segments around the ring so balls can bounce off rim & go through!
    const segs = 8;
    for (let i = 0; i < segs; i++) {
      const angle = (i / segs) * Math.PI * 2;
      const rx = hx + Math.cos(angle) * 0.88;
      const rz = hz + Math.sin(angle) * 0.88;
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(rx, this.hoopCenter.y + 0.15, rz)
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.ball(0.055)
          .setRestitution(0.55)
          .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
        body
      );
    }

    // Translucent net cone
    const net = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78, 0.52, 0.82, 14, 1, true),
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        wireframe: true,
        transparent: true,
        opacity: 0.75
      })
    );
    net.position.set(hx, this.hoopCenter.y - 0.25, hz);
    this.scene.add(net);

    // Court markings on grass
    const court = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.05, 8.2),
      new THREE.MeshStandardMaterial({ color: '#3a86ff', roughness: 0.8 })
    );
    court.position.set(hx, 0.025, hz + 3.0);
    court.receiveShadow = true;
    this.scene.add(court);
  }

  public spawnProp(kind: PropKind, x: number, y: number, z: number): GrabbableProp {
    const id = this.nextPropId++;
    const propGroups = makeCollisionGroups(COLLISION_GROUP_PROP, 0xffff);

    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setLinearDamping(0.25)
      .setAngularDamping(0.45)
      .setCcdEnabled(true);
    const body = this.world.createRigidBody(bodyDesc);

    let colliderDesc: RAPIER.ColliderDesc;
    let mesh: THREE.Object3D;
    let label = 'Objeto';
    let isBall = false;

    if (kind === 'crate') {
      label = 'Caixa de Madeira';
      colliderDesc = RAPIER.ColliderDesc.cuboid(0.42, 0.42, 0.42)
        .setDensity(1.5)
        .setFriction(0.8)
        .setRestitution(0.15);
      const group = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.84, 0.84, 0.84),
        new THREE.MeshStandardMaterial({ color: '#d49a59', roughness: 0.8 })
      );
      box.castShadow = true;
      box.receiveShadow = true;
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(0.88, 0.14, 0.88),
        new THREE.MeshStandardMaterial({ color: '#a87039', roughness: 0.85 })
      );
      trim.castShadow = true;
      group.add(box, trim);
      mesh = group;
    } else if (kind === 'ball') {
      label = 'Bola de Praia';
      isBall = true;
      colliderDesc = RAPIER.ColliderDesc.ball(0.48)
        .setDensity(0.55)
        .setFriction(0.5)
        .setRestitution(0.88);
      const group = new THREE.Group();
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.48, 20, 16),
        new THREE.MeshStandardMaterial({ color: '#ff595e', roughness: 0.35 })
      );
      sphere.castShadow = true;
      const stripe1 = new THREE.Mesh(
        new THREE.TorusGeometry(0.475, 0.055, 8, 24),
        new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.35 })
      );
      const stripe2 = new THREE.Mesh(
        new THREE.TorusGeometry(0.475, 0.055, 8, 24),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 })
      );
      stripe2.rotation.y = Math.PI / 2;
      group.add(sphere, stripe1, stripe2);
      mesh = group;
    } else if (kind === 'basketball') {
      label = 'Bola de Basquete';
      isBall = true;
      colliderDesc = RAPIER.ColliderDesc.ball(0.32)
        .setDensity(1.1)
        .setFriction(0.7)
        .setRestitution(0.82);
      const group = new THREE.Group();
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 18, 14),
        new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.6 })
      );
      sphere.castShadow = true;
      const seam = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.018, 6, 20),
        new THREE.MeshStandardMaterial({ color: '#1e293b' })
      );
      const seam2 = seam.clone();
      seam2.rotation.x = Math.PI / 2;
      group.add(sphere, seam, seam2);
      mesh = group;
    } else if (kind === 'pizza') {
      label = 'Caixa de Pizza';
      colliderDesc = RAPIER.ColliderDesc.cuboid(0.38, 0.075, 0.38)
        .setDensity(1.2)
        .setFriction(0.75)
        .setRestitution(0.1);
      const group = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.15, 0.76),
        new THREE.MeshStandardMaterial({ color: '#fff7ed', roughness: 0.8 })
      );
      box.castShadow = true;
      box.receiveShadow = true;
      const logo = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 0.16, 14),
        new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.5 })
      );
      group.add(box, logo);
      mesh = group;
    } else if (kind === 'barrel') {
      label = 'Barril Pesado';
      colliderDesc = RAPIER.ColliderDesc.cylinder(0.52, 0.36)
        .setDensity(3.2)
        .setFriction(0.75)
        .setRestitution(0.2);
      const group = new THREE.Group();
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.36, 1.04, 16),
        new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.45, metalness: 0.2 })
      );
      cyl.castShadow = true;
      cyl.receiveShadow = true;
      const band1 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.38, 0.1, 16),
        new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.4 })
      );
      band1.position.y = 0.26;
      const band2 = band1.clone();
      band2.position.y = -0.26;
      group.add(cyl, band1, band2);
      mesh = group;
    } else if (kind === 'duck') {
      label = 'Pato de Borracha';
      colliderDesc = RAPIER.ColliderDesc.ball(0.42)
        .setDensity(0.95)
        .setFriction(0.6)
        .setRestitution(0.55);
      const group = new THREE.Group();
      const yellowMat = new THREE.MeshStandardMaterial({ color: '#ffe135', roughness: 0.35 });
      const orangeMat = new THREE.MeshStandardMaterial({ color: '#fb8500', roughness: 0.4 });
      const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2 });

      const duckBody = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 14), yellowMat);
      duckBody.scale.set(1.0, 0.82, 1.2);
      duckBody.castShadow = true;
      const duckHead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), yellowMat);
      duckHead.position.set(0, 0.34, -0.22);
      duckHead.castShadow = true;
      const beak = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.18), orangeMat);
      beak.position.set(0, 0.31, -0.46);
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
      eyeL.position.set(-0.1, 0.4, -0.4);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.1;
      group.add(duckBody, duckHead, beak, eyeL, eyeR);
      mesh = group;
    } else if (kind === 'pin') {
      label = 'Pino de Boliche';
      colliderDesc = RAPIER.ColliderDesc.cylinder(0.45, 0.14)
        .setDensity(1.1)
        .setFriction(0.6)
        .setRestitution(0.35);
      const group = new THREE.Group();
      const pinMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.15, 0.9, 12),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 })
      );
      pinMesh.castShadow = true;
      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.12, 0.14, 12),
        new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 })
      );
      stripe.position.y = 0.2;
      group.add(pinMesh, stripe);
      mesh = group;
    } else if (kind === 'plank') {
      label = 'Tábua';
      colliderDesc = RAPIER.ColliderDesc.cuboid(1.1, 0.08, 0.28)
        .setDensity(1.4)
        .setFriction(0.8)
        .setRestitution(0.1);
      const plank = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.16, 0.56),
        new THREE.MeshStandardMaterial({ color: '#e9c46a', roughness: 0.8 })
      );
      plank.castShadow = true;
      plank.receiveShadow = true;
      mesh = plank;
    } else if (kind === 'burger') {
      label = 'Hambúrguer';
      colliderDesc = RAPIER.ColliderDesc.cylinder(0.24, 0.34)
        .setDensity(1.0)
        .setFriction(0.7)
        .setRestitution(0.25);
      const group = new THREE.Group();
      const bunMat = new THREE.MeshStandardMaterial({ color: '#f4a261', roughness: 0.65 });
      const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.11, 14), bunMat);
      b1.position.y = -0.14;
      const patty = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.34, 0.1, 14),
        new THREE.MeshStandardMaterial({ color: '#6b3e26', roughness: 0.8 })
      );
      patty.position.y = -0.04;
      const cheese = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.04, 0.5),
        new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.45 })
      );
      cheese.position.y = 0.03;
      cheese.rotation.y = Math.PI / 4;
      const lettuce = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.33, 0.05, 10),
        new THREE.MeshStandardMaterial({ color: '#52b788', roughness: 0.7 })
      );
      lettuce.position.y = 0.07;
      const topBun = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        bunMat
      );
      topBun.position.y = 0.09;
      b1.castShadow = topBun.castShadow = true;
      group.add(b1, patty, cheese, lettuce, topBun);
      mesh = group;
    } else if (kind === 'cake') {
      label = 'Bolo de Festa';
      colliderDesc = RAPIER.ColliderDesc.cylinder(0.24, 0.34)
        .setDensity(1.1)
        .setFriction(0.7)
        .setRestitution(0.2);
      const group = new THREE.Group();
      const sponge = new THREE.Mesh(
        new THREE.CylinderGeometry(0.33, 0.34, 0.34, 16),
        new THREE.MeshStandardMaterial({ color: '#fbcfe8', roughness: 0.55 })
      );
      sponge.castShadow = true;
      const icing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.34, 0.1, 16),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 })
      );
      icing.position.y = 0.16;
      const cherry = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 10, 10),
        new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.25 })
      );
      cherry.position.y = 0.25;
      group.add(sponge, icing, cherry);
      mesh = group;
    } else if (kind === 'soda') {
      label = 'Milkshake';
      colliderDesc = RAPIER.ColliderDesc.cylinder(0.26, 0.16)
        .setDensity(0.9)
        .setFriction(0.65)
        .setRestitution(0.25);
      const group = new THREE.Group();
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.17, 0.12, 0.42, 12),
        new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 })
      );
      cup.castShadow = true;
      const lid = new THREE.Mesh(
        new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 })
      );
      lid.position.y = 0.2;
      const straw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 0.28, 6),
        new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.4 })
      );
      straw.position.set(0.05, 0.34, 0);
      straw.rotation.z = -0.22;
      group.add(cup, lid, straw);
      mesh = group;
    } else if (kind === 'can') {
      label = 'Lata de Parque';
      colliderDesc = RAPIER.ColliderDesc.cylinder(0.21, 0.14)
        .setDensity(0.85)
        .setFriction(0.65)
        .setRestitution(0.4);
      const colors = ['#ff595e', '#4cc9f0', '#ffd93b', '#9b5de5', '#2ec4b6'];
      const can = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 0.42, 14),
        new THREE.MeshStandardMaterial({
          color: colors[id % colors.length],
          roughness: 0.35,
          metalness: 0.35
        })
      );
      can.castShadow = true;
      mesh = can;
    } else if (kind === 'pitball') {
      label = 'Bolinha Colorida';
      isBall = true;
      colliderDesc = RAPIER.ColliderDesc.ball(0.29)
        .setDensity(0.45)
        .setFriction(0.4)
        .setRestitution(0.92);
      const colors = ['#ff595e', '#ffd93b', '#4cc9f0', '#2ec4b6', '#9b5de5', '#ff70a6', '#8ac926'];
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.29, 14, 12),
        new THREE.MeshStandardMaterial({ color: colors[id % colors.length], roughness: 0.3 })
      );
      ball.castShadow = true;
      mesh = ball;
    } else {
      label = 'Banquinho';
      colliderDesc = RAPIER.ColliderDesc.cylinder(0.3, 0.3)
        .setDensity(1.6)
        .setFriction(0.75)
        .setRestitution(0.15);
      const stool = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.28, 0.6, 14),
        new THREE.MeshStandardMaterial({ color: '#ff70a6', roughness: 0.55 })
      );
      stool.castShadow = true;
      mesh = stool;
    }

    colliderDesc.setCollisionGroups(propGroups);
    const collider = this.world.createCollider(colliderDesc, body);
    this.scene.add(mesh);

    const prop: GrabbableProp = {
      id,
      label,
      kind,
      body,
      collider,
      mesh,
      mass: body.mass(),
      spawnPos: { x, y, z },
      isBall
    };
    this.props.push(prop);
    return prop;
  }

  private spawnInitialProps(): void {
    // 1. Stackable Crate Pyramid in center-right plaza
    const crateCoords = [
      [3.2, 0.45, 2.2],
      [4.15, 0.45, 2.2],
      [5.1, 0.45, 2.2],
      [3.68, 1.32, 2.2],
      [4.62, 1.32, 2.2],
      [4.15, 2.19, 2.2]
    ];
    for (const [x, y, z] of crateCoords) {
      this.spawnProp('crate', x, y, z);
    }

    // 2. Basketballs near the basketball court
    this.spawnProp('basketball', -11.5, 0.5, -1.0);
    this.spawnProp('basketball', -12.8, 0.5, -0.3);
    this.spawnProp('basketball', -10.4, 0.5, -2.2);

    // 3. Bouncy Beach Balls
    this.spawnProp('ball', 0.5, 0.7, 2.0);
    this.spawnProp('ball', 8.8, 1.8, 3.5);

    // 4. Pizza boxes stacked outside Wobbly Pizza Shop
    this.spawnProp('pizza', -9.7, 1.12, -12.2);
    this.spawnProp('pizza', -9.7, 1.3, -12.2);
    this.spawnProp('pizza', -9.7, 1.48, -12.2);
    this.spawnProp('pizza', -8.8, 1.12, -12.2);

    // 5. Heavy Barrels near seesaw & plaza
    this.spawnProp('barrel', 7.4, 0.65, -6.5);
    this.spawnProp('barrel', -4.2, 0.65, 4.5);

    // 6. Giant Rubber Ducks!
    this.spawnProp('duck', -2.6, 0.6, 2.4);
    this.spawnProp('duck', 13.5, 2.4, 13.5);

    // 7. Bowling Pin Triangle (South-West plaza)
    const pinBaseX = -5.5;
    const pinBaseZ = 10.5;
    let row = 0;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c <= r; c++) {
        const px = pinBaseX + (c - r * 0.5) * 0.62;
        const pz = pinBaseZ + r * 0.58;
        this.spawnProp('pin', px, 0.5, pz);
      }
      row++;
    }
    void row;

    // 8. Planks & Stools
    this.spawnProp('plank', 0.5, 0.4, -2.2);
    this.spawnProp('stool', -2.2, 0.4, -2.6);
  }

  public spawnRandomToyInFront(pos: THREE.Vector3, forward: THREE.Vector3, kind?: PropKind): GrabbableProp {
    const kinds: PropKind[] = [
      'crate',
      'ball',
      'basketball',
      'pizza',
      'barrel',
      'duck',
      'stool',
      'burger',
      'cake',
      'soda'
    ];
    const chosen = kind ?? kinds[Math.floor(Math.random() * kinds.length)];
    const spawnPos = pos
      .clone()
      .addScaledVector(forward, 2.4)
      .add(new THREE.Vector3(0, 1.4, 0));
    const prop = this.spawnProp(chosen, spawnPos.x, spawnPos.y, spawnPos.z);
    this.spawnConfetti(spawnPos, 10);
    this.audio.playGrab();
    return prop;
  }

  public resetProps(): void {
    // Keep original props reset to spawnPos and remove extra spawned ones beyond initial count?
    // Even cleaner: reset all existing props to their spawnPos!
    for (const prop of this.props) {
      prop.body.setTranslation(prop.spawnPos, true);
      prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      prop.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      prop.body.wakeUp();
    }
  }

  public spawnConfetti(origin: THREE.Vector3, count = 24): void {
    const colors = ['#ffd93b', '#ff595e', '#4cc9f0', '#2ec4b6', '#9b5de5', '#ff924c'];
    const geo = new THREE.BoxGeometry(0.14, 0.14, 0.04);

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: colors[i % colors.length],
        roughness: 0.4
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      this.scene.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const speed = 2.5 + Math.random() * 4.5;
      this.confetti.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(angle) * speed,
          3.5 + Math.random() * 5.0,
          Math.sin(angle) * speed
        ),
        rotSpeed: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        life: 1.6 + Math.random() * 0.7
      });
    }
  }

  public update(dt: number, character: WobblyCharacter): void {
    this.elapsed += dt;

    // 1. Rotate kinematic sweeper bar
    this.spinnerAngle += dt * 1.45;
    const spinQuat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      this.spinnerAngle
    );
    this.spinnerBody.setNextKinematicRotation({
      x: spinQuat.x,
      y: spinQuat.y,
      z: spinQuat.z,
      w: spinQuat.w
    });
    this.spinnerMesh.quaternion.copy(spinQuat);

    // Check if spinner smacks character hard -> comical ragdoll knockdown!
    const charPos = character.getPosition();
    const spinCenter = this.spinnerBody.translation();
    const dxS = charPos.x - spinCenter.x;
    const dzS = charPos.z - spinCenter.z;
    const distFromSpinner = Math.hypot(dxS, dzS);
    if (distFromSpinner < 3.7 && Math.abs(charPos.y - spinCenter.y) < 0.85) {
      // Check distance to rotating bar axis
      const barDir = new THREE.Vector3(Math.cos(this.spinnerAngle), 0, -Math.sin(this.spinnerAngle));
      const rel = new THREE.Vector3(dxS, 0, dzS);
      const along = rel.dot(barDir);
      const perpVec = rel.clone().addScaledVector(barDir, -along);
      if (Math.abs(along) < 3.6 && perpVec.length() < 0.55 && !character.isRagdolled) {
        const tangent = new THREE.Vector3(-dzS, 0.45, dxS).normalize();
        const m = character.torsoBody.mass();
        character.triggerKnockdown(1.5);
        character.torsoBody.applyImpulse(
          { x: tangent.x * 8.5 * m, y: 5.5 * m, z: tangent.z * 8.5 * m },
          true
        );
      }
    }

    // 2. Sync Seesaw visual
    const sPos = this.seesawBody.translation();
    const sRot = this.seesawBody.rotation();
    this.seesawMesh.position.set(sPos.x, sPos.y, sPos.z);
    this.seesawMesh.quaternion.set(sRot.x, sRot.y, sRot.z, sRot.w);

    // 3. Trampoline bounce check for character
    const distTramp = Math.hypot(
      charPos.x - this.trampolineCenter.x,
      charPos.z - this.trampolineCenter.z
    );
    if (distTramp < this.trampolineRadius && charPos.y < 1.55 && charPos.y > 0.35) {
      const v = character.torsoBody.linvel();
      if (v.y < 3.0) {
        character.launchUpward(15.5);
      }
    }

    // 4. Sync Grabbable Props + Trampoline + Hoop Score + Ocean Rescue
    for (const prop of this.props) {
      const p = prop.body.translation();
      const r = prop.body.rotation();
      prop.mesh.position.set(p.x, p.y, p.z);
      prop.mesh.quaternion.set(r.x, r.y, r.z, r.w);

      // Respawn prop if it somehow flew off the island into ocean
      if (p.y < -5.5) {
        prop.body.setTranslation(prop.spawnPos, true);
        prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }

      // Trampoline bounce for props too!
      const pDistTramp = Math.hypot(
        p.x - this.trampolineCenter.x,
        p.z - this.trampolineCenter.z
      );
      if (pDistTramp < this.trampolineRadius && p.y < 1.1 && p.y > 0.25) {
        const pv = prop.body.linvel();
        if (pv.y < 2.0) {
          prop.body.setLinvel({ x: pv.x, y: 12.5, z: pv.z }, true);
          this.audio.playBounce();
        }
      }

      // Basketball hoop score detection (any ball or duck or box falling through the hoop!)
      const distHoopXZ = Math.hypot(p.x - this.hoopCenter.x, p.z - this.hoopCenter.z);
      const pv = prop.body.linvel();
      if (
        distHoopXZ < this.hoopRadius &&
        Math.abs(p.y - (this.hoopCenter.y - 0.15)) < 0.42 &&
        pv.y < -0.5
      ) {
        const last = prop.lastScoredTime ?? -10;
        if (this.elapsed - last > 2.2) {
          prop.lastScoredTime = this.elapsed;
          this.hoopScore++;
          this.audio.playScore();
          this.spawnConfetti(this.hoopCenter.clone(), 28);
          this.onScoreChange?.(this.hoopScore, prop.label);
        }
      }
    }

    // 5. Ambient animations + Second Island rides + dynamic shadow following
    if (this.secondIsland) {
      this.secondIsland.update(dt);
    }
    if (this.sunLight) {
      this.sunLight.position.set(charPos.x + 22, 34, charPos.z + 18);
      this.sunLight.target.position.set(charPos.x, 0, charPos.z);
    }
    if (this.pizzaSign) {
      this.pizzaSign.rotation.y += dt * 0.9;
    }
    this.oceanMesh.position.y = -1.65 + Math.sin(this.elapsed * 1.4) * 0.08;
    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].position.x += dt * (0.35 + (i % 3) * 0.15);
      if (this.clouds[i].position.x > 115) {
        this.clouds[i].position.x = -42;
      }
    }

    // 6. Confetti particles
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.life -= dt;
      if (c.life <= 0) {
        this.scene.remove(c.mesh);
        this.confetti.splice(i, 1);
        continue;
      }
      c.vel.y -= 9.8 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.rotSpeed.x * dt;
      c.mesh.rotation.y += c.rotSpeed.y * dt;
      c.mesh.rotation.z += c.rotSpeed.z * dt;
      if (c.life < 0.4) {
        const s = c.life / 0.4;
        c.mesh.scale.setScalar(Math.max(0.01, s));
      }
    }
  }
}
