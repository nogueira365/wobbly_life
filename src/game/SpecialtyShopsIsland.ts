import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat, ShopItem } from './types';
import { COLLISION_GROUP_WORLD, makeCollisionGroups } from './WobblyCharacter';

/**
 * Builds "🏪 Avenida das Lojas" South of Island 4 (x ∈ [174, 234], z ∈ [33, 73]):
 * 1. 🖨️ Loja de Impressão 3D (x = 185, z = 57): Walk-in tech boutique with 2 animated 3D Printers printing
 *    glowing 3D sculptures layer-by-layer + buyable 3D miniatures (B key)!
 * 2. 🚗 Loja de Carros / Concessionária (x = 204, z = 59): Walk-in modern car dealership with 2 spinning
 *    showroom turntables + a sleek Yellow Sports Car parked outside that you can BUY (B) & DRIVE everywhere (C)!
 * 3. 📱 Loja de Capinhas de Celular (x = 223, z = 57): Vibrant pink-and-purple phone case boutique with a
 *    Giant 3D Smartphone rooftop sign, 18 colorful display cases & buyable VIP Phone Cases (B key)!
 */
export class SpecialtyShopsIsland {
  public readonly centerX = 204;
  public readonly centerZ = 53;
  public readonly seats: RideSeat[] = [];
  public readonly shopItems: ShopItem[] = [];

  // Animated shop elements
  private printerHeads: THREE.Mesh[] = [];
  private printerSculptures: THREE.Mesh[] = [];
  private showroomTurntables: THREE.Group[] = [];
  private giantPhoneSign!: THREE.Group;

  // Drivable Showroom Sports Car (Yellow Super Car!)
  private carGroup!: THREE.Group;
  private carPos = new THREE.Vector3(204, 0.0, 44.5);
  private carYaw = Math.PI; // facing North toward the bridge!
  private carSpeed = 0;
  private carVel = new THREE.Vector3();
  private carWheels: THREE.Mesh[] = [];
  private calibratedBoost = false;

