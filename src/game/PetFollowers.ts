import * as THREE from 'three';
import { RideSeat } from './types';
import { WobblyCharacter } from './WobblyCharacter';

interface FollowerPet {
  kind:
    | 'dino'
    | 'cat'
    | 'cockatiel'
    | 'pteranodon'
    | 'dog'
    | 'lion'
    | 'turtle'
    | 'fish'
    | 'shark';
  group: THREE.Group;
  pos: THREE.Vector3;
  yaw: number;
  hoverY: number;
  followIndex: number;
  sideOffset: number;
  phase: number;
  tail?: THREE.Object3D;
  wingL?: THREE.Object3D;
  wingR?: THREE.Object3D;
  head?: THREE.Object3D;
}

/**
 * 5 Adorable Animated Companion Pets that follow behind the player everywhere across all islands & space!
 * - 🦜 Cockatiel (fluttering behind shoulder)
 * - 🐶 Dog (wagging tail & hopping)
 * - 🐱 Cat (swaying tail & trotting)
 * - 🐠 Tropical Fish (swimming inside a sparkling floating water bubble!)
 * - 🐢 Turtle (waddling along happily!)
 */
export class PetFollowers {
  public enabled = true;
  public readonly seats: RideSeat[] = [];
  private pets: FollowerPet[] = [];
  private trail: THREE.Vector3[] = [];
  private elapsed = 0;

  // Rideable Pet Dinosaur (sittable & drivable with C + WASD + Shift!)
  private rideDinoGroup!: THREE.Group;
  private rideDinoTail?: THREE.Object3D;
  private rideDinoPos = new THREE.Vector3(-3.2, 1.12, 7.2);
  private rideDinoYaw = 0;
  private rideDinoSpeed = 0;
  private rideDinoVel = new THREE.Vector3();
  private rideDinoActive = false;

  constructor(private readonly scene: THREE.Scene) {
    this.spawnAllFollowers();
    this.spawnRideablePetDino();
  }

  public setEnabled(on: boolean): void {
    this.enabled = on;
    for (const p of this.pets) {
      p.group.visible = on;
    }
    if (this.rideDinoGroup) {
      this.rideDinoGroup.visible = on;
    }
  }

  private spawnAllFollowers(): void {
    const start = new THREE.Vector3(0, 1.0, 9.5);

    // Remaining companions (only Cockatiel & Pteranodon following!)
    this.addPet('cockatiel', this.buildCockatiel(), start, 1.35, 0, -0.85, 1.0);
    this.addPet('pteranodon', this.buildPteranodon(), start, 4.65, 1, 2.8, 4.2);
  }

