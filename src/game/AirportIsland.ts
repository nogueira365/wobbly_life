import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat } from './types';
import { COLLISION_GROUP_WORLD, makeCollisionGroups } from './WobblyCharacter';

interface TerminalNpc {
  group: THREE.Group;
  basePos: THREE.Vector3;
  phase: number;
  arm?: THREE.Mesh;
}

/**
 * Builds "✈️ Aeroporto Wobbly & Avião Pilotável" West of Beach (x ∈ [-112, -32], z ∈ [25, 65]):
 * - Connected by a wide Airport Bridge from the West side of Wobbly Beach (x = -32..-24, z = 34)!
 * - Walk-in Airport Passenger Terminal with check-in desks, moving luggage belt, seating & 18 animated people!
 * - Air Traffic Control Tower with rotating radar dish!
 * - 68m Long Asphalt Runway with white markings & runway lights!
 * - Fully Drivable & Flyable Commercial Jetliner (C key!) with 12 animated passengers visible inside the cabin:
 *   - W / S: Accelerate on runway / brake
 *   - A / D: Steer on ground & bank turns in the sky
 *   - Espaço: Pitch up & TAKE OFF into the sky!
 *   - Shift: Pitch down & LAND anywhere!
 */
export class AirportIsland {
  public readonly centerX = -72;
  public readonly centerZ = 45;
  public readonly seats: RideSeat[] = [];

  // Flyable & Drivable Airplane state
  private planeGroup!: THREE.Group;
  private planePos = new THREE.Vector3(-48, 1.35, 48);
  private planeVel = new THREE.Vector3();
  private planeYaw = -Math.PI / 2; // facing West (-X) down the 68m runway!
  private planePitch = 0;
  private planeRoll = 0;
  private planeSpeed = 0;
  private planePilotActive = false;
  private climbInput = false;
  private descendInput = false;
  private turbineFans: THREE.Mesh[] = [];
  private cabinPassengers: THREE.Group[] = [];

