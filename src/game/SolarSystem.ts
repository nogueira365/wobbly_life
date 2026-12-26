import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { IslandZone, RideSeat } from './types';
import { COLLISION_GROUP_WORLD, WobblyCharacter, makeCollisionGroups } from './WobblyCharacter';

export interface WalkablePlanet {
  id: Exclude<IslandZone, 'plaza' | 'bridge' | 'amusement' | 'petbridge' | 'petshop' | 'dinobridge' | 'dino' | 'tribalbridge' | 'tribal' | 'beach' | 'pool' | 'mall' | 'space'>;
  name: string;
  center: THREE.Vector3;
  radius: number;
  surfaceY: number;
  walkRadius: number;
}

/**
 * Builds the Wobbly Solar System high in the sky (y = 82..125m) + a Flyable 3D Space Rocket on Island 1!
 * - Launch Pad at (18.5, 0, 18.0) on Island 1
 * - Flyable Space Rocket: C to board/exit, WASD to fly/steer, Space to ascend, Z/Ctrl to descend, Shift for Space Turbo!
 * - Blazing 3D Sun + 5 Walkable Planets: Moon, Mars, Jupiter, Saturn (with rings!), Neptune!
 * - Twinkling starfield + smooth blue-sky -> outer-space transition when flying up!
 */
export class SolarSystem {
  public readonly seats: RideSeat[] = [];
  public readonly planets: WalkablePlanet[] = [];

  private readonly launchPadPos = new THREE.Vector3(18.5, 0.35, 18.0);

  // Flyable Space Rocket state
  private rocketGroup!: THREE.Group;
  private rocketFlame!: THREE.Mesh;
  private rocketPos = new THREE.Vector3(18.5, 0.35, 18.0);
  private rocketVel = new THREE.Vector3();
  private rocketYaw = -Math.PI / 4;
  private rocketThrusting = false;
  private rocketUpInput = false;
  private rocketDownInput = false;

  // Flyable Open-Top Convertible Car (exact same Rocket flight & space capabilities!)
  private readonly flyCarHomePos = new THREE.Vector3(6.5, 0.0, 11.5);
  private flyCarGroup!: THREE.Group;
  private flyCarWheels: THREE.Group[] = [];
  private flyCarFlameL!: THREE.Mesh;
  private flyCarFlameR!: THREE.Mesh;
  private flyCarPos = new THREE.Vector3(6.5, 0.0, 11.5);
  private flyCarVel = new THREE.Vector3();
  private flyCarYaw = 0;
  private flyCarThrusting = false;

  // Sun & Stars
  private sunMesh!: THREE.Mesh;
  private sunHalo!: THREE.Mesh;
  private starPoints!: THREE.Points;
  private starMat!: THREE.PointsMaterial;

  // Planet themed inhabitants: Jupiter Cockatiels & Mars Dinosaurs!
  private jupiterCockatiels: {
    group: THREE.Group;
    wingL: THREE.Group;
    wingR: THREE.Group;
    basePos: THREE.Vector3;
    flyRadius: number;
    phase: number;
  }[] = [];
  private marsRexJaw?: THREE.Group;
  private marsRexTail?: THREE.Group;
  private marsBrachioNeck?: THREE.Group;
  private marsStegoTail?: THREE.Group;

