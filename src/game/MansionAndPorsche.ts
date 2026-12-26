import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat } from './types';
import { COLLISION_GROUP_PLAYER, COLLISION_GROUP_WORLD, WobblyCharacter, makeCollisionGroups } from './WobblyCharacter';

/**
 * Builds "🏰 Mansão Gigante Wobbly" & a Drivable "🏎️ Porsche 911 Turbo" on the West side of the Shopping Mall Plaza
 * (x ∈ [-56, -20], z ∈ [-54, -25]):
 * - Grand 2-Story Walk-in Luxury Mansion with marble columns, chandelier, giant cinema TV, velvet sofa (C),
 *   king-size master bed (C), and marble staircase to an upper mezzanine balcony!
 * - Iconic Glossy Red Porsche 911 Turbo with round headlights, curved rear spoiler, spinning alloy wheels & turbo flames!
 * - Press C to drive the Porsche anywhere across the mansion, Island 1, bridges & other islands (WASD + Shift Turbo)!
 */
export class MansionAndPorsche {
  public readonly seats: RideSeat[] = [];

  // Drivable Porsche 911 Turbo state
  private readonly garageHomePos = new THREE.Vector3(-29.5, 0.0, -30.2);
  private porscheGroup!: THREE.Group;
  private porscheWheels: THREE.Mesh[] = [];
  private porscheTurboFlameL!: THREE.Mesh;
  private porscheTurboFlameR!: THREE.Mesh;
  private porschePos = new THREE.Vector3(-29.5, 0.0, -30.2);
  private porscheYaw = -Math.PI / 2; // facing East toward the plaza & Island 1!
  private porscheSpeed = 0;
  private porscheTurboActive = false;
  private wheelSpinAngle = 0;
  private calibratedBoost = false;

  public setCalibratedBoost(on: boolean): void {
    this.calibratedBoost = on;
  }

