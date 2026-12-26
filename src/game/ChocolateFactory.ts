import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat } from './types';
import { COLLISION_GROUP_WORLD, makeCollisionGroups } from './WobblyCharacter';

/**
 * Builds "🍫 Fábrica de Chocolate Wobbly" on the East side of the Shopping Mall Plaza (x ∈ [20, 56], z ∈ [-54, -25]):
 * - Whimsical Wonka-style Walk-in Factory with dripping chocolate roof, candy-striped smokestacks puffing marshmallow clouds,
 *   giant colorful lollipops, and a giant spinning 3D Chocolate Bar sign!
 * - Inside: Flowing Chocolate Waterfall & Chocolate River with Candy-Cane Bridge, Animated Conveyor Belt producing
 *   chocolates & cakes, free treats, and a sittable Chocolate Tasting Booth (C)!
 */
export class ChocolateFactory {
  public readonly seats: RideSeat[] = [];

  private chocoBarSign!: THREE.Group;
  private smokePuffs: { mesh: THREE.Mesh; baseX: number; baseZ: number; speed: number }[] = [];
  private conveyorItems: { mesh: THREE.Mesh; offset: number }[] = [];
  private waterfallMesh!: THREE.Mesh;
  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly helpers: WorldBuilderHelpers
  ) {
    this.buildGrounds();
    this.buildFactoryBuilding();
    this.buildLollipopsAndDecor();
  }

  private buildGrounds(): void {
    // Candy-meadow ground pad (36m x 29m -> x: 20..56, z: -54..-25, flush with Shopping Mall Plaza!)
    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(38, -1.0, -39.5)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(18.2, 1.0, 14.8)
        .setFriction(0.88)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const grass = new THREE.Mesh(
      new THREE.BoxGeometry(36.4, 2.0, 29.6),
      new THREE.MeshStandardMaterial({ color: '#86efac', roughness: 0.85 })
    );
    grass.position.set(38, -1.0, -39.5);
    grass.receiveShadow = true;
    this.scene.add(grass);

    // Pink-and-cream wafer path from Shopping Mall Plaza straight to the Chocolate Factory doors!
    const path = new THREE.Mesh(
      new THREE.BoxGeometry(22, 0.06, 6.4),
      new THREE.MeshStandardMaterial({ color: '#fbcfe8', roughness: 0.8 })
    );
    path.position.set(30, 0.03, -29.8);
    path.receiveShadow = true;
    this.scene.add(path);

    // Safety hedges along East & South edges
    this.helpers.addStaticBox(55.6, 0.75, -39.5, 0.35, 0.75, 14.2, '#78350f');
    this.helpers.addStaticBox(38.5, 0.75, -25.2, 16.5, 0.75, 0.35, '#78350f');
  }

  private buildFactoryBuilding(): void {
    // Grand Walk-in Chocolate Factory at (38, 0, -45), 22m wide x 14m deep x 7.6m tall!
    const fx = 38;
    const fz = -45;
    const hx = 11.0;
    const hz = 7.0;
    const height = 7.6;

    this.helpers.addHollowBuilding({
      x: fx,
      z: fz,
      hx,
      height,
      hz,
      wallColor: '#fef3c7',
      floorColor: '#f5d0a9',
      doorOffsetX: 0,
      doorWidth: 3.8,
      doorHeight: 3.4,
      doorColor: '#5c2c0e',
      doubleDoor: true
    });

    const chocoDarkMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.35 });
    const chocoMilkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.3 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.28, metalness: 0.6 });

    // Melted dripping chocolate roof cap!
    this.helpers.addStaticBox(fx, height + 0.35, fz, hx + 0.5, 0.4, hz + 0.5, '#451a03');
    for (let i = -9; i <= 9; i += 2.25) {
      const drip = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.42, 0.55 + (Math.abs(i) % 2) * 0.45, 6, 10),
        chocoDarkMat
      );
      drip.position.set(fx + i, height - 0.15, fz + hz + 0.35);
      this.scene.add(drip);
    }

    // 2 Tall Candy-Striped Smokestacks puffing sweet white marshmallow clouds!
    const stackCoords = [
      [fx - 7.5, fz - 3.5],
      [fx + 7.5, fz - 3.5]
    ];
    for (const [sx, sz] of stackCoords) {
      const stack = new THREE.Mesh(
        new THREE.CylinderGeometry(0.85, 1.15, 5.2, 14),
        new THREE.MeshStandardMaterial({ color: '#ec4899', roughness: 0.5 })
      );
      stack.position.set(sx, height + 2.8, sz);
      stack.castShadow = true;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.98, 0.55, 14), goldMat);
      band.position.set(sx, height + 4.8, sz);
      this.scene.add(stack, band);

      const puffMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.78,
        roughness: 0.9
      });
      for (let p = 0; p < 4; p++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.75 + p * 0.15, 8, 8), puffMat);
        puff.position.set(sx, height + 5.6 + p * 1.4, sz);
        this.scene.add(puff);
        this.smokePuffs.push({ mesh: puff, baseX: sx, baseZ: sz, speed: 1.4 + p * 0.2 });
      }
    }

    // Giant Spinning 3D Chocolate Bar with Golden Wrapper on the roof!
    this.chocoBarSign = new THREE.Group();
    this.chocoBarSign.position.set(fx, height + 3.2, fz + 5.2);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 0.55), chocoDarkMat);
    bar.castShadow = true;
    const wrapper = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.32, 0.62), goldMat);
    wrapper.position.x = -1.08;
    this.chocoBarSign.add(bar, wrapper);
    this.scene.add(this.chocoBarSign);

    // --- MAGICAL CHOCOLATE FACTORY INTERIOR ---

    // 1. Cascading Chocolate Waterfall & Flowing Chocolate River!
    this.waterfallMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 5.8, 0.35),
      chocoMilkMat
    );
    this.waterfallMesh.position.set(fx, 3.0, fz - hz + 0.55);
    this.scene.add(this.waterfallMesh);

    const river = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 10.5), chocoMilkMat);
    river.position.set(fx, 0.12, fz - 1.2);
    this.scene.add(river);

    // Cute Pink-and-White Candy Bridge arching across the Chocolate River!
    this.helpers.addStaticBox(fx, 0.32, fz + 1.5, 2.8, 0.16, 1.35, '#ff70a6');

    // 2. Animated Conveyor Belt (West Wing) carrying chocolate bars & pink cupcakes!
    const beltX = fx - 6.6;
    this.helpers.addStaticBox(beltX, 0.52, fz - 0.5, 1.1, 0.52, 4.8, '#334155');
    for (let i = 0; i < 6; i++) {
      const isCake = i % 2 === 0;
      const item = new THREE.Mesh(
        isCake ? new THREE.CylinderGeometry(0.32, 0.34, 0.35, 12) : new THREE.BoxGeometry(0.65, 0.18, 0.95),
        new THREE.MeshStandardMaterial({ color: isCake ? '#f472b6' : '#5c2c0e', roughness: 0.4 })
      );
      item.position.set(beltX, 1.2, fz - 4.5 + i * 1.6);
      item.castShadow = true;
      this.scene.add(item);
      this.conveyorItems.push({ mesh: item, offset: i * 1.6 });
    }

    // 3. Chocolate Tasting Booth (East Wing) with free cakes/milkshakes & sittable bench (C)!
    const boothX = fx + 6.8;
    const boothZ = fz + 0.8;
    this.helpers.addStaticBox(boothX, 0.48, boothZ, 1.25, 0.48, 0.85, '#f472b6');
    this.helpers.spawnProp('cake', boothX - 0.45, 1.2, boothZ);
    this.helpers.spawnProp('soda', boothX + 0.45, 1.2, boothZ);

    this.helpers.addStaticBox(boothX, 0.34, boothZ + 1.45, 1.2, 0.34, 0.4, '#78350f');
    this.seats.push({
      id: 'choco-tasting-bench',
      kind: 'stool',
      label: 'Mesa de Degustação de Chocolate 🍫',
      actionHint: 'Prove os doces da fábrica! | C ou Espaço: Levantar',
      maxInteractDist: 2.8,
      dismountBoost: 5.8,
      getPose: (outPos, outQuat, outVel) => {
        outPos.set(boothX, 0.86, boothZ + 1.45);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0);
        outVel.set(0, 0, 0);
      }
    });
  }

  private buildLollipopsAndDecor(): void {
    // Giant Colorful Swirling Lollipops framing the Chocolate Factory Courtyard!
    const stickMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 });
    const candyColors = ['#ff595e', '#4cc9f0', '#ffd93b', '#9b5de5', '#ff70a6', '#2ec4b6'];
    const coords = [
      [25, -34],
      [29, -35.5],
      [47, -35.5],
      [51, -34],
      [25, -27],
      [51, -27]
    ];

    coords.forEach(([lx, lz], i) => {
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.2, 8), stickMat);
      stick.position.set(lx, 1.6, lz);
      stick.castShadow = true;
      const head = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 0.95, 0.32, 18),
        new THREE.MeshStandardMaterial({ color: candyColors[i % candyColors.length], roughness: 0.3 })
      );
      head.rotation.x = Math.PI / 2;
      head.position.set(lx, 3.3, lz);
      head.castShadow = true;
      const swirl = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 8, 18), stickMat);
      swirl.position.set(lx, 3.3, lz + 0.16);
      this.scene.add(stick, head, swirl);
    });
  }

  public update(dt: number): void {
    this.elapsed += dt;

    if (this.chocoBarSign) {
      this.chocoBarSign.rotation.y += dt * 0.9;
    }

    // Puff sweet marshmallow smoke from smokestacks
    for (const sp of this.smokePuffs) {
      sp.mesh.position.y += sp.speed * dt;
      sp.mesh.position.x = sp.baseX + Math.sin(this.elapsed * 1.8 + sp.baseZ) * 0.35;
      if (sp.mesh.position.y > 18.5) {
        sp.mesh.position.y = 12.8;
      }
    }

    // Move chocolates & cakes continuously along the factory conveyor belt!
    const beltLen = 9.2;
    for (const item of this.conveyorItems) {
      const zLocal = ((this.elapsed * 1.6 + item.offset) % beltLen) - beltLen * 0.5;
      item.mesh.position.z = -45.5 + zLocal;
      item.mesh.rotation.y += dt * 1.2;
    }

    // Subtle chocolate waterfall shimmer
    if (this.waterfallMesh) {
      this.waterfallMesh.scale.x = 1 + Math.sin(this.elapsed * 6.5) * 0.025;
    }
  }
}
