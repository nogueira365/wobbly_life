import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat, ShopItem } from './types';
import { COLLISION_GROUP_WORLD, WobblyCharacter, makeCollisionGroups } from './WobblyCharacter';

interface Swimmer {
  group: THREE.Group;
  tail: THREE.Object3D;
  radiusX: number;
  radiusZ: number;
  baseY: number;
  bobAmp: number;
  speed: number;
  phase: number;
  dir: number;
  tailSpeed: number;
}

interface CollectibleCoin {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  respawnTimer: number;
}

/**
 * Builds "Wobbly Shopping & Aquário Gigante" connected to the North edge of Island 1 (x ∈ [-20, 20], z ∈ [-54, -25]):
 * - Grand walk-in Shopping Mall with marble floor, skylight lighting, and rooftop 3D Shopping Bag sign
 * - Giant Panoramic Glass Aquarium with 2 animated Sharks, 12 colorful Tropical Fish, corals, seaweed & bubbles!
 * - 4 Interactive Shop Stalls where players buy food, toys, hats & live pets with Wobbly Coins (B key)!
 * - Collectible spinning golden coins around the plaza & sittable Aquarium viewing benches (C key)!
 */
export class ShoppingMall {
  public readonly seats: RideSeat[] = [];
  public readonly shopItems: ShopItem[] = [];

