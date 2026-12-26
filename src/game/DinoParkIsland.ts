import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat } from './types';
import { COLLISION_GROUP_WORLD, makeCollisionGroups } from './WobblyCharacter';

interface TrackSample {
  pos: THREE.Vector3;
  yaw: number;
}

/**
 * Builds "🦕 Parque Gigante dos Dinossauros & Metrô Jurássico" North of Island 4 (x ∈ [174, 274], z ∈ [-115, -35]):
 * - MASSIVE 100m x 80m Dinosaur Theme Park!
 * - Interactive 3-Car Articulated Jurassic Metro (🚇) looping around the entire park and stopping for 5.5s at 3 Stations:
 *   1. Estação Entrada (Sul, x = 204, z = -43)
 *   2. Estação T-Rex & Tricerátops (Leste, x = 264, z = -75)
 *   3. Estação Vale dos Herbívoros (Norte, x = 224, z = -107)
 *   (Press C on any of the 3 Metro cars to ride from station to station!)
 * - 6 Animated Dinosaurs: Giant Brachiosaurus, Roaring T-Rex, Triceratops, Stegosaurus, Patrolling Velociraptor & Soaring Pteranodon!
 * - Central Jurassic Lagoon, Visitor Center Pavilion & Golden Dino Egg Monument!
 */
export class DinoParkIsland {
  public readonly centerX = 224;
  public readonly centerZ = -75;
  public readonly seats: RideSeat[] = [];

  // Closed rounded-loop Metro Track
  private trackCurve!: THREE.CatmullRomCurve3;
  private trackLength = 1;
  private metroCars: THREE.Group[] = [];
  private metroCarPos: THREE.Vector3[] = [
    new THREE.Vector3(204, 0.9, -43),
    new THREE.Vector3(198, 0.9, -43),
    new THREE.Vector3(192, 0.9, -43)
  ];
  private metroCarYaw: number[] = [Math.PI / 2, Math.PI / 2, Math.PI / 2];
  private metroCarVel: THREE.Vector3[] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private metroDist = 0;
  private metroPauseTimer = 0;
  private nextStationIdx = 0;
  private stationDists: number[] = [];

