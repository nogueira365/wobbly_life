import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat } from './types';
import { COLLISION_GROUP_WORLD, makeCollisionGroups } from './WobblyCharacter';

/**
 * Builds "🦒 Ilha do Zoológico Wobbly" connected to the North edge of Island 3 (x ∈ [109, 163], z ∈ [-83, -33]):
 * 8 Animated Wildlife Habitats:
 * 1. 🦒 Girafa (tall spotted giraffe swaying its long neck next to acacia trees)
 * 2. 🦛 Hipopótamo (chubby hippo bobbing in a river pond & opening its wide jaw!)
 * 3. 🐆 Gato do Mato (spotted Brazilian ocelot/wildcat prowling its rocky forest habitat)
 * 4. 🐦 Ema & 🥚 Ovos de Ema (tall rhea strolling beside a straw nest full of giant rhea eggs!)
 * 5. 🦫 Capivara (chill capybara relaxing by the water with a cute orange on its head!)
 * 6. 🐍 Cobra (giant segmented green-and-gold snake slithering in an S-curve with red forked tongue!)
 * 7. 🐊 Crocodilo (armored green crocodile in a swamp lagoon snapping its toothy jaw!)
 * + Sittable Safari Viewing Benches (C)!
 */
export class ZooIsland {
  public readonly centerX = 136;
  public readonly centerZ = -58;
  public readonly seats: RideSeat[] = [];