  private spawnRideablePetDino(): void {
    const built = this.buildMiniDino();
    // Add a cute leather & gold riding saddle on the pet dinosaur's back!
    const saddle = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.08, 0.28),
      new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.65 })
    );
    saddle.position.set(0, 0.35, 0.02);
    const buckle = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.04, 0.06),
      new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.5, roughness: 0.3 })
    );
    buckle.position.set(0, 0.39, -0.08);
    built.group.add(saddle, buckle);

    built.group.scale.setScalar(3.6);
    built.group.position.copy(this.rideDinoPos);
    this.scene.add(built.group);

    this.rideDinoGroup = built.group;
    this.rideDinoTail = built.tail;

    this.seats.push({
      id: 'pet-dino-mount',
      kind: 'carousel',
      label: 'Meu Dinossauro Pet 🦖',
      actionHint: 'Montado no seu Dinossauro Pet! WASD: Andar | Shift: Correr | C ou Espaço: Descer',
      maxInteractDist: 4.5,
      dismountBoost: 5.5,
      onEnter: () => {
        this.rideDinoActive = true;
      },
      onExit: () => {
        this.rideDinoActive = false;
        this.rideDinoSpeed = 0;
        this.rideDinoVel.set(0, 0, 0);
      },
      onControl: (forward, right, sprint, dt) => {
        const maxSpd = sprint ? 16.5 : 10.5;
        if (Math.abs(forward) > 0.1) {
          this.rideDinoSpeed = THREE.MathUtils.lerp(this.rideDinoSpeed, forward * maxSpd, Math.min(1, dt * 8));
        } else {
          this.rideDinoSpeed *= Math.pow(0.84, dt * 60);
        }
        this.rideDinoYaw -= right * 2.2 * dt;

        // MiniDino faces local -Z!
        const dirX = -Math.sin(this.rideDinoYaw);
        const dirZ = -Math.cos(this.rideDinoYaw);
        const prev = this.rideDinoPos.clone();
        this.rideDinoPos.x += dirX * this.rideDinoSpeed * dt;
        this.rideDinoPos.z += dirZ * this.rideDinoSpeed * dt;
        if (dt > 0.0001) {
          this.rideDinoVel.copy(this.rideDinoPos).sub(prev).divideScalar(dt);
        }
        return false;
      },
      getPose: (outPos, outQuat, outVel) => {
        const bob =
          Math.abs(this.rideDinoSpeed) > 0.6 ? Math.abs(Math.sin(this.elapsed * 11)) * 0.18 : 0;
        outPos.set(this.rideDinoPos.x, this.rideDinoPos.y + 1.48 + bob, this.rideDinoPos.z);
        // Face same direction as dino (-Z local -> yaw + Math.PI for character +Z forward)
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.rideDinoYaw + Math.PI);
        outVel.copy(this.rideDinoVel);
      }
    });
  }

  private addPet(
    kind: FollowerPet['kind'],
    built: { group: THREE.Group; tail?: THREE.Object3D; wingL?: THREE.Object3D; wingR?: THREE.Object3D; head?: THREE.Object3D },
    start: THREE.Vector3,
    hoverY: number,
    followIndex: number,
    sideOffset: number,
    scale = 1.0
  ): void {
    const pos = start.clone().add(new THREE.Vector3(sideOffset, hoverY, 2.5 + followIndex * 1.6));
    built.group.scale.setScalar(scale);
    built.group.position.copy(pos);
    this.scene.add(built.group);
    this.pets.push({
      kind,
      group: built.group,
      pos,
      yaw: 0,
      hoverY,
      followIndex,
      sideOffset,
      phase: followIndex * 1.3,
      tail: built.tail,
      wingL: built.wingL,
      wingR: built.wingR,
      head: built.head
    });
  }

  private buildCockatiel() {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.45 });
    const headMat = new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.45 });
    const wingMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 });
    const cheekMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.4 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), bodyMat);
    body.scale.set(0.9, 1.1, 1.2);
    body.castShadow = true;
    group.add(body);

    const head = new THREE.Group();
    head.position.set(0, 0.19, -0.09);
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), headMat));
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.14 - i * 0.02, 5), headMat);
      f.position.set(0, 0.13, -0.01 + i * 0.03);
      f.rotation.x = -0.35 - i * 0.18;
      head.add(f);
    }
    for (const s of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), cheekMat);
      cheek.scale.set(0.4, 1, 1);
      cheek.position.set(s * 0.11, -0.02, -0.04);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), eyeMat);
      eye.position.set(s * 0.09, 0.035, -0.085);
      head.add(cheek, eye);
    }
    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(0.035, 0.08, 6),
      new THREE.MeshStandardMaterial({ color: '#94a3b8' })
    );
    beak.rotation.x = -Math.PI / 2 - 0.3;
    beak.position.set(0, -0.01, -0.14);
    head.add(beak);
    group.add(head);

    const wingL = new THREE.Group();
    wingL.position.set(-0.15, 0.04, 0.02);
    const wL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.28), wingMat);
    wL.position.set(-0.08, 0, 0.04);
    wingL.add(wL);

    const wingR = new THREE.Group();
    wingR.position.set(0.15, 0.04, 0.02);
    const wR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.28), wingMat);
    wR.position.set(0.08, 0, 0.04);
    wingR.add(wR);
    group.add(wingL, wingR);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.32), wingMat);
    tail.position.set(0, -0.06, 0.26);
    tail.rotation.x = -0.25;
    group.add(tail);

    return { group, head, wingL, wingR, tail };
  }

  private buildDog() {
    const group = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: '#e9a85b', roughness: 0.65 });
    const earMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.7 });
    const collarMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.54), furMat);
    body.position.y = 0.04;
    body.castShadow = true;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.06, 10), collarMat);
    collar.position.set(0, 0.14, -0.22);
    collar.rotation.x = 0.35;
    group.add(body, collar);

    const head = new THREE.Group();
    head.position.set(0, 0.25, -0.26);
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.25, 0.26), furMat));
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.12, 0.15), furMat);
    snout.position.set(0, -0.05, -0.17);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), darkMat);
    nose.position.set(0, -0.01, -0.25);
    head.add(snout, nose);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), darkMat);
      eye.position.set(s * 0.078, 0.04, -0.135);
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.18, 0.11), earMat);
      ear.position.set(s * 0.16, -0.02, -0.02);
      ear.rotation.z = s * 0.18;
      head.add(eye, ear);
    }
    group.add(head);

    for (const sx of [-0.11, 0.11]) {
      for (const sz of [-0.17, 0.17]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.2, 8), furMat);
        leg.position.set(sx, -0.13, sz);
        group.add(leg);
      }
    }

    const tail = new THREE.Group();
    tail.position.set(0, 0.13, 0.27);
    const tMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.042, 0.24, 8), earMat);
    tMesh.position.set(0, 0.09, 0.06);
    tMesh.rotation.x = 0.55;
    tail.add(tMesh);
    group.add(tail);

    return { group, head, tail };
  }

  private buildCat() {
    const group = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: '#fb923c', roughness: 0.6 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#10b981' });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.46), furMat);
    body.position.y = 0.02;
    body.castShadow = true;
    group.add(body);

    const head = new THREE.Group();
    head.position.set(0, 0.21, -0.23);
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), furMat));
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.13, 4), furMat);
      ear.position.set(s * 0.095, 0.13, -0.01);
      ear.rotation.z = -s * 0.2;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
      eye.position.set(s * 0.065, 0.03, -0.13);
      head.add(ear, eye);
    }
    group.add(head);

    for (const sx of [-0.095, 0.095]) {
      for (const sz of [-0.15, 0.15]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.035, 0.19, 8), whiteMat);
        leg.position.set(sx, -0.12, sz);
        group.add(leg);
      }
    }

    const tail = new THREE.Group();
    tail.position.set(0, 0.1, 0.22);
    const tMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.3, 8), furMat);
    tMesh.position.set(0, 0.14, 0.04);
    tMesh.rotation.x = 0.25;
    tail.add(tMesh);
    group.add(tail);

    return { group, head, tail };
  }

  private buildBubbleFish() {
    const group = new THREE.Group();
    // Sparkling floating water bubble so our cute tropical clownfish can follow us everywhere!
    const bubble = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 16, 14),
      new THREE.MeshStandardMaterial({
        color: '#7dd3fc',
        emissive: '#38bdf8',
        emissiveIntensity: 0.25,
        roughness: 0.08,
        metalness: 0.1,
        transparent: true,
        opacity: 0.36
      })
    );
    group.add(bubble);

    const mainMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.3 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), mainMat);
    body.scale.set(0.6, 1.0, 1.5);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.24, 0.07), stripeMat);
    group.add(body, stripe);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), eyeMat);
      eye.position.set(s * 0.07, 0.03, -0.13);
      group.add(eye);
    }

    const tail = new THREE.Group();
    tail.position.set(0, 0, 0.2);
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.18, 4), stripeMat);
    fin.rotation.x = -Math.PI / 2;
    fin.scale.set(0.35, 1, 1);
    fin.position.z = 0.07;
    tail.add(fin);
    group.add(tail);

    return { group, tail };
  }

  private buildTurtle(shellHex = '#15803d') {
    const group = new THREE.Group();
    const shellMat = new THREE.MeshStandardMaterial({ color: shellHex, roughness: 0.45, flatShading: true });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.6 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#84cc16', roughness: 0.55 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });

    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      shellMat
    );
    shell.scale.set(0.95, 0.82, 1.12);
    shell.position.y = -0.03;
    shell.castShadow = true;
    const belly = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.24, 0.07, 12), rimMat);
    belly.position.y = -0.07;
    group.add(shell, belly);

    const head = new THREE.Group();
    head.position.set(0, 0.01, -0.32);
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), skinMat));
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), eyeMat);
      eye.position.set(s * 0.06, 0.028, -0.07);
      head.add(eye);
    }
    group.add(head);

    for (const sx of [-0.22, 0.22]) {
      for (const sz of [-0.16, 0.16]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.14), skinMat);
        leg.position.set(sx, -0.11, sz);
        group.add(leg);
      }
    }

    return { group, head };
  }

  private buildMiniDino() {
    // Cute Baby T-Rex Dinosaur!
    const group = new THREE.Group();
    const greenMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.6 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: '#bef264', roughness: 0.65 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#facc15' });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.38, 0.58), greenMat);
    body.position.y = 0.14;
    body.rotation.x = 0.2;
    body.castShadow = true;
    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.48), bellyMat);
    belly.position.set(0, -0.02, -0.03);
    group.add(body, belly);

    const head = new THREE.Group();
    head.position.set(0, 0.44, -0.34);
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.26, 0.4), greenMat));
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
      eye.position.set(s * 0.15, 0.05, -0.06);
      head.add(eye);
    }
    group.add(head);

    for (const s of [-0.14, 0.14]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.16), greenMat);
      leg.position.set(s, -0.14, 0.04);
      group.add(leg);
    }

    const tail = new THREE.Group();
    tail.position.set(0, 0.12, 0.28);
    const tMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.52), greenMat);
    tMesh.position.set(0, -0.04, 0.24);
    tail.add(tMesh);
    group.add(tail);

    return { group, head, tail };
  }

  private buildPteranodon() {
    // Soaring Pteranodon with crest & wide flapping wings!
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: '#a855f7', roughness: 0.45 });
    const beakMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.4 });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), mat);
    body.scale.set(0.8, 0.65, 1.75);
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.36, 4), mat);
    crest.rotation.x = Math.PI / 2 - 0.2;
    crest.position.set(0, 0.1, 0.1);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.44, 6), beakMat);
    beak.rotation.x = -Math.PI / 2;
    beak.position.set(0, 0.02, -0.44);
    group.add(body, crest, beak);

    const makeWing = (side: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.14, 0.03, 0);
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.32), mat);
      w.position.set(side * 0.38, 0, 0.02);
      w.castShadow = true;
      pivot.add(w);
      return pivot;
    };
    const wingL = makeWing(-1);
    const wingR = makeWing(1);
    group.add(wingL, wingR);

    return { group, wingL, wingR };
  }

  private buildLion() {
    // Cute Lion with fluffy golden-brown mane & tufted tail!
    const group = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.6 });
    const maneMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.85, flatShading: true });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.3, 0.6), furMat);
    body.position.y = 0.06;
    body.castShadow = true;
    group.add(body);

    const head = new THREE.Group();
    head.position.set(0, 0.28, -0.28);
    const mane = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), maneMat);
    mane.castShadow = true;
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.24), furMat);
    face.position.z = -0.1;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), darkMat);
    nose.position.set(0, -0.02, -0.23);
    head.add(mane, face, nose);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), darkMat);
      eye.position.set(s * 0.075, 0.04, -0.22);
      head.add(eye);
    }
    group.add(head);

    for (const sx of [-0.13, 0.13]) {
      for (const sz of [-0.2, 0.2]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.24, 8), furMat);
        leg.position.set(sx, -0.14, sz);
        group.add(leg);
      }
    }

    const tail = new THREE.Group();
    tail.position.set(0, 0.14, 0.3);
    const tStick = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.34, 6), furMat);
    tStick.position.set(0, 0.08, 0.14);
    tStick.rotation.x = 1.05;
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), maneMat);
    tuft.position.set(0, 0.16, 0.28);
    tail.add(tStick, tuft);
    group.add(tail);

    return { group, head, tail };
  }

  private buildBubbleShark() {
    // Mini Shark swimming inside a glowing floating water bubble!
    const group = new THREE.Group();
    const bubble = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 16, 14),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.25,
        roughness: 0.08,
        transparent: true,
        opacity: 0.34
      })
    );
    group.add(bubble);

    const topMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.38 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.45 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a' });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), topMat);
    body.scale.set(0.8, 0.78, 2.2);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), bellyMat);
    belly.scale.set(0.75, 0.55, 1.8);
    belly.position.y = -0.04;
    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 4), topMat);
    dorsal.scale.set(0.35, 1, 1.2);
    dorsal.position.set(0, 0.16, 0.02);
    group.add(body, belly, dorsal);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eyeMat);
      eye.position.set(s * 0.075, 0.03, -0.22);
      group.add(eye);
    }

    const tail = new THREE.Group();
    tail.position.set(0, 0, 0.28);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 0.14), topMat);
    fin.position.z = 0.08;
    tail.add(fin);
    group.add(tail);

    return { group, tail };
  }

  public update(dt: number, character: WobblyCharacter): void {
    if (!this.enabled) return;
    this.elapsed += dt;

    const charPos = character.getPosition();

    // Record breadcrumb trail whenever player moves > 0.25m
    if (this.trail.length === 0 || this.trail[0].distanceTo(charPos) > 0.25) {
      this.trail.unshift(charPos.clone());
      if (this.trail.length > 96) {
        this.trail.pop();
      }
    }

    const backX = Math.sin(character.facingYaw);
    const backZ = Math.cos(character.facingYaw);
    const rightX = Math.cos(character.facingYaw);
    const rightZ = -Math.sin(character.facingYaw);

    for (const pet of this.pets) {
      const t = this.elapsed + pet.phase;
      const trailIdx = Math.min(this.trail.length - 1, (pet.followIndex + 1) * 5);

      let target: THREE.Vector3;
      if (this.trail.length > trailIdx + 1) {
        const pt = this.trail[trailIdx];
        target = new THREE.Vector3(
          pt.x + rightX * pet.sideOffset,
          pt.y - 0.72 + pet.hoverY,
          pt.z + rightZ * pet.sideOffset
        );
      } else {
        const distBack = 1.65 + pet.followIndex * 0.95;
        target = new THREE.Vector3(
          charPos.x + backX * distBack + rightX * pet.sideOffset,
          charPos.y - 0.72 + pet.hoverY,
          charPos.z + backZ * distBack + rightZ * pet.sideOffset
        );
      }

      // Snap closer if player teleported very far away (checkpoint / respawn)
      const dist = pet.pos.distanceTo(target);
      if (dist > 26) {
        pet.pos.copy(target);
      } else {
        const isFlyer = pet.kind === 'cockatiel' || pet.kind === 'pteranodon' || pet.kind === 'fish' || pet.kind === 'shark';
        const followRate = isFlyer ? 7.5 : 6.2;
        pet.pos.lerp(target, 1 - Math.exp(-followRate * dt));
      }

      // Face movement direction (or toward player)
      const dx = target.x - pet.pos.x;
      const dz = target.z - pet.pos.z;
      if (Math.hypot(dx, dz) > 0.08) {
        const desiredYaw = Math.atan2(-dx, -dz);
        let diff = ((desiredYaw - pet.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        pet.yaw += diff * Math.min(1, dt * 8);
      }

      // Cute per-pet procedural animations!
      let yBob = 0;
      if (pet.kind === 'cockatiel' || pet.kind === 'pteranodon') {
        yBob = Math.sin(t * 4.8) * 0.2;
        const flap = Math.sin(t * (pet.kind === 'pteranodon' ? 10 : 17)) * 0.65;
        if (pet.wingL) pet.wingL.rotation.z = flap;
        if (pet.wingR) pet.wingR.rotation.z = -flap;
      } else if (pet.kind === 'fish' || pet.kind === 'shark') {
        yBob = Math.sin(t * 3.0) * 0.16;
        if (pet.tail) pet.tail.rotation.y = Math.sin(t * 11) * 0.45;
      } else if (pet.kind === 'dog' || pet.kind === 'lion' || pet.kind === 'dino') {
        yBob = dist > 0.35 ? Math.abs(Math.sin(t * 10.5)) * 0.16 : 0;
        if (pet.tail) pet.tail.rotation.z = Math.sin(t * 14) * 0.55;
      } else if (pet.kind === 'cat') {
        yBob = dist > 0.35 ? Math.abs(Math.sin(t * 9.5)) * 0.1 : 0;
        if (pet.tail) pet.tail.rotation.z = Math.sin(t * 4.5) * 0.4;
      } else {
        yBob = dist > 0.35 ? Math.abs(Math.sin(t * 6.5)) * 0.05 : 0;
        if (pet.head) pet.head.position.z = -0.31 + Math.sin(t * 2.8) * 0.025;
      }

      pet.group.position.set(pet.pos.x, pet.pos.y + yBob, pet.pos.z);
      pet.group.rotation.y = pet.yaw;
    }

    // Update Rideable Pet Dinosaur visual pose & happy tail wag!
    if (this.rideDinoGroup) {
      const moving = this.rideDinoActive && Math.abs(this.rideDinoSpeed) > 0.6;
      const stompBob = moving ? Math.abs(Math.sin(this.elapsed * 11)) * 0.18 : Math.sin(this.elapsed * 2.2) * 0.03;
      this.rideDinoGroup.position.set(this.rideDinoPos.x, this.rideDinoPos.y + stompBob, this.rideDinoPos.z);
      this.rideDinoGroup.rotation.y = this.rideDinoYaw;
      if (this.rideDinoTail) {
        this.rideDinoTail.rotation.y = Math.sin(this.elapsed * (moving ? 10 : 4)) * 0.35;
      }
    }
  }
}
