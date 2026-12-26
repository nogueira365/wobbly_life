import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat } from './types';
import { COLLISION_GROUP_WORLD, makeCollisionGroups } from './WobblyCharacter';

interface NeighborNpc {
  group: THREE.Group;
  phase: number;
  arm: THREE.Mesh;
}

/**
 * Builds "🏘️ Ilha do Condomínio & Casas" West of the Mansion (x ∈ [-134, -64], z ∈ [-66, -16]):
 * - Connected via wide Condo Avenue Bridge from Mansion West Driveway (x = -64..-56, z = -30.0 — Porsche-friendly!).
 * - 24h Gated Security Entrance (Portaria) with animated lifting barrier arm & waving guard!
 * - 5 Furnished Walk-in Colorful Neighborhood Houses (with sofas, beds, TVs, roofs, chimneys & mailboxes!)
 * - 3-Story Modern Apartment Condo Tower ("Torre Residencial") with walk-in lobby & balconies!
 * - Central Condominium Leisure Plaza with swimming pool, fountain, umbrellas, benches (C) & 10 friendly neighbors!
 */
export class CondoIsland {
  public readonly centerX = -99;
  public readonly centerZ = -41;
  public readonly seats: RideSeat[] = [];

  private gateArm!: THREE.Group;
  private neighbors: NeighborNpc[] = [];
  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly helpers: WorldBuilderHelpers
  ) {
    this.buildCondoBridgeAndGatehouse();
    this.buildIslandBaseAndStreets();
    this.buildFiveWalkInHouses();
    this.buildCondoApartmentTower();
    this.buildLeisurePlazaAndNeighbors();
  }

  private buildCondoBridgeAndGatehouse(): void {
    // Wide Paved Boulevard Bridge connecting Mansion West (-56, -30) -> Condo Island East (-64, -30)
    this.helpers.addStaticBox(-60.0, 0.08, -30.0, 4.4, 0.14, 3.6, '#475569');
    for (const sz of [-3.5, 3.5]) {
      this.helpers.addStaticBox(-60.0, 0.72, -30.0 + sz, 4.4, 0.34, 0.14, '#e2e8f0');
    }

    // 24h Condominium Security Gatehouse ("Portaria") at (-67.5, 0, -25.8)
    this.helpers.addStaticBox(-67.5, 1.5, -25.6, 1.6, 1.5, 1.4, '#f8fafc');
    const gateRoof = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.35, 10.6),
      new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.45 })
    );
    gateRoof.position.set(-67.5, 3.6, -29.8);
    gateRoof.castShadow = true;
    const farPillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 3.5, 0.65),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 })
    );
    farPillar.position.set(-67.5, 1.75, -34.5);
    this.scene.add(gateRoof, farPillar);

    // Animated Red-and-White Barrier Arm
    this.gateArm = new THREE.Group();
    this.gateArm.position.set(-67.5, 1.05, -27.2);
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.14, 4.6),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 })
    );
    bar.position.z = -2.3;
    this.gateArm.add(bar);
    this.scene.add(this.gateArm);
  }

  private buildIslandBaseAndStreets(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    // 70m x 50m Lush Gated Community Island (x: -134..-64, z: -66..-16)
    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, -1.0, cz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(35, 1.0, 25)
        .setFriction(0.88)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const grass = new THREE.Mesh(
      new THREE.BoxGeometry(70, 2, 50),
      new THREE.MeshStandardMaterial({ color: '#5ec956', roughness: 0.86 })
    );
    grass.position.set(cx, -1, cz);
    grass.receiveShadow = true;
    this.scene.add(grass);

    const shore = new THREE.Mesh(
      new THREE.BoxGeometry(76, 1.4, 56),
      new THREE.MeshStandardMaterial({ color: '#f7df99', roughness: 0.9 })
    );
    shore.position.set(cx, -1.55, cz);
    this.scene.add(shore);

    // Condominium Asphalt Streets (looping around the central plaza & houses!)
    const roadMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 });
    const dashMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 });

    const southRoad = new THREE.Mesh(new THREE.BoxGeometry(50, 0.06, 5.2), roadMat);
    southRoad.position.set(-90, 0.03, -30.0);
    const northRoad = new THREE.Mesh(new THREE.BoxGeometry(46, 0.06, 5.0), roadMat);
    northRoad.position.set(-94, 0.03, -48.0);
    const eastRoad = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.06, 22), roadMat);
    eastRoad.position.set(-73, 0.03, -39.0);
    const westRoad = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.06, 22), roadMat);
    westRoad.position.set(-113, 0.03, -39.0);
    this.scene.add(southRoad, northRoad, eastRoad, westRoad);

    for (let dx = -110; dx <= -74; dx += 6) {
      for (const rz of [-30.0, -48.0]) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.07, 0.22), dashMat);
        dash.position.set(dx, 0.04, rz);
        this.scene.add(dash);
      }
    }

    // Perimeter Condominium Walls (clean white modern security walls, open East at z ∈ [-33.6, -26.4])
    const wallColor = '#f1f5f9';
    this.helpers.addStaticBox(cx, 0.85, -65.4, 34.4, 0.85, 0.22, wallColor);
    this.helpers.addStaticBox(cx, 0.85, -16.6, 34.4, 0.85, 0.22, wallColor);
    this.helpers.addStaticBox(-133.4, 0.85, cz, 0.22, 0.85, 24.4, wallColor);
    this.helpers.addStaticBox(-64.6, 0.85, -49.6, 0.22, 0.85, 15.8, wallColor);
    this.helpers.addStaticBox(-64.6, 0.85, -21.5, 0.22, 0.85, 4.9, wallColor);
  }

  private buildHouse(
    hx: number,
    hz: number,
    wallColor: string,
    roofColor: string,
    sofaColor: string,
    label: string,
    idSuffix: string
  ): void {
    // Walk-in Furnished House (10m wide x 4.4m tall x 8m deep, door facing South +Z)
    this.helpers.addHollowBuilding({
      x: hx,
      z: hz,
      hx: 5.0,
      height: 4.4,
      hz: 4.0,
      wallColor,
      floorColor: '#fef3c7',
      doorWidth: 2.4,
      doorHeight: 2.8,
      doorColor: '#92400e',
      doubleDoor: false
    });

    // Pitched Roof + Cute Chimney
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(7.2, 2.6, 4),
      new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.65 })
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.set(hx, 5.7, hz);
    roof.castShadow = true;
    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 1.8, 0.85),
      new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.85 })
    );
    chimney.position.set(hx + 2.5, 5.8, hz - 1.5);
    this.scene.add(roof, chimney);

    // Cozy Interior Furniture: Sittable Living Room Sofa (C), Coffee Table, TV & Bed!
    this.helpers.addStaticBox(hx - 2.2, 0.36, hz - 2.4, 1.4, 0.36, 0.55, sofaColor);
    this.helpers.addStaticBox(hx - 2.2, 0.28, hz - 0.8, 0.9, 0.28, 0.45, '#b45309');
    // Bed in East corner
    this.helpers.addStaticBox(hx + 2.4, 0.34, hz - 2.0, 1.25, 0.34, 1.45, '#e2e8f0');
    const blanket = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.14, 1.8),
      new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.8 })
    );
    blanket.position.set(hx + 2.4, 0.72, hz - 1.6);
    this.scene.add(blanket);

    this.seats.push({
      id: `condo-sofa-${idSuffix}`,
      kind: 'stool',
      label: `Sofá da ${label} 🏠`,
      actionHint: `Relaxando na sala da ${label}! | C ou Espaço: Levantar`,
      maxInteractDist: 2.8,
      dismountBoost: 5.0,
      getPose: (outPos, outQuat, outVel) => {
        outPos.set(hx - 2.2, 0.88, hz - 2.4);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0);
        outVel.set(0, 0, 0);
      }
    });
  }

  private buildFiveWalkInHouses(): void {
    // North Row of 3 Walk-in Houses (along z = -58, facing South street!)
    this.buildHouse(-81, -58, '#dbeafe', '#2563eb', '#1d4ed8', 'Casa Azul', 'blue');
    this.buildHouse(-97, -58, '#fce7f3', '#ec4899', '#db2777', 'Casa Rosa', 'pink');
    this.buildHouse(-113, -58, '#fef9c3', '#eab308', '#ca8a04', 'Casa Amarela', 'yellow');

    // South Row of 2 Walk-in Houses (along z = -22, facing South lawn)
    this.buildHouse(-84, -22, '#dcfce7', '#16a34a', '#15803d', 'Casa Verde', 'green');
    this.buildHouse(-104, -22, '#f3e8ff', '#9333ea', '#7e22ce', 'Casa Lavanda', 'purple');
  }

  private buildCondoApartmentTower(): void {
    // 3-Story Modern Condominium Apartment Building ("Torre Residencial") at (-124, 0, -39)
    const tx = -124;
    const tz = -39;

    // Walk-in Ground Floor Lobby!
    this.helpers.addHollowBuilding({
      x: tx,
      z: tz,
      hx: 6.0,
      height: 4.5,
      hz: 7.5,
      wallColor: '#f8fafc',
      floorColor: '#cbd5e1',
      doorWidth: 3.4,
      doorHeight: 3.0,
      doorColor: '#0284c7',
      doubleDoor: true
    });

    // Reception desk inside lobby
    this.helpers.addStaticBox(tx, 0.55, tz - 4.5, 2.4, 0.55, 0.65, '#1e3a8a');

    // 2nd & 3rd Residential Apartment Floors with Panoramic Glass Balconies!
    const towerMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.55 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      roughness: 0.15,
      metalness: 0.25,
      transparent: true,
      opacity: 0.6
    });

    for (let floor = 1; floor <= 2; floor++) {
      const fy = 4.5 + (floor - 1) * 4.2;
      const body = new THREE.Mesh(new THREE.BoxGeometry(12.0, 4.0, 15.0), towerMat);
      body.position.set(tx, fy + 2.0, tz);
      body.castShadow = true;
      const balcony = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.24, 13.6), trimMat);
      balcony.position.set(tx + 6.4, fy + 0.15, tz);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 13.4), glassMat);
      rail.position.set(tx + 7.0, fy + 0.72, tz);
      this.scene.add(body, balcony, rail);
    }

    // Modern Rooftop Crown
    const crown = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.7, 15.8), trimMat);
    crown.position.set(tx, 13.1, tz);
    crown.castShadow = true;
    this.scene.add(crown);
  }

  private buildLeisurePlazaAndNeighbors(): void {
    // Central Condominium Leisure Area (-93, 0, -39): Pool, Fountain, Umbrellas, Trees & Neighbors!
    const px = -93;
    const pz = -39;

    // Condominium Swimming Pool
    const poolRim = new THREE.Mesh(
      new THREE.BoxGeometry(12.5, 0.18, 7.5),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5 })
    );
    poolRim.position.set(px - 3.5, 0.09, pz);
    const poolWater = new THREE.Mesh(
      new THREE.BoxGeometry(11.3, 0.2, 6.3),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.18, transparent: true, opacity: 0.88 })
    );
    poolWater.position.set(px - 3.5, 0.11, pz);
    this.scene.add(poolRim, poolWater);

    // 2 Colorful Poolside Umbrellas + 2 Sittable Plaza Benches (C)!
    const umbColors = ['#ef4444', '#facc15'];
    for (let i = 0; i < 2; i++) {
      const ux = px + 6.5;
      const uz = pz - 2.4 + i * 4.8;
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 2.5, 6),
        new THREE.MeshStandardMaterial({ color: '#f8fafc' })
      );
      pole.position.set(ux, 1.25, uz);
      const top = new THREE.Mesh(
        new THREE.ConeGeometry(1.6, 0.65, 8),
        new THREE.MeshStandardMaterial({ color: umbColors[i], roughness: 0.5 })
      );
      top.position.set(ux, 2.55, uz);
      this.scene.add(pole, top);

      this.helpers.addStaticBox(ux + 1.8, 0.32, uz, 0.45, 0.32, 1.2, '#92400e');
      this.seats.push({
        id: `condo-plaza-bench-${i}`,
        kind: 'stool',
        label: 'Banco da Pracinha do Condomínio 🏘️',
        actionHint: 'Curtindo a pracinha do condomínio! | C ou Espaço: Levantar',
        maxInteractDist: 2.8,
        dismountBoost: 5.0,
        getPose: (outPos, outQuat, outVel) => {
          outPos.set(ux + 1.8, 0.84, uz);
          outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
          outVel.set(0, 0, 0);
        }
      });
    }

    // Trees lining the Condo streets
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.8 });
    for (const [tx, tz] of [
      [-70, -56],
      [-70, -22],
      [-128, -56],
      [-128, -22],
      [-108, -39]
    ]) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 3.0, 8), trunkMat);
      trunk.position.set(tx, 1.5, tz);
      const crown = new THREE.Mesh(new THREE.SphereGeometry(1.75, 10, 8), leafMat);
      crown.position.set(tx, 3.8, tz);
      this.scene.add(trunk, crown);
    }

    // 10 Friendly Neighbors waving around the Condominium!
    const shirts = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#ec4899', '#8b5cf6'];
    const spots: [number, number][] = [
      [-68.2, -27.5], // Gatehouse security guard!
      [-80, -51],
      [-96, -51],
      [-112, -51],
      [-84, -27],
      [-104, -27],
      [-116, -38],
      [-88, -35],
      [-98, -43],
      [-76, -39]
    ];
    spots.forEach(([nx, nz], i) => {
      const g = new THREE.Group();
      g.position.set(nx, 0, nz);
      g.rotation.y = (i * 1.4) % (Math.PI * 2);
      const sMat = new THREE.MeshStandardMaterial({ color: i === 0 ? '#1e3a8a' : shirts[i % shirts.length] });
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.76, 0.36), sMat);
      torso.position.y = 0.94;
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.27, 10, 8),
        new THREE.MeshStandardMaterial({ color: '#fde68a' })
      );
      head.position.y = 1.55;
      for (const s of [-0.13, 0.13]) {
        const leg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, 0.56, 8),
          new THREE.MeshStandardMaterial({ color: '#1e293b' })
        );
        leg.position.set(s, 0.28, 0);
        g.add(leg);
      }
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.52, 6), sMat);
      arm.position.set(0.35, 1.15, 0);
      arm.rotation.z = 0.8;
      g.add(torso, head, arm);
      this.scene.add(g);
      this.neighbors.push({ group: g, phase: i * 0.9, arm });
    });
  }

  public update(dt: number): void {
    this.elapsed += dt;
    // Security barrier lifts smoothly up and down welcoming residents!
    if (this.gateArm) {
      const openWave = Math.sin(this.elapsed * 0.85) * 0.5 + 0.5;
      this.gateArm.rotation.x = openWave * 1.25;
    }
    for (const n of this.neighbors) {
      n.group.position.y = Math.abs(Math.sin(this.elapsed * 2.6 + n.phase)) * 0.05;
      n.arm.rotation.z = 0.8 + Math.sin(this.elapsed * 3.4 + n.phase) * 0.35;
    }
  }
}