  public setCalibratedBoost(on: boolean): void {
    this.calibratedBoost = on;
  }

  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager,
    private readonly helpers: WorldBuilderHelpers
  ) {
    this.buildShopsBridge();
    this.buildIslandBase();
    this.build3DPrintShop();
    this.buildCarDealershipAndDrivableCar();
    this.buildPhoneCaseShop();
  }

  private buildShopsBridge(): void {
    // Sleek Shopping Avenue Bridge connecting Island 4 South (x = 204, z = 25) -> Shops Island (z = 33)
    this.helpers.addStaticBox(204, 0.08, 29.0, 3.4, 0.14, 4.4, '#cbd5e1');
    for (const sx of [-3.3, 3.3]) {
      this.helpers.addStaticBox(204 + sx, 0.78, 29.0, 0.14, 0.38, 4.4, '#0284c7');
    }
  }

  private buildIslandBase(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    // 60m x 40m Modern Shopping Avenue Island (x: 174..234, z: 33..73)
    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, -1.0, cz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(30, 1.0, 20)
        .setFriction(0.88)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const plaza = new THREE.Mesh(
      new THREE.BoxGeometry(60, 2, 40),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.78 })
    );
    plaza.position.set(cx, -1, cz);
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    const border = new THREE.Mesh(
      new THREE.BoxGeometry(66, 1.4, 46),
      new THREE.MeshStandardMaterial({ color: '#f7df99', roughness: 0.9 })
    );
    border.position.set(cx, -1.55, cz);
    this.scene.add(border);

    // Asphalt Shopping Boulevard across the front of all 3 shops!
    const road = new THREE.Mesh(
      new THREE.BoxGeometry(52, 0.06, 7.2),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 })
    );
    road.position.set(cx, 0.03, 44.5);
    const entryRoad = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.06, 13),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 })
    );
    entryRoad.position.set(cx, 0.03, 39.5);
    this.scene.add(road, entryRoad);

    // Perimeter safety railings (open North gateway at x ∈ [200.5, 207.5], z = 33.6)
    const railColor = '#475569';
    this.helpers.addStaticBox(cx, 0.65, 72.4, 29.4, 0.14, 0.1, railColor);
    this.helpers.addStaticBox(174.6, 0.65, cz, 0.1, 0.14, 19.4, railColor);
    this.helpers.addStaticBox(233.4, 0.65, cz, 0.1, 0.14, 19.4, railColor);
    this.helpers.addStaticBox(187.5, 0.65, 33.6, 13.0, 0.14, 0.1, railColor);
    this.helpers.addStaticBox(220.5, 0.65, 33.6, 13.0, 0.14, 0.1, railColor);
  }

  private build3DPrintShop(): void {
    // 1. 🖨️ LOJA DE IMPRESSÃO 3D (West Shop: x = 185, z = 58, 13m x 10m)
    const sx = 185;
    const sz = 58;
    this.helpers.addHollowBuilding({
      x: sx,
      z: sz,
      hx: 6.5,
      height: 5.4,
      hz: 5.0,
      wallColor: '#ecfeff',
      floorColor: '#cffafe',
      doorWidth: 3.4,
      doorHeight: 3.0,
      doorColor: '#06b6d4',
      doubleDoor: true
    });

    // Sleek Cyan Tech Roof + Spinning 3D Wireframe Cube Sign on Roof!
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(13.8, 0.55, 10.8),
      new THREE.MeshStandardMaterial({ color: '#06b6d4', roughness: 0.35 })
    );
    roof.position.set(sx, 5.65, sz);
    const roofCube = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.4, 0),
      new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#0891b2', emissiveIntensity: 0.5, wireframe: true })
    );
    roofCube.position.set(sx, 7.6, sz);
    this.scene.add(roof, roofCube);
    this.printerSculptures.push(roofCube);

    // 2 Animated 3D Printers on Tech Benches inside the shop!
    const frameMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.6, roughness: 0.3 });
    const nozzleMat = new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ea580c', emissiveIntensity: 0.8 });
    const filamentCols = ['#ec4899', '#22c55e'];

    for (let i = 0; i < 2; i++) {
      const px = sx - 2.8 + i * 5.6;
      const pz = sz - 2.8;
      this.helpers.addStaticBox(px, 0.45, pz, 1.3, 0.45, 0.9, '#334155');

      // 3D Printer Gantry Frame
      const pFrame = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.5, 1.2), frameMat);
      pFrame.position.set(px, 1.65, pz);
      // Hollow look via wireframe/inner glow
      const bed = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 0.1, 1.0),
        new THREE.MeshStandardMaterial({ color: '#0f172a' })
      );
      bed.position.set(px, 0.96, pz);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.32, 0.28), nozzleMat);
      head.position.set(px, 1.85, pz);

      const printObj = new THREE.Mesh(
        i === 0 ? new THREE.TorusKnotGeometry(0.28, 0.09, 32, 8) : new THREE.OctahedronGeometry(0.36, 0),
        new THREE.MeshStandardMaterial({ color: filamentCols[i], roughness: 0.35 })
      );
      printObj.position.set(px, 1.38, pz);

      this.scene.add(bed, head, printObj);
      this.printerHeads.push(head);
      this.printerSculptures.push(printObj);

      // 4 sleek printer corner posts
      for (const ox of [-0.62, 0.62]) {
        for (const oz of [-0.52, 0.52]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.45, 0.08), frameMat);
          post.position.set(px + ox, 1.65, pz + oz);
          this.scene.add(post);
        }
      }
      // Keep pFrame unused variable clean by not adding solid box
      void pFrame;
    }

    // Buyable 3D Print Item (B key!)
    this.shopItems.push({
      id: 'shop-3d-print',
      label: 'Miniatura Impressa em 3D 🖨️',
      price: 20,
      pos: new THREE.Vector3(sx, 1.0, sz - 0.5),
      kind: 'prop',
      propKinds: ['duck', 'ball']
    });
  }

  private buildCarDealershipAndDrivableCar(): void {
    // 2. 🚗 CONCESSIONÁRIA DE CARROS (Center Showroom: x = 204, z = 60, 16m x 12m)
    const cx = 204;
    const cz = 60;
    this.helpers.addHollowBuilding({
      x: cx,
      z: cz,
      hx: 8.0,
      height: 5.8,
      hz: 6.0,
      wallColor: '#f8fafc',
      floorColor: '#e2e8f0',
      doorWidth: 4.8,
      doorHeight: 3.4,
      doorColor: '#dc2626',
      doubleDoor: true
    });

    // Sleek Red Dealership Roof Fascia
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(17.0, 0.7, 13.0),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 })
    );
    roof.position.set(cx, 6.1, cz);
    roof.castShadow = true;
    this.scene.add(roof);

    // 2 Spinning Car Display Turntables inside the Showroom!
    const displaySpecs = [
      { x: cx - 3.8, z: cz - 1.5, color: '#2563eb' },
      { x: cx + 3.8, z: cz - 1.5, color: '#22c55e' }
    ];
    for (const sp of displaySpecs) {
      const turn = new THREE.Group();
      turn.position.set(sp.x, 0.12, sp.z);
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(2.6, 2.8, 0.22, 20),
        new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.5, roughness: 0.35 })
      );
      const miniCar = this.createCarMesh(sp.color, 0.72);
      miniCar.position.y = 0.14;
      turn.add(disc, miniCar);
      this.scene.add(turn);
      this.showroomTurntables.push(turn);
    }

    // Buyable Showroom Car Package (B key!)
    this.shopItems.push({
      id: 'shop-car-keys',
      label: 'Chave do Super Carro Amarelo 🚗',
      price: 30,
      pos: new THREE.Vector3(cx, 1.0, cz + 2.2),
      kind: 'hat',
      hatId: 'crown'
    });

    // DRIVABLE YELLOW SUPERCAR parked right out front of the dealership (C key to DRIVE!)
    this.carGroup = this.createCarMesh('#facc15', 1.0, this.carWheels);
    this.carGroup.position.copy(this.carPos);
    this.carGroup.rotation.y = this.carYaw;
    this.scene.add(this.carGroup);

    this.seats.push({
      id: 'dealership-yellow-supercar',
      kind: 'carousel',
      label: 'Super Carro da Loja 🚗',
      actionHint: 'Dirigindo o Super Carro Amarelo! WASD: Dirigir | Shift: Turbo | C ou Espaço: Sair',
      maxInteractDist: 4.4,
      dismountBoost: 5.5,
      onEnter: () => {
        this.audio.playBounce();
      },
      onExit: () => {
        this.carSpeed *= 0.2;
        this.carVel.set(0, 0, 0);
      },
      onControl: (forward, right, sprint, dt) => {
        const mult = this.calibratedBoost ? 1.35 : 1.0;
        const maxSpd = (sprint ? 28.0 : 18.0) * mult;
        if (Math.abs(forward) > 0.1) {
          this.carSpeed = THREE.MathUtils.lerp(this.carSpeed, forward * maxSpd, Math.min(1, dt * 6.5));
        } else {
          this.carSpeed *= Math.pow(0.9, dt * 60);
        }
        if (Math.abs(this.carSpeed) > 0.5) {
          const dirSign = this.carSpeed >= 0 ? 1 : -1;
          this.carYaw -= right * 2.1 * dirSign * dt;
        }

        const prev = this.carPos.clone();
        this.carPos.x += Math.sin(this.carYaw) * this.carSpeed * dt;
        this.carPos.z += Math.cos(this.carYaw) * this.carSpeed * dt;
        if (dt > 0.0001) {
          this.carVel.copy(this.carPos).sub(prev).divideScalar(dt);
        }
        for (const w of this.carWheels) {
          w.rotation.x += this.carSpeed * dt * 2.4;
        }
        return false;
      },
      getPose: (outPos, outQuat, outVel) => {
        outPos.set(this.carPos.x, this.carPos.y + 1.05, this.carPos.z);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.carYaw);
        outVel.copy(this.carVel);
      }
    });
  }

  private createCarMesh(colorHex: string, scale: number, outWheels?: THREE.Mesh[]): THREE.Group {
    const g = new THREE.Group();
    const paintMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.22, metalness: 0.35 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      roughness: 0.1,
      metalness: 0.3,
      transparent: true,
      opacity: 0.65
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#facc15',
      emissiveIntensity: 1.2
    });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.72, 4.4), paintMat);
    chassis.position.y = 0.62;
    chassis.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.68, 2.2), glassMat);
    cabin.position.set(0, 1.24, -0.15);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.12, 1.9), paintMat);
    roof.position.set(0, 1.6, -0.18);
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.1, 0.42), paintMat);
    spoiler.position.set(0, 1.18, -2.0);
    g.add(chassis, cabin, roof, spoiler);

    for (const lx of [-0.68, 0.68]) {
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.08), lampMat);
      head.position.set(lx, 0.72, 2.22);
      g.add(head);
    }

    for (const wx of [-1.05, 1.05]) {
      for (const wz of [-1.35, 1.35]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.32, 14), tireMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.42, wz);
        g.add(wheel);
        if (outWheels) outWheels.push(wheel);
      }
    }

    g.scale.setScalar(scale);
    return g;
  }

  private buildPhoneCaseShop(): void {
    // 3. 📱 LOJA DE CAPINHAS DE CELULAR (East Shop: x = 223, z = 58, 13m x 10m)
    const px = 223;
    const pz = 58;
    this.helpers.addHollowBuilding({
      x: px,
      z: pz,
      hx: 6.5,
      height: 5.4,
      hz: 5.0,
      wallColor: '#fdf2f8',
      floorColor: '#fce7f3',
      doorWidth: 3.4,
      doorHeight: 3.0,
      doorColor: '#ec4899',
      doubleDoor: true
    });

    // Vibrant Pink Boutique Roof + Giant Spinning 3D Smartphone Rooftop Sign!
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(13.8, 0.55, 10.8),
      new THREE.MeshStandardMaterial({ color: '#ec4899', roughness: 0.4 })
    );
    roof.position.set(px, 5.65, pz);
    this.scene.add(roof);

    this.giantPhoneSign = new THREE.Group();
    this.giantPhoneSign.position.set(px, 7.9, pz);
    const phoneBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 3.2, 0.28),
      new THREE.MeshStandardMaterial({ color: '#a855f7', roughness: 0.3, metalness: 0.3 })
    );
    const phoneScreen = new THREE.Mesh(
      new THREE.BoxGeometry(1.52, 2.75, 0.3),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.5 })
    );
    const camBump = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.55, 0.34),
      new THREE.MeshStandardMaterial({ color: '#0f172a' })
    );
    camBump.position.set(-0.4, 0.95, -0.05);
    this.giantPhoneSign.add(phoneBody, phoneScreen, camBump);
    this.scene.add(this.giantPhoneSign);

    // Display Wall inside filled with 18 Colorful Phone Cases!
    const caseColors = [
      '#ef4444',
      '#f97316',
      '#facc15',
      '#22c55e',
      '#06b6d4',
      '#3b82f6',
      '#a855f7',
      '#ec4899',
      '#fbbf24'
    ];
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 9; col++) {
        const cMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.78, 0.1),
          new THREE.MeshStandardMaterial({
            color: caseColors[(row * 3 + col) % caseColors.length],
            roughness: 0.3
          })
        );
        cMesh.position.set(px - 4.4 + col * 1.1, 1.7 + row * 1.15, pz - 4.55);
        this.scene.add(cMesh);
      }
    }

    // Checkout Counter
    this.helpers.addStaticBox(px, 0.5, pz - 2.0, 2.6, 0.5, 0.6, '#db2777');

    // Buyable Phone Case (B key!)
    this.shopItems.push({
      id: 'shop-phone-case',
      label: 'Capinha de Celular Colorida 📱',
      price: 15,
      pos: new THREE.Vector3(px, 1.0, pz - 0.5),
      kind: 'hat',
      hatId: 'propeller'
    });
  }

  public update(dt: number): void {
    this.elapsed += dt;

    // 1. Animate 3D Printer nozzles moving back & forth + rotating 3D sculptures!
    this.printerHeads.forEach((h, i) => {
      const baseX = 185 - 2.8 + i * 5.6;
      h.position.x = baseX + Math.sin(this.elapsed * 3.8 + i) * 0.42;
      h.position.z = 55.2 + Math.cos(this.elapsed * 5.2 + i) * 0.32;
    });
    this.printerSculptures.forEach((s, i) => {
      s.rotation.y += dt * (1.2 + i * 0.3);
    });

    // 2. Spin Car Dealership Showroom Turntables!
    for (const t of this.showroomTurntables) {
      t.rotation.y += dt * 0.55;
    }

    // 3. Spin Giant Smartphone Rooftop Sign!
    if (this.giantPhoneSign) {
      this.giantPhoneSign.rotation.y += dt * 0.85;
    }

    // 4. Sync Drivable Yellow Sports Car!
    if (this.carGroup) {
      this.carGroup.position.copy(this.carPos);
      this.carGroup.rotation.y = this.carYaw;
    }
  }
}
