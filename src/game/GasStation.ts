import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { WorldBuilderHelpers } from './SecondIsland';
import { COLLISION_GROUP_WORLD, makeCollisionGroups } from './WobblyCharacter';

/**
 * Builds "⛽ Posto de Gasolina Wobbly" right between Beach East & Highway West (x ∈ [24, 46], z ∈ [25, 45]):
 * - Wide car-friendly concrete forecourt connected flush to Beach East & Island 1 South-East!
 * - Green-and-yellow Gas Station Canopy with 2 Fuel Pump Islands & Convenience Store!
 * - Interactive Tire Calibrator Machine ("⚙️ Calibrador de Pneus — 10 🪙"):
 *   - Drive your car (or walk) up to the blue/yellow calibrator and press B!
 *   - Costs 10 coins, puffs compressed air, plays sound + confetti, and genuinely boosts your cars' speed (+35%)!
 */
export class GasStation {
  public readonly centerX = 35;
  public readonly centerZ = 35;
  public readonly calibratorPos = new THREE.Vector3(41.0, 1.0, 31.5);
  public readonly calibrationCost = 10;

  private gaugeNeedle!: THREE.Mesh;
  private airPuffs: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number }[] = [];
  private attendantArm!: THREE.Mesh;
  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager,
    private readonly helpers: WorldBuilderHelpers,
    private readonly spawnConfetti: (origin: THREE.Vector3, count?: number) => void
  ) {
    this.buildForecourtBase();
    this.buildCanopyAndFuelPumps();
    this.buildTireCalibratorBay();
    this.buildConvenienceStoreAndAttendant();
  }

  private buildForecourtBase(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    // 22m x 20m Flat Car-Friendly Concrete Gas Station Forecourt (x: 24..46, z: 25..45)
    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, -1.0, cz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(11.2, 1.0, 10.2)
        .setFriction(0.88)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const concrete = new THREE.Mesh(
      new THREE.BoxGeometry(22.4, 2.0, 20.4),
      new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.85 })
    );
    concrete.position.set(cx, -1, cz);
    concrete.receiveShadow = true;
    this.scene.add(concrete);

    // Asphalt driveway pad connecting seamlessly from Beach East (x = 24) to the pumps & calibrator!
    const asphalt = new THREE.Mesh(
      new THREE.BoxGeometry(21.0, 0.06, 14.0),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.86 })
    );
    asphalt.position.set(cx, 0.03, 33.5);
    asphalt.receiveShadow = true;
    this.scene.add(asphalt);
  }

  private buildCanopyAndFuelPumps(): void {
    // Classic Green-and-Yellow Gas Station Canopy over the pumps at (32.5, 0, 32.5)
    const cx = 32.5;
    const cz = 32.5;

    const pillarMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 });
    for (const px of [cx - 4.8, cx + 4.8]) {
      for (const pz of [cz - 2.8, cz + 2.8]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.8, 0.45), pillarMat);
        p.position.set(px, 2.4, pz);
        p.castShadow = true;
        this.scene.add(p);
      }
    }

    const roofMain = new THREE.Mesh(
      new THREE.BoxGeometry(12.2, 0.72, 7.6),
      new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.4 })
    );
    roofMain.position.set(cx, 5.1, cz);
    roofMain.castShadow = true;
    const roofStripe = new THREE.Mesh(
      new THREE.BoxGeometry(12.35, 0.24, 7.75),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35 })
    );
    roofStripe.position.set(cx, 4.92, cz);
    this.scene.add(roofMain, roofStripe);

    // 2 Fuel Pump Islands with Red & Blue Gasoline Pumps!
    const pumpColors = ['#ef4444', '#2563eb'];
    for (let i = 0; i < 2; i++) {
      const px = cx - 2.2 + i * 4.4;
      this.helpers.addStaticBox(px, 0.14, cz, 1.15, 0.14, 0.65, '#cbd5e1');
      const pump = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 1.55, 0.52),
        new THREE.MeshStandardMaterial({ color: pumpColors[i], roughness: 0.4 })
      );
      pump.position.set(px, 1.05, cz);
      pump.castShadow = true;
      const screen = new THREE.Mesh(
        new THREE.BoxGeometry(0.54, 0.36, 0.56),
        new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#22c55e', emissiveIntensity: 0.5 })
      );
      screen.position.set(px, 1.45, cz);
      const hose = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.04, 6, 12, Math.PI),
        new THREE.MeshStandardMaterial({ color: '#0f172a' })
      );
      hose.position.set(px + 0.42, 1.1, cz);
      hose.rotation.z = -Math.PI / 2;
      this.scene.add(pump, screen, hose);
    }

    // Tall Gas Station Totem Price Sign at (25.8, 0, 27.2)
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 6.2, 8),
      new THREE.MeshStandardMaterial({ color: '#475569' })
    );
    pole.position.set(25.8, 3.1, 27.2);
    const signBox = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 3.0, 0.45),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35 })
    );
    signBox.position.set(25.8, 5.2, 27.2);
    const ledStrip = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.75, 0.5),
      new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#16a34a', emissiveIntensity: 0.8 })
    );
    ledStrip.position.set(25.8, 5.2, 27.2);
    this.scene.add(pole, signBox, ledStrip);
  }

  private buildTireCalibratorBay(): void {
    // Dedicated Tire Calibration Bay at (41.0, 0, 31.5) — 10 Coins!
    const ax = this.calibratorPos.x;
    const az = this.calibratorPos.z;

    // Bright Yellow Painted Parking Box ("CALIBRAR AQUI")
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.07, 6.4),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.6 })
    );
    pad.position.set(ax - 1.2, 0.04, az);
    const innerPad = new THREE.Mesh(
      new THREE.BoxGeometry(4.5, 0.08, 5.7),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 })
    );
    innerPad.position.set(ax - 1.2, 0.045, az);
    this.scene.add(pad, innerPad);

    // Digital Tire Air Compressor / Calibrator Machine!
    this.helpers.addStaticBox(ax + 2.2, 0.9, az, 0.45, 0.9, 0.45, '#0284c7');
    const topCap = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 0.25, 1.0),
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35 })
    );
    topCap.position.set(ax + 2.2, 1.92, az);

    // Pressure Gauge Dial + Animated Needle!
    const dial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.08, 16),
      new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#e0f2fe', emissiveIntensity: 0.4 })
    );
    dial.rotation.z = Math.PI / 2;
    dial.position.set(ax + 1.72, 1.45, az);

    this.gaugeNeedle = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.24, 0.04),
      new THREE.MeshStandardMaterial({ color: '#ef4444' })
    );
    this.gaugeNeedle.position.set(ax + 1.67, 1.45, az);

    // Coiled Black Air Hose hanging on side
    const hoseCoil = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.055, 8, 16),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.7 })
    );
    hoseCoil.position.set(ax + 2.2, 0.95, az + 0.52);

    this.scene.add(topCap, dial, this.gaugeNeedle, hoseCoil);
  }

  private buildConvenienceStoreAndAttendant(): void {
    // Mini Convenience Store ("Loja 24h") at South side of forecourt (35, 0, 42.2)
    this.helpers.addStaticBox(35, 1.9, 42.2, 6.2, 1.9, 2.4, '#f8fafc');
    const fascia = new THREE.Mesh(
      new THREE.BoxGeometry(12.8, 0.65, 5.2),
      new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.4 })
    );
    fascia.position.set(35, 4.05, 42.2);
    const windowGlass = new THREE.Mesh(
      new THREE.BoxGeometry(8.5, 1.8, 0.12),
      new THREE.MeshStandardMaterial({ color: '#bae6fd', roughness: 0.15, metalness: 0.25 })
    );
    windowGlass.position.set(35, 1.9, 39.75);
    this.scene.add(fascia, windowGlass);

    // Friendly Gas Station Attendant ("Frentista") waving next to the calibrator!
    const npc = new THREE.Group();
    npc.position.set(42.5, 0, 35.0);
    npc.rotation.y = -Math.PI / 2;
    const uniformMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.6 });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.78, 0.36), uniformMat);
    torso.position.y = 0.95;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#fde68a' })
    );
    head.position.y = 1.58;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.14, 10),
      new THREE.MeshStandardMaterial({ color: '#facc15' })
    );
    cap.position.y = 1.82;
    for (const s of [-0.13, 0.13]) {
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.085, 0.56, 8),
        new THREE.MeshStandardMaterial({ color: '#1e293b' })
      );
      leg.position.set(s, 0.28, 0);
      npc.add(leg);
    }
    this.attendantArm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.55, 6), uniformMat);
    this.attendantArm.position.set(0.36, 1.18, 0);
    this.attendantArm.rotation.z = 0.9;
    npc.add(torso, head, cap, this.attendantArm);
    this.scene.add(npc);
  }

  public isNearCalibrator(pos: THREE.Vector3): boolean {
    return Math.hypot(pos.x - this.calibratorPos.x, pos.z - this.calibratorPos.z) < 7.2;
  }

  public triggerCalibrationEffect(pos: THREE.Vector3): void {
    this.audio.playScore();
    this.spawnConfetti(pos.clone().add(new THREE.Vector3(0, 1.2, 0)), 22);

    // Spawn compressed air puff spheres shooting outward like real tire inflation!
    const puffMat = new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      roughness: 0.3,
      transparent: true,
      opacity: 0.78
    });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), puffMat);
      puff.position.set(pos.x + Math.cos(a) * 0.9, 0.45, pos.z + Math.sin(a) * 0.9);
      this.scene.add(puff);
      this.airPuffs.push({
        mesh: puff,
        vel: new THREE.Vector3(Math.cos(a) * 3.8, 1.6 + Math.random() * 1.4, Math.sin(a) * 3.8),
        life: 0.75
      });
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;
    if (this.gaugeNeedle) {
      this.gaugeNeedle.rotation.x = Math.sin(this.elapsed * 2.5) * 0.4;
    }
    if (this.attendantArm) {
      this.attendantArm.rotation.z = 0.9 + Math.sin(this.elapsed * 3.6) * 0.35;
    }
    for (let i = this.airPuffs.length - 1; i >= 0; i--) {
      const p = this.airPuffs[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.airPuffs.splice(i, 1);
        continue;
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.setScalar(1 + (0.75 - p.life) * 2.0);
    }
  }
}