  private chandelier!: THREE.Group;
  private customDecor: THREE.Object3D[] = [];
  private decorCarpetMat!: THREE.MeshStandardMaterial;
  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager,
    private readonly helpers: WorldBuilderHelpers
  ) {
    this.buildEstateGrounds();
    this.buildGiantMansion();
    this.buildDrivablePorsche();
  }

  private buildEstateGrounds(): void {
    // Luxury Mansion Estate Ground (36m x 29m -> x: -56..-20, z: -54..-25, flush with Shopping Mall Plaza!)
    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(-38, -1.0, -39.5)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(18.2, 1.0, 14.8)
        .setFriction(0.88)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const lawnMesh = new THREE.Mesh(
      new THREE.BoxGeometry(36.4, 2.0, 29.6),
      new THREE.MeshStandardMaterial({ color: '#4ade80', roughness: 0.85 })
    );
    lawnMesh.position.set(-38, -1.0, -39.5);
    lawnMesh.receiveShadow = true;
    this.scene.add(lawnMesh);

    // Sleek dark-marble driveway & carport pad connecting straight to Shopping Mall Plaza!
    const driveway = new THREE.Mesh(
      new THREE.BoxGeometry(24, 0.06, 8.2),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.65 })
    );
    driveway.position.set(-31.5, 0.03, -29.8);
    driveway.receiveShadow = true;
    this.scene.add(driveway);

    // Golden Mansion Entrance Gate Pillars at x = -21.2!
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.25, metalness: 0.65 });
    for (const gz of [-33.6, -26.0]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.85, 4.4, 0.85), pillarMat);
      p.position.set(-21.2, 2.2, gz);
      p.castShadow = true;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), goldMat);
      cap.position.set(-21.2, 4.65, gz);
      this.scene.add(p, cap);
    }

    // Manicured estate hedges along West & South edges (open West driveway gate at z ∈ [-33.5, -26.5] for Condo Island!)
    this.helpers.addStaticBox(-55.6, 0.75, -43.8, 0.35, 0.75, 10.2, '#15803d');
    this.helpers.addStaticBox(-38.5, 0.75, -25.2, 16.5, 0.75, 0.35, '#15803d');

    // Driveway extension West toward the Condo Island Bridge!
    const westDrive = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.06, 6.4),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.65 })
    );
    westDrive.position.set(-48.5, 0.03, -30.0);
    this.scene.add(westDrive);
  }

  private buildGiantMansion(): void {
    // MASSIVE 2-Story Walk-in Luxury Mansion at (-38, 0, -45), 22m wide x 14m deep x 8.8m tall!
    const mx = -38;
    const mz = -45;
    const hx = 11.0;
    const hz = 7.0;
    const height = 8.8;

    this.helpers.addHollowBuilding({
      x: mx,
      z: mz,
      hx,
      height,
      hz,
      wallColor: '#ffffff',
      floorColor: '#f1f5f9',
      doorOffsetX: 0,
      doorWidth: 3.8,
      doorHeight: 3.4,
      doorColor: '#b45309',
      doubleDoor: true
    });

    const goldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.28, metalness: 0.6 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 0.2,
      roughness: 0.12,
      metalness: 0.2
    });

    // Grand Modern Golden Roof Fascia & Upper Balcony Terrace!
    this.helpers.addStaticBox(mx, height + 0.3, mz, hx + 0.6, 0.35, hz + 0.6, '#1e293b');
    const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(hx * 2 + 1.3, 0.28, hz * 2 + 1.3), goldMat);
    goldTrim.position.set(mx, height + 0.12, mz);
    this.scene.add(goldTrim);

    // 4 Towering White Marble Entrance Columns + Golden Entrance Canopy
    const colMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 });
    for (const cxOff of [-5.2, -2.5, 2.5, 5.2]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 4.6, 14), colMat);
      col.position.set(mx + cxOff, 2.3, mz + hz + 1.3);
      col.castShadow = true;
      this.scene.add(col);
    }
    this.helpers.addStaticBox(mx, 4.7, mz + hz + 0.8, 6.0, 0.22, 1.6, '#f8fafc');

    // Huge Floor-to-Ceiling Mansion Windows (Ground & 2nd Floor!)
    for (const wxOff of [-7.2, 7.2]) {
      const w1 = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.0, 0.16), glassMat);
      w1.position.set(mx + wxOff, 2.1, mz + hz + 0.05);
      const w2 = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.4, 0.16), glassMat);
      w2.position.set(mx + wxOff, 6.2, mz + hz + 0.05);
      this.scene.add(w1, w2);
    }

    // --- LUXURY MANSION INTERIOR ---
    // 1. Sparkling Golden Chandelier hanging in the grand foyer!
    this.chandelier = new THREE.Group();
    this.chandelier.position.set(mx, 7.2, mz);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 8), goldMat);
    chain.position.y = 0.9;
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.08, 10, 24), goldMat);
    ring1.rotation.x = Math.PI / 2;
    const crystalMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#fde047',
      emissiveIntensity: 1.4
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), crystalMat);
      bulb.position.set(Math.cos(a) * 1.35, 0.15, Math.sin(a) * 1.35);
      this.chandelier.add(bulb);
    }
    this.chandelier.add(chain, ring1);
    this.scene.add(this.chandelier);

    // Custom decorative center rug whose color the player can customize from the Tab menu!
    this.decorCarpetMat = new THREE.MeshStandardMaterial({ color: '#f472b6', roughness: 0.85 });
    const foyerRug = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.04, 4.4), this.decorCarpetMat);
    foyerRug.position.set(mx, 0.1, mz + 1.8);
    foyerRug.receiveShadow = true;
    this.scene.add(foyerRug);

    // Interior lighting handled by roving playerFillLight!

    // 2. Luxury Cinema Living Room (West Wing): Giant Flat-Screen TV + Velvet Sofa (C to sit!)
    const sofaX = mx - 6.8;
    const sofaZ = mz + 2.2;
    this.helpers.addStaticBox(sofaX, 0.36, sofaZ, 2.2, 0.36, 0.65, '#9b5de5');
    this.helpers.addStaticBox(sofaX, 0.85, sofaZ + 0.52, 2.2, 0.48, 0.16, '#7c3aed');
    this.seats.push({
      id: 'mansion-cinema-sofa',
      kind: 'stool',
      label: 'Sofá da Sala de Cinema 🏰',
      actionHint: 'Relaxe na sua mansão gigante! | C ou Espaço: Levantar',
      maxInteractDist: 3.0,
      dismountBoost: 5.8,
      getPose: (outPos, outQuat, outVel) => {
        outPos.set(sofaX, 0.9, sofaZ - 0.08);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0); // face North toward Giant TV!
        outVel.set(0, 0, 0);
      }
    });

    // Coffee table + treats
    this.helpers.addStaticBox(sofaX, 0.28, sofaZ - 1.8, 1.4, 0.28, 0.65, '#fbbf24');
    this.helpers.spawnProp('cake', sofaX - 0.4, 0.85, sofaZ - 1.8);
    this.helpers.spawnProp('soda', sofaX + 0.5, 0.85, sofaZ - 1.8);

    // Giant Cinema Wall TV!
    const tvScreen = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 2.2, 0.14),
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        emissive: '#38bdf8',
        emissiveIntensity: 0.45
      })
    );
    tvScreen.position.set(sofaX, 2.15, mz - hz + 0.32);
    this.scene.add(tvScreen);

    // 3. Royal Master Suite (East Wing): King-Size Bed (C to sit!)
    const bedX = mx + 6.8;
    const bedZ = mz - 2.2;
    this.helpers.addStaticBox(bedX, 0.38, bedZ, 1.85, 0.38, 2.1, '#ef4444');
    this.helpers.addStaticBox(bedX, 1.15, bedZ - 1.95, 1.95, 0.85, 0.18, '#fbbf24');
    const pillowMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 });
    for (const pxOff of [-0.7, 0.7]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.22, 0.55), pillowMat);
      pil.position.set(bedX + pxOff, 0.86, bedZ - 1.45);
      this.scene.add(pil);
    }
    this.seats.push({
      id: 'mansion-king-bed',
      kind: 'stool',
      label: 'Cama King-Size da Mansão 👑',
      actionHint: 'Descansando na suíte master! | C ou Espaço: Levantar',
      maxInteractDist: 3.1,
      dismountBoost: 6.2,
      getPose: (outPos, outQuat, outVel) => {
        outPos.set(bedX, 0.94, bedZ + 0.25);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
        outVel.set(0, 0, 0);
      }
    });

    // 4. Grand Marble Staircase + 2nd Floor Mezzanine Balcony!
    this.helpers.addStaticBox(mx, 4.05, mz - 4.4, 10.6, 0.18, 2.3, '#f8fafc');
    // Smooth wide ramp/stairs up to the 2nd floor mezzanine!
    this.helpers.addStaticBox(
      mx,
      2.05,
      mz - 0.1,
      1.35,
      0.16,
      3.8,
      '#fbbf24',
      new THREE.Euler(0.56, 0, 0),
      1.0
    );
  }

  private buildDrivablePorsche(): void {
    // Sleek Iconic Glossy Red Porsche 911 Turbo! (Faces local -Z so yaw matches WobblyCharacter!)
    this.porscheGroup = new THREE.Group();

    const paintMat = new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.18,
      metalness: 0.45
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.1,
      metalness: 0.6,
      transparent: true,
      opacity: 0.78
    });
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.75 });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.8, roughness: 0.2 });
    const headlightMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#facc15',
      emissiveIntensity: 1.5
    });
    const taillightMat = new THREE.MeshStandardMaterial({
      color: '#ff1e1e',
      emissive: '#ef4444',
      emissiveIntensity: 1.6
    });
    const chromeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.2 });

    // Low-slung aerodynamic main body (length ~4.2m along Z, width ~1.95m along X)
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.62, 4.15), paintMat);
    chassis.position.set(0, 0.56, 0);
    chassis.castShadow = true;
    this.porscheGroup.add(chassis);

    // Sloped front Porsche hood (-Z)
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.24, 1.35), paintMat);
    hood.position.set(0, 0.76, -1.32);
    hood.rotation.x = 0.16;
    hood.castShadow = true;
    this.porscheGroup.add(hood);

    // Iconic curved Porsche 911 fastback cabin & windshield!
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.56, 1.75), glassMat);
    cabin.position.set(0, 1.12, 0.05);
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.12, 1.25), paintMat);
    roofCap.position.set(0, 1.42, 0.15);
    roofCap.castShadow = true;
    this.porscheGroup.add(cabin, roofCap);

    // Iconic Wide Porsche Rear Wing Spoiler (+Z)!
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.09, 0.42), paintMat);
    wing.position.set(0, 1.18, 1.82);
    wing.castShadow = true;
    for (const sx of [-0.65, 0.65]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.22), chromeMat);
      strut.position.set(sx, 1.0, 1.82);
      this.porscheGroup.add(strut);
    }
    this.porscheGroup.add(wing);

    // Signature Round Frog-Eye Porsche Headlights (-Z) + Full-Width LED Rear Lightbar (+Z)!
    for (const sx of [-0.68, 0.68]) {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), headlightMat);
      hl.scale.set(1, 0.85, 0.65);
      hl.position.set(sx, 0.78, -2.02);
      this.porscheGroup.add(hl);
    }
    const rearLightBar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.14, 0.08), taillightMat);
    rearLightBar.position.set(0, 0.74, 2.08);
    this.porscheGroup.add(rearLightBar);

    // Quad Chrome Exhaust Pipes + Turbo Boost Flames!
    const flameMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#f97316',
      emissiveIntensity: 1.8,
      transparent: true,
      opacity: 0.9
    });
    for (const sx of [-0.45, 0.45]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.25, 10), chromeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(sx, 0.34, 2.12);
      this.porscheGroup.add(pipe);
    }
    this.porscheTurboFlameL = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.95, 8), flameMat);
    this.porscheTurboFlameL.rotation.x = Math.PI / 2;
    this.porscheTurboFlameL.position.set(-0.45, 0.34, 2.65);
    this.porscheTurboFlameL.visible = false;
    this.porscheTurboFlameR = this.porscheTurboFlameL.clone();
    this.porscheTurboFlameR.position.x = 0.45;
    this.porscheGroup.add(this.porscheTurboFlameL, this.porscheTurboFlameR);

    // 4 Spinning Alloy Wheels!
    for (const sx of [-0.98, 0.98]) {
      for (const sz of [-1.28, 1.28]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.28, 16), wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(sx, 0.38, sz);
        wheel.castShadow = true;

        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 10), rimMat);
        wheel.add(rim);

        this.porscheGroup.add(wheel);
        this.porscheWheels.push(wheel);
      }
    }

    this.porscheGroup.position.copy(this.porschePos);
    this.porscheGroup.rotation.y = this.porscheYaw;
    this.scene.add(this.porscheGroup);

    // Register Drivable Porsche Seat!
    this.seats.push({
      id: 'mansion-porsche',
      kind: 'stool',
      label: 'Porsche 911 Turbo 🏎️',
      actionHint: 'W/S: Acelerar/Ré | A/D: Virar | Shift: TURBO! | C ou Espaço: Sair',
      maxInteractDist: 3.4,
      dismountBoost: 5.5,
      onControl: (forward, right, sprint, dt) => {
        const mult = this.calibratedBoost ? 1.35 : 1.0;
        const maxSpd = (sprint ? 25.0 : 14.5) * mult;
        const targetSpd = forward > 0 ? forward * maxSpd : forward * 9.0;
        const accelRate = Math.abs(forward) > 0.05 ? 4.8 : 3.2;
        this.porscheSpeed += (targetSpd - this.porscheSpeed) * Math.min(1, dt * accelRate);

        // Crisp steering!
        const steerScale = Math.abs(this.porscheSpeed) > 0.4 ? Math.sign(this.porscheSpeed) : 1;
        if (Math.abs(right) > 0.05 && Math.abs(this.porscheSpeed) > 0.25) {
          this.porscheYaw -= right * steerScale * dt * 2.35;
        }

        const nx = this.porschePos.x - Math.sin(this.porscheYaw) * this.porscheSpeed * dt;
        const nz = this.porschePos.z - Math.cos(this.porscheYaw) * this.porscheSpeed * dt;

        // Raycast down to follow ground, driveways & bridges smoothly!
        const ray = new RAPIER.Ray({ x: nx, y: this.porschePos.y + 1.8, z: nz }, { x: 0, y: -1, z: 0 });
        const worldFilter = makeCollisionGroups(COLLISION_GROUP_PLAYER, COLLISION_GROUP_WORLD);
        const hit = this.world.castRay(ray, 4.5, true, undefined, worldFilter);

        if (hit !== null) {
          const groundY = this.porschePos.y + 1.8 - hit.timeOfImpact;
          if (groundY > -2.5) {
            this.porschePos.x = nx;
            this.porschePos.z = nz;
            this.porschePos.y += (groundY - this.porschePos.y) * Math.min(1, dt * 14);
          } else {
            this.porscheSpeed *= 0.2;
          }
        } else {
          // Don't drive off into the deep ocean void — brake cleanly at island edges!
          this.porscheSpeed *= 0.15;
        }

        this.wheelSpinAngle += this.porscheSpeed * dt * 2.5;
        this.porscheTurboActive = sprint && this.porscheSpeed > 8.0;
      },
      onExit: () => {
        this.porscheSpeed = 0;
        this.porscheTurboActive = false;
      },
      getPose: (outPos, outQuat, outVel) => {
        outPos.set(this.porschePos.x, this.porschePos.y + 1.05, this.porschePos.z + 0.05);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.porscheYaw);
        outVel.set(
          -Math.sin(this.porscheYaw) * this.porscheSpeed,
          0,
          -Math.cos(this.porscheYaw) * this.porscheSpeed
        );
      }
    });
  }

  public setMansionAccentColor(hex: string): void {
    if (this.decorCarpetMat) {
      this.decorCarpetMat.color.set(hex);
    }
  }

  public placeDecoration(
    kind: 'armchair' | 'plant' | 'lamp' | 'trophy' | 'speaker' | 'rug',
    charPos: THREE.Vector3,
    forward: THREE.Vector3
  ): string {
    const pos = charPos.clone().addScaledVector(forward, 2.2);
    const floorY = Math.max(0.05, Math.round(charPos.y - 0.72) >= 3 ? 4.23 : 0.08);
    const yaw = Math.atan2(-forward.x, -forward.z) + Math.PI;

    const group = new THREE.Group();
    group.position.set(pos.x, floorY, pos.z);
    group.rotation.y = yaw;

    let label = 'Decoração';

    if (kind === 'armchair') {
      label = '🛋️ Poltrona Luxo';
      const mat = new THREE.MeshStandardMaterial({ color: '#ec4899', roughness: 0.65 });
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 0.95), mat);
      seat.position.y = 0.25;
      seat.castShadow = true;
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.2), mat);
      back.position.set(0, 0.72, -0.38);
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 0.95), mat);
      armL.position.set(-0.55, 0.45, 0);
      const armR = armL.clone();
      armR.position.x = 0.55;
      group.add(seat, back, armL, armR);
    } else if (kind === 'plant') {
      label = '🪴 Planta em Vaso';
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.24, 0.52, 12),
        new THREE.MeshStandardMaterial({ color: '#c2410c', roughness: 0.7 })
      );
      pot.position.y = 0.26;
      pot.castShadow = true;
      const leafMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.7, flatShading: true });
      const bush1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), leafMat);
      bush1.position.y = 0.9;
      bush1.castShadow = true;
      const bush2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), leafMat);
      bush2.position.set(0.22, 1.35, 0);
      group.add(pot, bush1, bush2);
    } else if (kind === 'lamp') {
      label = '💡 Abajur Brilhante';
      const goldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.6, roughness: 0.3 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.12, 12), goldMat);
      base.position.y = 0.06;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.45, 8), goldMat);
      pole.position.y = 0.8;
      const shade = new THREE.Mesh(
        new THREE.ConeGeometry(0.45, 0.55, 12, 1, true),
        new THREE.MeshStandardMaterial({
          color: '#fef08a',
          emissive: '#fbbf24',
          emissiveIntensity: 0.9,
          side: THREE.DoubleSide
        })
      );
      shade.position.y = 1.65;
      group.add(base, pole, shade);
    } else if (kind === 'trophy') {
      label = '🏆 Troféu Dourado';
      const goldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.7, roughness: 0.25 });
      const stand = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.75, 0.7),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 })
      );
      stand.position.y = 0.38;
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.16, 0.55, 14), goldMat);
      cup.position.y = 1.1;
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), goldMat);
      star.position.y = 1.55;
      group.add(stand, cup, star);
    } else if (kind === 'speaker') {
      label = '🔊 Caixa de Som';
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 1.25, 0.6),
        new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5 })
      );
      box.position.y = 0.62;
      box.castShadow = true;
      const coneMat = new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0ea5e9',
        emissiveIntensity: 0.5
      });
      const woofer1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 16), coneMat);
      woofer1.rotation.x = Math.PI / 2;
      woofer1.position.set(0, 0.42, 0.31);
      const woofer2 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 16), coneMat);
      woofer2.rotation.x = Math.PI / 2;
      woofer2.position.set(0, 0.92, 0.31);
      group.add(box, woofer1, woofer2);
    } else {
      label = '🟥 Tapete Real';
      const rug = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 0.05, 2.0),
        new THREE.MeshStandardMaterial({ color: '#9b5de5', roughness: 0.9 })
      );
      rug.position.y = 0.03;
      const border = new THREE.Mesh(
        new THREE.BoxGeometry(2.92, 0.03, 2.12),
        new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.5 })
      );
      border.position.y = 0.015;
      group.add(rug, border);
    }

    this.scene.add(group);
    this.customDecor.push(group);
    this.audio.playGrab();
    return label;
  }

  public clearDecorations(): void {
    for (const obj of this.customDecor) {
      this.scene.remove(obj);
    }
    this.customDecor = [];
  }

  public update(dt: number, character: WobblyCharacter): void {
    this.elapsed += dt;
    const charPos = character.getPosition();

    // Gentle chandelier sparkle rotation
    if (this.chandelier) {
      this.chandelier.rotation.y += dt * 0.25;
    }

    // Recall Porsche back to Mansion driveway if player walks onto the driveway while Porsche is far away!
    if (
      character.seatedOn?.id !== 'mansion-porsche' &&
      this.porschePos.distanceTo(this.garageHomePos) > 16 &&
      charPos.distanceTo(this.garageHomePos) < 3.2
    ) {
      this.porschePos.copy(this.garageHomePos);
      this.porscheYaw = -Math.PI / 2;
      this.porscheSpeed = 0;
      this.audio.playSit(true);
    }

    // Sync Porsche visual & spinning wheels + turbo flames!
    if (this.porscheGroup) {
      this.porscheGroup.position.copy(this.porschePos);
      this.porscheGroup.rotation.y = this.porscheYaw;

      for (const w of this.porscheWheels) {
        w.rotation.x = -this.wheelSpinAngle;
      }

      const showFlame = this.porscheTurboActive;
      this.porscheTurboFlameL.visible = showFlame;
      this.porscheTurboFlameR.visible = showFlame;
      if (showFlame) {
        const s = 0.8 + Math.sin(this.elapsed * 35) * 0.35;
        this.porscheTurboFlameL.scale.set(1, s, 1);
        this.porscheTurboFlameR.scale.set(1, s, 1);
      }
    }
  }
}