  // Airport environment animations
  private radarDish!: THREE.Group;
  private luggageItems: THREE.Mesh[] = [];
  private terminalNpcs: TerminalNpc[] = [];
  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager,
    private readonly helpers: WorldBuilderHelpers
  ) {
    this.buildAirportBridge();
    this.buildAirportBaseAndRunway();
    this.buildPassengerTerminalAndPeople();
    this.buildControlTower();
    this.buildFlyableAirplane();
  }

  public setVerticalInputs(climb: boolean, descend: boolean): void {
    this.climbInput = climb;
    this.descendInput = descend;
  }

  private buildAirportBridge(): void {
    // Wide Airport Access Bridge connecting West Beach (x = -24, z = 34) -> Airport East (x = -32, z = 34)
    this.helpers.addStaticBox(-28.0, 0.08, 34.0, 4.4, 0.14, 3.2, '#94a3b8');
    for (const sz of [-3.1, 3.1]) {
      this.helpers.addStaticBox(-28.0, 0.78, 34.0 + sz, 4.4, 0.38, 0.14, '#2563eb');
    }
  }

  private buildAirportBaseAndRunway(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    // 80m x 40m Airport Island (x: -112..-32, z: 25..65)
    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, -1.0, cz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(40, 1.0, 20)
        .setFriction(0.88)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const grass = new THREE.Mesh(
      new THREE.BoxGeometry(80, 2, 40),
      new THREE.MeshStandardMaterial({ color: '#65a30d', roughness: 0.88 })
    );
    grass.position.set(cx, -1, cz);
    grass.receiveShadow = true;
    this.scene.add(grass);

    const concreteApron = new THREE.Mesh(
      new THREE.BoxGeometry(86, 1.4, 46),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.9 })
    );
    concreteApron.position.set(cx, -1.55, cz);
    this.scene.add(concreteApron);

    // 68m LONG ASPHALT RUNWAY along z = 48 (x: -108..-40, width 12m)!
    const runway = new THREE.Mesh(
      new THREE.BoxGeometry(68, 0.08, 12),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 })
    );
    runway.position.set(-74, 0.04, 48);
    runway.receiveShadow = true;
    this.scene.add(runway);

    // Taxiway apron connecting Terminal to Runway
    const taxiway = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.07, 10),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.88 })
    );
    taxiway.position.set(-48, 0.03, 40);
    this.scene.add(taxiway);

    // White dashed centerline & piano-key threshold stripes on the runway
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 });
    for (let rx = -104; rx <= -44; rx += 6) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.09, 0.36), stripeMat);
      dash.position.set(rx, 0.05, 48);
      this.scene.add(dash);
    }
    for (const endX of [-106.5, -41.5]) {
      for (const rz of [-4.2, -2.5, -0.8, 0.8, 2.5, 4.2]) {
        const key = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.09, 0.7), stripeMat);
        key.position.set(endX, 0.05, 48 + rz);
        this.scene.add(key);
      }
    }

    // Glowing Runway Edge Lights (emissive meshes — zero extra PointLights!)
    const lampMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#facc15',
      emissiveIntensity: 1.5
    });
    for (let rx = -106; rx <= -42; rx += 8) {
      for (const rz of [41.6, 54.4]) {
        const light = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.28), lampMat);
        light.position.set(rx, 0.18, rz);
        this.scene.add(light);
      }
    }

    // Perimeter Airport Fences (open East gateway at z ∈ [30.8, 37.2] AND open West end of runway!)
    const fenceColor = '#64748b';
    this.helpers.addStaticBox(cx, 0.65, 25.6, 39.4, 0.14, 0.1, fenceColor);
    this.helpers.addStaticBox(cx, 0.65, 64.4, 39.4, 0.14, 0.1, fenceColor);
    this.helpers.addStaticBox(-32.6, 0.65, 28.0, 0.1, 0.14, 2.6, fenceColor);
    this.helpers.addStaticBox(-32.6, 0.65, 50.8, 0.1, 0.14, 13.6, fenceColor);
  }

  private buildPassengerTerminalAndPeople(): void {
    // Walk-in Modern Airport Terminal at (-48, 0, 31.5), 16m wide x 5.8m tall x 10m deep
    const tx = -48;
    const tz = 31.5;
    this.helpers.addHollowBuilding({
      x: tx,
      z: tz,
      hx: 8,
      height: 5.8,
      hz: 5,
      wallColor: '#f1f5f9',
      floorColor: '#e2e8f0',
      doorWidth: 4.8,
      doorHeight: 3.4,
      doorColor: '#0284c7',
      doubleDoor: true
    });

    // Sleek Blue Curved-Style Terminal Roof
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(17.4, 0.65, 11.4),
      new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.4 })
    );
    roof.position.set(tx, 6.1, tz);
    roof.castShadow = true;
    this.scene.add(roof);

    // Check-in Counter inside Terminal (North wall)
    this.helpers.addStaticBox(tx - 2.0, 0.55, tz - 3.4, 3.6, 0.55, 0.65, '#1e40af');
    // Flight Departure Screen
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 1.3, 0.12),
      new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#1e3a8a', emissiveIntensity: 0.7 })
    );
    screen.position.set(tx - 2.0, 3.1, tz - 4.75);
    this.scene.add(screen);

    // Moving Baggage Carousel on East side of Terminal!
    this.helpers.addStaticBox(tx + 4.4, 0.35, tz - 1.5, 2.2, 0.35, 1.4, '#334155');
    const bagColors = ['#ef4444', '#facc15', '#22c55e', '#a855f7'];
    for (let i = 0; i < 4; i++) {
      const bag = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.45, 0.42),
        new THREE.MeshStandardMaterial({ color: bagColors[i], roughness: 0.5 })
      );
      bag.position.set(tx + 4.4, 0.92, tz - 1.5);
      this.scene.add(bag);
      this.luggageItems.push(bag);
    }

    // 2 Waiting Gate Benches inside Terminal (sittable with C!)
    for (const bx of [tx - 4.5, tx + 1.5]) {
      this.helpers.addStaticBox(bx, 0.32, tz + 1.8, 1.4, 0.32, 0.42, '#0284c7');
      this.seats.push({
        id: `airport-bench-${bx}`,
        kind: 'stool',
        label: 'Sala de Embarque ✈️',
        actionHint: 'Esperando o voo no Aeroporto! | C ou Espaço: Levantar',
        maxInteractDist: 2.8,
        dismountBoost: 5.0,
        getPose: (outPos, outQuat, outVel) => {
          outPos.set(bx, 0.84, tz + 1.8);
          outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0);
          outVel.set(0, 0, 0);
        }
      });
    }

    // 18 Animated People bustling inside the Terminal & Boarding Area!
    const shirtColors = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#1e293b'];
    const npcSpots: [number, number][] = [
      // Inside terminal (10 people)
      [tx - 5.2, tz - 1.2],
      [tx - 3.4, tz - 1.8],
      [tx - 1.6, tz - 1.4],
      [tx + 0.2, tz - 1.9],
      [tx - 6.0, tz + 0.6],
      [tx - 2.6, tz + 0.4],
      [tx + 1.8, tz - 0.3],
      [tx + 3.4, tz + 1.6],
      [tx - 0.5, tz + 2.4],
      [tx - 3.0, tz - 4.1], // Check-in clerk behind counter!
      // Outside boarding gate & tarmac (8 people)
      [tx - 6.5, tz + 6.5],
      [tx - 4.2, tz + 7.2],
      [tx - 2.0, tz + 6.8],
      [tx + 1.5, tz + 7.0],
      [tx + 4.5, tz + 6.4],
      [-58, 39.5],
      [-62, 38.5],
      [-40, 39.2]
    ];

    npcSpots.forEach(([nx, nz], i) => {
      const g = new THREE.Group();
      g.position.set(nx, 0, nz);
      g.rotation.y = (i * 1.1) % (Math.PI * 2);

      const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColors[i % shirtColors.length] });
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.78, 0.36), shirtMat);
      torso.position.y = 0.94;
      torso.castShadow = true;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.27, 10, 8),
        new THREE.MeshStandardMaterial({ color: i % 3 === 0 ? '#f1c27d' : '#fde68a' })
      );
      head.position.y = 1.56;
      for (const s of [-0.13, 0.13]) {
        const leg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.085, 0.085, 0.56, 8),
          new THREE.MeshStandardMaterial({ color: '#1e293b' })
        );
        leg.position.set(s, 0.28, 0);
        g.add(leg);
      }
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.54, 6), shirtMat);
      arm.position.set(0.36, 1.15, 0);
      arm.rotation.z = 0.7;
      g.add(torso, head, arm);

      // Half of passengers carry a little rolling suitcase!
      if (i % 2 === 0) {
        const caseMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.48, 0.2),
          new THREE.MeshStandardMaterial({ color: bagColors[i % bagColors.length] })
        );
        caseMesh.position.set(-0.42, 0.26, 0.12);
        g.add(caseMesh);
      }

      this.scene.add(g);
      this.terminalNpcs.push({
        group: g,
        basePos: new THREE.Vector3(nx, 0, nz),
        phase: i * 0.85,
        arm
      });
    });
  }

  private buildControlTower(): void {
    // Tall Air Traffic Control Tower at (-38, 0, 58)
    const cx = -38;
    const cz = 58;
    this.helpers.addStaticBox(cx, 6.0, cz, 2.0, 6.0, 2.0, '#e2e8f0');

    // Panoramic Control Room at top (y = 13.5m)
    const cab = new THREE.Mesh(
      new THREE.CylinderGeometry(3.6, 2.5, 2.6, 8),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        roughness: 0.15,
        metalness: 0.3,
        transparent: true,
        opacity: 0.75
      })
    );
    cab.position.set(cx, 13.3, cz);
    const roof = new THREE.Mesh(
      new THREE.CylinderGeometry(3.9, 3.8, 0.45, 8),
      new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.4 })
    );
    roof.position.set(cx, 14.8, cz);
    this.scene.add(cab, roof);

    // Rotating Radar Dish on roof!
    this.radarDish = new THREE.Group();
    this.radarDish.position.set(cx, 15.8, cz);
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.18, 1.4, 8),
      new THREE.MeshStandardMaterial({ color: '#64748b' })
    );
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.55, 0.22),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 })
    );
    bar.position.y = 0.7;
    this.radarDish.add(mast, bar);
    this.scene.add(this.radarDish);
  }

  private buildFlyableAirplane(): void {
    // GIANT COMMERCIAL JETLINER parked on the runway with 12 animated passengers visible inside!
    this.planeGroup = new THREE.Group();

    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3, metalness: 0.15 });
    const blueMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.35 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      roughness: 0.1,
      metalness: 0.3,
      transparent: true,
      opacity: 0.48
    });
    const metalMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.65, roughness: 0.35 });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 });

    // Lower Fuselage & Floor (+Z is forward nose!)
    const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.25, 11.4), whiteMat);
    lowerBody.position.y = 0.2;
    lowerBody.castShadow = true;

    // Blue & Yellow Airline Livery Stripes
    const blueStripe = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.36, 11.45), blueMat);
    blueStripe.position.y = 0.38;
    const yellowStripe = new THREE.Mesh(new THREE.BoxGeometry(2.88, 0.14, 11.48), yellowMat);
    yellowStripe.position.y = 0.12;

    // Panoramic Glass Passenger Cabin Walls (so you can clearly see all 12 people inside!)
    const cabinGlass = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.15, 9.2), glassMat);
    cabinGlass.position.set(0, 1.38, -0.4);

    // Fuselage Roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.35, 11.2), whiteMat);
    roof.position.set(0, 2.08, 0);
    roof.castShadow = true;

    // Sleek Aerodynamic Nose Cone (+Z front) & Cockpit Windshield
    const nose = new THREE.Mesh(new THREE.ConeGeometry(1.55, 3.2, 12), whiteMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.8, 7.2);
    nose.castShadow = true;
    const cockpitGlass = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 1.4), glassMat);
    cockpitGlass.position.set(0, 1.45, 5.1);

    // Swept-back Main Wings (13m wingspan!)
    const wing = new THREE.Mesh(new THREE.BoxGeometry(13.6, 0.28, 3.0), whiteMat);
    wing.position.set(0, 0.35, 0.2);
    wing.castShadow = true;
    const wingTipL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.2, 1.4), blueMat);
    wingTipL.position.set(-6.8, 0.9, -0.3);
    const wingTipR = wingTipL.clone();
    wingTipR.position.x = 6.8;

    // 2 Under-Wing Jet Turbines with Spinning Fans!
    for (const sx of [-3.4, 3.4]) {
      const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.56, 2.3, 14), blueMat);
      nacelle.rotation.x = Math.PI / 2;
      nacelle.position.set(sx, -0.35, 0.9);
      nacelle.castShadow = true;
      const fan = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.14), yellowMat);
      fan.position.set(sx, -0.35, 2.08);
      this.planeGroup.add(nacelle, fan);
      this.turbineFans.push(fan);
    }

    // Tall Blue Vertical Tail Fin + Horizontal Stabilizers
    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.4, 2.6), blueMat);
    tailFin.position.set(0, 3.4, -4.8);
    tailFin.rotation.x = -0.22;
    tailFin.castShadow = true;
    const hStab = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 1.4), whiteMat);
    hStab.position.set(0, 1.5, -5.2);

    // Landing Gear Wheels
    for (const [wx, wz] of [
      [0, 4.4],
      [-1.5, -0.6],
      [1.5, -0.6]
    ] as const) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.95, 6), metalMat);
      strut.position.set(wx, -0.65, wz);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12), tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, -1.05, wz);
      this.planeGroup.add(strut, wheel);
    }

    // 12 ANIMATED PASSENGERS SITTING INSIDE THE AIRPLANE CABIN! (2 rows x 6 seats!)
    const passShirts = ['#ef4444', '#f59e0b', '#22c55e', '#ec4899', '#8b5cf6', '#06b6d4'];
    for (let row = 0; row < 6; row++) {
      for (const side of [-0.78, 0.78]) {
        const p = new THREE.Group();
        p.position.set(side, 0.82, 3.0 - row * 1.42);
        const torso = new THREE.Mesh(
          new THREE.BoxGeometry(0.46, 0.56, 0.34),
          new THREE.MeshStandardMaterial({ color: passShirts[(row + (side > 0 ? 3 : 0)) % passShirts.length] })
        );
        torso.position.y = 0.28;
        const head = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 8, 8),
          new THREE.MeshStandardMaterial({ color: '#fde68a' })
        );
        head.position.y = 0.72;
        p.add(torso, head);
        this.planeGroup.add(p);
        this.cabinPassengers.push(p);
      }
    }

    this.planeGroup.add(
      lowerBody,
      blueStripe,
      yellowStripe,
      cabinGlass,
      roof,
      nose,
      cockpitGlass,
      wing,
      wingTipL,
      wingTipR,
      tailFin,
      hStab
    );
    this.planeGroup.position.copy(this.planePos);
    this.planeGroup.rotation.y = this.planeYaw;
    this.scene.add(this.planeGroup);

    // PILOTABLE COCKPIT SEAT (Press C to Drive on Runway, Take Off & Fly Everywhere!)
    this.seats.push({
      id: 'airport-jetliner-pilot',
      kind: 'rocket',
      label: 'Avião Comercial (12 Passageiros) ✈️',
      actionHint: 'W/S: Acelerar | A/D: Virar | Espaço: Decolar/Subir | Shift: Descer/Pousar | C: Sair',
      maxInteractDist: 7.5,
      dismountBoost: 4.5,
      onEnter: () => {
        this.planePilotActive = true;
        this.audio.playBounce();
      },
      onExit: () => {
        this.planePilotActive = false;
        this.planeSpeed *= 0.25;
      },
      onControl: (forward, right, _sprint, dt) => {
        // 1. Throttle (W accelerates up to 34 m/s, S brakes/reverses on ground)
        const maxSpeed = 34.0;
        if (forward > 0.1) {
          this.planeSpeed = Math.min(maxSpeed, this.planeSpeed + 14.5 * dt);
        } else if (forward < -0.1) {
          const minSpd = this.planePos.y > 2.2 ? 8.0 : -6.0;
          this.planeSpeed = Math.max(minSpd, this.planeSpeed - 16.0 * dt);
        } else {
          // Gentle drag on ground, maintain cruise speed in air
          const drag = this.planePos.y > 2.2 ? 0.992 : 0.95;
          this.planeSpeed *= Math.pow(drag, dt * 60);
        }

        // 2. Steering (A/D turns smoothly on runway and banks in flight!)
        const turnRate = this.planePos.y > 2.2 ? 1.35 : 1.55;
        if (Math.abs(this.planeSpeed) > 0.6 || this.planePos.y > 2.2) {
          const dirSign = this.planeSpeed >= -0.2 ? 1 : -1;
          this.planeYaw -= right * turnRate * dirSign * dt;
        }
        const targetRoll = this.planePos.y > 2.2 ? -right * 0.42 : 0;
        this.planeRoll = THREE.MathUtils.lerp(this.planeRoll, targetRoll, Math.min(1, dt * 5));

        // 3. Takeoff & Pitch (Espaço climbs when speed > 8, Shift descends to land!)
        let verticalSpeed = 0;
        let targetPitch = 0;
        if (this.climbInput && (this.planeSpeed > 7.5 || this.planePos.y > 2.2)) {
          verticalSpeed = 12.5;
          targetPitch = -0.26; // nose up!
          // Auto-boost speed slightly on takeoff so it feels effortless!
          if (this.planeSpeed < 16) this.planeSpeed += 10 * dt;
        } else if (this.descendInput && this.planePos.y > 1.36) {
          verticalSpeed = -12.0;
          targetPitch = 0.22; // nose down!
        } else if (this.planePos.y > 1.4 && this.planeSpeed < 6.0) {
          // Gentle glide down if speed drops too low in air
          verticalSpeed = -4.5;
        }
        this.planePitch = THREE.MathUtils.lerp(this.planePitch, targetPitch, Math.min(1, dt * 5));

        // 4. Move Airplane in 3D space!
        const forwardVec = new THREE.Vector3(Math.sin(this.planeYaw), 0, Math.cos(this.planeYaw));
        const prev = this.planePos.clone();
        this.planePos.addScaledVector(forwardVec, this.planeSpeed * dt);
        this.planePos.y = THREE.MathUtils.clamp(this.planePos.y + verticalSpeed * dt, 1.35, 95.0);

        if (dt > 0.0001) {
          this.planeVel.copy(this.planePos).sub(prev).divideScalar(dt);
        }
        return false;
      },
      getPose: (outPos, outQuat, outVel) => {
        // Place pilot right in the cockpit looking forward!
        const offset = new THREE.Vector3(0, 1.15, 4.7);
        offset.applyEuler(new THREE.Euler(this.planePitch, this.planeYaw, this.planeRoll, 'YXZ'));
        outPos.copy(this.planePos).add(offset);
        outQuat.setFromEuler(new THREE.Euler(this.planePitch, this.planeYaw, this.planeRoll, 'YXZ'));
        outVel.copy(this.planeVel);
      }
    });
  }

  public update(dt: number): void {
    this.elapsed += dt;

    // 1. Update Airplane transform & spinning jet turbine fans!
    if (!this.planePilotActive && this.planePos.y > 1.36) {
      // Gently glide down to ground if pilot jumps out mid-air
      this.planePos.y = Math.max(1.35, this.planePos.y - 6.0 * dt);
      this.planePitch = THREE.MathUtils.lerp(this.planePitch, 0, Math.min(1, dt * 3));
      this.planeRoll = THREE.MathUtils.lerp(this.planeRoll, 0, Math.min(1, dt * 3));
    }
    if (this.planeGroup) {
      this.planeGroup.position.copy(this.planePos);
      this.planeGroup.rotation.set(this.planePitch, this.planeYaw, this.planeRoll, 'YXZ');
    }
    const fanSpeed = this.planePilotActive ? 14 + Math.abs(this.planeSpeed) * 0.9 : 3.0;
    for (const fan of this.turbineFans) {
      fan.rotation.z += dt * fanSpeed;
    }

    // 2. Passengers inside the cabin bobbing happily!
    this.cabinPassengers.forEach((p, i) => {
      p.rotation.y = Math.sin(this.elapsed * 2.0 + i * 0.9) * 0.25;
    });

    // 3. Rotating Control Tower Radar Dish
    if (this.radarDish) {
      this.radarDish.rotation.y += dt * 1.6;
    }

    // 4. Moving Suitcases on Baggage Carousel
    this.luggageItems.forEach((bag, i) => {
      const a = this.elapsed * 0.9 + (i * Math.PI) / 2;
      bag.position.set(-43.6 + Math.cos(a) * 1.4, 0.92, 30.0 + Math.sin(a) * 0.85);
      bag.rotation.y = -a;
    });

    // 5. Airport Terminal People waving & bobbing!
    for (const npc of this.terminalNpcs) {
      npc.group.position.y = Math.abs(Math.sin(this.elapsed * 2.8 + npc.phase)) * 0.06;
      if (npc.arm) {
        npc.arm.rotation.z = 0.7 + Math.sin(this.elapsed * 3.5 + npc.phase) * 0.35;
      }
    }
  }
}