  private readonly daySkyColor = new THREE.Color('#74ccff');
  private readonly sunsetSkyColor = new THREE.Color('#f97316');
  private readonly nightSkyColor = new THREE.Color('#0c1433');
  private readonly spaceSkyColor = new THREE.Color('#060b1e');
  private readonly dayFogColor = new THREE.Color('#8cd8ff');
  private readonly sunsetFogColor = new THREE.Color('#fb923c');
  private readonly nightFogColor = new THREE.Color('#111c44');
  private readonly spaceFogColor = new THREE.Color('#0a1128');

  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager
  ) {
    this.buildLaunchPad();
    this.buildFlyableRocket();
    this.buildFlyableOpenTopCar();
    this.buildStarfield();
    this.buildSun();
    this.buildWalkablePlanets();
  }

  public setVerticalInputs(up: boolean, down: boolean): void {
    this.rocketUpInput = up;
    this.rocketDownInput = down;
  }

  public getSpaceZoneAt(pos: THREE.Vector3): IslandZone | null {
    if (pos.y < 58) return null;
    for (const p of this.planets) {
      const dist = pos.distanceTo(p.center);
      if (dist < p.radius + 8.5) {
        return p.id;
      }
    }
    return 'space';
  }

  private buildLaunchPad(): void {
    const { x, z } = this.launchPadPos;

    // Solid circular launch pad on Island 1 South-East!
    const padBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(x, 0.16, z)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.16, 3.2)
        .setFriction(0.95)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      padBody
    );

    const padMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.5, 0.32, 24),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6, metalness: 0.3 })
    );
    padMesh.position.set(x, 0.16, z);
    padMesh.receiveShadow = true;
    this.scene.add(padMesh);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.6, 0.12, 8, 28),
      new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        emissive: '#f59e0b',
        emissiveIntensity: 0.45
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, 0.34, z);
    this.scene.add(ring);

    // Mini launch gantry tower next to pad
    const gantry = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 5.4, 0.65),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.45 })
    );
    gantry.position.set(x + 2.8, 2.7, z - 2.2);
    gantry.castShadow = true;
    this.scene.add(gantry);
  }

  private buildFlyableRocket(): void {
    this.rocketGroup = new THREE.Group();

    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3, metalness: 0.15 });
    const redMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.35,
      roughness: 0.15,
      metalness: 0.3
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 });

    // Main rocket fuselage
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.96, 3.1, 18), whiteMat);
    body.position.y = 1.95;
    body.castShadow = true;
    this.rocketGroup.add(body);

    // Red stripes & pointed nose cone
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.89, 0.91, 0.42, 18), redMat);
    stripe.position.y = 1.15;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.83, 1.55, 18), redMat);
    nose.position.y = 4.25;
    nose.castShadow = true;
    this.rocketGroup.add(stripe, nose);

    // Porthole cockpit window facing -Z!
    const windowRim = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.07, 8, 18), darkMat);
    windowRim.position.set(0, 2.35, -0.82);
    const windowGlass = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), glassMat);
    windowGlass.scale.set(1, 1, 0.35);
    windowGlass.position.set(0, 2.35, -0.8);
    this.rocketGroup.add(windowRim, windowGlass);

    // 3 Stabilizer Rocket Fins
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.25, 0.85), redMat);
      fin.position.set(Math.sin(a) * 0.95, 0.82, Math.cos(a) * 0.95);
      fin.rotation.y = a;
      fin.castShadow = true;
      this.rocketGroup.add(fin);
    }

    // Engine Nozzle & Glowing Thruster Flame!
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 0.45, 14), darkMat);
    nozzle.position.y = 0.25;
    this.rocketGroup.add(nozzle);

    this.rocketFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.58, 2.1, 12),
      new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#ff5500',
        emissiveIntensity: 1.8,
        transparent: true,
        opacity: 0.92
      })
    );
    this.rocketFlame.rotation.x = Math.PI;
    this.rocketFlame.position.y = -0.95;
    this.rocketFlame.visible = false;
    this.rocketGroup.add(this.rocketFlame);

    this.rocketGroup.position.copy(this.rocketPos);
    this.scene.add(this.rocketGroup);

    // Register Flyable Space Rocket seat!
    this.seats.push({
      id: 'space-rocket',
      kind: 'rocket',
      label: 'Foguete Espacial 🚀',
      actionHint: 'Espaço: Subir | Z/Ctrl: Descer | WASD: Voar | Shift: Turbo | C: Pousar/Sair',
      maxInteractDist: 3.6,
      dismountBoost: 4.5,
      disableSpaceExit: true,
      onControl: (forward, right, sprint, dt) => {
        this.rocketYaw -= right * dt * 2.1;

        const horizSpeed = sprint ? 36.0 : 18.0;
        const vertSpeed = sprint ? 26.0 : 15.0;

        const targetVx = -Math.sin(this.rocketYaw) * forward * horizSpeed;
        const targetVz = -Math.cos(this.rocketYaw) * forward * horizSpeed;
        const targetVy =
          (this.rocketUpInput ? vertSpeed : 0) - (this.rocketDownInput ? vertSpeed * 0.85 : 0);

        const smooth = 1 - Math.exp(-5.5 * dt);
        this.rocketVel.x += (targetVx - this.rocketVel.x) * smooth;
        this.rocketVel.y += (targetVy - this.rocketVel.y) * smooth;
        this.rocketVel.z += (targetVz - this.rocketVel.z) * smooth;

        this.rocketPos.addScaledVector(this.rocketVel, dt);
        this.rocketPos.y = THREE.MathUtils.clamp(this.rocketPos.y, 0.35, 165);

        // Keep rocket smoothly resting on top of Sky Cockatiel Island (y = 44m) or any walkable planet!
        if (Math.abs(this.rocketPos.x) < 13.5 && Math.abs(this.rocketPos.z) < 13.5 && this.rocketPos.y < 44.3 && this.rocketPos.y > 41.0) {
          this.rocketPos.y = 44.35;
          if (this.rocketVel.y < 0) this.rocketVel.y = 0;
        }
        if (Math.abs(this.rocketPos.x - 34) < 13.5 && Math.abs(this.rocketPos.z + 14.5) < 13.5 && this.rocketPos.y < 38.3 && this.rocketPos.y > 35.0) {
          this.rocketPos.y = 38.35;
          if (this.rocketVel.y < 0) this.rocketVel.y = 0;
        }
        for (const p of this.planets) {
          const distXZ = Math.hypot(this.rocketPos.x - p.center.x, this.rocketPos.z - p.center.z);
          if (
            distXZ < p.walkRadius + 0.8 &&
            this.rocketPos.y < p.surfaceY + 0.2 &&
            this.rocketPos.y > p.surfaceY - 4.0
          ) {
            this.rocketPos.y = p.surfaceY;
            if (this.rocketVel.y < 0) this.rocketVel.y = 0;
          }
        }

        this.rocketThrusting =
          this.rocketUpInput || Math.abs(forward) > 0.05 || this.rocketPos.y > 1.2;
      },
      onExit: () => {
        this.rocketVel.set(0, 0, 0);
        this.rocketThrusting = false;
      },
      getPose: (outPos, outQuat, outVel) => {
        // Player sits visible right at the rocket cockpit window!
        outPos.set(this.rocketPos.x, this.rocketPos.y + 2.3, this.rocketPos.z);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.rocketYaw);
        outVel.copy(this.rocketVel);
      }
    });
  }

  private buildFlyableOpenTopCar(): void {
    // Sleek Open-Top Futuristic Flying Convertible Car parked right on Island 1 Plaza (6.5, 0, 11.5)!
    this.flyCarGroup = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#06b6d4',
      roughness: 0.2,
      metalness: 0.45
    });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 });
    const interiorMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 });
    const seatMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.65 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      roughness: 0.1,
      metalness: 0.25,
      transparent: true,
      opacity: 0.55
    });
    const glowCyanMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 1.5
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.85 });
    const headLightMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#facc15',
      emissiveIntensity: 1.5
    });

    // Forward direction is local -Z (matching Rocket controls!)
    // Lower sculpted convertible chassis + open cockpit tub (NO ROOF!)
    const baseFloor = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.36, 4.6), interiorMat);
    baseFloor.position.y = 0.44;
    const hood = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.58, 1.55), bodyMat);
    hood.position.set(0, 0.72, -1.52);
    hood.castShadow = true;
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.62, 1.3), bodyMat);
    trunk.position.set(0, 0.74, 1.65);
    trunk.castShadow = true;
    // Left & Right low convertible side doors (open top!)
    for (const sx of [-1.02, 1.02]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.56, 1.9), bodyMat);
      door.position.set(sx, 0.72, 0.15);
      door.castShadow = true;
      const sideGlow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 4.2), glowCyanMat);
      sideGlow.position.set(sx * 1.1, 0.42, 0);
      this.flyCarGroup.add(door, sideGlow);
    }

    // Low sleek tilted convertible windshield (open sky above!)
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.68, 0.08), glassMat);
    windshield.position.set(0, 1.24, -0.78);
    windshield.rotation.x = 0.48;
    const windFrame = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.07, 0.1), trimMat);
    windFrame.position.set(0, 1.54, -0.62);

    // 2 Cream Leather Convertible Seats + Steering Wheel!
    for (const sx of [-0.46, 0.46]) {
      const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.18, 0.65), seatMat);
      seatBase.position.set(sx, 0.66, 0.25);
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.68, 0.16), seatMat);
      seatBack.position.set(sx, 1.02, 0.56);
      this.flyCarGroup.add(seatBase, seatBack);
    }
    const steerWheel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 8, 14), interiorMat);
    steerWheel.position.set(0, 1.08, -0.45);
    steerWheel.rotation.x = -0.45;

    // Sporty Rear Spoiler + Glowing Headlights
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.1, 0.45), trimMat);
    spoiler.position.set(0, 1.22, 2.15);
    for (const lx of [-0.72, 0.72]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.08), headLightMat);
      lamp.position.set(lx, 0.76, -2.31);
      this.flyCarGroup.add(lamp);
    }

    // 4 Hover-Convertible Wheels (tilt 90° flat into glowing hover-thrusters when airborne!)
    for (const wx of [-1.14, 1.14]) {
      for (const wz of [-1.4, 1.4]) {
        const wPivot = new THREE.Group();
        wPivot.position.set(wx, 0.42, wz);
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 14), tireMat);
        tire.rotation.z = Math.PI / 2;
        const rimGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.33, 12), glowCyanMat);
        rimGlow.rotation.z = Math.PI / 2;
        wPivot.add(tire, rimGlow);
        this.flyCarGroup.add(wPivot);
        this.flyCarWheels.push(wPivot);
      }
    }

    // Twin Rear Rocket Booster Nozzles & Flames!
    const flameMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 1.8,
      transparent: true,
      opacity: 0.9
    });
    const makeFlame = (ox: number): THREE.Mesh => {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.45, 10), flameMat);
      f.rotation.x = Math.PI / 2;
      f.position.set(ox, 0.62, 2.95);
      f.visible = false;
      this.flyCarGroup.add(f);
      return f;
    };
    this.flyCarFlameL = makeFlame(-0.58);
    this.flyCarFlameR = makeFlame(0.58);

    this.flyCarGroup.add(baseFloor, hood, trunk, windshield, windFrame, steerWheel, spoiler);
    this.flyCarGroup.position.copy(this.flyCarPos);
    this.scene.add(this.flyCarGroup);

    // Register Flyable Open-Top Convertible Car Seat (EXACT same flight & space controls as Rocket!)
    this.seats.push({
      id: 'flying-convertible-car',
      kind: 'rocket',
      label: 'Carro Voador Conversível 🚗✈️',
      actionHint: 'Espaço: Subir | Z/Ctrl: Descer | WASD: Voar | Shift: Turbo | C: Pousar/Sair',
      maxInteractDist: 3.8,
      dismountBoost: 4.5,
      disableSpaceExit: true,
      onControl: (forward, right, sprint, dt) => {
        this.flyCarYaw -= right * dt * 2.1;

        const horizSpeed = sprint ? 36.0 : 18.0;
        const vertSpeed = sprint ? 26.0 : 15.0;

        const targetVx = -Math.sin(this.flyCarYaw) * forward * horizSpeed;
        const targetVz = -Math.cos(this.flyCarYaw) * forward * horizSpeed;
        const targetVy =
          (this.rocketUpInput ? vertSpeed : 0) - (this.rocketDownInput ? vertSpeed * 0.85 : 0);

        const smooth = 1 - Math.exp(-5.5 * dt);
        this.flyCarVel.x += (targetVx - this.flyCarVel.x) * smooth;
        this.flyCarVel.y += (targetVy - this.flyCarVel.y) * smooth;
        this.flyCarVel.z += (targetVz - this.flyCarVel.z) * smooth;

        this.flyCarPos.addScaledVector(this.flyCarVel, dt);
        this.flyCarPos.y = THREE.MathUtils.clamp(this.flyCarPos.y, 0.0, 165);

        // Land cleanly on top of Sky Cockatiel Island (y = 44m) or any walkable planet in the Solar System!
        if (Math.abs(this.flyCarPos.x) < 13.5 && Math.abs(this.flyCarPos.z) < 13.5 && this.flyCarPos.y < 44.2 && this.flyCarPos.y > 41.0) {
          this.flyCarPos.y = 44.05;
          if (this.flyCarVel.y < 0) this.flyCarVel.y = 0;
        }
        if (Math.abs(this.flyCarPos.x - 34) < 13.5 && Math.abs(this.flyCarPos.z + 14.5) < 13.5 && this.flyCarPos.y < 38.2 && this.flyCarPos.y > 35.0) {
          this.flyCarPos.y = 38.05;
          if (this.flyCarVel.y < 0) this.flyCarVel.y = 0;
        }
        for (const p of this.planets) {
          const distXZ = Math.hypot(this.flyCarPos.x - p.center.x, this.flyCarPos.z - p.center.z);
          if (
            distXZ < p.walkRadius + 0.8 &&
            this.flyCarPos.y < p.surfaceY + 0.2 &&
            this.flyCarPos.y > p.surfaceY - 4.0
          ) {
            this.flyCarPos.y = p.surfaceY;
            if (this.flyCarVel.y < 0) this.flyCarVel.y = 0;
          }
        }

        this.flyCarThrusting =
          this.rocketUpInput || Math.abs(forward) > 0.05 || this.flyCarPos.y > 0.6;
      },
      onExit: () => {
        this.flyCarVel.set(0, 0, 0);
        this.flyCarThrusting = false;
      },
      getPose: (outPos, outQuat, outVel) => {
        // Player sits right inside the open-top convertible driver's seat!
        outPos.set(this.flyCarPos.x, this.flyCarPos.y + 1.18, this.flyCarPos.z);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.flyCarYaw);
        outVel.copy(this.flyCarVel);
      }
    });
  }

  private buildStarfield(): void {
    const starCount = 550;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 420 + 60;
      positions[i * 3 + 1] = 52 + Math.random() * 165;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 340;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.starMat = new THREE.PointsMaterial({
      color: '#ffffff',
      size: 1.15,
      transparent: true,
      opacity: 0.0
    });
    this.starPoints = new THREE.Points(geo, this.starMat);
    this.scene.add(this.starPoints);
  }

  private buildSun(): void {
    // Blazing Giant Sun at (0, 112, -38)!
    const sunPos = new THREE.Vector3(0, 112, -38);
    this.sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(12.5, 28, 22),
      new THREE.MeshStandardMaterial({
        color: '#fde047',
        emissive: '#f97316',
        emissiveIntensity: 1.6,
        roughness: 0.2
      })
    );
    this.sunMesh.position.copy(sunPos);
    this.scene.add(this.sunMesh);

    // Translucent glowing solar corona halo
    this.sunHalo = new THREE.Mesh(
      new THREE.SphereGeometry(14.8, 24, 18),
      new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#f59e0b',
        emissiveIntensity: 1.1,
        transparent: true,
        opacity: 0.25,
        depthWrite: false
      })
    );
    this.sunHalo.position.copy(sunPos);
    this.scene.add(this.sunHalo);
  }

  private addWalkablePlanet(
    id: WalkablePlanet['id'],
    name: string,
    center: THREE.Vector3,
    radius: number,
    color: string,
    craterColor: string,
    walkRadius: number
  ): WalkablePlanet {
    const surfaceY = center.y + radius - 0.35;

    // 1. Visual planet sphere
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 28, 22),
      new THREE.MeshStandardMaterial({ color, roughness: 0.72 })
    );
    sphere.position.copy(center);
    sphere.receiveShadow = true;
    this.scene.add(sphere);

    // 2. Solid flat walkable surface cap right on top of the planet so players & rocket land cleanly!
    const topBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(center.x, surfaceY - 0.4, center.z)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.4, walkRadius)
        .setFriction(1.0)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      topBody
    );

    const surfaceCap = new THREE.Mesh(
      new THREE.CylinderGeometry(walkRadius, walkRadius * 1.05, 0.55, 28),
      new THREE.MeshStandardMaterial({ color, roughness: 0.8 })
    );
    surfaceCap.position.set(center.x, surfaceY - 0.28, center.z);
    surfaceCap.receiveShadow = true;
    this.scene.add(surfaceCap);

    // Decorative craters on the walkable top!
    const craterMat = new THREE.MeshStandardMaterial({ color: craterColor, roughness: 0.85 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.5;
      const r = walkRadius * 0.55;
      const crater = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.18, 6, 14), craterMat);
      crater.rotation.x = Math.PI / 2;
      crater.position.set(center.x + Math.cos(a) * r, surfaceY + 0.04, center.z + Math.sin(a) * r);
      this.scene.add(crater);
    }

    const planet: WalkablePlanet = { id, name, center, radius, surfaceY, walkRadius };
    this.planets.push(planet);
    return planet;
  }

  private buildWalkablePlanets(): void {
    // 1. 🌙 LUA (Moon) — Closest first stop right above the Launch Pad!
    const moon = this.addWalkablePlanet(
      'moon',
      'Lua',
      new THREE.Vector3(22, 82, 18),
      7.5,
      '#e2e8f0',
      '#94a3b8',
      5.8
    );
    // Astronaut Flag planted on the Moon!
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 2.4, 8),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', metalness: 0.6 })
    );
    pole.position.set(moon.center.x + 1.8, moon.surfaceY + 1.2, moon.center.z - 1.2);
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.72, 0.05),
      new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.5 })
    );
    flag.position.set(moon.center.x + 2.38, moon.surfaceY + 2.0, moon.center.z - 1.2);
    this.scene.add(pole, flag);

    // 2. 🔴 MARTE (Mars) — Planeta dos Dinossauros!
    const mars = this.addWalkablePlanet(
      'mars',
      'Marte — Planeta dos Dinossauros',
      new THREE.Vector3(60, 92, -8),
      8.6,
      '#dc2626',
      '#991b1b',
      8.8
    );
    this.populateMarsDinosaurs(mars);

    // 3. 🟠 JÚPITER (Jupiter) — Planeta das Calopsitas!
    const jupiter = this.addWalkablePlanet(
      'jupiter',
      'Júpiter — Planeta das Calopsitas',
      new THREE.Vector3(102, 102, 18),
      10.8,
      '#f59e0b',
      '#b45309',
      10.2
    );
    const redSpot = new THREE.Mesh(
      new THREE.SphereGeometry(2.2, 14, 12),
      new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.7 })
    );
    redSpot.scale.set(1.3, 0.8, 0.4);
    redSpot.position.set(jupiter.center.x, jupiter.center.y - 1.2, jupiter.center.z + 10.1);
    this.scene.add(redSpot);
    this.populateJupiterCockatiels(jupiter);

    // 4. 🪐 SATURNO (Saturn) — Golden planet with iconic Giant Glowing Rings!
    const saturn = this.addWalkablePlanet(
      'saturn',
      'Saturno',
      new THREE.Vector3(42, 112, -58),
      9.0,
      '#eab308',
      '#ca8a04',
      6.8
    );
    const saturnRing = new THREE.Mesh(
      new THREE.RingGeometry(11.2, 17.5, 42),
      new THREE.MeshStandardMaterial({
        color: '#fde68a',
        emissive: '#d97706',
        emissiveIntensity: 0.25,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.82
      })
    );
    saturnRing.rotation.x = Math.PI / 2 - 0.24;
    saturnRing.position.copy(saturn.center);
    this.scene.add(saturnRing);

    // 5. 🔵 NETUNO (Neptune) — Deep icy blue planet with glowing ice crystals!
    const neptune = this.addWalkablePlanet(
      'neptune',
      'Netuno',
      new THREE.Vector3(-36, 98, -14),
      8.2,
      '#2563eb',
      '#1d4ed8',
      6.4
    );
    const crystalMat = new THREE.MeshStandardMaterial({
      color: '#67e8f9',
      emissive: '#06b6d4',
      emissiveIntensity: 0.55,
      roughness: 0.2
    });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), crystalMat);
      crystal.scale.set(0.7, 1.8, 0.7);
      crystal.position.set(
        neptune.center.x + Math.cos(a) * 3.4,
        neptune.surfaceY + 0.9,
        neptune.center.z + Math.sin(a) * 3.4
      );
      this.scene.add(crystal);
    }
  }

  private populateMarsDinosaurs(mars: WalkablePlanet): void {
    const cx = mars.center.x;
    const cz = mars.center.z;
    const sy = mars.surfaceY;
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });

    // 1. Martian T-Rex!
    {
      const g = new THREE.Group();
      g.position.set(cx - 3.2, sy, cz - 2.2);
      g.rotation.y = 0.7;
      const rexMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.65 });
      const bellyMat = new THREE.MeshStandardMaterial({ color: '#86efac', roughness: 0.7 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.4, 2.6), rexMat);
      body.position.set(0, 2.0, 0);
      const skull = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.72, 1.45), rexMat);
      skull.position.set(0, 2.95, -1.6);
      for (const s of [-0.52, 0.52]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.45, 0.65), rexMat);
        leg.position.set(s, 0.72, 0.2);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), eyeMat);
        eye.position.set(s * 0.9, 3.12, -1.7);
        g.add(leg, eye);
      }
      this.marsRexJaw = new THREE.Group();
      this.marsRexJaw.position.set(0, 2.55, -1.05);
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.28, 1.25), bellyMat);
      jaw.position.set(0, -0.1, -0.55);
      this.marsRexJaw.add(jaw);
      this.marsRexTail = new THREE.Group();
      this.marsRexTail.position.set(0, 1.9, 1.25);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.8, 6), rexMat);
      tail.rotation.x = Math.PI / 2;
      tail.position.z = 1.35;
      this.marsRexTail.add(tail);
      g.add(body, skull, this.marsRexJaw, this.marsRexTail);
      this.scene.add(g);
    }

    // 2. Martian Brachiosaurus!
    {
      const g = new THREE.Group();
      g.position.set(cx + 3.4, sy, cz - 1.5);
      g.rotation.y = -0.8;
      const mat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.7 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.5, 3.0), mat);
      body.position.set(0, 2.0, 0);
      for (const sx of [-0.6, 0.6]) {
        for (const sz of [-1.0, 1.0]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.6, 8), mat);
          leg.position.set(sx, 0.8, sz);
          g.add(leg);
        }
      }
      this.marsBrachioNeck = new THREE.Group();
      this.marsBrachioNeck.position.set(0, 2.4, -1.2);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.45, 3.8, 8), mat);
      neck.position.set(0, 1.8, -0.65);
      neck.rotation.x = -0.35;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 1.0), mat);
      head.position.set(0, 3.65, -1.4);
      this.marsBrachioNeck.add(neck, head);
      g.add(body, this.marsBrachioNeck);
      this.scene.add(g);
    }

    // 3. Martian Stegosaurus!
    {
      const g = new THREE.Group();
      g.position.set(cx + 0.5, sy, cz + 4.0);
      g.rotation.y = 2.4;
      const mat = new THREE.MeshStandardMaterial({ color: '#0d9488', roughness: 0.7 });
      const plateMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.15, 2.4), mat);
      body.position.set(0, 1.1, 0);
      for (const sx of [-0.45, 0.45]) {
        for (const sz of [-0.8, 0.8]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.75, 8), mat);
          leg.position.set(sx, 0.38, sz);
          g.add(leg);
        }
      }
      for (let i = 0; i < 4; i++) {
        const pl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.65, 0.45), plateMat);
        pl.position.set(i % 2 === 0 ? -0.15 : 0.15, 1.9, -0.8 + i * 0.52);
        g.add(pl);
      }
      this.marsStegoTail = new THREE.Group();
      this.marsStegoTail.position.set(0, 1.05, 1.2);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.8, 6), mat);
      tail.rotation.x = Math.PI / 2;
      tail.position.z = 0.9;
      this.marsStegoTail.add(tail);
      g.add(body, this.marsStegoTail);
      this.scene.add(g);
    }

    // 4. Martian Dino Egg Nest!
    const nest = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, 0.28, 8, 16),
      new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.9 })
    );
    nest.rotation.x = Math.PI / 2;
    nest.position.set(cx - 2.6, sy + 0.22, cz + 3.4);
    this.scene.add(nest);
    const eggMat = new THREE.MeshStandardMaterial({ color: '#fef9c3', roughness: 0.35 });
    for (const [ex, ez] of [
      [-0.35, -0.2],
      [0.35, -0.15],
      [0, 0.32]
    ]) {
      const egg = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), eggMat);
      egg.scale.set(1, 1.35, 1);
      egg.position.set(cx - 2.6 + ex, sy + 0.42, cz + 3.4 + ez);
      this.scene.add(egg);
    }
  }

  private createSpaceCockatiel(scale: number, hasCrown = false) {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.45 });
    const headMat = new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.45 });
    const wingMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 });
    const cheekMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.4 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), bodyMat);
    body.scale.set(0.9, 1.1, 1.25);
    body.position.y = 0.28;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), headMat);
    head.position.set(0, 0.56, -0.12);
    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.14, 6),
      new THREE.MeshStandardMaterial({ color: '#94a3b8' })
    );
    beak.rotation.x = -Math.PI / 2;
    beak.position.set(0, 0.54, -0.32);

    // Iconic Cockatiel Crest Feathers!
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.22 - i * 0.03, 5), headMat);
      f.position.set(0, 0.76, -0.12 + i * 0.05);
      f.rotation.x = -0.35 - i * 0.18;
      group.add(f);
    }
    if (hasCrown) {
      const crown = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.11, 0.12, 8),
        new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.65, roughness: 0.25 })
      );
      crown.position.set(0, 0.78, -0.1);
      group.add(crown);
    }

    for (const s of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), cheekMat);
      cheek.position.set(s * 0.15, 0.52, -0.16);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), eyeMat);
      eye.position.set(s * 0.14, 0.6, -0.2);
      group.add(cheek, eye);
    }

    const wingL = new THREE.Group();
    wingL.position.set(-0.22, 0.34, 0);
    const wl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.32), wingMat);
    wl.position.x = -0.18;
    wingL.add(wl);

    const wingR = new THREE.Group();
    wingR.position.set(0.22, 0.34, 0);
    const wr = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.32), wingMat);
    wr.position.x = 0.18;
    wingR.add(wr);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.52, 6), wingMat);
    tail.rotation.x = Math.PI * 0.58;
    tail.position.set(0, 0.18, 0.38);

    group.add(body, head, beak, wingL, wingR, tail);
    group.scale.setScalar(scale);
    return { group, wingL, wingR };
  }

  private populateJupiterCockatiels(jupiter: WalkablePlanet): void {
    const cx = jupiter.center.x;
    const cz = jupiter.center.z;
    const sy = jupiter.surfaceY;

    // 1. Giant Queen Cockatiel with Golden Crown right in the center of Jupiter!
    const queen = this.createSpaceCockatiel(3.4, true);
    queen.group.position.set(cx, sy, cz - 1.5);
    this.scene.add(queen.group);
    this.jupiterCockatiels.push({
      ...queen,
      basePos: new THREE.Vector3(cx, sy, cz - 1.5),
      flyRadius: 0,
      phase: 0
    });

    // 2. 6 Happy Cockatiels perched & hopping around Jupiter + Golden Perches!
    const perchMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.8 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = cx + Math.cos(a) * 5.6;
      const pz = cz + Math.sin(a) * 5.6;

      if (i % 2 === 0) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.4, 6), perchMat);
        post.position.set(px, sy + 0.7, pz);
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.3, 6), perchMat);
        bar.rotation.z = Math.PI / 2;
        bar.position.set(px, sy + 1.38, pz);
        this.scene.add(post, bar);
      }

      const py = i % 2 === 0 ? sy + 1.42 : sy;
      const bird = this.createSpaceCockatiel(1.65);
      bird.group.position.set(px, py, pz);
      bird.group.rotation.y = a + Math.PI / 2;
      this.scene.add(bird.group);
      this.jupiterCockatiels.push({
        ...bird,
        basePos: new THREE.Vector3(px, py, pz),
        flyRadius: 0,
        phase: i * 1.15
      });
    }

    // 3. 3 Flying Cockatiels circling joyfully above Jupiter!
    for (let i = 0; i < 3; i++) {
      const flyer = this.createSpaceCockatiel(1.85);
      this.scene.add(flyer.group);
      this.jupiterCockatiels.push({
        ...flyer,
        basePos: new THREE.Vector3(cx, sy + 4.2 + i * 1.1, cz),
        flyRadius: 5.5 + i * 1.3,
        phase: i * 2.1
      });
    }
  }

  public update(
    dt: number,
    character: WobblyCharacter,
    nightFactor = 0,
    sunsetFactor = 0
  ): void {
    this.elapsed += dt;
    const charPos = character.getPosition();

    // 1. Auto-recall rocket back to Launch Pad if player returned to Earth Launch Pad while rocket is in space!
    if (
      character.seatedOn?.id !== 'space-rocket' &&
      this.rocketPos.y > 12 &&
      charPos.distanceTo(this.launchPadPos) < 3.4
    ) {
      this.rocketPos.copy(this.launchPadPos);
      this.rocketVel.set(0, 0, 0);
      this.audio.playSit(true);
    }

    // 2. Sync Rocket Visual & Thruster Flame!
    if (this.rocketGroup) {
      this.rocketGroup.position.copy(this.rocketPos);
      this.rocketGroup.rotation.y = this.rocketYaw;
      // Gentle banking tilt when flying fast!
      this.rocketGroup.rotation.x = THREE.MathUtils.clamp(-this.rocketVel.length() * 0.008, -0.25, 0.25);

      if (this.rocketFlame) {
        this.rocketFlame.visible = this.rocketThrusting;
        if (this.rocketThrusting) {
          const flicker = 0.85 + Math.sin(this.elapsed * 32) * 0.35;
          this.rocketFlame.scale.set(1, flicker, 1);
        }
      }
    }

    // 2b. Sync Flying Open-Top Convertible Car, Hover-Wheels & Twin Thrusters!
    if (
      character.seatedOn?.id !== 'flying-convertible-car' &&
      this.flyCarPos.y > 12 &&
      charPos.distanceTo(this.flyCarHomePos) < 3.4
    ) {
      this.flyCarPos.copy(this.flyCarHomePos);
      this.flyCarVel.set(0, 0, 0);
      this.audio.playSit(true);
    }
    if (this.flyCarGroup) {
      this.flyCarGroup.position.copy(this.flyCarPos);
      this.flyCarGroup.rotation.y = this.flyCarYaw;
      const isAirborne = this.flyCarPos.y > 0.55;
      const targetWheelTilt = isAirborne ? Math.PI / 2 : 0;
      for (let i = 0; i < this.flyCarWheels.length; i++) {
        const sign = i < 2 ? -1 : 1;
        this.flyCarWheels[i].rotation.z = THREE.MathUtils.lerp(
          this.flyCarWheels[i].rotation.z,
          sign * targetWheelTilt,
          Math.min(1, dt * 8)
        );
      }
      if (this.flyCarFlameL && this.flyCarFlameR) {
        this.flyCarFlameL.visible = this.flyCarThrusting;
        this.flyCarFlameR.visible = this.flyCarThrusting;
        if (this.flyCarThrusting) {
          const flicker = 0.8 + Math.sin(this.elapsed * 34) * 0.35;
          this.flyCarFlameL.scale.set(1, flicker, 1);
          this.flyCarFlameR.scale.set(1, flicker, 1);
        }
      }
    }

    // 3. Pulse Sun Halo, Animate Jupiter Cockatiels & Mars Dinosaurs, & Smooth Sky -> Outer Space Transition!
    if (this.sunHalo) {
      this.sunHalo.scale.setScalar(1 + Math.sin(this.elapsed * 2.2) * 0.035);
    }
    for (const c of this.jupiterCockatiels) {
      if (c.flyRadius > 0) {
        const a = this.elapsed * 0.95 + c.phase;
        c.group.position.set(
          c.basePos.x + Math.cos(a) * c.flyRadius,
          c.basePos.y + Math.sin(this.elapsed * 2.4 + c.phase) * 0.5,
          c.basePos.z + Math.sin(a) * c.flyRadius
        );
        c.group.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a)) + Math.PI;
        const flap = Math.sin(this.elapsed * 14 + c.phase) * 0.65;
        c.wingL.rotation.z = flap;
        c.wingR.rotation.z = -flap;
      } else {
        const hop = Math.abs(Math.sin(this.elapsed * 3.8 + c.phase)) * 0.25;
        c.group.position.y = c.basePos.y + hop;
        const flap = Math.sin(this.elapsed * 7 + c.phase) * 0.22;
        c.wingL.rotation.z = flap;
        c.wingR.rotation.z = -flap;
      }
    }
    if (this.marsRexJaw && this.marsRexTail) {
      this.marsRexJaw.rotation.x = Math.max(0, Math.sin(this.elapsed * 2.0)) * 0.5;
      this.marsRexTail.rotation.y = Math.sin(this.elapsed * 2.4) * 0.3;
    }
    if (this.marsBrachioNeck) {
      this.marsBrachioNeck.rotation.z = Math.sin(this.elapsed * 0.9) * 0.14;
    }
    if (this.marsStegoTail) {
      this.marsStegoTail.rotation.y = Math.sin(this.elapsed * 2.8) * 0.35;
    }

    const spaceFactor = THREE.MathUtils.clamp((charPos.y - 42) / 30, 0, 1);
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background
        .copy(this.daySkyColor)
        .lerp(this.nightSkyColor, nightFactor)
        .lerp(this.sunsetSkyColor, sunsetFactor * 0.55)
        .lerp(this.spaceSkyColor, spaceFactor);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color
        .copy(this.dayFogColor)
        .lerp(this.nightFogColor, nightFactor)
        .lerp(this.sunsetFogColor, sunsetFactor * 0.5)
        .lerp(this.spaceFogColor, spaceFactor);
      this.scene.fog.density = THREE.MathUtils.lerp(0.0042, 0.0012, spaceFactor);
    }
    if (this.starMat) {
      this.starMat.opacity = Math.max(nightFactor * 0.9, spaceFactor);
    }
  }
}
