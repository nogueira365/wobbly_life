import * as THREE from 'three';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat, WOBBLY_COLORS } from './types';
import { WobblyCharacter } from './WobblyCharacter';

interface ChurchPerson {
  group: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  phase: number;
}

/**
 * Builds a warm, walk-in "⛪ Igreja Wobbly" on Island 1 South-West (x = -16.5, z = 16.5, facing North toward spawn):
 * - White plaster walls, bell tower with golden cross, stained glass windows, open double doors & red carpet aisle
 * - Raised Altar with Jesus (white robe, red sash, glowing golden halo, welcoming arms) & the Pastor at the pulpit with an open Bible
 * - 6 Wooden Pews filled with 16 animated Wobbly congregation members + 2 open sittable pew seats (C to sit!)
 */
export class ChurchBuilding {
  public readonly seats: RideSeat[] = [];

  private readonly cx = -16.5;
  private readonly cz = 16.5;

  private jesusHalo!: THREE.Mesh;
  private jesusLeftArm!: THREE.Group;
  private jesusRightArm!: THREE.Group;
  private pastorRightArm!: THREE.Group;
  private pastorHead!: THREE.Group;
  private congregation: ChurchPerson[] = [];
  private elapsed = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly helpers: WorldBuilderHelpers
  ) {
    this.buildChurchStructure();
    this.buildAltarWithJesusAndPastor();
    this.buildPewsAndCongregation();
  }

  private buildChurchStructure(): void {
    const cx = this.cx;
    const cz = this.cz;
    const hx = 5.6;   // 11.2m wide
    const hz = 6.6;   // 13.2m deep (North front at z = 9.9, South back at z = 23.1)
    const height = 5.8;
    const halfH = height * 0.5;
    const ht = 0.16;
    const wallColor = '#fffdf7';

    // 1. Hollow walls with wide open double doorway on NORTH (-Z) face (z = cz - hz = 9.9)!
    // South back wall (+Z)
    this.helpers.addStaticBox(cx, halfH, cz + hz - ht, hx, halfH, ht, wallColor);
    // West left wall (-X)
    this.helpers.addStaticBox(cx - hx + ht, halfH, cz, ht, halfH, hz, wallColor);
    // East right wall (+X)
    this.helpers.addStaticBox(cx + hx - ht, halfH, cz, ht, halfH, hz, wallColor);

    // North front wall (-Z) split cleanly around a 2.8m wide x 3.0m tall doorway!
    const frontZ = cz - hz + ht;
    const doorHalfW = 1.4;
    const sideSpan = hx - doorHalfW; // 4.2m each side
    this.helpers.addStaticBox(cx - hx + sideSpan * 0.5, halfH, frontZ, sideSpan * 0.5, halfH, ht, wallColor);
    this.helpers.addStaticBox(cx + doorHalfW + sideSpan * 0.5, halfH, frontZ, sideSpan * 0.5, halfH, ht, wallColor);
    // Lintel above doorway (y = 3.0 .. 5.8)
    this.helpers.addStaticBox(cx, 4.4, frontZ, doorHalfW + 0.05, 1.4, ht, wallColor);

    // Ceiling slab
    this.helpers.addStaticBox(cx, height - 0.12, cz, hx, 0.12, hz, wallColor);

    // Warm marble floor + Red Carpet central aisle!
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(hx * 2 - 0.2, 0.08, hz * 2 - 0.2),
      new THREE.MeshStandardMaterial({ color: '#f5efe6', roughness: 0.78 })
    );
    floor.position.set(cx, 0.04, cz);
    floor.receiveShadow = true;
    this.scene.add(floor);

    const carpet = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.03, hz * 2 - 1.4),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.85 })
    );
    carpet.position.set(cx, 0.09, cz - 0.2);
    carpet.receiveShadow = true;
    this.scene.add(carpet);

    // Swung-open welcoming wooden double doors on North entrance!
    const doorMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.65 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.28, metalness: 0.6 });
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(cx + side * doorHalfW, 0, frontZ + 0.1);
      pivot.rotation.y = -side * 1.25; // swung inward open!
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.32, 2.9, 0.09), doorMat);
      leaf.position.set(-side * 0.66, 1.48, 0);
      leaf.castShadow = true;
      pivot.add(leaf);
      this.scene.add(pivot);
    }

    // Pitched Red-Terracotta Roof & Tall Bell Tower with Golden Cross!
    const roofMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.65 });
    const roofSlopeL = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.28, hz * 2 + 0.8), roofMat);
    roofSlopeL.position.set(cx - 2.9, height + 1.15, cz);
    roofSlopeL.rotation.z = 0.4;
    roofSlopeL.castShadow = true;
    const roofSlopeR = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.28, hz * 2 + 0.8), roofMat);
    roofSlopeR.position.set(cx + 2.9, height + 1.15, cz);
    roofSlopeR.rotation.z = -0.4;
    roofSlopeR.castShadow = true;
    this.scene.add(roofSlopeL, roofSlopeR);

    // Bell Tower above North entrance
    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 4.2, 2.8),
      new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.7 })
    );
    tower.position.set(cx, height + 2.1, frontZ + 1.2);
    tower.castShadow = true;
    const steeple = new THREE.Mesh(new THREE.ConeGeometry(2.2, 3.2, 4), roofMat);
    steeple.position.set(cx, height + 5.7, frontZ + 1.2);
    steeple.rotation.y = Math.PI / 4;
    steeple.castShadow = true;
    this.scene.add(tower, steeple);

    // Gleaming Golden Cross atop the steeple!
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.65, 0.18), goldMat);
    crossV.position.set(cx, height + 8.0, frontZ + 1.2);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.18, 0.18), goldMat);
    crossH.position.set(cx, height + 8.3, frontZ + 1.2);
    this.scene.add(crossV, crossH);

    // Colorful Glowing Stained Glass Windows along West & East walls!
    const glassColors = ['#38bdf8', '#fbbf24', '#f472b6', '#34d399'];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const col = glassColors[(i + (side > 0 ? 1 : 0)) % glassColors.length];
        const win = new THREE.Mesh(
          new THREE.BoxGeometry(0.38, 2.2, 1.35),
          new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 0.45,
            roughness: 0.2
          })
        );
        win.position.set(cx + side * (hx - 0.14), 3.1, cz - 3.6 + i * 3.6);
        this.scene.add(win);
      }
    }

    // Interior lighting handled by roving playerFillLight + glowing stained glass!
  }

  private buildAltarWithJesusAndPastor(): void {
    const cx = this.cx;
    const altarZ = this.cz + 4.6; // South end of interior, facing North (-Z)!

    // Raised wooden altar stage
    this.helpers.addStaticBox(cx, 0.24, altarZ, 4.4, 0.24, 1.75, '#d4a373');

    // Golden Cross on the back wall behind the altar
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 0.35,
      roughness: 0.28,
      metalness: 0.55
    });
    const wallCrossV = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.2, 0.14), goldMat);
    wallCrossV.position.set(cx, 3.6, this.cz + 6.32);
    const wallCrossH = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.2, 0.14), goldMat);
    wallCrossH.position.set(cx, 4.0, this.cz + 6.32);
    this.scene.add(wallCrossV, wallCrossH);

    // --- ✨ JESUS AT THE CENTER OF THE ALTAR ---
    const jesusGroup = new THREE.Group();
    jesusGroup.position.set(cx - 0.85, 0.48, altarZ + 0.35);

    const skinMat = new THREE.MeshStandardMaterial({ color: '#e5b887', roughness: 0.55 });
    const whiteRobeMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 });
    const redSashMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 });
    const hairMat = new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.75 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2 });

    // Flowing white tunic + crimson diagonal sash
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.48, 1.35, 16), whiteRobeMat);
    robe.position.y = 0.68;
    robe.castShadow = true;
    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.15, 0.78), redSashMat);
    sash.position.set(0.06, 0.75, 0);
    sash.rotation.z = -0.35;
    jesusGroup.add(robe, sash);

    // Serene head, shoulder-length brown hair, beard & glowing Golden Halo!
    const jHead = new THREE.Group();
    jHead.position.set(0, 1.62, 0);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), skinMat);
    skull.castShadow = true;
    const hairTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hairMat
    );
    hairTop.position.y = 0.03;
    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.52, 0.26), hairMat);
    hairBack.position.set(0, -0.1, 0.16);
    const beard = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.16), hairMat);
    beard.position.set(0, -0.2, -0.22);
    jHead.add(skull, hairTop, hairBack, beard);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), darkMat);
      eye.position.set(side * 0.095, 0.04, -0.26);
      jHead.add(eye);
    }

    // Soft glowing Golden Halo behind head!
    this.jesusHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.045, 10, 24),
      new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#fbbf24',
        emissiveIntensity: 1.5
      })
    );
    this.jesusHalo.position.set(0, 0.15, 0.18);
    jHead.add(this.jesusHalo);
    jesusGroup.add(jHead);

    // Welcoming open arms!
    const makeJesusArm = (side: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.42, 1.18, 0);
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.42, 6, 10), whiteRobeMat);
      sleeve.position.y = -0.22;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), skinMat);
      hand.position.y = -0.48;
      pivot.add(sleeve, hand);
      return pivot;
    };
    this.jesusLeftArm = makeJesusArm(-1);
    this.jesusRightArm = makeJesusArm(1);
    this.jesusLeftArm.rotation.z = -0.75;
    this.jesusRightArm.rotation.z = 0.75;
    this.jesusLeftArm.rotation.x = -0.45;
    this.jesusRightArm.rotation.x = -0.45;
    jesusGroup.add(this.jesusLeftArm, this.jesusRightArm);
    this.scene.add(jesusGroup);

    // --- 📖 THE PASTOR AT THE WOODEN PULPIT ---
    const pulpitX = cx + 1.25;
    const pulpitZ = altarZ - 0.55;
    // Wooden Pulpit + Open Bible on top!
    this.helpers.addStaticBox(pulpitX, 0.92, pulpitZ, 0.48, 0.44, 0.36, '#78350f');
    const bibleLeft = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.05, 0.42),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8 })
    );
    bibleLeft.position.set(pulpitX - 0.15, 1.4, pulpitZ);
    bibleLeft.rotation.z = 0.14;
    const bibleRight = bibleLeft.clone();
    bibleRight.position.x = pulpitX + 0.15;
    bibleRight.rotation.z = -0.14;
    this.scene.add(bibleLeft, bibleRight);

    // Pastor character standing right behind the pulpit!
    const pastorGroup = new THREE.Group();
    pastorGroup.position.set(pulpitX, 0.48, pulpitZ + 0.75);
    const suitMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 });

    const pTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.42, 8, 14), suitMat);
    pTorso.position.y = 0.76;
    pTorso.castShadow = true;
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.1), shirtMat);
    collar.position.set(0, 1.08, -0.28);
    pastorGroup.add(pTorso, collar);

    for (const side of [-0.15, 0.15]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.28, 6, 10), suitMat);
      leg.position.set(side, 0.24, 0);
      pastorGroup.add(leg);
    }

    this.pastorHead = new THREE.Group();
    this.pastorHead.position.set(0, 1.42, 0);
    const pHeadMesh = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), skinMat);
    pHeadMesh.castShadow = true;
    this.pastorHead.add(pHeadMesh);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), darkMat);
      eye.position.set(side * 0.095, 0.04, -0.25);
      this.pastorHead.add(eye);
    }
    pastorGroup.add(this.pastorHead);

    const pArmL = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.34, 6, 10), suitMat);
    pArmL.position.set(-0.38, 0.76, -0.15);
    pArmL.rotation.x = -0.6;
    pastorGroup.add(pArmL);

    this.pastorRightArm = new THREE.Group();
    this.pastorRightArm.position.set(0.38, 0.96, 0);
    const pArmR = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.34, 6, 10), suitMat);
    pArmR.position.y = -0.2;
    this.pastorRightArm.add(pArmR);
    pastorGroup.add(this.pastorRightArm);
    this.scene.add(pastorGroup);
  }

  private createSeatedPerson(colorHex: string): ChurchPerson {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.45 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.25 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25 });

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.36, 8, 12), bodyMat);
    torso.position.y = 0.62;
    torso.castShadow = true;
    group.add(torso);

    // Seated legs bent forward (+Z is forward for congregation facing the altar!)
    for (const side of [-0.14, 0.14]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.24, 6, 8), bodyMat);
      leg.rotation.x = Math.PI / 2;
      leg.position.set(side, 0.34, 0.22);
      group.add(leg);
    }

    const head = new THREE.Group();
    head.position.set(0, 1.22, 0);
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), bodyMat);
    headMesh.castShadow = true;
    head.add(headMesh);
    for (const side of [-1, 1]) {
      const ew = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), whiteMat);
      ew.position.set(side * 0.085, 0.03, 0.21);
      const ep = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), darkMat);
      ep.position.set(side * 0.085, 0.03, 0.245);
      head.add(ew, ep);
    }
    group.add(head);

    const makeArm = (side: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.33, 0.8, 0);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.3, 6, 8), bodyMat);
      arm.position.y = -0.16;
      pivot.add(arm);
      return pivot;
    };
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);
    group.add(leftArm, rightArm);

    return { group, head, leftArm, rightArm, phase: Math.random() * Math.PI * 2 };
  }

  private buildPewsAndCongregation(): void {
    // 6 Wooden Pews (3 rows on West side, 3 rows on East side of the red carpet aisle)
    const rowZs = [this.cz - 3.2, this.cz - 0.8, this.cz + 1.6];
    const sideXs = [this.cx - 3.1, this.cx + 3.1];
    const palette = WOBBLY_COLORS.map((c) => c.hex);
    let personIdx = 0;

    rowZs.forEach((pz, rowIdx) => {
      sideXs.forEach((px, sideIdx) => {
        // Solid wooden pew bench + backrest!
        this.helpers.addStaticBox(px, 0.32, pz, 1.75, 0.32, 0.38, '#92400e');
        this.helpers.addStaticBox(px, 0.78, pz - 0.32, 1.75, 0.38, 0.1, '#78350f');

        // Seat 3 people on back/middle pews, and 2 people + 1 open player seat on the front pews!
        const slots = [-1.15, 0, 1.15];
        slots.forEach((xOff, slotIdx) => {
          const isPlayerSeat = rowIdx === 2 && ((sideIdx === 0 && slotIdx === 2) || (sideIdx === 1 && slotIdx === 0));
          if (isPlayerSeat) {
            this.seats.push({
              id: `church-pew-${sideIdx}`,
              kind: 'stool',
              label: 'Banco da Igreja ⛪',
              actionHint: 'Assistindo ao culto com Jesus e o Pastor! | C ou Espaço: Levantar',
              maxInteractDist: 2.7,
              dismountBoost: 5.5,
              getPose: (outPos, outQuat, outVel) => {
                outPos.set(px + xOff, 0.84, pz + 0.05);
                outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI); // face South (+Z) toward Altar!
                outVel.set(0, 0, 0);
              }
            });
          } else {
            const person = this.createSeatedPerson(palette[personIdx % palette.length]);
            person.group.position.set(px + xOff, 0.42, pz + 0.06);
            this.scene.add(person.group);
            this.congregation.push(person);
            personIdx++;
          }
        });
      });
    });
  }

  public update(dt: number, _character: WobblyCharacter): void {
    this.elapsed += dt;

    // 1. Softly glowing Halo & welcoming arms on Jesus
    if (this.jesusHalo) {
      this.jesusHalo.scale.setScalar(1 + Math.sin(this.elapsed * 2.4) * 0.06);
    }
    if (this.jesusLeftArm && this.jesusRightArm) {
      const sway = Math.sin(this.elapsed * 1.6) * 0.08;
      this.jesusLeftArm.rotation.z = -0.75 + sway;
      this.jesusRightArm.rotation.z = 0.75 - sway;
    }

    // 2. Pastor warmly gesturing & preaching!
    if (this.pastorRightArm && this.pastorHead) {
      this.pastorRightArm.rotation.x = -0.85 + Math.sin(this.elapsed * 3.8) * 0.35;
      this.pastorHead.rotation.y = Math.sin(this.elapsed * 1.3) * 0.38;
    }

    // 3. Congregation gently nodding & praising!
    for (const p of this.congregation) {
      const t = this.elapsed + p.phase;
      p.head.rotation.x = Math.sin(t * 2.4) * 0.1;
      p.leftArm.rotation.x = -0.35 + Math.sin(t * 2.2) * 0.18;
      p.rightArm.rotation.x = -0.35 + Math.sin(t * 2.2 + 0.4) * 0.18;
    }
  }
}