  // Animated Dinosaurs
  private brachioNeck!: THREE.Group;
  private trexJaw!: THREE.Group;
  private trexTail!: THREE.Group;
  private trikeHead!: THREE.Group;
  private stegoTail!: THREE.Group;
  private raptorGroup!: THREE.Group;
  private pteroGroup!: THREE.Group;
  private pteroWingL!: THREE.Group;
  private pteroWingR!: THREE.Group;

  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly helpers: WorldBuilderHelpers
  ) {
    this.buildParkEntranceBridge();
    this.buildGiantParkBase();
    this.buildMetroLoopAndStations();
    this.buildMetroTrain();
    this.buildDinosaurs();
    this.buildCentralVisitorPlazaAndTrees();
  }

  private buildParkEntranceBridge(): void {
    // Grand Jurassic Park Bridge connecting Island 4 North (x = 192, z = -25) -> Dino Park South (z = -35)
    this.helpers.addStaticBox(192, 0.08, -30.0, 3.3, 0.14, 5.4, '#78350f');
    for (const side of [-3.2, 3.2]) {
      this.helpers.addStaticBox(192 + side, 0.85, -30.0, 0.14, 0.45, 5.4, '#44403c');
    }

    // Iconic Giant Jurassic Park Stone Gateway Arch at z = -35.8!
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.9 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.45 });
    const flameMat = new THREE.MeshStandardMaterial({
      color: '#f97316',
      emissive: '#ea580c',
      emissiveIntensity: 1.4
    });

    for (const sx of [-4.2, 4.2]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 6.8, 1.1), stoneMat);
      pillar.position.set(192 + sx, 3.4, -35.8);
      pillar.castShadow = true;
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.0, 7), flameMat);
      flame.position.set(192 + sx, 7.3, -35.8);
      this.scene.add(pillar, flame);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(9.8, 1.35, 0.8), stoneMat);
    header.position.set(192, 6.4, -35.8);
    header.castShadow = true;
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.75, 0.88), goldMat);
    plaque.position.set(192, 6.4, -35.8);
    this.scene.add(header, plaque);
  }

  private buildGiantParkBase(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    // MASSIVE 100m x 80m Jurassic Park Island (x: 174..274, z: -115..-35)
    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, -1.0, cz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(50, 1.0, 40)
        .setFriction(0.88)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const grass = new THREE.Mesh(
      new THREE.BoxGeometry(100, 2, 80),
      new THREE.MeshStandardMaterial({ color: '#4d7c0f', roughness: 0.9 })
    );
    grass.position.set(cx, -1, cz);
    grass.receiveShadow = true;
    this.scene.add(grass);

    const shore = new THREE.Mesh(
      new THREE.BoxGeometry(108, 1.4, 88),
      new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.95 })
    );
    shore.position.set(cx, -1.55, cz);
    this.scene.add(shore);

    // Park perimeter stone/wood fences (open South gateway at x ∈ [188.5, 195.5], z = -35.6)
    const fenceColor = '#44403c';
    this.helpers.addStaticBox(cx, 0.75, -114.4, 49.4, 0.2, 0.12, fenceColor);
    this.helpers.addStaticBox(174.6, 0.75, cz, 0.12, 0.2, 39.4, fenceColor);
    this.helpers.addStaticBox(273.4, 0.75, cz, 0.12, 0.2, 39.4, fenceColor);
    this.helpers.addStaticBox(181.5, 0.75, -35.6, 6.8, 0.2, 0.12, fenceColor);
    this.helpers.addStaticBox(234.5, 0.75, -35.6, 38.8, 0.2, 0.12, fenceColor);

    // Wide paved Park Boulevards connecting the Entrance, Central Plaza & all 3 Metro Stations!
    const roadMat = new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 0.85 });
    const mainNS = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.05, 62), roadMat);
    mainNS.position.set(224, 0.02, -74);
    const mainEW = new THREE.Mesh(new THREE.BoxGeometry(74, 0.05, 5.0), roadMat);
    mainEW.position.set(224, 0.02, -75);
    const entryRoad = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.05, 16), roadMat);
    entryRoad.position.set(192, 0.02, -41);
    const entryCross = new THREE.Mesh(new THREE.BoxGeometry(36, 0.05, 4.4), roadMat);
    entryCross.position.set(208, 0.02, -48);
    this.scene.add(mainNS, mainEW, entryRoad, entryCross);
  }

  private buildMetroLoopAndStations(): void {
    // Smooth closed rounded-rectangle Metro Loop around the entire 100m x 80m park!
    const pts = [
      new THREE.Vector3(204, 0.18, -43), // Station 1: Entrada (South)
      new THREE.Vector3(248, 0.18, -43),
      new THREE.Vector3(262, 0.18, -48),
      new THREE.Vector3(264, 0.18, -60),
      new THREE.Vector3(264, 0.18, -75), // Station 2: Arena T-Rex (East)
      new THREE.Vector3(264, 0.18, -92),
      new THREE.Vector3(260, 0.18, -104),
      new THREE.Vector3(246, 0.18, -107),
      new THREE.Vector3(224, 0.18, -107), // Station 3: Vale dos Herbívoros (North)
      new THREE.Vector3(198, 0.18, -107),
      new THREE.Vector3(186, 0.18, -102),
      new THREE.Vector3(184, 0.18, -88),
      new THREE.Vector3(184, 0.18, -60),
      new THREE.Vector3(187, 0.18, -47)
    ];

    this.trackCurve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.35);
    this.trackLength = this.trackCurve.getLength();

    // Render steel rails & wooden railroad ties along the entire loop!
    const tieMat = new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.9 });
    const railMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.75, roughness: 0.3 });

    const numTies = 170;
    for (let i = 0; i < numTies; i++) {
      const u = i / numTies;
      const p = this.trackCurve.getPointAt(u);
      const t = this.trackCurve.getTangentAt(u).normalize();
      const yaw = Math.atan2(t.x, t.z);

      const tie = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 0.34), tieMat);
      tie.position.set(p.x, 0.06, p.z);
      tie.rotation.y = yaw;
      this.scene.add(tie);

      const segLen = this.trackLength / numTies + 0.18;
      const right = new THREE.Vector3(t.z, 0, -t.x).normalize();
      for (const side of [-0.85, 0.85]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, segLen), railMat);
        rail.position.set(p.x + right.x * side, 0.14, p.z + right.z * side);
        rail.rotation.y = yaw;
        this.scene.add(rail);
      }
    }

    // Find exact arc-length distances of our 3 Metro Stations along the loop!
    const stationTargets = [
      { pos: new THREE.Vector3(204, 0.18, -43), platOffset: new THREE.Vector3(0, 0, -3.4), rotY: 0, color: '#2563eb' }, // Estação 1 (Sul)
      { pos: new THREE.Vector3(264, 0.18, -75), platOffset: new THREE.Vector3(-3.4, 0, 0), rotY: Math.PI / 2, color: '#dc2626' }, // Estação 2 (Leste)
      { pos: new THREE.Vector3(224, 0.18, -107), platOffset: new THREE.Vector3(0, 0, 3.4), rotY: 0, color: '#16a34a' } // Estação 3 (Norte)
    ];

    for (const st of stationTargets) {
      let bestU = 0;
      let bestD = Infinity;
      for (let i = 0; i < 400; i++) {
        const u = i / 400;
        const d = this.trackCurve.getPointAt(u).distanceTo(st.pos);
        if (d < bestD) {
          bestD = d;
          bestU = u;
        }
      }
      this.stationDists.push(bestU * this.trackLength);
      this.buildMetroStationPlatform(
        st.pos.x + st.platOffset.x,
        st.pos.z + st.platOffset.z,
        st.rotY,
        st.color
      );
    }

    // Start train stopped right at Station 1 (Entrada)!
    this.metroDist = this.stationDists[0];
    this.metroPauseTimer = 4.0;
    this.nextStationIdx = 1;
  }

  private buildMetroStationPlatform(x: number, z: number, rotY: number, accentColor: string): void {
    const isEW = Math.abs(rotY) < 0.2;
    const hx = isEW ? 7.5 : 2.1;
    const hz = isEW ? 2.1 : 7.5;

    // Raised Metro Boarding Platform
    this.helpers.addStaticBox(x, 0.32, z, hx, 0.32, hz, '#cbd5e1');

    // Yellow safety tactile strip + modern canopy roof!
    const g = new THREE.Group();
    g.position.set(x, 0.64, z);
    g.rotation.y = rotY;

    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(14.8, 0.04, 0.38),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.5 })
    );
    strip.position.set(0, 0.02, 1.85);
    g.add(strip);

    const postMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.5, roughness: 0.4 });
    for (const px of [-5.5, 0, 5.5]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.8, 8), postMat);
      post.position.set(px, 1.9, -1.2);
      g.add(post);
    }

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(15.2, 0.28, 4.4),
      new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.45 })
    );
    roof.position.set(0, 3.9, 0);
    roof.castShadow = true;
    g.add(roof);

    // 2 Waiting Metro Passengers
    const shirtCols = ['#f97316', '#38bdf8'];
    for (let i = 0; i < 2; i++) {
      const npc = new THREE.Group();
      npc.position.set(-2.5 + i * 5.0, 0, -0.3);
      const torso = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.72, 0.35),
        new THREE.MeshStandardMaterial({ color: shirtCols[i] })
      );
      torso.position.y = 0.86;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#fde68a' })
      );
      head.position.y = 1.46;
      for (const s of [-0.12, 0.12]) {
        const leg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, 0.5, 8),
          new THREE.MeshStandardMaterial({ color: '#1e293b' })
        );
        leg.position.set(s, 0.25, 0);
        npc.add(leg);
      }
      npc.add(torso, head);
      g.add(npc);
    }

    this.scene.add(g);
  }

  private buildMetroTrain(): void {
    // Sleek 3-Car Articulated Jurassic Metro Train!
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.35, roughness: 0.35 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.4 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.4 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      roughness: 0.1,
      metalness: 0.25,
      transparent: true,
      opacity: 0.55
    });
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.6, roughness: 0.5 });
    const headLightMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#facc15',
      emissiveIntensity: 1.5
    });

    for (let c = 0; c < 3; c++) {
      const car = new THREE.Group();

      // Lower chassis + blue Metro stripe + yellow safety stripe
      const lower = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.05, 5.2), bodyMat);
      lower.position.y = 0.72;
      lower.castShadow = true;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.36, 5.25), stripeMat);
      stripe.position.y = 0.85;
      const yStripe = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.14, 5.28), yellowMat);
      yStripe.position.y = 0.52;

      // Panoramic cabin windows & roof
      const windows = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.95, 4.9), glassMat);
      windows.position.y = 1.65;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.24, 5.25), stripeMat);
      roof.position.y = 2.22;
      roof.castShadow = true;

      // Steel Bogie Wheels
      for (const wz of [-1.7, 1.7]) {
        for (const wx of [-0.9, 0.9]) {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 10), wheelMat);
          w.rotation.z = Math.PI / 2;
          w.position.set(wx, 0.28, wz);
          car.add(w);
        }
      }

      // Glowing Headlights on lead car (c === 0)
      if (c === 0) {
        for (const lx of [-0.65, 0.65]) {
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.1), headLightMat);
          lamp.position.set(lx, 0.85, 2.62);
          car.add(lamp);
        }
      }

      car.add(lower, stripe, yStripe, windows, roof);
      this.scene.add(car);
      this.metroCars.push(car);

      // Rideable Seat inside each of the 3 Metro Cars (C key!)
      const carIdx = c;
      this.seats.push({
        id: `jurassic-metro-car-${carIdx + 1}`,
        kind: 'ferris',
        label: `Metrô Jurássico — Vagão ${carIdx + 1} 🚇`,
        actionHint: 'Viajando no Metrô pelo Parque dos Dinossauros! | C ou Espaço: Descer na Estação',
        maxInteractDist: 5.0,
        dismountBoost: 4.5,
        getPose: (outPos, outQuat, outVel) => {
          outPos.set(
            this.metroCarPos[carIdx].x,
            this.metroCarPos[carIdx].y + 1.05,
            this.metroCarPos[carIdx].z
          );
          outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.metroCarYaw[carIdx]);
          outVel.copy(this.metroCarVel[carIdx]);
        }
      });
    }
  }

  private sampleTrackAtDist(dist: number): TrackSample {
    const wrapped = ((dist % this.trackLength) + this.trackLength) % this.trackLength;
    const u = wrapped / this.trackLength;
    const pos = this.trackCurve.getPointAt(u);
    const tangent = this.trackCurve.getTangentAt(u).normalize();
    return { pos, yaw: Math.atan2(tangent.x, tangent.z) };
  }

  private buildDinosaurs(): void {
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });

    // 1. 🦕 GIANT BRACHIOSAURUS (North-West Paddock: x = 198, z = -92)
    {
      const g = new THREE.Group();
      g.position.set(198, 0, -92);
      g.rotation.y = 0.7;
      const greenMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.75 });
      const bellyMat = new THREE.MeshStandardMaterial({ color: '#bbf7d0', roughness: 0.8 });

      const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, 5.4), greenMat);
      body.position.set(0, 3.6, 0);
      body.castShadow = true;
      g.add(body);

      for (const sx of [-1.1, 1.1]) {
        for (const sz of [-1.8, 1.8]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 3.0, 10), greenMat);
          leg.position.set(sx, 1.5, sz);
          leg.castShadow = true;
          g.add(leg);
        }
      }
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.85, 5.2, 8), greenMat);
      tail.rotation.x = Math.PI * 0.58;
      tail.position.set(0, 2.7, 4.8);
      g.add(tail);

      this.brachioNeck = new THREE.Group();
      this.brachioNeck.position.set(0, 4.2, -2.2);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.85, 6.8, 10), greenMat);
      neck.position.set(0, 3.2, -1.2);
      neck.rotation.x = -0.35;
      neck.castShadow = true;
      const head = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.95, 1.65), bellyMat);
      head.position.set(0, 6.5, -2.5);
      this.brachioNeck.add(neck, head);
      g.add(this.brachioNeck);
      this.scene.add(g);
    }

    // 2. 🦖 GIANT ROARING T-REX (East-South Paddock: x = 247, z = -58)
    {
      const g = new THREE.Group();
      g.position.set(247, 0, -58);
      g.rotation.y = -0.8;
      const rexMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.7 });
      const stripeMat = new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.8 });
      const toothMat = new THREE.MeshStandardMaterial({ color: '#ffffff' });

      const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 4.2), rexMat);
      body.position.set(0, 3.2, 0);
      body.rotation.x = -0.18;
      body.castShadow = true;
      g.add(body);

      for (const sx of [-0.85, 0.85]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.4, 1.05), stripeMat);
        leg.position.set(sx, 1.2, 0.3);
        leg.castShadow = true;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.75, 0.28), rexMat);
        arm.position.set(sx * 1.15, 2.7, -1.6);
        arm.rotation.x = 0.6;
        g.add(leg, arm);
      }

      const skull = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.1, 2.3), rexMat);
      skull.position.set(0, 4.7, -2.5);
      skull.castShadow = true;
      g.add(skull);

      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), eyeMat);
        eye.position.set(s * 0.72, 4.95, -2.6);
        g.add(eye);
      }

      this.trexJaw = new THREE.Group();
      this.trexJaw.position.set(0, 4.15, -1.6);
      const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.45, 2.0), stripeMat);
      lowerJaw.position.set(0, -0.15, -0.9);
      this.trexJaw.add(lowerJaw);
      for (let i = 0; i < 4; i++) {
        const t = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 5), toothMat);
        t.position.set(-0.45 + i * 0.3, 0.14, -1.6);
        this.trexJaw.add(t);
      }
      g.add(this.trexJaw);

      this.trexTail = new THREE.Group();
      this.trexTail.position.set(0, 3.0, 2.0);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.85, 4.6, 7), rexMat);
      tail.rotation.x = Math.PI / 2;
      tail.position.z = 2.2;
      this.trexTail.add(tail);
      g.add(this.trexTail);
      this.scene.add(g);
    }

    // 3. 🦕 TRICERATOPS (North-East Paddock: x = 247, z = -92)
    {
      const g = new THREE.Group();
      g.position.set(247, 0, -92);
      g.rotation.y = -2.2;
      const trikeMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.75 });
      const hornMat = new THREE.MeshStandardMaterial({ color: '#fef9c3', roughness: 0.3 });

      const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.85, 3.6), trikeMat);
      body.position.set(0, 1.75, 0);
      body.castShadow = true;
      g.add(body);
      for (const sx of [-0.8, 0.8]) {
        for (const sz of [-1.2, 1.2]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 1.2, 8), trikeMat);
          leg.position.set(sx, 0.6, sz);
          g.add(leg);
        }
      }
      this.trikeHead = new THREE.Group();
      this.trikeHead.position.set(0, 2.05, -2.0);
      const frill = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.1, 0.3), trikeMat);
      frill.position.set(0, 0.55, 0.25);
      const snout = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.95, 1.55), trikeMat);
      snout.position.set(0, -0.1, -0.6);
      for (const s of [-0.55, 0.55]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.12, 1.5, 8), hornMat);
        horn.rotation.x = -Math.PI * 0.45;
        horn.position.set(s, 0.42, -1.2);
        this.trikeHead.add(horn);
      }
      const noseHorn = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.7, 8), hornMat);
      noseHorn.position.set(0, 0.48, -1.15);
      this.trikeHead.add(frill, snout, noseHorn);
      g.add(this.trikeHead);
      this.scene.add(g);
    }

    // 4. 🦕 STEGOSAURUS (North-Center Paddock: x = 224, z = -93)
    {
      const g = new THREE.Group();
      g.position.set(224, 0, -93);
      g.rotation.y = 0.2;
      const stegoMat = new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.75 });
      const plateMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.5 });

      const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.7, 3.6), stegoMat);
      body.position.set(0, 1.55, 0);
      body.castShadow = true;
      g.add(body);
      for (const sx of [-0.65, 0.65]) {
        for (const sz of [-1.2, 1.2]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 1.0, 8), stegoMat);
          leg.position.set(sx, 0.5, sz);
          g.add(leg);
        }
      }
      // Iconic dorsal plates!
      for (let i = 0; i < 5; i++) {
        const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.95, 0.65), plateMat);
        plate.position.set((i % 2 === 0 ? -0.22 : 0.22), 2.75, -1.3 + i * 0.65);
        plate.rotation.x = 0.35;
        g.add(plate);
      }
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.95), stegoMat);
      head.position.set(0, 1.35, -2.35);
      g.add(head);

      this.stegoTail = new THREE.Group();
      this.stegoTail.position.set(0, 1.5, 1.8);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.8, 7), stegoMat);
      tail.rotation.x = Math.PI / 2;
      tail.position.z = 1.4;
      this.stegoTail.add(tail);
      g.add(this.stegoTail);
      this.scene.add(g);
    }

    // 5. 🦖 PATROLLING VELOCIRAPTOR (South-West Paddock: x = 198, z = -60)
    {
      this.raptorGroup = new THREE.Group();
      const rapMat = new THREE.MeshStandardMaterial({ color: '#65a30d', roughness: 0.65 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.78, 1.8), rapMat);
      body.position.y = 1.15;
      body.castShadow = true;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.45, 0.92), rapMat);
      head.position.set(0, 1.65, -1.15);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 2.2, 6), rapMat);
      tail.rotation.x = Math.PI / 2;
      tail.position.set(0, 1.18, 1.9);
      for (const s of [-0.28, 0.28]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.9, 6), rapMat);
        leg.position.set(s, 0.45, 0.1);
        this.raptorGroup.add(leg);
      }
      this.raptorGroup.add(body, head, tail);
      this.scene.add(this.raptorGroup);
    }

    // 6. 🦅 SOARING PTERANODON circling overhead!
    {
      this.pteroGroup = new THREE.Group();
      const pMat = new THREE.MeshStandardMaterial({ color: '#7c3aed', roughness: 0.6 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.55, 1.8), pMat);
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.4, 5), pMat);
      crest.rotation.x = -Math.PI * 0.42;
      crest.position.set(0, 0.35, -1.2);
      this.pteroWingL = new THREE.Group();
      const wl = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.1, 1.1), pMat);
      wl.position.x = -1.7;
      this.pteroWingL.add(wl);
      this.pteroWingR = new THREE.Group();
      const wr = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.1, 1.1), pMat);
      wr.position.x = 1.7;
      this.pteroWingR.add(wr);
      this.pteroGroup.add(body, crest, this.pteroWingL, this.pteroWingR);
      this.scene.add(this.pteroGroup);
    }
  }

  private buildCentralVisitorPlazaAndTrees(): void {
    // Central Shimmering Jurassic Lagoon + Golden Dino Egg Monument at (224, 0, -75)
    const lagoon = new THREE.Mesh(
      new THREE.CylinderGeometry(9.5, 10.0, 0.14, 24),
      new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.2, transparent: true, opacity: 0.85 })
    );
    lagoon.position.set(224, 0.08, -75);
    this.scene.add(lagoon);

    // Pedestal island in center of lagoon with Giant Golden Dino Egg!
    this.helpers.addStaticBox(224, 0.45, -75, 2.2, 0.45, 2.2, '#78716c');
    const egg = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 14, 12),
      new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.45, roughness: 0.25 })
    );
    egg.scale.set(1.0, 1.38, 1.0);
    egg.position.set(224, 2.35, -75);
    egg.castShadow = true;
    this.scene.add(egg);

    // Prehistoric Palm & Fern Trees scattered around the Park!
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.8 });
    const trees = [
      [179, -110],
      [268, -110],
      [179, -40],
      [268, -40],
      [212, -58],
      [236, -58],
      [212, -88],
      [236, -88]
    ];
    for (const [tx, tz] of trees) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.42, 5.2, 8), trunkMat);
      trunk.position.set(tx, 2.6, tz);
      trunk.castShadow = true;
      const crown = new THREE.Mesh(new THREE.ConeGeometry(2.6, 2.0, 8), leafMat);
      crown.position.set(tx, 5.6, tz);
      this.scene.add(trunk, crown);
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;

    // 1. Update 3-Car Jurassic Metro Train along the closed loop with 5.5s Station Stops!
    if (this.metroPauseTimer > 0) {
      this.metroPauseTimer = Math.max(0, this.metroPauseTimer - dt);
      for (const v of this.metroCarVel) v.set(0, 0, 0);
    } else {
      const speed = 13.5; // crisp, smooth metro speed (m/s)!
      const prevDist = this.metroDist;
      const targetDist = this.stationDists[this.nextStationIdx];
      let deltaToTarget = targetDist - prevDist;
      if (deltaToTarget < 0) deltaToTarget += this.trackLength;

      const step = speed * dt;
      if (deltaToTarget <= step) {
        this.metroDist = targetDist;
        this.metroPauseTimer = 5.5;
        this.nextStationIdx = (this.nextStationIdx + 1) % this.stationDists.length;
      } else {
        this.metroDist = (this.metroDist + step) % this.trackLength;
      }
    }

    for (let c = 0; c < this.metroCars.length; c++) {
      const sample = this.sampleTrackAtDist(this.metroDist - c * 5.7);
      const prev = this.metroCarPos[c].clone();
      this.metroCarPos[c].set(sample.pos.x, 0.16, sample.pos.z);
      this.metroCarYaw[c] = sample.yaw;
      if (dt > 0.0001) {
        this.metroCarVel[c].copy(this.metroCarPos[c]).sub(prev).divideScalar(dt);
      }
      this.metroCars[c].position.copy(this.metroCarPos[c]);
      this.metroCars[c].rotation.y = sample.yaw;
    }

    // 2. Animate all 6 Dinosaurs!
    if (this.brachioNeck) {
      this.brachioNeck.rotation.z = Math.sin(this.elapsed * 0.8) * 0.14;
      this.brachioNeck.rotation.x = Math.sin(this.elapsed * 1.1) * 0.08;
    }
    if (this.trexJaw && this.trexTail) {
      this.trexJaw.rotation.x = Math.max(0, Math.sin(this.elapsed * 1.9)) * 0.55;
      this.trexTail.rotation.y = Math.sin(this.elapsed * 2.2) * 0.28;
    }
    if (this.trikeHead) {
      this.trikeHead.rotation.x = Math.sin(this.elapsed * 1.4) * 0.15;
    }
    if (this.stegoTail) {
      this.stegoTail.rotation.y = Math.sin(this.elapsed * 2.8) * 0.35;
    }
    if (this.raptorGroup) {
      const a = this.elapsed * 1.25;
      this.raptorGroup.position.set(198 + Math.cos(a) * 5.2, Math.abs(Math.sin(this.elapsed * 8)) * 0.15, -60 + Math.sin(a) * 4.5);
      this.raptorGroup.rotation.y = Math.atan2(Math.sin(a), -Math.cos(a));
    }
    if (this.pteroGroup) {
      const a = this.elapsed * 0.55;
      this.pteroGroup.position.set(224 + Math.cos(a) * 26, 14.5 + Math.sin(this.elapsed * 1.5) * 1.4, -75 + Math.sin(a) * 20);
      this.pteroGroup.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a)) + Math.PI;
      const flap = Math.sin(this.elapsed * 6.5) * 0.45;
      this.pteroWingL.rotation.z = flap;
      this.pteroWingR.rotation.z = -flap;
    }
  }
}