  // Animated animal parts
  private giraffeNeck!: THREE.Group;
  private hippoGroup!: THREE.Group;
  private hippoJaw!: THREE.Group;
  private wildcatGroup!: THREE.Group;
  private wildcatTail!: THREE.Group;
  private emaGroup!: THREE.Group;
  private emaNeck!: THREE.Group;
  private emaLegL!: THREE.Group;
  private emaLegR!: THREE.Group;
  private capybaraHead!: THREE.Group;
  private snakeSegments: THREE.Mesh[] = [];
  private snakeCenter = new THREE.Vector3(151, 0.25, -46);
  private crocJaw!: THREE.Group;
  private crocTail!: THREE.Group;
  private elephantTrunk!: THREE.Group;
  private elephantEarL!: THREE.Group;
  private elephantEarR!: THREE.Group;
  private elephantHead!: THREE.Group;

  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly helpers: WorldBuilderHelpers
  ) {
    this.buildZooBridge();
    this.buildZooBase();
    this.buildGiraffeHabitat();
    this.buildHippoHabitat();
    this.buildWildcatHabitat();
    this.buildEmaAndEggsHabitat();
    this.buildCapybaraHabitat();
    this.buildSnakeHabitat();
    this.buildCrocodileHabitat();
    this.buildElephantHabitat();
    this.buildBenchesAndTrees();
  }

  private buildZooBridge(): void {
    // Safari Timber Bridge connecting Island 3 North (z = -25) to Zoo Island South (z = -33) at x = 123!
    this.helpers.addStaticBox(123, 0.08, -29.0, 3.0, 0.14, 4.4, '#d99b66');
    for (const side of [-2.9, 2.9]) {
      this.helpers.addStaticBox(123 + side, 0.85, -29.0, 0.14, 0.45, 4.4, '#78350f');
    }

    // Welcoming Safari Zoo Arch at z = -34.0!
    const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 });
    const greenMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.55 });
    for (const sx of [-3.6, 3.6]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 4.8, 10), woodMat);
      p.position.set(123 + sx, 2.4, -34.0);
      p.castShadow = true;
      this.scene.add(p);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.95, 0.5), greenMat);
    header.position.set(123, 4.85, -34.0);
    header.castShadow = true;
    this.scene.add(header);
  }

  private buildZooBase(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    // 54m x 64m Lush Safari Zoo Island (x: 109..163, z: -97..-33, expanded North for the Giant Elephant!)
    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, -1.0, -65)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(27, 1.0, 32)
        .setFriction(0.88)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const grass = new THREE.Mesh(
      new THREE.BoxGeometry(54, 2, 64),
      new THREE.MeshStandardMaterial({ color: '#65a30d', roughness: 0.88 })
    );
    grass.position.set(cx, -1, -65);
    grass.receiveShadow = true;
    this.scene.add(grass);

    const sand = new THREE.Mesh(
      new THREE.BoxGeometry(60, 1.4, 70),
      new THREE.MeshStandardMaterial({ color: '#f7df99', roughness: 0.9 })
    );
    sand.position.set(cx, -1.55, -65);
    this.scene.add(sand);

    // Wide sandy safari visitor walkways crisscrossing the entire Zoo!
    const pathMat = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.85 });
    const walkNS = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.05, 52), pathMat);
    walkNS.position.set(136, 0.02, -61);
    walkNS.receiveShadow = true;
    const walkEW = new THREE.Mesh(new THREE.BoxGeometry(46, 0.05, 4.4), pathMat);
    walkEW.position.set(136, 0.02, -58);
    walkEW.receiveShadow = true;
    const entryLink = new THREE.Mesh(new THREE.BoxGeometry(16, 0.05, 4.2), pathMat);
    entryLink.position.set(129, 0.02, -37);
    this.scene.add(walkNS, walkEW, entryLink);

    // Perimeter wooden zoo fences (open South gateway at x ∈ [119.5, 126.5], z = -33.6)
    const fenceColor = '#92400e';
    this.helpers.addStaticBox(cx, 0.65, -96.4, 26.4, 0.14, 0.1, fenceColor);
    this.helpers.addStaticBox(109.6, 0.65, -65, 0.1, 0.14, 31.4, fenceColor);
    this.helpers.addStaticBox(162.4, 0.65, -65, 0.1, 0.14, 31.4, fenceColor);
    this.helpers.addStaticBox(114.6, 0.65, -33.6, 5.0, 0.14, 0.1, fenceColor);
    this.helpers.addStaticBox(144.6, 0.65, -33.6, 17.8, 0.14, 0.1, fenceColor);
  }

  private addHabitatPad(x: number, z: number, w: number, d: number, color: string): void {
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.08, d),
      new THREE.MeshStandardMaterial({ color, roughness: 0.88 })
    );
    pad.position.set(x, 0.03, z);
    pad.receiveShadow = true;
    this.scene.add(pad);
  }

  private buildGiraffeHabitat(): void {
    // 1. 🦒 GIRAFA (North-West Habitat: x = 121, z = -70)
    const gx = 121;
    const gz = -70;
    this.addHabitatPad(gx, gz, 14, 14, '#eab308');

    const group = new THREE.Group();
    group.position.set(gx, 0, gz);
    group.rotation.y = 0.6;

    const yellowMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.6 });
    const spotMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.7 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });

    // Body + spots
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.25, 2.3), yellowMat);
    body.position.set(0, 2.55, 0);
    body.castShadow = true;
    group.add(body);

    const spotOffsets = [
      [-0.66, 2.6, -0.5], [0.66, 2.5, 0.3], [-0.66, 2.4, 0.6], [0.66, 2.7, -0.6]
    ];
    for (const [sx, sy, sz] of spotOffsets) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.48), spotMat);
      sp.position.set(sx, sy, sz);
      group.add(sp);
    }

    // 4 Long Slender Giraffe Legs!
    for (const sx of [-0.46, 0.46]) {
      for (const sz of [-0.85, 0.85]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 2.3, 8), yellowMat);
        leg.position.set(sx, 1.15, sz);
        leg.castShadow = true;
        group.add(leg);
      }
    }

    // Ultra-Long Swaying Giraffe Neck, Head & Ossicone Horns!
    this.giraffeNeck = new THREE.Group();
    this.giraffeNeck.position.set(0, 3.05, -0.95);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 3.2, 10), yellowMat);
    neck.position.set(0, 1.55, -0.25);
    neck.rotation.x = -0.16;
    neck.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.95), yellowMat);
    head.position.set(0, 3.15, -0.68);
    head.castShadow = true;
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.36, 6), spotMat);
      horn.position.set(s * 0.16, 3.55, -0.45);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), eyeMat);
      eye.position.set(s * 0.28, 3.22, -0.82);
      this.giraffeNeck.add(horn, eye);
    }
    this.giraffeNeck.add(neck, head);
    group.add(this.giraffeNeck);
    this.scene.add(group);
  }

  private buildHippoHabitat(): void {
    // 2. 🦛 HIPOPÓTAMO (North-East Habitat: x = 151, z = -70)
    const hx = 151;
    const hz = -70;
    const pond = new THREE.Mesh(
      new THREE.CylinderGeometry(5.8, 6.0, 0.14, 24),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.2, transparent: true, opacity: 0.85 })
    );
    pond.position.set(hx, 0.08, hz);
    this.scene.add(pond);

    this.hippoGroup = new THREE.Group();
    this.hippoGroup.position.set(hx, 0.15, hz);
    this.hippoGroup.rotation.y = -0.7;

    const hippoMat = new THREE.MeshStandardMaterial({ color: '#6b7280', roughness: 0.65 });
    const pinkMat = new THREE.MeshStandardMaterial({ color: '#f472b6', roughness: 0.55 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff' });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });

    const body = new THREE.Mesh(new THREE.SphereGeometry(1.35, 16, 12), hippoMat);
    body.scale.set(1.0, 0.85, 1.38);
    body.position.y = 1.0;
    body.castShadow = true;
    this.hippoGroup.add(body);

    for (const sx of [-0.68, 0.68]) {
      for (const sz of [-0.95, 0.95]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.8, 8), hippoMat);
        leg.position.set(sx, 0.35, sz);
        this.hippoGroup.add(leg);
      }
    }

    // Big Hippo Head + Wide Opening Jaw with Cute Square Teeth!
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.95, 1.35), hippoMat);
    head.position.set(0, 1.35, -1.9);
    head.castShadow = true;
    this.hippoGroup.add(head);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), pinkMat);
      ear.position.set(s * 0.52, 1.88, -1.45);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), eyeMat);
      eye.position.set(s * 0.45, 1.62, -2.15);
      this.hippoGroup.add(ear, eye);
    }

    this.hippoJaw = new THREE.Group();
    this.hippoJaw.position.set(0, 0.92, -1.55);
    const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.38, 1.15), pinkMat);
    lowerJaw.position.set(0, -0.1, -0.45);
    for (const s of [-0.38, 0.38]) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.14), whiteMat);
      tooth.position.set(s, 0.14, -0.82);
      this.hippoJaw.add(tooth);
    }
    this.hippoJaw.add(lowerJaw);
    this.hippoGroup.add(this.hippoJaw);
    this.scene.add(this.hippoGroup);
  }

  private buildWildcatHabitat(): void {
    // 3. 🐆 GATO DO MATO (West-Middle Habitat: x = 120, z = -47)
    const wx = 120;
    const wz = -47;
    this.addHabitatPad(wx, wz, 13, 12, '#84cc16');

    const group = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.6 });
    const spotMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.7 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#facc15' });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.48, 1.18), furMat);
    body.position.y = 0.58;
    body.castShadow = true;
    group.add(body);

    // Ocelot spots along back
    for (let i = -1; i <= 1; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.22), spotMat);
      sp.position.set(0, 0.66, i * 0.35);
      group.add(sp);
    }

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), furMat);
    head.position.set(0, 0.88, -0.68);
    group.add(head);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 4), spotMat);
      ear.position.set(s * 0.18, 1.16, -0.66);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), eyeMat);
      eye.position.set(s * 0.12, 0.92, -0.94);
      group.add(ear, eye);
    }

    for (const sx of [-0.2, 0.2]) {
      for (const sz of [-0.4, 0.4]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.52, 8), furMat);
        leg.position.set(sx, 0.26, sz);
        group.add(leg);
      }
    }

    this.wildcatTail = new THREE.Group();
    this.wildcatTail.position.set(0, 0.68, 0.58);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.88, 8), spotMat);
    tail.rotation.x = 0.9;
    tail.position.set(0, 0.24, 0.32);
    this.wildcatTail.add(tail);
    group.add(this.wildcatTail);

    group.position.set(wx, 0, wz);
    this.scene.add(group);
    this.wildcatGroup = group;
  }

  private buildEmaAndEggsHabitat(): void {
    // 4 & 5. 🐦 EMA & 🥚 OVOS DE EMA (Center-North Habitat: x = 136, z = -72)
    const ex = 136;
    const ez = -72;
    this.addHabitatPad(ex, ez, 12, 12, '#fde047');

    // Cozy Straw Nest with 4 Giant Pale-Greenish Ema Eggs (Ovos de Ema)!
    const nest = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.3, 10, 18),
      new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.95 })
    );
    nest.rotation.x = Math.PI / 2;
    nest.position.set(ex + 2.4, 0.22, ez + 1.8);
    this.scene.add(nest);

    const eggMat = new THREE.MeshStandardMaterial({ color: '#d9f99d', roughness: 0.42 });
    const eggOffsets = [[-0.36, -0.22], [0.36, -0.18], [0, 0.34], [-0.05, -0.05]];
    for (const [ox, oz] of eggOffsets) {
      const egg = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), eggMat);
      egg.scale.set(0.78, 1.28, 0.78);
      egg.position.set(ex + 2.4 + ox, 0.42, ez + 1.8 + oz);
      egg.castShadow = true;
      this.scene.add(egg);
    }

    // Tall Animated Ema (Greater Rhea)!
    const group = new THREE.Group();
    const featherMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.75 });
    const darkFeatherMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.8 });
    const legMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.6 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.68, 14, 12), featherMat);
    body.scale.set(0.85, 0.9, 1.35);
    body.position.set(0, 1.32, 0);
    body.castShadow = true;
    const plume = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), darkFeatherMat);
    plume.position.set(0, 1.25, 0.65);
    group.add(body, plume);

    this.emaNeck = new THREE.Group();
    this.emaNeck.position.set(0, 1.65, -0.68);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 1.15, 8), featherMat);
    neck.position.set(0, 0.52, -0.08);
    neck.rotation.x = -0.12;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), darkFeatherMat);
    head.position.set(0, 1.14, -0.18);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 6), legMat);
    beak.rotation.x = -Math.PI / 2;
    beak.position.set(0, 1.12, -0.4);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), eyeMat);
      eye.position.set(s * 0.14, 1.18, -0.24);
      this.emaNeck.add(eye);
    }
    this.emaNeck.add(neck, head, beak);
    group.add(this.emaNeck);

    const makeLeg = (side: number) => {
      const p = new THREE.Group();
      p.position.set(side * 0.26, 0.95, 0);
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.98, 6), legMat);
      l.position.y = -0.48;
      p.add(l);
      return p;
    };
    this.emaLegL = makeLeg(-1);
    this.emaLegR = makeLeg(1);
    group.add(this.emaLegL, this.emaLegR);

    group.position.set(ex - 1.5, 0, ez - 1.0);
    this.scene.add(group);
    this.emaGroup = group;
  }

  private buildCapybaraHabitat(): void {
    // 6. 🦫 CAPIVARA (South-East-Center Habitat: x = 148, z = -39)
    const cx = 148;
    const cz = -39;
    const pool = new THREE.Mesh(
      new THREE.CylinderGeometry(3.8, 4.0, 0.12, 20),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.2, transparent: true, opacity: 0.85 })
    );
    pool.position.set(cx + 2.5, 0.07, cz);
    this.scene.add(pool);

    const group = new THREE.Group();
    group.position.set(cx - 1.4, 0, cz);
    group.rotation.y = 0.5;

    const furMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.78 });
    const snoutMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.4 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });

    // Plump chill Capybara body!
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.68, 1.35), furMat);
    body.position.y = 0.58;
    body.castShadow = true;
    group.add(body);

    for (const sx of [-0.28, 0.28]) {
      for (const sz of [-0.45, 0.45]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.36, 8), snoutMat);
        leg.position.set(sx, 0.18, sz);
        group.add(leg);
      }
    }

    // Chill boxy Capybara head + cute orange balanced on top of its head!
    this.capybaraHead = new THREE.Group();
    this.capybaraHead.position.set(0, 0.85, -0.78);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.48, 0.74), snoutMat);
    head.castShadow = true;
    const orange = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), orangeMat);
    orange.position.set(0, 0.36, 0.02);
    const leaf = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.04, 0.12),
      new THREE.MeshStandardMaterial({ color: '#22c55e' })
    );
    leaf.position.set(0.06, 0.49, 0.02);
    this.capybaraHead.add(head, orange, leaf);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.08), furMat);
      ear.position.set(s * 0.26, 0.26, 0.22);
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.035, 0.04), eyeMat); // chill squinting eyes!
      eye.position.set(s * 0.28, 0.08, -0.05);
      this.capybaraHead.add(ear, eye);
    }
    group.add(this.capybaraHead);
    this.scene.add(group);
  }

  private buildSnakeHabitat(): void {
    // 7. 🐍 COBRA (East-Middle Habitat: x = 151, z = -49)
    const sx = this.snakeCenter.x;
    const sz = this.snakeCenter.z;
    this.addHabitatPad(sx, sz, 11, 9, '#d9f99d');

    const greenMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.45 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45 });
    const redMat = new THREE.MeshStandardMaterial({ color: '#ef4444' });

    for (let i = 0; i < 12; i++) {
      const r = i === 0 ? 0.34 : Math.max(0.14, 0.3 - i * 0.014);
      const seg = new THREE.Mesh(
        new THREE.SphereGeometry(r, 10, 8),
        i % 2 === 0 ? greenMat : goldMat
      );
      seg.castShadow = true;
      if (i === 0) {
        // Forked red tongue on snake head!
        const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.35), redMat);
        tongue.position.set(0, -0.04, -0.45);
        seg.add(tongue);
      }
      seg.position.set(sx, 0.28, sz);
      this.scene.add(seg);
      this.snakeSegments.push(seg);
    }
  }

  private buildCrocodileHabitat(): void {
    // 8. 🐊 CROCODILO (South-West Swamp Habitat: x = 119, z = -39)
    const cx = 119;
    const cz = -39;
    const swamp = new THREE.Mesh(
      new THREE.CylinderGeometry(4.6, 4.8, 0.12, 22),
      new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.25, transparent: true, opacity: 0.88 })
    );
    swamp.position.set(cx, 0.07, cz);
    this.scene.add(swamp);

    const group = new THREE.Group();
    group.position.set(cx, 0.14, cz);
    group.rotation.y = -0.8;

    const crocMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.72, flatShading: true });
    const ridgeMat = new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.8 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff' });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#facc15' });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.52, 2.5), crocMat);
    body.position.y = 0.35;
    body.castShadow = true;
    group.add(body);

    // Bumpy armored back ridges!
    for (let i = -2; i <= 2; i++) {
      const scute = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.22, 4), ridgeMat);
      scute.position.set(0, 0.68, i * 0.45);
      group.add(scute);
    }

    // Long toothy Crocodile Snout & Snapping Upper Jaw!
    const lowerSnout = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.22, 1.65), crocMat);
    lowerSnout.position.set(0, 0.22, -1.95);
    group.add(lowerSnout);

    this.crocJaw = new THREE.Group();
    this.crocJaw.position.set(0, 0.38, -1.25);
    const upperSnout = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.26, 1.65), crocMat);
    upperSnout.position.set(0, 0.08, -0.7);
    this.crocJaw.add(upperSnout);
    for (const s of [-0.34, 0.34]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), eyeMat);
      eye.position.set(s, 0.28, -0.1);
      this.crocJaw.add(eye);
      for (let t = 0; t < 4; t++) {
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 4), whiteMat);
        tooth.rotation.x = Math.PI;
        tooth.position.set(s * 0.9, -0.1, -0.35 - t * 0.32);
        this.crocJaw.add(tooth);
      }
    }
    group.add(this.crocJaw);

    this.crocTail = new THREE.Group();
    this.crocTail.position.set(0, 0.32, 1.25);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.2, 6), crocMat);
    tail.rotation.x = Math.PI / 2;
    tail.position.z = 1.05;
    this.crocTail.add(tail);
    group.add(this.crocTail);

    this.scene.add(group);
  }

  private buildElephantHabitat(): void {
    // 8. 🐘 ELEFANTE GIGANTE (Grand North Savanna Habitat: x = 136, z = -88)
    const ex = 136;
    const ez = -88.5;
    this.addHabitatPad(ex, ez, 24, 13, '#d6b67c');

    // Refreshing savanna watering hole next to the elephant
    const waterPool = new THREE.Mesh(
      new THREE.CylinderGeometry(3.6, 3.8, 0.12, 20),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.2, transparent: true, opacity: 0.85 })
    );
    waterPool.position.set(ex + 6.5, 0.08, ez + 1.0);
    this.scene.add(waterPool);

    // Giant Animated Elephant!
    const group = new THREE.Group();
    group.position.set(ex - 1.5, 0, ez);
    group.rotation.y = 0.25;

    const grayMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.78 });
    const darkGrayMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.82 });
    const earInnerMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.8 });
    const tuskMat = new THREE.MeshStandardMaterial({ color: '#fef9c3', roughness: 0.3 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });

    // Massive barrel torso
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.35, 3.8), grayMat);
    body.position.set(0, 2.45, 0);
    body.castShadow = true;
    group.add(body);

    // 4 Sturdy pillar legs + toenails
    for (const sx of [-0.9, 0.9]) {
      for (const sz of [-1.25, 1.25]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 1.55, 12), darkGrayMat);
        leg.position.set(sx, 0.78, sz);
        leg.castShadow = true;
        group.add(leg);
      }
    }

    // Tail with tuft
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.05, 1.35, 6), darkGrayMat);
    tail.position.set(0, 1.95, 2.15);
    tail.rotation.x = 0.4;
    group.add(tail);

    // Head group (nods gently)
    this.elephantHead = new THREE.Group();
    this.elephantHead.position.set(0, 2.95, -2.05);

    const head = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.8, 1.75), grayMat);
    head.castShadow = true;
    this.elephantHead.add(head);

    // Eyes
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), eyeMat);
      eye.position.set(s * 0.72, 0.28, -0.78);
      this.elephantHead.add(eye);

      // Curved white ivory tusks!
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1.35, 10), tuskMat);
      tusk.position.set(s * 0.56, -0.45, -1.25);
      tusk.rotation.x = -Math.PI * 0.62;
      tusk.rotation.z = s * 0.14;
      tusk.castShadow = true;
      this.elephantHead.add(tusk);
    }

    // Giant Flapping Ears!
    const makeEar = (side: number): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.92, 0.15, 0.15);
      const earOuter = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.85, 0.16), darkGrayMat);
      earOuter.position.set(side * 0.72, -0.1, 0);
      earOuter.castShadow = true;
      const earInner = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.4, 0.18), earInnerMat);
      earInner.position.set(side * 0.68, -0.1, -0.02);
      pivot.add(earOuter, earInner);
      return pivot;
    };
    this.elephantEarL = makeEar(-1);
    this.elephantEarR = makeEar(1);
    this.elephantHead.add(this.elephantEarL, this.elephantEarR);

    // Long Animated Swinging Trunk!
    this.elephantTrunk = new THREE.Group();
    this.elephantTrunk.position.set(0, -0.2, -0.92);
    const trunkUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 1.35, 10), grayMat);
    trunkUpper.position.set(0, -0.62, -0.15);
    trunkUpper.rotation.x = -0.25;
    trunkUpper.castShadow = true;
    const trunkLower = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.16, 1.15, 10), darkGrayMat);
    trunkLower.position.set(0, -1.55, -0.52);
    trunkLower.rotation.x = -0.55;
    trunkLower.castShadow = true;
    this.elephantTrunk.add(trunkUpper, trunkLower);
    this.elephantHead.add(this.elephantTrunk);

    group.add(this.elephantHead);
    this.scene.add(group);
  }

  private buildBenchesAndTrees(): void {
    // 2 Sittable Safari Viewing Benches right in the central Zoo Plaza!
    for (const bx of [131.5, 140.5]) {
      const bz = -58;
      this.helpers.addStaticBox(bx, 0.34, bz, 1.25, 0.34, 0.42, '#92400e');
      this.seats.push({
        id: `zoo-bench-${bx}`,
        kind: 'stool',
        label: 'Banco do Zoológico 🦒',
        actionHint: 'Observe todos os animais do zoológico! | C ou Espaço: Levantar',
        maxInteractDist: 2.8,
        dismountBoost: 5.8,
        getPose: (outPos, outQuat, outVel) => {
          outPos.set(bx, 0.86, bz);
          outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0);
          outVel.set(0, 0, 0);
        }
      });
    }

    // Safari Acacia Trees around the Zoo!
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.8 });
    const trees = [
      [114, -76],
      [158, -76],
      [114, -58],
      [158, -58],
      [158, -38]
    ];
    for (const [tx, tz] of trees) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 4.4, 8), trunkMat);
      trunk.position.set(tx, 2.2, tz);
      trunk.castShadow = true;
      const canopy = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 1.6, 0.9, 10), leafMat);
      canopy.position.set(tx, 4.5, tz);
      canopy.castShadow = true;
      this.scene.add(trunk, canopy);
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;

    // 1. Giraffe swaying long neck
    if (this.giraffeNeck) {
      this.giraffeNeck.rotation.z = Math.sin(this.elapsed * 0.9) * 0.14;
      this.giraffeNeck.rotation.x = Math.sin(this.elapsed * 1.4) * 0.1;
    }

    // 2. Hippo bobbing in water & opening its big mouth!
    if (this.hippoGroup && this.hippoJaw) {
      this.hippoGroup.position.y = 0.12 + Math.sin(this.elapsed * 2.2) * 0.08;
      this.hippoJaw.rotation.x = Math.max(0, Math.sin(this.elapsed * 1.4)) * 0.65;
    }

    // 3. Gato do Mato prowling in a circle!
    if (this.wildcatGroup) {
      const a = this.elapsed * 0.65;
      this.wildcatGroup.position.set(120 + Math.cos(a) * 3.2, Math.abs(Math.sin(this.elapsed * 6)) * 0.08, -47 + Math.sin(a) * 2.8);
      this.wildcatGroup.rotation.y = Math.atan2(Math.sin(a), -Math.cos(a));
      this.wildcatTail.rotation.z = Math.sin(this.elapsed * 5) * 0.35;
    }

    // 4. Ema strolling near its nest of Ema Eggs!
    if (this.emaGroup) {
      const a = this.elapsed * 0.5;
      this.emaGroup.position.set(134.5 + Math.cos(a) * 2.2, 0, -73.0 + Math.sin(a) * 2.2);
      this.emaGroup.rotation.y = Math.atan2(Math.sin(a), -Math.cos(a));
      const step = Math.sin(this.elapsed * 5.2);
      this.emaLegL.rotation.x = step * 0.45;
      this.emaLegR.rotation.x = -step * 0.45;
      this.emaNeck.rotation.x = Math.sin(this.elapsed * 2.6) * 0.18;
    }

    // 5. Chill Capybara nodding gently
    if (this.capybaraHead) {
      this.capybaraHead.rotation.y = Math.sin(this.elapsed * 0.8) * 0.25;
    }

    // 6. Giant Snake slithering smoothly in an S-curve!
    this.snakeSegments.forEach((seg, i) => {
      const t = this.elapsed * 1.4 - i * 0.22;
      const sx = this.snakeCenter.x + Math.cos(t * 0.7) * 2.8;
      const sz = this.snakeCenter.z + Math.sin(t * 1.4) * 2.2;
      seg.position.set(sx, 0.28, sz);
      if (i === 0) {
        const dx = -Math.sin(t * 0.7) * 2.8 * 0.7;
        const dz = Math.cos(t * 1.4) * 2.2 * 1.4;
        seg.rotation.y = Math.atan2(-dx, -dz);
      }
    });

    // 7. Crocodile snapping its jaw & swaying tail!
    if (this.crocJaw && this.crocTail) {
      this.crocJaw.rotation.x = -Math.max(0, Math.sin(this.elapsed * 1.8)) * 0.5;
      this.crocTail.rotation.y = Math.sin(this.elapsed * 2.5) * 0.28;
    }

    // 8. Giant Elephant flapping its big ears & swinging its long trunk!
    if (this.elephantTrunk && this.elephantEarL && this.elephantEarR && this.elephantHead) {
      this.elephantTrunk.rotation.x = Math.sin(this.elapsed * 1.9) * 0.38 - 0.12;
      this.elephantTrunk.rotation.z = Math.cos(this.elapsed * 1.3) * 0.2;
      const flap = Math.sin(this.elapsed * 2.6) * 0.28;
      this.elephantEarL.rotation.y = 0.22 + flap;
      this.elephantEarR.rotation.y = -0.22 - flap;
      this.elephantHead.rotation.y = Math.sin(this.elapsed * 0.7) * 0.16;
    }
  }
}