  private readonly aquariumCenter = new THREE.Vector3(0, 3.1, -45.5);
  private swimmers: Swimmer[] = [];
  private bubbles: { mesh: THREE.Mesh; speed: number; baseX: number; baseZ: number }[] = [];
  private seaweeds: { mesh: THREE.Mesh; phase: number }[] = [];
  private coins: CollectibleCoin[] = [];
  private bagSign!: THREE.Group;
  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager,
    private readonly helpers: WorldBuilderHelpers
  ) {
    this.buildMallIslandBase();
    this.buildMallBuilding();
    this.buildGiantAquarium();
    this.buildShopStalls();
    this.buildViewingBenches();
    this.buildCollectibleCoins();
  }

  private buildMallIslandBase(): void {
    // Solid paved Shopping Mall Plaza extending North from Island 1 (x: -20..20, z: -54..-25)
    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(0, -1.0, -39.5)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(20.2, 1.0, 14.8)
        .setFriction(0.85)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const plazaMesh = new THREE.Mesh(
      new THREE.BoxGeometry(40.4, 2.0, 29.6),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.78 })
    );
    plazaMesh.position.set(0, -1.0, -39.5);
    plazaMesh.receiveShadow = true;
    this.scene.add(plazaMesh);

    // Warm red carpet walkway leading straight into the Mall entrance!
    const carpet = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 0.05, 9.0),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.85 })
    );
    carpet.position.set(0, 0.03, -28.5);
    carpet.receiveShadow = true;
    this.scene.add(carpet);

    // Golden Mall Entrance Arch at z = -25.4
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.4 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.3, metalness: 0.45 });
    for (const xSign of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 4.8, 12), pillarMat);
      col.position.set(xSign * 4.2, 2.4, -25.4);
      col.castShadow = true;
      this.scene.add(col);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 10), goldMat);
      orb.position.set(xSign * 4.2, 5.0, -25.4);
      this.scene.add(orb);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.9, 0.48), goldMat);
    header.position.set(0, 4.75, -25.4);
    header.castShadow = true;
    this.scene.add(header);

    // Both West (Mansion) and East (Chocolate Factory) plazas are open driveways!
  }

  private buildMallBuilding(): void {
    // Huge walk-in Shopping Mall: 35m wide (hx=17.5), 21m deep (hz=10.5), 7.4m tall!
    const mx = 0;
    const mz = -42.5;

    this.helpers.addHollowBuilding({
      x: mx,
      z: mz,
      hx: 17.5,
      height: 7.4,
      hz: 10.5,
      wallColor: '#f8fafc',
      floorColor: '#fef9c3',
      doorOffsetX: 0,
      doorWidth: 5.4,
      doorHeight: 3.8,
      doorColor: '#0284c7',
      doubleDoor: true
    });

    // Colorful mall roof trim & facade banners
    this.helpers.addStaticBox(mx, 7.65, mz, 17.9, 0.38, 10.9, '#3b82f6');
    const accentBand = new THREE.Mesh(
      new THREE.BoxGeometry(35.4, 0.65, 0.25),
      new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.35, metalness: 0.3 })
    );
    accentBand.position.set(mx, 5.4, mz + 10.58);
    this.scene.add(accentBand);

    // Big bright front storefront display windows
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#bae6fd',
      emissive: '#38bdf8',
      emissiveIntensity: 0.22,
      roughness: 0.15
    });
    for (const wx of [-10.5, 10.5]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(8.5, 3.2, 0.16), glassMat);
      win.position.set(wx, 2.2, mz + 10.52);
      this.scene.add(win);
    }

    // Interior lighting handled by roving playerFillLight for fast WebGL performance!

    // Giant spinning 3D Shopping Bag sign on the roof!
    this.bagSign = new THREE.Group();
    this.bagSign.position.set(mx, 9.8, mz + 8.5);
    const bagBody = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 2.8, 1.1),
      new THREE.MeshStandardMaterial({ color: '#ff595e', roughness: 0.4 })
    );
    bagBody.castShadow = true;
    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.75, 0.14, 10, 20, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.35 })
    );
    handle.position.y = 1.4;
    this.bagSign.add(bagBody, handle);
    this.scene.add(this.bagSign);
  }

  private buildGiantAquarium(): void {
    // MASSIVE Centerpiece Aquarium (12.4m wide x 5.0m tall x 5.2m deep) at (0, 3.1, -45.5)!
    const { x, z } = this.aquariumCenter;
    const width = 12.4;
    const height = 5.0;
    const depth = 5.2;

    // Solid granite aquarium base & top cap (also keeps players outside the glass cleanly!)
    this.helpers.addStaticBox(x, 0.35, z, width * 0.5 + 0.2, 0.35, depth * 0.5 + 0.2, '#1e293b');
    this.helpers.addStaticBox(x, 5.95, z, width * 0.5 + 0.2, 0.25, depth * 0.5 + 0.2, '#1e293b');

    // Invisible solid collider for the glass tank so players & balls bounce off the glass!
    const tankBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(x, 3.15, z)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(width * 0.5, height * 0.5, depth * 0.5).setCollisionGroups(
        makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)
      ),
      tankBody
    );

    // Translucent glowing ocean-blue glass water volume
    const waterMesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      new THREE.MeshStandardMaterial({
        color: '#0284c7',
        emissive: '#0369a1',
        emissiveIntensity: 0.28,
        roughness: 0.1,
        metalness: 0.1,
        transparent: true,
        opacity: 0.34,
        depthWrite: false
      })
    );
    waterMesh.position.set(x, 3.15, z);
    this.scene.add(waterMesh);

    // Metallic frame pillars on the 4 aquarium corners
    const frameMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.5, roughness: 0.35 });
    for (const sx of [-width * 0.5, width * 0.5]) {
      for (const sz of [-depth * 0.5, depth * 0.5]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, height + 0.4, 0.24), frameMat);
        post.position.set(x + sx, 3.15, z + sz);
        this.scene.add(post);
      }
    }

    // Emissive aquarium glow (no extra PointLight needed!)

    // Sandy seabed inside tank + colorful coral reefs + swaying seaweed!
    const sand = new THREE.Mesh(
      new THREE.BoxGeometry(width - 0.3, 0.22, depth - 0.3),
      new THREE.MeshStandardMaterial({ color: '#f5d57a', roughness: 0.9 })
    );
    sand.position.set(x, 0.78, z);
    this.scene.add(sand);

    const coralColors = ['#ff595e', '#ff70a6', '#9b5de5', '#ff924c', '#ffd93b'];
    const coralCoords = [
      [-4.2, -1.2],
      [-2.0, 0.8],
      [0.4, -1.0],
      [2.8, 0.9],
      [4.5, -0.8]
    ];
    coralCoords.forEach(([cxOff, czOff], i) => {
      const coral = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.55 + (i % 2) * 0.2, 0),
        new THREE.MeshStandardMaterial({
          color: coralColors[i % coralColors.length],
          roughness: 0.65,
          flatShading: true
        })
      );
      coral.position.set(x + cxOff, 1.15, z + czOff);
      this.scene.add(coral);
    });

    const weedMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.7 });
    for (let i = 0; i < 10; i++) {
      const h = 1.1 + (i % 3) * 0.55;
      const weed = new THREE.Mesh(new THREE.BoxGeometry(0.14, h, 0.08), weedMat);
      const wx = x - 5.0 + i * 1.1;
      const wz = z + ((i % 2) * 2 - 1) * 1.4;
      weed.position.set(wx, 0.88 + h * 0.5, wz);
      this.scene.add(weed);
      this.seaweeds.push({ mesh: weed, phase: i * 0.7 });
    }

    // Rising translucent air bubbles!
    const bubbleMat = new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.65,
      roughness: 0.1
    });
    for (let i = 0; i < 16; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.06 + (i % 3) * 0.03, 8, 8), bubbleMat);
      const bx = x + (Math.random() - 0.5) * 10.2;
      const bz = z + (Math.random() - 0.5) * 3.6;
      b.position.set(bx, 1.0 + Math.random() * 4.2, bz);
      this.scene.add(b);
      this.bubbles.push({ mesh: b, speed: 0.7 + Math.random() * 0.7, baseX: bx, baseZ: bz });
    }

    // --- 2 ANIMATED SHARKS (TUBARÕES!) ---
    this.spawnShark(4.1, 1.35, 3.9, 0.45, 0, 1);
    this.spawnShark(3.6, 1.2, 2.55, 0.52, Math.PI, -1);

    // --- 12 COLORFUL TROPICAL FISH (PEIXES!) ---
    const fishColors = [
      ['#f97316', '#ffffff'], // Clownfish
      ['#2563eb', '#fde047'], // Blue Tang
      ['#fde047', '#ffffff'], // Yellow Tang
      ['#ec4899', '#fbcfe8'], // Pink Reef Fish
      ['#2ec4b6', '#ffd93b'], // Turquoise Fish
      ['#ef4444', '#ffffff']  // Coral Fish
    ];
    for (let i = 0; i < 12; i++) {
      const [mainCol, stripeCol] = fishColors[i % fishColors.length];
      this.spawnFish(
        mainCol,
        stripeCol,
        2.4 + (i % 4) * 0.75,
        0.9 + (i % 3) * 0.35,
        1.55 + (i % 5) * 0.72,
        0.65 + (i % 3) * 0.22,
        i * 0.85,
        i % 2 === 0 ? 1 : -1
      );
    }
  }

  private spawnShark(
    radiusX: number,
    radiusZ: number,
    baseY: number,
    speed: number,
    phase: number,
    dir: number
  ): void {
    const group = new THREE.Group();
    const topMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.38 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.45 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.15 });

    // Sleek torpedo shark body (facing -Z!)
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), topMat);
    body.scale.set(0.82, 0.78, 2.55);
    group.add(body);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 10), bellyMat);
    belly.scale.set(0.78, 0.55, 2.1);
    belly.position.set(0, -0.14, -0.05);
    group.add(belly);

    // Iconic tall dorsal fin!
    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.62, 4), topMat);
    dorsal.scale.set(0.35, 1, 1.3);
    dorsal.position.set(0, 0.48, 0.05);
    dorsal.rotation.x = 0.25;
    group.add(dorsal);

    // Side pectoral fins & fierce eyes
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.06, 0.32), topMat);
      fin.position.set(side * 0.46, -0.1, -0.18);
      fin.rotation.z = -side * 0.25;
      fin.rotation.y = side * 0.35;
      group.add(fin);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), eyeMat);
      eye.position.set(side * 0.22, 0.08, -0.78);
      group.add(eye);
    }

    // Animated swishing crescent tail fin!
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, 0.98);
    const tailUpper = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.52, 0.28), topMat);
    tailUpper.position.set(0, 0.16, 0.22);
    tailUpper.rotation.x = -0.45;
    const tailLower = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.34, 0.22), topMat);
    tailLower.position.set(0, -0.12, 0.18);
    tailLower.rotation.x = 0.45;
    tailPivot.add(tailUpper, tailLower);
    group.add(tailPivot);

    this.scene.add(group);
    this.swimmers.push({
      group,
      tail: tailPivot,
      radiusX,
      radiusZ,
      baseY,
      bobAmp: 0.22,
      speed,
      phase,
      dir,
      tailSpeed: 7.5
    });
  }

  private spawnFish(
    mainColor: string,
    stripeColor: string,
    radiusX: number,
    radiusZ: number,
    baseY: number,
    speed: number,
    phase: number,
    dir: number
  ): void {
    const group = new THREE.Group();
    const mainMat = new THREE.MeshStandardMaterial({ color: mainColor, roughness: 0.35 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: stripeColor, roughness: 0.35 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), mainMat);
    body.scale.set(0.6, 1.0, 1.55);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.28, 0.08), stripeMat);
    group.add(body, stripe);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat);
      eye.position.set(side * 0.08, 0.04, -0.14);
      group.add(eye);
    }

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0, 0.22);
    const tailFin = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.2, 4), stripeMat);
    tailFin.rotation.x = -Math.PI / 2;
    tailFin.scale.set(0.35, 1, 1);
    tailFin.position.z = 0.08;
    tailPivot.add(tailFin);
    group.add(tailPivot);

    this.scene.add(group);
    this.swimmers.push({
      group,
      tail: tailPivot,
      radiusX,
      radiusZ,
      baseY,
      bobAmp: 0.16,
      speed,
      phase,
      dir,
      tailSpeed: 12.0
    });
  }

  private buildShopStalls(): void {
    // Helper to build a brightly colored shop booth + glowing buyable item pedestals!
    const addBooth = (x: number, z: number, color: string, facingSign: number) => {
      // Counter
      this.helpers.addStaticBox(x, 0.55, z, 1.15, 0.55, 3.2, color);
      // Striped booth awning overhead
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 0.22, 6.6),
        new THREE.MeshStandardMaterial({ color, roughness: 0.45 })
      );
      awning.position.set(x + facingSign * 0.4, 3.2, z);
      awning.castShadow = true;
      this.scene.add(awning);
    };

    const addBuyStand = (
      item: Omit<ShopItem, 'pos'>,
      x: number,
      z: number,
      orbColor: string
    ) => {
      const standPos = new THREE.Vector3(x, 1.25, z);
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.28, 0),
        new THREE.MeshStandardMaterial({
          color: orbColor,
          emissive: orbColor,
          emissiveIntensity: 0.35,
          roughness: 0.25
        })
      );
      orb.position.set(x, 1.48, z);
      this.scene.add(orb);

      this.shopItems.push({ ...item, pos: standPos });
    };

    // 1. 🍔 Lanchonete do Shopping (West-Front)
    addBooth(-14.2, -37.0, '#ef4444', 1);
    addBuyStand(
      { id: 'buy-combo', label: '🍔 Combo Hambúrguer + Milkshake', price: 15, kind: 'prop', propKinds: ['burger', 'soda'] },
      -13.5,
      -35.6,
      '#f97316'
    );
    addBuyStand(
      { id: 'buy-cake', label: '🎂 Bolo de Festa', price: 20, kind: 'prop', propKinds: ['cake'] },
      -13.5,
      -38.4,
      '#f472b6'
    );

    // 2. 🧸 Loja de Brinquedos (West-Back)
    addBooth(-14.2, -46.5, '#3b82f6', 1);
    addBuyStand(
      { id: 'buy-duck', label: '🦆 Pato Gigante', price: 25, kind: 'prop', propKinds: ['duck'] },
      -13.5,
      -45.1,
      '#ffd93b'
    );
    addBuyStand(
      { id: 'buy-balls', label: '🏐 Kit Bolas (Praia + Basquete)', price: 15, kind: 'prop', propKinds: ['ball', 'basketball'] },
      -13.5,
      -47.9,
      '#4cc9f0'
    );

    // 3. 👑 Boutique de Chapéus (East-Front)
    addBooth(14.2, -37.0, '#9b5de5', -1);
    addBuyStand(
      { id: 'buy-crown', label: '👑 Coroa Real', price: 40, kind: 'hat', hatId: 'crown' },
      13.5,
      -35.0,
      '#fbbf24'
    );
    addBuyStand(
      { id: 'buy-propeller', label: '🚁 Boné com Hélice', price: 30, kind: 'hat', hatId: 'propeller' },
      13.5,
      -37.0,
      '#38bdf8'
    );
    addBuyStand(
      { id: 'buy-tophat', label: '🎩 Cartola Chique', price: 35, kind: 'hat', hatId: 'tophat' },
      13.5,
      -39.0,
      '#e2e8f0'
    );

    // 4. 🐾 Quiosque de Pets do Shopping (East-Back)
    addBooth(14.2, -46.5, '#2ec4b6', -1);
    addBuyStand(
      { id: 'buy-cockatiel', label: '🦜 Calopsita', price: 35, kind: 'prop', propKinds: ['cockatiel'] },
      13.5,
      -45.1,
      '#fde047'
    );
    addBuyStand(
      { id: 'buy-dog', label: '🐶 Cachorrinho', price: 40, kind: 'prop', propKinds: ['dog'] },
      13.5,
      -47.9,
      '#f4a261'
    );
  }

  private buildViewingBenches(): void {
    // 2 Sittable Aquarium Viewing Benches facing the Giant Shark Aquarium!
    for (const bx of [-3.2, 3.2]) {
      const bz = -40.5;
      this.helpers.addStaticBox(bx, 0.34, bz, 1.35, 0.34, 0.44, '#0284c7');
      this.seats.push({
        id: `aquarium-bench-${bx}`,
        kind: 'stool',
        label: 'Banco do Aquário 🦈',
        actionHint: 'Assista aos tubarões e peixes! | C ou Espaço: Levantar',
        maxInteractDist: 2.8,
        dismountBoost: 5.8,
        getPose: (outPos, outQuat, outVel) => {
          outPos.set(bx, 0.86, bz);
          outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0); // face -Z toward aquarium!
          outVel.set(0, 0, 0);
        }
      });
    }
  }

  private buildCollectibleCoins(): void {
    const coinMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 0.4,
      roughness: 0.25,
      metalness: 0.65
    });
    const coinGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.1, 16);
    coinGeo.rotateX(Math.PI / 2);

    const coords = [
      [-6, -28],
      [6, -28],
      [-7, -36],
      [7, -36],
      [-7, -45],
      [7, -45]
    ];

    for (const [cx, cz] of coords) {
      const mesh = new THREE.Mesh(coinGeo, coinMat);
      mesh.position.set(cx, 0.9, cz);
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.coins.push({
        mesh,
        pos: new THREE.Vector3(cx, 0.9, cz),
        respawnTimer: 0
      });
    }
  }

  public findBestShopItem(charPos: THREE.Vector3): ShopItem | null {
    let best: ShopItem | null = null;
    let bestDist = 3.1;
    for (const item of this.shopItems) {
      const d = Math.hypot(charPos.x - item.pos.x, charPos.z - item.pos.z);
      if (d < bestDist && Math.abs(charPos.y - item.pos.y) < 2.2) {
        bestDist = d;
        best = item;
      }
    }
    return best;
  }

  public update(
    dt: number,
    character: WobblyCharacter,
    onCollectCoin: (amount: number) => void
  ): void {
    this.elapsed += dt;

    // 1. Spin rooftop shopping bag sign
    if (this.bagSign) {
      this.bagSign.rotation.y += dt * 0.85;
    }

    // 2. Animate Aquarium Sharks & Tropical Fish!
    const ac = this.aquariumCenter;
    for (const sw of this.swimmers) {
      const a = this.elapsed * sw.speed * sw.dir + sw.phase;
      const x = ac.x + Math.cos(a) * sw.radiusX;
      const z = ac.z + Math.sin(a) * sw.radiusZ;
      const y = sw.baseY + Math.sin(this.elapsed * 1.8 + sw.phase) * sw.bobAmp;

      // Tangent velocity direction so shark/fish always faces forward cleanly!
      const dx = -Math.sin(a) * sw.radiusX * sw.dir;
      const dz = Math.cos(a) * sw.radiusZ * sw.dir;

      sw.group.position.set(x, y, z);
      sw.group.rotation.y = Math.atan2(-dx, -dz);
      sw.tail.rotation.y = Math.sin(this.elapsed * sw.tailSpeed + sw.phase) * 0.42;
    }

    // 3. Animate rising bubbles & swaying seaweed
    for (const b of this.bubbles) {
      b.mesh.position.y += b.speed * dt;
      b.mesh.position.x = b.baseX + Math.sin(this.elapsed * 2.5 + b.baseZ) * 0.15;
      if (b.mesh.position.y > 5.45) {
        b.mesh.position.y = 0.95;
      }
    }
    for (const w of this.seaweeds) {
      w.mesh.rotation.z = Math.sin(this.elapsed * 2.2 + w.phase) * 0.18;
    }

    // 4. Collectible golden coins around the mall!
    const charPos = character.getPosition();
    for (const coin of this.coins) {
      if (coin.respawnTimer > 0) {
        coin.respawnTimer -= dt;
        if (coin.respawnTimer <= 0) {
          coin.mesh.visible = true;
        }
        continue;
      }

      coin.mesh.rotation.y += dt * 2.8;
      coin.mesh.position.y = 0.9 + Math.sin(this.elapsed * 3.2 + coin.pos.x) * 0.14;

      if (Math.hypot(charPos.x - coin.pos.x, charPos.z - coin.pos.z) < 1.35) {
        coin.mesh.visible = false;
        coin.respawnTimer = 25;
        this.audio.playBuy();
        onCollectCoin(15);
      }
    }
  }
}
