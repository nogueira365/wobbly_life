import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat } from './types';
import { COLLISION_GROUP_WORLD, WobblyCharacter, makeCollisionGroups } from './WobblyCharacter';

interface EgyptCoin {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  respawnTimer: number;
}

/**
 * Builds Bridge 5->6 (x = 297..315) and Island 6 — "🏜️ Ilha do Egito — Pirâmide Gigante & Faraó" (center x = 340, z = 0):
 * - Giant 19.5m Walk-in Great Pyramid with grand torch-lit entrance corridor & Golden Treasure Chamber inside!
 * - Inside Pyramid: Golden Sarcophagus, Treasure Chests, 6 Collectible Gold Coins (+20 each), and Sittable Pharaoh Throne!
 * - Giant Animated Pharaoh (~9.5m tall!) with blue-and-gold Nemes headdress, cobra uraeus & swaying golden staff!
 * - Desert Oasis with palm trees & golden obelisks!
 */
export class EgyptIsland {
  public readonly centerX = 340;
  public readonly centerZ = 0;
  public readonly seats: RideSeat[] = [];

  private pharaohHead!: THREE.Group;
  private pharaohRightArm!: THREE.Group;
  private pharaohLeftArm!: THREE.Group;
  private pharaohGroup!: THREE.Group;
  private flames: THREE.Mesh[] = [];
  private coins: EgyptCoin[] = [];
  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager,
    private readonly helpers: WorldBuilderHelpers
  ) {
    this.buildEgyptBridge();
    this.buildEgyptIslandBase();
    this.buildGiantWalkInPyramid();
    this.buildGiantPharaoh();
    this.buildDesertOasisAndObelisks();
  }

  private buildEgyptBridge(): void {
    // Sandstone & Gold Bridge connecting Island 5 (x = 297) to Island 6 (x = 315)
    const deckColor = '#e6c280';
    const trimColor = '#c29b54';

    this.helpers.addStaticBox(
      299.5,
      0.26,
      0,
      3.15,
      0.16,
      2.65,
      deckColor,
      new THREE.Euler(0, 0, 0.085),
      0.95
    );
    this.helpers.addStaticBox(306.0, 0.52, 0, 3.65, 0.16, 2.65, deckColor, undefined, 0.95);
    this.helpers.addStaticBox(
      312.5,
      0.26,
      0,
      3.15,
      0.16,
      2.65,
      deckColor,
      new THREE.Euler(0, 0, -0.085),
      0.95
    );

    const stoneMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.85 });
    for (let x = 297.4; x <= 314.6; x += 0.95) {
      const distFromMid = Math.abs(x - 306);
      const y = distFromMid < 3.5 ? 0.69 : Math.max(0.14, 0.69 - (distFromMid - 3.5) * 0.085);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 5.1), stoneMat);
      slab.position.set(x, y, 0);
      slab.receiveShadow = true;
      this.scene.add(slab);
    }

    for (const side of [-2.55, 2.55]) {
      this.helpers.addStaticBox(306.0, 1.05, side, 9.2, 0.42, 0.14, '#d97706');
      for (const px of [298.5, 303.5, 308.5, 313.5]) {
        const pillar = new THREE.Mesh(
          new THREE.BoxGeometry(0.45, 3.6, 0.45),
          new THREE.MeshStandardMaterial({ color: '#d4a373', roughness: 0.85 })
        );
        pillar.position.set(px, -1.1, side);
        pillar.castShadow = true;
        this.scene.add(pillar);
      }
    }

    // Twin Golden Obelisk Towers on the Egypt Bridge!
    const obeliskMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.4, metalness: 0.35 });
    const tipMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.2, metalness: 0.7 });
    for (const tx of [301.5, 310.5]) {
      for (const tz of [-2.6, 2.6]) {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 5.2, 4), obeliskMat);
        shaft.position.set(tx, 2.6, tz);
        shaft.rotation.y = Math.PI / 4;
        shaft.castShadow = true;
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.65, 4), tipMat);
        tip.position.set(tx, 5.5, tz);
        tip.rotation.y = Math.PI / 4;
        this.scene.add(shaft, tip);
      }
    }
  }

  private buildEgyptIslandBase(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    // Golden Desert Island 6 ground (50m x 50m -> x: 315..365, z: -25..25)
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

    const desertMesh = new THREE.Mesh(
      new THREE.BoxGeometry(50, 2, 50),
      new THREE.MeshStandardMaterial({ color: '#f3d082', roughness: 0.92 })
    );
    desertMesh.position.set(cx, -1, cz);
    desertMesh.receiveShadow = true;
    this.scene.add(desertMesh);

    const collarMesh = new THREE.Mesh(
      new THREE.BoxGeometry(56, 1.4, 56),
      new THREE.MeshStandardMaterial({ color: '#e6be6c', roughness: 0.94 })
    );
    collarMesh.position.set(cx, -1.55, cz);
    collarMesh.receiveShadow = true;
    this.scene.add(collarMesh);

    // Sandstone ceremonial avenue leading straight from the bridge to the Pyramid entrance!
    const avenue = new THREE.Mesh(
      new THREE.BoxGeometry(22, 0.06, 5.0),
      new THREE.MeshStandardMaterial({ color: '#d4a373', roughness: 0.85 })
    );
    avenue.position.set(325, 0.02, -1.5);
    avenue.receiveShadow = true;
    this.scene.add(avenue);

    // Perimeter sandstone fences (open West gateway at x = 315.6, z ∈ [-3.2, 3.2])
    const fenceColor = '#d4a373';
    const postColor = '#b45309';
    const minX = cx - 24.4;
    const maxX = cx + 24.4;
    const minZ = -24.4;
    const maxZ = 24.4;

    // North fence split around Monster Island gateway (x ∈ [320.5, 327.5])!
    this.helpers.addStaticBox(318.0, 0.65, minZ, 2.5, 0.14, 0.1, fenceColor);
    this.helpers.addStaticBox(346.0, 0.65, minZ, 18.4, 0.14, 0.1, fenceColor);
    this.helpers.addStaticBox(cx, 0.65, maxZ, 24.4, 0.14, 0.1, fenceColor);
    // East fence split around Flower Bridge gateway (z = -24.4..-3.2 and z = 3.2..24.4)
    this.helpers.addStaticBox(maxX, 0.65, -13.8, 0.1, 0.14, 10.6, fenceColor);
    this.helpers.addStaticBox(maxX, 0.65, 13.8, 0.1, 0.14, 10.6, fenceColor);
    this.helpers.addStaticBox(minX, 0.65, -13.8, 0.1, 0.14, 10.6, fenceColor);
    this.helpers.addStaticBox(minX, 0.65, 13.8, 0.1, 0.14, 10.6, fenceColor);

    const monsterPath = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.06, 23),
      new THREE.MeshStandardMaterial({ color: '#4c1d95', roughness: 0.9 })
    );
    monsterPath.position.set(324, 0.025, -13.0);
    this.scene.add(monsterPath);

    for (let i = -22; i <= 22; i += 4) {
      if (cx + i < 320.5 || cx + i > 327.5) {
        this.helpers.addStaticBox(cx + i, 0.55, minZ, 0.16, 0.55, 0.16, postColor);
      }
      this.helpers.addStaticBox(cx + i, 0.55, maxZ, 0.16, 0.55, 0.16, postColor);
      if (Math.abs(i) >= 4) {
        this.helpers.addStaticBox(maxX, 0.55, i, 0.16, 0.55, 0.16, postColor);
        this.helpers.addStaticBox(minX, 0.55, i, 0.16, 0.55, 0.16, postColor);
      }
    }
  }

  private addTorchBrazier(x: number, y: number, z: number): void {
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.25, 0.9, 10),
      new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.5, metalness: 0.3 })
    );
    bowl.position.set(x, y + 0.45, z);
    bowl.castShadow = true;
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.85, 7),
      new THREE.MeshStandardMaterial({
        color: '#f97316',
        emissive: '#ff5500',
        emissiveIntensity: 1.5
      })
    );
    flame.position.set(x, y + 1.25, z);
    this.scene.add(bowl, flame);
    this.flames.push(flame);
  }

  private buildGiantWalkInPyramid(): void {
    // MASSIVE 19.5m-tall Walk-in Great Pyramid at (347, 0, -4)!
    // Base: 24m x 24m (x: 335..359, z: -16..+8)
    // Interior Treasure Chamber: 14m x 14m x 5.8m (x: 340..354, z: -11..+3)
    // Open Grand Entrance facing West (-X) at x = 335..340, z ∈ [-6.2, -1.8]!
    const px = 347;
    const pz = -4;
    const sand1 = '#e5b869';
    const sand2 = '#d4a359';

    // 1. Hollow lower pyramid walls (height 5.8m) forming the grand walk-in chamber!
    // East back wall (x = 354..359 -> cx = 356.5, hx = 2.5)
    this.helpers.addStaticBox(px + 9.5, 2.9, pz, 2.5, 2.9, 12.0, sand1);
    // North wall (z = -16..-11 -> cz = -13.5, hz = 2.5)
    this.helpers.addStaticBox(px, 2.9, pz - 9.5, 12.0, 2.9, 2.5, sand1);
    // South wall (z = +3..+8 -> cz = +5.5, hz = 2.5)
    this.helpers.addStaticBox(px, 2.9, pz + 9.5, 12.0, 2.9, 2.5, sand1);

    // West front wall (x = 335..340 -> cx = 337.5, hx = 2.5), SPLIT cleanly around the 4.4m wide entrance at z = pz!
    // North half of West front wall (z: -16 .. -6.2 -> span 9.8, cz = -11.1)
    this.helpers.addStaticBox(px - 9.5, 2.9, pz - 7.1, 2.5, 2.9, 4.9, sand1);
    // South half of West front wall (z: -1.8 .. +8 -> span 9.8, cz = +3.1)
    this.helpers.addStaticBox(px - 9.5, 2.9, pz + 7.1, 2.5, 2.9, 4.9, sand1);
    // Lintel above the 3.8m tall entrance doorway (y: 3.8 .. 5.8)
    this.helpers.addStaticBox(px - 9.5, 4.8, pz, 2.5, 1.0, 2.3, sand2);

    // Golden Egyptian entrance portal trim & flaming braziers!
    const goldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.25, metalness: 0.65 });
    const blueMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.35 });
    const lintelTrim = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.55, 5.2), goldMat);
    lintelTrim.position.set(px - 12.05, 3.9, pz);
    this.scene.add(lintelTrim);

    this.addTorchBrazier(px - 12.8, 0, pz - 2.9);
    this.addTorchBrazier(px - 12.8, 0, pz + 2.9);

    // 2. Ceiling slab & Stepped Giant Pyramid Tiers rising from y = 5.8m all the way to y = 19.5m!
    this.helpers.addStaticBox(px, 6.1, pz, 10.5, 0.35, 10.5, sand2);
    const tierHeights = [
      { y: 7.4, h: 2.2, half: 9.2, col: sand1 },
      { y: 9.6, h: 2.2, half: 7.4, col: sand2 },
      { y: 11.8, h: 2.2, half: 5.6, col: sand1 },
      { y: 14.0, h: 2.2, half: 3.9, col: sand2 },
      { y: 16.0, h: 2.0, half: 2.3, col: sand1 }
    ];
    for (const t of tierHeights) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(t.half * 2, t.h, t.half * 2),
        new THREE.MeshStandardMaterial({ color: t.col, roughness: 0.85 })
      );
      mesh.position.set(px, t.y, pz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    }

    // Gleaming Golden Capstone (Piramídio de Ouro) at the summit (y = 17..19.8m)!
    const capstone = new THREE.Mesh(new THREE.ConeGeometry(2.8, 2.8, 4), goldMat);
    capstone.position.set(px, 18.4, pz);
    capstone.rotation.y = Math.PI / 4;
    capstone.castShadow = true;
    this.scene.add(capstone);

    // 3. --- INSIDE THE PYRAMID TREASURE CHAMBER ---
    // Royal golden sandstone floor
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(14.2, 0.08, 14.2),
      new THREE.MeshStandardMaterial({ color: '#c29b54', roughness: 0.78 })
    );
    floor.position.set(px, 0.04, pz);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // 4 corner braziers (interior illuminated by roving playerFillLight!)

    for (const sx of [-5.6, 5.6]) {
      for (const sz of [-5.6, 5.6]) {
        this.addTorchBrazier(px + sx, 0, pz + sz);
      }
    }

    // Raised Dais & Golden Pharaoh Sarcophagus in the center-east of the chamber!
    this.helpers.addStaticBox(px + 2.8, 0.35, pz, 2.2, 0.35, 3.2, '#b45309');
    const sarcophagus = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.95, 3.4), goldMat);
    sarcophagus.position.set(px + 2.8, 1.15, pz);
    sarcophagus.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.25, 3.45), blueMat);
    stripe.position.set(px + 2.8, 1.35, pz);
    this.scene.add(sarcophagus, stripe);

    // Sittable Golden Pharaoh Throne inside the Pyramid (North side of chamber)!
    const throneX = px;
    const throneZ = pz - 5.2;
    this.helpers.addStaticBox(throneX, 0.4, throneZ, 0.95, 0.4, 0.8, '#fbbf24');
    this.helpers.addStaticBox(throneX, 1.4, throneZ - 0.65, 0.95, 1.0, 0.18, '#d97706');
    this.seats.push({
      id: 'pyramid-pharaoh-throne',
      kind: 'stool',
      label: 'Trono do Faraó 👑',
      actionHint: 'Você é o Faraó da Pirâmide! | C ou Espaço: Levantar',
      maxInteractDist: 2.9,
      dismountBoost: 6.0,
      getPose: (outPos, outQuat, outVel) => {
        outPos.set(throneX, 1.02, throneZ + 0.08);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
        outVel.set(0, 0, 0);
      }
    });

    // Piles of Golden Treasure Bars & 6 Collectible Gold Coins (+20 each!) inside the chamber!
    const coinGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.1, 16);
    coinGeo.rotateX(Math.PI / 2);
    const coinCoords = [
      [px - 2.5, pz - 2.5],
      [px - 2.5, pz + 2.5],
      [px + 0.5, pz - 2.8],
      [px + 0.5, pz + 2.8],
      [px + 3.2, pz - 4.2],
      [px + 3.2, pz + 4.2]
    ];
    for (const [cx, cz] of coinCoords) {
      const goldPile = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.45, 7), goldMat);
      goldPile.position.set(cx, 0.22, cz);
      this.scene.add(goldPile);

      const coin = new THREE.Mesh(coinGeo, goldMat);
      coin.position.set(cx, 1.05, cz);
      this.scene.add(coin);
      this.coins.push({ mesh: coin, pos: new THREE.Vector3(cx, 1.05, cz), respawnTimer: 0 });
    }
  }

  private buildGiantPharaoh(): void {
    // TOWERING 9.5m-tall Animated GIANT PHARAOH guarding the Pyramid Plaza at (330, 0, 12.5)!
    const fx = 330;
    const fz = 12.5;

    // Solid base collider around Giant Pharaoh's feet
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(fx, 3.2, fz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(3.2, 2.2).setCollisionGroups(
        makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)
      ),
      body
    );

    this.pharaohGroup = new THREE.Group();
    this.pharaohGroup.position.set(fx, 0, fz);
    this.pharaohGroup.rotation.y = 0.65; // face toward the bridge & pyramid entrance!

    const skinMat = new THREE.MeshStandardMaterial({ color: '#c68642', roughness: 0.55 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.28, metalness: 0.65 });
    const lapisMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.35, metalness: 0.25 });
    const glowEyeMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#f59e0b',
      emissiveIntensity: 1.2
    });

    // Giant Feet & Sandals
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 3.0, 12), skinMat);
      leg.position.set(side * 0.95, 1.5, 0);
      leg.castShadow = true;
      const sandal = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.28, 1.85), goldMat);
      sandal.position.set(side * 0.95, 0.14, -0.25);
      this.pharaohGroup.add(leg, sandal);
    }

    // White & Gold Royal Pharaoh Shendyt (Kilt) + Muscular Golden-Collared Torso!
    const kilt = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.85, 2.2, 14), whiteMat);
    kilt.position.y = 3.2;
    kilt.castShadow = true;
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.62, 0.45, 14), goldMat);
    belt.position.y = 4.25;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.5, 1.7), skinMat);
    torso.position.y = 5.45;
    torso.castShadow = true;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.05, 0.55, 14), goldMat);
    collar.position.y = 6.55;
    const collarBlue = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.95, 0.2, 14), lapisMat);
    collarBlue.position.y = 6.55;
    this.pharaohGroup.add(kilt, belt, torso, collar, collarBlue);

    // Giant Head + Iconic Blue & Gold Striped Nemes Headdress + Golden Cobra Uraeus + Beard!
    this.pharaohHead = new THREE.Group();
    this.pharaohHead.position.set(0, 7.65, 0);

    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.8, 1.65), skinMat);
    headMesh.castShadow = true;
    this.pharaohHead.add(headMesh);

    // Glowing royal eyes + ceremonial golden beard
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), glowEyeMat);
      eye.position.set(side * 0.45, 0.15, -0.84);
      this.pharaohHead.add(eye);
    }
    const beard = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.95, 8), goldMat);
    beard.position.set(0, -1.2, -0.58);
    this.pharaohHead.add(beard);

    // Nemes Headdress Crown & Wide Striped Side Flaps!
    const nemesTop = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.85, 2.05), lapisMat);
    nemesTop.position.set(0, 0.85, 0.15);
    nemesTop.castShadow = true;
    const nemesStripe = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.28, 2.1), goldMat);
    nemesStripe.position.set(0, 0.9, 0.15);
    this.pharaohHead.add(nemesTop, nemesStripe);

    for (const side of [-1, 1]) {
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.35, 1.15), goldMat);
      flap.position.set(side * 1.25, -0.15, -0.05);
      flap.rotation.z = -side * 0.16;
      flap.castShadow = true;
      const flapStripe = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.35, 1.18), lapisMat);
      flapStripe.position.set(side * 1.25, -0.25, -0.05);
      flapStripe.rotation.z = -side * 0.16;
      this.pharaohHead.add(flap, flapStripe);
    }

    // Golden Cobra Uraeus on forehead!
    const cobra = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.72, 6), goldMat);
    cobra.position.set(0, 1.05, -0.95);
    this.pharaohHead.add(cobra);

    this.pharaohGroup.add(this.pharaohHead);

    // Giant Left Arm
    this.pharaohLeftArm = new THREE.Group();
    this.pharaohLeftArm.position.set(-1.95, 6.25, 0);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.78, 2.8, 0.78), skinMat);
    armL.position.y = -1.2;
    armL.castShadow = true;
    this.pharaohLeftArm.add(armL);
    this.pharaohGroup.add(this.pharaohLeftArm);

    // Giant Right Arm holding the towering Golden Pharaoh Crook Staff!
    this.pharaohRightArm = new THREE.Group();
    this.pharaohRightArm.position.set(1.95, 6.25, 0);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.78, 2.8, 0.78), skinMat);
    armR.position.y = -1.2;
    armR.castShadow = true;
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 7.6, 10), goldMat);
    staff.position.set(0.1, -1.6, -0.55);
    const crook = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.14, 8, 16, Math.PI * 1.3), goldMat);
    crook.position.set(0.1, 2.45, -0.55);
    this.pharaohRightArm.add(armR, staff, crook);
    this.pharaohGroup.add(this.pharaohRightArm);

    this.scene.add(this.pharaohGroup);
  }

  private buildDesertOasisAndObelisks(): void {
    // Desert Oasis Lagoon on North-West of Egypt Island (x = 325, z = -15.5)
    const ox = 325;
    const oz = -15.5;
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(4.8, 5.0, 0.12, 24),
      new THREE.MeshStandardMaterial({
        color: '#22d3ee',
        roughness: 0.18,
        transparent: true,
        opacity: 0.88
      })
    );
    water.position.set(ox, 0.07, oz);
    this.scene.add(water);

    // Oasis Palm Trees
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.85 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.7 });
    const palms = [
      [ox - 4.5, oz - 2.5],
      [ox + 4.4, oz - 3.0],
      [ox - 4.0, oz + 3.5]
    ];
    for (const [px, pz] of palms) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 4.0, 8), trunkMat);
      trunk.position.set(px, 2.0, pz);
      trunk.castShadow = true;
      this.scene.add(trunk);
      for (let f = 0; f < 5; f++) {
        const a = (f / 5) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 2.2), leafMat);
        frond.position.set(px + Math.sin(a) * 1.0, 3.9, pz + Math.cos(a) * 1.0);
        frond.rotation.y = a;
        frond.rotation.x = 0.32;
        this.scene.add(frond);
      }
    }
  }

  public update(
    dt: number,
    character: WobblyCharacter,
    onCollectCoin: (amount: number) => void
  ): void {
    this.elapsed += dt;
    const charPos = character.getPosition();

    // 1. Animate Giant Pharaoh gently breathing, swaying golden staff & looking around!
    if (this.pharaohHead) {
      this.pharaohHead.rotation.y = Math.sin(this.elapsed * 0.9) * 0.25;
      this.pharaohRightArm.rotation.x = -0.35 + Math.sin(this.elapsed * 1.6) * 0.14;
      this.pharaohLeftArm.rotation.z = 0.12 + Math.sin(this.elapsed * 1.4) * 0.08;
    }

    // 2. Flicker pyramid braziers
    this.flames.forEach((f, i) => {
      f.scale.set(1, 0.85 + Math.sin(this.elapsed * 10 + i * 1.3) * 0.25, 1);
      f.rotation.y += dt * 3;
    });

    // 3. Collectible Golden Treasure Coins inside the Pyramid!
    for (const c of this.coins) {
      if (c.respawnTimer > 0) {
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) c.mesh.visible = true;
        continue;
      }
      c.mesh.rotation.y += dt * 3.0;
      c.mesh.position.y = 1.05 + Math.sin(this.elapsed * 3.2 + c.pos.x) * 0.14;

      if (Math.hypot(charPos.x - c.pos.x, charPos.z - c.pos.z) < 1.35) {
        c.mesh.visible = false;
        c.respawnTimer = 25;
        this.audio.playBuy();
        onCollectCoin(20);
      }
    }
  }
}
