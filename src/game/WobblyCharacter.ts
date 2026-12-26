import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { ThrowSolution, solveBasketVelocity } from './ThrowAimVisualizer';
import { GrabbableProp, HatType, RideSeat } from './types';

export const COLLISION_GROUP_WORLD = 0x0001;
export const COLLISION_GROUP_PLAYER = 0x0002;
export const COLLISION_GROUP_PROP = 0x0004;

export function makeCollisionGroups(membership: number, filter: number): number {
  return ((membership & 0xffff) << 16) | (filter & 0xffff);
}

export interface HandGrabState {
  side: 'left' | 'right';
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  mesh: THREE.Mesh;
  armMesh: THREE.Mesh;
  reaching: boolean;
  grabbedProp: GrabbableProp | null;
  grabJoint: RAPIER.ImpulseJoint | null;
}

export interface CharacterInput {
  forward: number; // -1..1
  right: number;   // -1..1
  sprint: boolean;
  jumpPressed: boolean;
  leftGrab: boolean;
  rightGrab: boolean;
  throwSolution: ThrowSolution | null;
  ragdollToggled: boolean;
}

export class WobblyCharacter {
  public torsoBody: RAPIER.RigidBody;
  public torsoCollider: RAPIER.Collider;
  public headBody: RAPIER.RigidBody;
  public headCollider: RAPIER.Collider;
  public neckJoint: RAPIER.ImpulseJoint;

  public leftHand: HandGrabState;
  public rightHand: HandGrabState;

  public torsoGroup: THREE.Group;
  public headGroup: THREE.Group;
  private hatMount: THREE.Group;
  private propellerBlade: THREE.Object3D | null = null;
  private smileMesh: THREE.Mesh;
  private surpriseMouthMesh: THREE.Mesh;

  private leftLegPivot: THREE.Group;
  private rightLegPivot: THREE.Group;

  private bodyMaterial: THREE.MeshStandardMaterial;
  private accentMaterial: THREE.MeshStandardMaterial;

  public facingYaw = 0;
  public isGrounded = false;
  public isRagdolled = false;
  public seatedOn: RideSeat | null = null;
  private seatPos = new THREE.Vector3();
  private seatQuat = new THREE.Quaternion();
  private seatVel = new THREE.Vector3();
  private sitTime = 0;
  private autoRecoverTimer = 0;
  private jumpCooldown = 0;
  private grabCooldown = 0;
  private thrownPropsNoPlayerCollide: { prop: GrabbableProp; timer: number }[] = [];
  private walkCycle = 0;
  private lastVerticalVel = 0;
  private bounceCooldown = 0;

  private readonly rideHeight = 0.74;
  private readonly spawnPos = new THREE.Vector3(0, 1.8, 7.5);

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager
  ) {
    const playerGroups = makeCollisionGroups(
      COLLISION_GROUP_PLAYER,
      COLLISION_GROUP_WORLD | COLLISION_GROUP_PROP
    );

    this.bodyMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffd93b'),
      roughness: 0.42,
      metalness: 0.04
    });

    this.accentMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1e293b'),
      roughness: 0.55
    });

    // 1. Torso physics body
    const torsoDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(this.spawnPos.x, this.spawnPos.y, this.spawnPos.z)
      .setLinearDamping(0.35)
      .setAngularDamping(1.6)
      .setCcdEnabled(true);
    this.torsoBody = this.world.createRigidBody(torsoDesc);

    const torsoColDesc = RAPIER.ColliderDesc.capsule(0.24, 0.34)
      .setMass(6.0)
      .setFriction(0.6)
      .setRestitution(0.12)
      .setCollisionGroups(playerGroups);
    this.torsoCollider = this.world.createCollider(torsoColDesc, this.torsoBody);

    // 2. Head physics body
    const headDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(this.spawnPos.x, this.spawnPos.y + 0.72, this.spawnPos.z)
      .setLinearDamping(0.4)
      .setAngularDamping(1.2);
    this.headBody = this.world.createRigidBody(headDesc);

    const headColDesc = RAPIER.ColliderDesc.ball(0.27)
      .setMass(0.8)
      .setFriction(0.4)
      .setRestitution(0.2)
      .setCollisionGroups(playerGroups);
    this.headCollider = this.world.createCollider(headColDesc, this.headBody);

    // Spherical neck joint connecting torso top to head bottom
    const neckJointData = RAPIER.JointData.spherical(
      { x: 0, y: 0.46, z: 0 },
      { x: 0, y: -0.26, z: 0 }
    );
    this.neckJoint = this.world.createImpulseJoint(
      neckJointData,
      this.torsoBody,
      this.headBody,
      true
    );

    // 3. Visual meshes for torso + legs
    this.torsoGroup = new THREE.Group();
    const bellyGeo = new THREE.CapsuleGeometry(0.34, 0.42, 12, 20);
    const bellyMesh = new THREE.Mesh(bellyGeo, this.bodyMaterial);
    bellyMesh.castShadow = true;
    bellyMesh.receiveShadow = true;
    this.torsoGroup.add(bellyMesh);

    // Cute tiny overalls / belt stripe for Wobbly charm
    const beltGeo = new THREE.CylinderGeometry(0.352, 0.352, 0.12, 20);
    const beltMat = new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.5 });
    const beltMesh = new THREE.Mesh(beltGeo, beltMat);
    beltMesh.position.y = -0.18;
    beltMesh.castShadow = true;
    this.torsoGroup.add(beltMesh);

    const buckleGeo = new THREE.BoxGeometry(0.11, 0.08, 0.06);
    const buckleMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.3, metalness: 0.4 });
    const buckle = new THREE.Mesh(buckleGeo, buckleMat);
    buckle.position.set(0, -0.18, -0.34);
    this.torsoGroup.add(buckle);

    // Legs (procedural animated)
    this.leftLegPivot = this.createLegMesh(-0.16);
    this.rightLegPivot = this.createLegMesh(0.16);
    this.torsoGroup.add(this.leftLegPivot, this.rightLegPivot);
    this.scene.add(this.torsoGroup);

    // 4. Visual head + face + hat mount
    this.headGroup = new THREE.Group();
    const headGeo = new THREE.SphereGeometry(0.28, 22, 18);
    const headMesh = new THREE.Mesh(headGeo, this.bodyMaterial);
    headMesh.scale.set(1.04, 0.96, 1.0);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    this.headGroup.add(headMesh);

    // Eyes (facing -Z in local space!)
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25 });
    const pupilMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2 });
    const cheekMat = new THREE.MeshStandardMaterial({ color: '#fb7185', roughness: 0.6 });

    for (const side of [-1, 1]) {
      const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 12), whiteMat);
      eyeWhite.position.set(side * 0.1, 0.04, -0.245);
      this.headGroup.add(eyeWhite);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 10), pupilMat);
      pupil.position.set(side * 0.1, 0.04, -0.292);
      this.headGroup.add(pupil);

      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), cheekMat);
      cheek.scale.set(1.2, 0.7, 0.4);
      cheek.position.set(side * 0.17, -0.04, -0.23);
      this.headGroup.add(cheek);
    }

    // Happy smile
    const smileGeo = new THREE.TorusGeometry(0.065, 0.015, 8, 16, Math.PI);
    this.smileMesh = new THREE.Mesh(smileGeo, this.accentMaterial);
    this.smileMesh.position.set(0, -0.045, -0.265);
    this.smileMesh.rotation.z = Math.PI;
    this.headGroup.add(this.smileMesh);

    // Surprised 'O' mouth when ragdolled or launched
    const surpriseGeo = new THREE.TorusGeometry(0.045, 0.014, 8, 16);
    this.surpriseMouthMesh = new THREE.Mesh(surpriseGeo, this.accentMaterial);
    this.surpriseMouthMesh.position.set(0, -0.07, -0.265);
    this.surpriseMouthMesh.visible = false;
    this.headGroup.add(this.surpriseMouthMesh);

    this.hatMount = new THREE.Group();
    this.hatMount.position.set(0, 0.25, 0);
    this.headGroup.add(this.hatMount);

    this.scene.add(this.headGroup);

    // 5. Left and Right active-ragdoll hands
    this.leftHand = this.createHand('left', playerGroups);
    this.rightHand = this.createHand('right', playerGroups);

    // Start with a fun default cap!
    this.setHat('cap');
  }

  private createLegMesh(xOffset: number): THREE.Group {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, -0.32, 0);

    const legMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.1, 0.24, 8, 12),
      this.bodyMaterial
    );
    legMesh.position.y = -0.18;
    legMesh.castShadow = true;
    pivot.add(legMesh);

    const shoeMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.45 });
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.11, 0.27), shoeMat);
    shoe.position.set(0, -0.34, -0.05);
    shoe.castShadow = true;
    pivot.add(shoe);

    return pivot;
  }

  private createHand(side: 'left' | 'right', playerGroups: number): HandGrabState {
    const sign = side === 'left' ? -1 : 1;
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(this.spawnPos.x + sign * 0.52, this.spawnPos.y + 0.05, this.spawnPos.z)
      .setLinearDamping(3.0)
      .setAngularDamping(2.0);
    const body = this.world.createRigidBody(bodyDesc);

    const colDesc = RAPIER.ColliderDesc.ball(0.125)
      .setMass(0.45)
      .setFriction(0.9)
      .setRestitution(0.1)
      .setCollisionGroups(playerGroups);
    const collider = this.world.createCollider(colDesc, body);

    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 14), this.bodyMaterial);
    mesh.castShadow = true;
    this.scene.add(mesh);

    const armGeo = new THREE.CylinderGeometry(0.08, 0.088, 1, 10);
    const armMesh = new THREE.Mesh(armGeo, this.bodyMaterial);
    armMesh.castShadow = true;
    this.scene.add(armMesh);

    return {
      side,
      body,
      collider,
      mesh,
      armMesh,
      reaching: false,
      grabbedProp: null,
      grabJoint: null
    };
  }

  public setColor(hex: string): void {
    this.bodyMaterial.color.set(hex);
  }

  public setHat(hat: HatType): void {
    while (this.hatMount.children.length > 0) {
      this.hatMount.remove(this.hatMount.children[0]);
    }
    this.propellerBlade = null;

    if (hat === 'none') return;

    if (hat === 'cap') {
      const capMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.45 });
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.27, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
        capMat
      );
      dome.position.y = -0.06;
      dome.castShadow = true;
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.24), capMat);
      brim.position.set(0, -0.02, -0.25);
      brim.rotation.x = 0.1;
      brim.castShadow = true;
      this.hatMount.add(dome, brim);
    } else if (hat === 'tophat') {
      const blackMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55 });
      const bandMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 20), blackMat);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.36, 20), blackMat);
      crown.position.y = 0.2;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.22, 0.07, 20), bandMat);
      band.position.y = 0.06;
      brim.castShadow = crown.castShadow = true;
      this.hatMount.add(brim, crown, band);
    } else if (hat === 'chef') {
      const whiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.23, 0.16, 18), whiteMat);
      base.position.y = 0.06;
      base.castShadow = true;
      this.hatMount.add(base);
      const puffs = [
        [0, 0.25, 0, 0.19],
        [-0.12, 0.21, -0.07, 0.13],
        [0.12, 0.21, -0.07, 0.13],
        [-0.1, 0.21, 0.1, 0.13],
        [0.1, 0.21, 0.1, 0.13]
      ];
      for (const [x, y, z, r] of puffs) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 12), whiteMat);
        puff.position.set(x, y, z);
        puff.castShadow = true;
        this.hatMount.add(puff);
      }
    } else if (hat === 'crown') {
      const goldMat = new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        roughness: 0.25,
        metalness: 0.65
      });
      const gemMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.2 });
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.2, 0.14, 16), goldMat);
      ring.position.y = 0.06;
      ring.castShadow = true;
      this.hatMount.add(ring);
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 6), goldMat);
        spike.position.set(Math.sin(angle) * 0.2, 0.17, Math.cos(angle) * 0.2);
        this.hatMount.add(spike);
      }
      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), gemMat);
      gem.position.set(0, 0.08, -0.22);
      this.hatMount.add(gem);
    } else if (hat === 'propeller') {
      const domeMat = new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.4 });
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(0.27, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
        domeMat
      );
      dome.position.y = -0.06;
      const pin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.1, 8),
        new THREE.MeshStandardMaterial({ color: '#fbbf24' })
      );
      pin.position.y = 0.22;
      const bladeGroup = new THREE.Group();
      bladeGroup.position.y = 0.26;
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.02, 0.07),
        new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 })
      );
      bladeGroup.add(blade);
      this.propellerBlade = bladeGroup;
      this.hatMount.add(dome, pin, bladeGroup);
    }
  }

  public getPosition(out = new THREE.Vector3()): THREE.Vector3 {
    const t = this.torsoBody.translation();
    return out.set(t.x, t.y, t.z);
  }

  public triggerKnockdown(duration = 1.6): void {
    if (!this.isRagdolled) {
      this.audio.playRagdoll(true);
    }
    this.isRagdolled = true;
    this.autoRecoverTimer = Math.max(this.autoRecoverTimer, duration);
    this.releaseHand(this.leftHand, false);
    this.releaseHand(this.rightHand, false);
    // Prevent hands from immediately re-grabbing the thrown prop while button is still held!
    this.grabCooldown = 0.45;
  }

  public launchUpward(impulseY: number): void {
    if (this.bounceCooldown > 0) return;
    this.bounceCooldown = 0.25;
    const v = this.torsoBody.linvel();
    this.torsoBody.setLinvel({ x: v.x, y: Math.max(v.y, 0) + impulseY, z: v.z }, true);
    this.headBody.setLinvel({ x: v.x, y: Math.max(v.y, 0) + impulseY * 1.05, z: v.z }, true);
    this.audio.playBounce();
  }

  public resetToSpawn(customPos?: THREE.Vector3): void {
    if (this.seatedOn) {
      this.standUp(false, false);
    }
    const target = customPos ?? this.spawnPos;
    this.releaseHand(this.leftHand, false);
    this.releaseHand(this.rightHand, false);
    this.grabCooldown = 0.45;
    this.isRagdolled = false;
    this.autoRecoverTimer = 0;

    this.torsoBody.setTranslation(target, true);
    this.torsoBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.torsoBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.torsoBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);

    this.headBody.setTranslation(
      { x: target.x, y: target.y + 0.72, z: target.z },
      true
    );
    this.headBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.headBody.setAngvel({ x: 0, y: 0, z: 0 }, true);

    this.leftHand.body.setTranslation(
      { x: target.x - 0.5, y: target.y, z: target.z },
      true
    );
    this.rightHand.body.setTranslation(
      { x: target.x + 0.5, y: target.y, z: target.z },
      true
    );
  }

  public findBestSeatCandidate(
    seats: RideSeat[],
    lookDir: THREE.Vector3
  ): RideSeat | null {
    const origin = this.getPosition();
    const tmpPos = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const tmpVel = new THREE.Vector3();

    let best: RideSeat | null = null;
    let bestScore = Infinity;

    const heldStoolIds = new Set(
      this.getHeldProps()
        .filter((p) => p.kind === 'stool')
        .map((p) => `stool-${p.id}`)
    );

    for (const seat of seats) {
      if (heldStoolIds.has(seat.id)) continue;
      if (seat.isAvailable && !seat.isAvailable()) continue;
      seat.getPose(tmpPos, tmpQuat, tmpVel);

      const maxDist = seat.maxInteractDist ?? 2.8;
      const toSeat = tmpPos.clone().sub(origin);
      const dist = toSeat.length();
      if (dist > maxDist) continue;

      const align = dist > 0.001 ? toSeat.normalize().dot(lookDir) : 1;
      const score = dist - align * 0.7;
      if (score < bestScore) {
        bestScore = score;
        best = seat;
      }
    }

    return best;
  }

  public sitOn(seat: RideSeat): void {
    if (this.seatedOn) {
      this.standUp(false, false);
    }
    this.isRagdolled = false;
    this.autoRecoverTimer = 0;
    this.seatedOn = seat;
    this.sitTime = 0;

    seat.onEnter?.(this.facingYaw);

    // Disable torso/head collision with world & props while seated so rides stay buttery smooth
    const seatedGroups = makeCollisionGroups(COLLISION_GROUP_PLAYER, 0);
    this.torsoCollider.setCollisionGroups(seatedGroups);
    this.headCollider.setCollisionGroups(seatedGroups);

    seat.getPose(this.seatPos, this.seatQuat, this.seatVel);
    this.torsoBody.setTranslation(this.seatPos, true);
    this.torsoBody.setRotation(this.seatQuat, true);
    this.torsoBody.setLinvel(this.seatVel, true);
    this.torsoBody.setAngvel({ x: 0, y: 0, z: 0 }, true);

    const headTarget = new THREE.Vector3(0, 0.72, 0)
      .applyQuaternion(this.seatQuat)
      .add(this.seatPos);
    this.headBody.setTranslation(headTarget, true);
    this.headBody.setRotation(this.seatQuat, true);
    this.headBody.setLinvel(this.seatVel, true);
    this.headBody.setAngvel({ x: 0, y: 0, z: 0 }, true);

    this.audio.playSit(true);
  }

  public standUp(jumpOff = false, intoRagdoll = false): void {
    if (!this.seatedOn) return;
    const seat = this.seatedOn;
    seat.getPose(this.seatPos, this.seatQuat, this.seatVel);
    seat.onExit?.();
    this.seatedOn = null;

    // Restore player collisions
    const playerGroups = makeCollisionGroups(
      COLLISION_GROUP_PLAYER,
      COLLISION_GROUP_WORLD | COLLISION_GROUP_PROP
    );
    this.torsoCollider.setCollisionGroups(playerGroups);
    this.headCollider.setCollisionGroups(playerGroups);

    // Lift slightly above seat to avoid snagging on exit
    const exitPos = this.seatPos.clone().add(new THREE.Vector3(0, 0.45, 0));
    this.torsoBody.setTranslation(exitPos, true);
    this.headBody.setTranslation(
      { x: exitPos.x, y: exitPos.y + 0.72, z: exitPos.z },
      true
    );

    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.seatQuat);
    forward.y = 0;
    if (forward.lengthSq() > 0.001) forward.normalize();

    const boostUp = jumpOff ? (seat.dismountBoost ?? 7.8) : 2.6;
    const boostFwd = jumpOff ? 2.8 : 0.8;
    const exitVel = {
      x: this.seatVel.x + forward.x * boostFwd,
      y: Math.max(0, this.seatVel.y) + boostUp,
      z: this.seatVel.z + forward.z * boostFwd
    };
    this.torsoBody.setLinvel(exitVel, true);
    this.headBody.setLinvel(exitVel, true);
    this.jumpCooldown = 0.28;
    this.isGrounded = false;

    if (intoRagdoll) {
      this.isRagdolled = true;
      this.autoRecoverTimer = 0;
      this.releaseHand(this.leftHand, false);
      this.releaseHand(this.rightHand, false);
      this.audio.playRagdoll(true);
    } else if (jumpOff) {
      this.audio.playJump();
    } else {
      this.audio.playSit(false);
    }
  }

  public findBestGrabCandidate(
    props: GrabbableProp[],
    lookDir: THREE.Vector3,
    maxDist = 2.95
  ): GrabbableProp | null {
    const origin = this.getPosition().add(new THREE.Vector3(0, 0.2, 0));
    let best: GrabbableProp | null = null;
    let bestScore = Infinity;

    for (const prop of props) {
      const pt = prop.body.translation();
      const toProp = new THREE.Vector3(pt.x - origin.x, pt.y - origin.y, pt.z - origin.z);
      const dist = toProp.length();
      if (dist > maxDist) continue;

      const dir = toProp.clone().normalize();
      const align = dir.dot(lookDir); // -1..1
      // Prefer objects in front of camera/character, allow close side grabs too
      if (align < -0.15 && dist > 1.35) continue;

      const score = dist - align * 1.15;
      if (score < bestScore) {
        bestScore = score;
        best = prop;
      }
    }

    return best;
  }

  private tryGrabWithHand(hand: HandGrabState, props: GrabbableProp[], lookDir: THREE.Vector3): void {
    if (hand.grabbedProp) return;

    const handPos = hand.body.translation();
    const torsoPos = this.torsoBody.translation();

    let best: GrabbableProp | null = null;
    let bestScore = Infinity;

    for (const prop of props) {
      const pt = prop.body.translation();
      const dxH = pt.x - handPos.x;
      const dyH = pt.y - handPos.y;
      const dzH = pt.z - handPos.z;
      const distToHand = Math.hypot(dxH, dyH, dzH);

      const dxT = pt.x - torsoPos.x;
      const dyT = pt.y - (torsoPos.y + 0.15);
      const dzT = pt.z - torsoPos.z;
      const distToTorso = Math.hypot(dxT, dyT, dzT);

      if (distToHand > 1.65 && distToTorso > 2.65) continue;

      const toProp = new THREE.Vector3(dxT, dyT, dzT).normalize();
      const align = toProp.dot(lookDir);
      if (align < 0.05 && distToHand > 1.05) continue;

      const score = Math.min(distToHand, distToTorso * 0.85) - align * 0.8;
      if (score < bestScore) {
        bestScore = score;
        best = prop;
      }
    }

    if (!best) return;

    // Snap hand close to prop surface and create a real physics spherical joint!
    const pt = best.body.translation();
    const rot = best.body.rotation();
    const propQuat = new THREE.Quaternion(rot.x, rot.y, rot.z, rot.w);
    const invPropQuat = propQuat.clone().invert();

    const worldToHand = new THREE.Vector3(
      handPos.x - pt.x,
      handPos.y - pt.y,
      handPos.z - pt.z
    );
    const len = worldToHand.length();
    // Clamp local grab anchor near prop surface so joints stay clean and tight
    const clampedOffset =
      len > 0.001
        ? worldToHand.multiplyScalar(Math.min(len, 0.42) / len)
        : new THREE.Vector3(0, 0, 0);

    const localAnchorOnProp = clampedOffset.clone().applyQuaternion(invPropQuat);

    // Move hand smoothly to anchor point before locking joint
    const worldAnchor = clampedOffset.add(new THREE.Vector3(pt.x, pt.y, pt.z));
    hand.body.setTranslation(worldAnchor, true);

    const jointData = RAPIER.JointData.spherical(
      { x: 0, y: 0, z: 0 },
      { x: localAnchorOnProp.x, y: localAnchorOnProp.y, z: localAnchorOnProp.z }
    );
    const joint = this.world.createImpulseJoint(jointData, hand.body, best.body, true);
    joint.setContactsEnabled(false);

    hand.grabbedProp = best;
    hand.grabJoint = joint;
    best.body.wakeUp();
    if (
      best.kind === 'cockatiel' ||
      best.kind === 'dog' ||
      best.kind === 'cat' ||
      best.kind === 'turtle'
    ) {
      this.audio.playPetSound(best.kind);
    } else {
      this.audio.playGrab();
    }
  }

  public releaseHand(hand: HandGrabState, playSound = true): void {
    if (hand.grabJoint) {
      this.world.removeImpulseJoint(hand.grabJoint, true);
      hand.grabJoint = null;
    }
    if (hand.grabbedProp) {
      hand.grabbedProp.body.wakeUp();
      hand.grabbedProp = null;
      if (playSound) this.audio.playRelease();
    }
  }

  public getHeldProps(): GrabbableProp[] {
    const props = new Set<GrabbableProp>();
    if (this.leftHand.grabbedProp) props.add(this.leftHand.grabbedProp);
    if (this.rightHand.grabbedProp) props.add(this.rightHand.grabbedProp);
    return Array.from(props);
  }

  public computeThrowSolution(
    lookDir: THREE.Vector3,
    hoopCenter: THREE.Vector3,
    chargeRatio: number,
    forceHoopShot = false
  ): ThrowSolution | null {
    const held = this.getHeldProps();
    if (held.length === 0) return null;

    const primary = held[0];
    const pt = primary.body.translation();
    const startPos = new THREE.Vector3(pt.x, pt.y, pt.z);

    // Check if player is near the basketball court and looking toward the hoop
    const toHoop = hoopCenter.clone().sub(startPos);
    const distToHoop = toHoop.length();
    const toHoopDir = toHoop.clone().normalize();
    const aimAlign = toHoopDir.dot(lookDir);

    const canLockHoop =
      distToHoop < 16.5 &&
      distToHoop > 1.2 &&
      startPos.z > hoopCenter.z - 0.8 &&
      (forceHoopShot || aimAlign > 0.78);

    let velocity: THREE.Vector3;
    if (canLockHoop) {
      velocity = solveBasketVelocity(startPos, hoopCenter);
    } else {
      const twoHanded =
        this.leftHand.grabbedProp !== null &&
        this.leftHand.grabbedProp === this.rightHand.grabbedProp;
      const clampedCharge = THREE.MathUtils.clamp(chargeRatio, 0, 1);
      const baseSpeed = THREE.MathUtils.lerp(7.2, twoHanded ? 19.5 : 16.5, clampedCharge);
      const mass = Math.max(0.5, primary.body.mass());
      const speed = Math.min(22, baseSpeed / Math.pow(mass, 0.2));

      const throwDir = lookDir.clone().add(new THREE.Vector3(0, 0.36, 0)).normalize();
      const v = this.torsoBody.linvel();
      velocity = new THREE.Vector3(
        v.x * 0.25 + throwDir.x * speed,
        Math.max(0, v.y * 0.2) + throwDir.y * speed,
        v.z * 0.25 + throwDir.z * speed
      );
    }

    return {
      startPos,
      velocity,
      lockedToHoop: canLockHoop,
      impactPoint: startPos.clone()
    };
  }

  public throwWithSolution(solution: ThrowSolution): boolean {
    const propsToThrow = this.getHeldProps();
    if (propsToThrow.length === 0) return false;

    this.releaseHand(this.leftHand, false);
    this.releaseHand(this.rightHand, false);
    // Prevent hands from immediately re-grabbing the thrown prop while button is still held!
    this.grabCooldown = 0.45;

    const noPlayerGroups = makeCollisionGroups(
      COLLISION_GROUP_PROP,
      COLLISION_GROUP_WORLD | COLLISION_GROUP_PROP
    );

    for (const prop of propsToThrow) {
      // Prevent thrown prop from clipping the player's own hands/head right on release!
      prop.collider.setCollisionGroups(noPlayerGroups);
      this.thrownPropsNoPlayerCollide = this.thrownPropsNoPlayerCollide.filter(
        (entry) => entry.prop !== prop
      );
      this.thrownPropsNoPlayerCollide.push({ prop, timer: 0.32 });

      prop.body.wakeUp();
      prop.body.setLinvel(
        {
          x: solution.velocity.x,
          y: solution.velocity.y,
          z: solution.velocity.z
        },
        true
      );
      prop.body.setAngvel(
        {
          x: solution.lockedToHoop ? -4.5 : (Math.random() - 0.5) * 6,
          y: (Math.random() - 0.5) * 3,
          z: (Math.random() - 0.5) * 3
        },
        true
      );
    }

    // Playful recoil nudge on character
    const recoilDir = solution.velocity.clone().normalize();
    const recoilM = this.torsoBody.mass();
    this.torsoBody.applyImpulse(
      { x: -recoilDir.x * 2.0 * recoilM, y: 0.6 * recoilM, z: -recoilDir.z * 2.0 * recoilM },
      true
    );
    this.audio.playThrow();
    return true;
  }

  public updatePhysics(
    dt: number,
    input: CharacterInput,
    camForwardXZ: THREE.Vector3,
    camRightXZ: THREE.Vector3,
    camLookDir: THREE.Vector3,
    props: GrabbableProp[]
  ): void {
    this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);
    this.bounceCooldown = Math.max(0, this.bounceCooldown - dt);
    this.grabCooldown = Math.max(0, this.grabCooldown - dt);

    // Restore player collision on recently thrown props once clear of the character
    if (this.thrownPropsNoPlayerCollide.length > 0) {
      const fullPropGroups = makeCollisionGroups(COLLISION_GROUP_PROP, 0xffff);
      for (let i = this.thrownPropsNoPlayerCollide.length - 1; i >= 0; i--) {
        const entry = this.thrownPropsNoPlayerCollide[i];
        entry.timer -= dt;
        if (entry.timer <= 0) {
          entry.prop.collider.setCollisionGroups(fullPropGroups);
          this.thrownPropsNoPlayerCollide.splice(i, 1);
        }
      }
    }

    // Rapier3D keeps user forces/torques across steps until explicitly reset!
    this.torsoBody.resetForces(true);
    this.torsoBody.resetTorques(true);
    this.headBody.resetForces(true);
    this.headBody.resetTorques(true);
    this.leftHand.body.resetForces(true);
    this.leftHand.body.resetTorques(true);
    this.rightHand.body.resetForces(true);
    this.rightHand.body.resetTorques(true);

    // Respawn on the nearest island if somehow fell into the deep ocean!
    const pos = this.torsoBody.translation();
    if (pos.y < -8.5) {
      if (pos.x > 452) {
        this.resetToSpawn(new THREE.Vector3(466.5, 1.8, 0));
      } else if (pos.x > 374) {
        this.resetToSpawn(new THREE.Vector3(388.5, 1.8, 0));
      } else if (pos.x > 306) {
        this.resetToSpawn(new THREE.Vector3(320.5, 1.8, 0));
      } else if (pos.x > 238) {
        this.resetToSpawn(new THREE.Vector3(252.5, 1.8, 0));
      } else if (pos.x > 170) {
        this.resetToSpawn(new THREE.Vector3(184.5, 1.8, 0));
      } else if (pos.x > 102) {
        this.resetToSpawn(new THREE.Vector3(116.5, 1.8, 0));
      } else if (pos.x > 34) {
        this.resetToSpawn(new THREE.Vector3(48.5, 1.8, 0));
      } else {
        this.resetToSpawn();
      }
      return;
    }

    // Seated / Riding state!
    if (this.seatedOn) {
      const seat = this.seatedOn;
      this.sitTime += dt;
      this.walkCycle += dt * 4.0;

      if (seat.isAvailable && !seat.isAvailable()) {
        this.standUp(false, false);
        return;
      }
      if (input.jumpPressed && !seat.disableSpaceExit) {
        this.standUp(true, false);
        return;
      }
      if (input.ragdollToggled) {
        this.standUp(false, true);
        return;
      }

      const autoExit = seat.onControl?.(input.forward, input.right, input.sprint, dt);
      seat.getPose(this.seatPos, this.seatQuat, this.seatVel);

      if (autoExit === true) {
        this.standUp(true, false);
        return;
      }

      this.torsoBody.setTranslation(this.seatPos, true);
      this.torsoBody.setRotation(this.seatQuat, true);
      this.torsoBody.setLinvel(this.seatVel, true);
      this.torsoBody.setAngvel({ x: 0, y: 0, z: 0 }, true);

      // Update facingYaw from seat orientation
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.seatQuat);
      if (Math.hypot(fwd.x, fwd.z) > 0.05) {
        this.facingYaw = Math.atan2(-fwd.x, -fwd.z);
      }

      // Keep head playfully bobbing above torso
      const hm = this.headBody.mass();
      this.applyOrientationSpring(this.headBody, this.seatQuat, 20 * hm, 2.8 * hm);
      const desiredHeadPos = new THREE.Vector3(0, 0.72, 0)
        .applyQuaternion(this.seatQuat)
        .add(this.seatPos);
      const curHeadPos = this.headBody.translation();
      const headDiff = desiredHeadPos.sub(new THREE.Vector3(curHeadPos.x, curHeadPos.y, curHeadPos.z));
      if (headDiff.length() > 0.45) {
        // Re-snap if ride moved very quickly
        this.headBody.setTranslation(
          {
            x: curHeadPos.x + headDiff.x * 0.65,
            y: curHeadPos.y + headDiff.y * 0.65,
            z: curHeadPos.z + headDiff.z * 0.65
          },
          true
        );
      }
      this.isGrounded = true;

      if (input.throwSolution) {
        this.throwWithSolution(input.throwSolution);
      }

      const canGrabNow = this.grabCooldown <= 0;
      this.updateHand(this.leftHand, input.leftGrab && canGrabNow, camLookDir, props, dt);
      this.updateHand(this.rightHand, input.rightGrab && canGrabNow, camLookDir, props, dt);
      return;
    }

    // Ragdoll toggle
    if (input.ragdollToggled) {
      this.isRagdolled = !this.isRagdolled;
      this.autoRecoverTimer = 0;
      this.audio.playRagdoll(this.isRagdolled);
      if (this.isRagdolled) {
        this.releaseHand(this.leftHand, false);
        this.releaseHand(this.rightHand, false);
        // Fun comical forward flop impulse!
        const m = this.torsoBody.mass();
        const forward = new THREE.Vector3(-Math.sin(this.facingYaw), 0, -Math.cos(this.facingYaw));
        this.torsoBody.applyImpulse(
          { x: forward.x * 5.2 * m, y: 3.4 * m, z: forward.z * 5.2 * m },
          true
        );
        this.torsoBody.applyTorqueImpulse(
          { x: (Math.random() - 0.5) * 2.5 * m, y: (Math.random() - 0.5) * 1.4 * m, z: (Math.random() - 0.5) * 2.5 * m },
          true
        );
      } else {
        // Pop up slightly when getting back up
        const m = this.torsoBody.mass();
        this.torsoBody.applyImpulse({ x: 0, y: 6.0 * m, z: 0 }, true);
      }
    }

    if (this.autoRecoverTimer > 0) {
      this.autoRecoverTimer -= dt;
      if (this.autoRecoverTimer <= 0) {
        this.isRagdolled = false;
        this.audio.playRagdoll(false);
        this.torsoBody.applyImpulse({ x: 0, y: 5.5 * this.torsoBody.mass(), z: 0 }, true);
      }
    }

    // Ground check raycast (ignore player colliders via filterGroups!)
    const ray = new RAPIER.Ray(
      { x: pos.x, y: pos.y - 0.25, z: pos.z },
      { x: 0, y: -1, z: 0 }
    );
    const groundFilter = makeCollisionGroups(
      COLLISION_GROUP_PLAYER,
      COLLISION_GROUP_WORLD | COLLISION_GROUP_PROP
    );
    const hit = this.world.castRay(
      ray,
      1.05,
      true,
      undefined,
      groundFilter,
      this.torsoCollider
    );

    const vel = this.torsoBody.linvel();
    const wasGrounded = this.isGrounded;
    this.isGrounded = hit !== null && hit.timeOfImpact <= 0.85;

    // Landing thud audio
    if (!wasGrounded && this.isGrounded && this.lastVerticalVel < -4.5) {
      this.audio.playImpact(Math.min(1, Math.abs(this.lastVerticalVel) / 14));
    }
    this.lastVerticalVel = vel.y;

    // Movement vector in world XZ
    const moveDir = new THREE.Vector3()
      .addScaledVector(camForwardXZ, input.forward)
      .addScaledVector(camRightXZ, input.right);
    const hasMoveInput = moveDir.lengthSq() > 0.001;
    if (hasMoveInput) {
      moveDir.normalize();
    }

    if (!this.isRagdolled) {
      this.torsoBody.setAngularDamping(2.2);

      // 1. Hover-spring standing force (gives squishy Wobbly bounce + pushes physics props underneath!)
      if (hit !== null) {
        const currentDist = hit.timeOfImpact + 0.25; // distance from torso center to ground
        const error = this.rideHeight - currentDist;
        if (error > -0.24 && this.jumpCooldown <= 0.05) {
          const totalMass = this.torsoBody.mass() + this.headBody.mass();
          const gravityComp = totalMass * 18.5;
          const springK = 155 * totalMass;
          const damperD = 18 * totalMass;
          const upwardForce = Math.max(0, gravityComp + error * springK - vel.y * damperD);
          this.torsoBody.addForce({ x: 0, y: upwardForce, z: 0 }, true);

          // Newton's 3rd law: push dynamic prop if standing on one (e.g., seesaw or crate!)
          const hitBody = hit.collider.parent();
          if (hitBody && hitBody.isDynamic()) {
            const hitPoint = ray.pointAt(hit.timeOfImpact);
            hitBody.applyImpulseAtPoint(
              { x: 0, y: -Math.max(0, upwardForce) * dt * 0.45, z: 0 },
              hitPoint,
              true
            );
          }
        }
      }

      // 2. Horizontal movement with playful momentum
      const holdingHeavy =
        (this.leftHand.grabbedProp?.mass ?? 0) + (this.rightHand.grabbedProp?.mass ?? 0) > 4;
      const baseSpeed = input.sprint ? 8.2 : 5.4;
      const maxSpeed = holdingHeavy ? baseSpeed * 0.8 : baseSpeed;

      const targetVx = hasMoveInput ? moveDir.x * maxSpeed : 0;
      const targetVz = hasMoveInput ? moveDir.z * maxSpeed : 0;
      const accel = this.isGrounded ? 15 : 5.5;
      const m = this.torsoBody.mass();

      const fx = (targetVx - vel.x) * accel * m;
      const fz = (targetVz - vel.z) * accel * m;
      this.torsoBody.addForce({ x: fx, y: 0, z: fz }, true);

      // Facing yaw: turn toward movement, or toward camera when reaching/holding!
      if (input.leftGrab || input.rightGrab) {
        const camYaw = Math.atan2(-camForwardXZ.x, -camForwardXZ.z);
        this.facingYaw = this.lerpAngle(this.facingYaw, camYaw, 1 - Math.exp(-10 * dt));
      } else if (hasMoveInput) {
        const targetYaw = Math.atan2(-moveDir.x, -moveDir.z);
        this.facingYaw = this.lerpAngle(this.facingYaw, targetYaw, 1 - Math.exp(-9 * dt));
      }

      // 3. Jump (with fun low-gravity space boost when walking on planets high in space!)
      if (input.jumpPressed && this.isGrounded && this.jumpCooldown <= 0) {
        const jumpVel = pos.y > 68 ? 11.4 : 8.8;
        this.torsoBody.setLinvel({ x: vel.x, y: jumpVel, z: vel.z }, true);
        this.headBody.setLinvel(
          { x: vel.x, y: jumpVel + 0.3, z: vel.z },
          true
        );
        this.jumpCooldown = 0.32;
        this.isGrounded = false;
        this.audio.playJump();
      }

      // 4. Upright + Wobbly Lean PD Torque Controller
      const horizSpeed = Math.hypot(vel.x, vel.z);
      const waddleRoll =
        this.isGrounded && horizSpeed > 0.6
          ? Math.sin(this.walkCycle) * Math.min(0.14, horizSpeed * 0.022)
          : 0;
      const leanPitch = hasMoveInput ? (input.sprint ? -0.22 : -0.12) : 0;

      const desiredQuat = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(leanPitch, this.facingYaw, waddleRoll, 'YXZ')
      );
      this.applyOrientationSpring(this.torsoBody, desiredQuat, 14 * m, 2.2 * m);

      // Soft neck spring so head stays playfully bobbing upright
      const hm = this.headBody.mass();
      this.applyOrientationSpring(this.headBody, desiredQuat, 18 * hm, 2.6 * hm);

      // Advance walk cycle
      if (this.isGrounded && horizSpeed > 0.35) {
        this.walkCycle += dt * (4.8 + horizSpeed * 1.35);
      } else {
        this.walkCycle += dt * 1.5;
      }
    } else {
      // Full floppy ragdoll!
      this.torsoBody.setAngularDamping(0.45);
      // Allow tiny wiggle in ragdoll mode for laughs
      if (hasMoveInput) {
        this.torsoBody.addTorque(
          { x: moveDir.z * 20, y: 0, z: -moveDir.x * 20 },
          true
        );
      }
    }

    // 5. Handle Throw
    if (input.throwSolution) {
      this.throwWithSolution(input.throwSolution);
    }

    // 6. Active-ragdoll Hands & Grabbing (pause grabbing briefly right after a throw!)
    const canGrabNow = !this.isRagdolled && this.grabCooldown <= 0;
    this.updateHand(this.leftHand, input.leftGrab && canGrabNow, camLookDir, props, dt);
    this.updateHand(this.rightHand, input.rightGrab && canGrabNow, camLookDir, props, dt);
  }

  private updateHand(
    hand: HandGrabState,
    wantGrab: boolean,
    camLookDir: THREE.Vector3,
    props: GrabbableProp[],
    dt: number
  ): void {
    hand.reaching = wantGrab;

    if (wantGrab) {
      if (!hand.grabbedProp) {
        this.tryGrabWithHand(hand, props, camLookDir);
      }
    } else if (hand.grabbedProp) {
      this.releaseHand(hand, true);
    }

    // If ragdolled, let hands dangle loosely near shoulders with soft leash
    const torsoPos = this.torsoBody.translation();
    const tRot = this.torsoBody.rotation();
    const torsoQuat = new THREE.Quaternion(tRot.x, tRot.y, tRot.z, tRot.w);

    const sideSign = hand.side === 'left' ? -1 : 1;
    const shoulderWorld = new THREE.Vector3(sideSign * 0.38, 0.2, 0)
      .applyQuaternion(torsoQuat)
      .add(new THREE.Vector3(torsoPos.x, torsoPos.y, torsoPos.z));

    const handPos = hand.body.translation();
    const handVec = new THREE.Vector3(handPos.x, handPos.y, handPos.z);

    let targetWorld: THREE.Vector3;
    const handMass = hand.body.mass();
    const effectiveMass = hand.grabbedProp
      ? handMass + Math.min(hand.grabbedProp.body.mass(), 4.0) * 0.85
      : handMass;
    let stiffness = 180 * effectiveMass;
    let damping = 22 * effectiveMass;

    if (this.isRagdolled) {
      targetWorld = shoulderWorld.clone().add(new THREE.Vector3(sideSign * 0.22, -0.35, 0));
      stiffness = 32 * handMass;
      damping = 6 * handMass;
    } else if (wantGrab) {
      // Reach forward along camera look direction!
      const rightVec = new THREE.Vector3()
        .crossVectors(camLookDir, new THREE.Vector3(0, 1, 0))
        .normalize();
      const reachDist = hand.grabbedProp ? 0.96 : 1.05;
      const liftBoost = hand.grabbedProp ? 0.26 : 0.08;

      targetWorld = shoulderWorld
        .clone()
        .addScaledVector(camLookDir, reachDist)
        .addScaledVector(rightVec, sideSign * 0.1)
        .add(new THREE.Vector3(0, liftBoost, 0));

      stiffness = (hand.grabbedProp ? 210 : 190) * effectiveMass;
      damping = (hand.grabbedProp ? 25 : 22) * effectiveMass;
    } else if (this.seatedOn) {
      // Expressive seated arm poses depending on the ride!
      let localRest: THREE.Vector3;
      if (this.seatedOn.kind === 'slide') {
        // Arms thrown up in the air "Weee!"
        const wave = Math.sin(this.sitTime * 11 + sideSign) * 0.1;
        localRest = new THREE.Vector3(sideSign * 0.54, 0.68 + wave, -0.1);
      } else if (this.seatedOn.kind === 'swing') {
        // Holding the swing ropes!
        localRest = new THREE.Vector3(sideSign * 0.54, 0.34, -0.12);
      } else if (this.seatedOn.kind === 'carousel') {
        // Holding the carousel pole / reins!
        localRest = new THREE.Vector3(sideSign * 0.22, 0.24, -0.46);
      } else if (this.seatedOn.kind === 'seesaw') {
        // Holding the seesaw handle!
        localRest = new THREE.Vector3(sideSign * 0.26, 0.08, -0.46);
      } else {
        // Relaxed seated hands on Ferris wheel / bistro stool
        localRest = new THREE.Vector3(sideSign * 0.44, -0.14, -0.22);
      }
      targetWorld = localRest
        .applyQuaternion(torsoQuat)
        .add(new THREE.Vector3(torsoPos.x, torsoPos.y, torsoPos.z));
      stiffness = 195 * handMass;
      damping = 22 * handMass;
    } else {
      // Swinging playfully while running / flailing while jumping!
      const vel = this.torsoBody.linvel();
      const horizSpeed = Math.hypot(vel.x, vel.z);
      const swingZ =
        this.isGrounded
          ? Math.sin(this.walkCycle + (sideSign > 0 ? Math.PI : 0)) *
            Math.min(0.38, horizSpeed * 0.065)
          : 0.15;
      const flailY = this.isGrounded ? -0.34 : 0.32 + Math.sin(this.walkCycle * 3 + sideSign) * 0.18;

      const localRest = new THREE.Vector3(sideSign * 0.5, flailY, swingZ);
      targetWorld = localRest
        .applyQuaternion(torsoQuat)
        .add(new THREE.Vector3(torsoPos.x, torsoPos.y, torsoPos.z));
      stiffness = 165 * handMass;
      damping = 20 * handMass;
    }

    const diff = targetWorld.sub(handVec);
    const handVel = hand.body.linvel();
    // Compensate gravity on the hand (and carried prop portion) so arms hold up crisply!
    const gravityLift = this.isRagdolled ? 0 : effectiveMass * 18.5;
    const force = new THREE.Vector3(
      diff.x * stiffness - handVel.x * damping,
      gravityLift + diff.y * stiffness - handVel.y * damping,
      diff.z * stiffness - handVel.z * damping
    );

    // Clamp max arm force so giant heavy things feel weighty instead of glitching
    const maxForce = hand.grabbedProp ? 260 : 65;
    if (force.length() > maxForce) {
      force.setLength(maxForce);
    }

    hand.body.addForce({ x: force.x, y: force.y, z: force.z }, true);

    // If holding a prop, also give a gentle upward stabilization lift directly to the prop
    // proportional to one or two hands, making carrying boxes feel super crisp like Wobbly Life!
    if (hand.grabbedProp) {
      const propPos = hand.grabbedProp.body.translation();
      const propDistFromTorso = Math.hypot(
        propPos.x - torsoPos.x,
        propPos.y - torsoPos.y,
        propPos.z - torsoPos.z
      );

      // Break grip if stretched impossibly far (e.g. slammed by spinner)
      if (propDistFromTorso > 3.6) {
        this.releaseHand(hand, true);
        return;
      }

      // Gently damp wild spinning of carried prop
      const pAng = hand.grabbedProp.body.angvel();
      hand.grabbedProp.body.setAngvel(
        { x: pAng.x * (1 - 4 * dt), y: pAng.y * (1 - 4 * dt), z: pAng.z * (1 - 4 * dt) },
        true
      );
    }

    // Keep hand from teleporting too far from shoulder
    const distFromShoulder = handVec.distanceTo(shoulderWorld);
    if (distFromShoulder > 1.55) {
      const pull = shoulderWorld.clone().sub(handVec).normalize().multiplyScalar(45 * handMass);
      hand.body.addForce({ x: pull.x, y: pull.y, z: pull.z }, true);
    }
  }

  private applyOrientationSpring(
    body: RAPIER.RigidBody,
    desiredQuat: THREE.Quaternion,
    stiffness: number,
    damping: number
  ): void {
    const r = body.rotation();
    const currentQuat = new THREE.Quaternion(r.x, r.y, r.z, r.w);
    const errorQuat = desiredQuat.clone().multiply(currentQuat.invert());
    if (errorQuat.w < 0) {
      errorQuat.x = -errorQuat.x;
      errorQuat.y = -errorQuat.y;
      errorQuat.z = -errorQuat.z;
      errorQuat.w = -errorQuat.w;
    }

    const sinHalf = Math.hypot(errorQuat.x, errorQuat.y, errorQuat.z);
    if (sinHalf < 0.0001) return;

    const angle = 2 * Math.atan2(sinHalf, errorQuat.w);
    const axisX = errorQuat.x / sinHalf;
    const axisY = errorQuat.y / sinHalf;
    const axisZ = errorQuat.z / sinHalf;

    const angVel = body.angvel();
    body.addTorque(
      {
        x: axisX * angle * stiffness - angVel.x * damping,
        y: axisY * angle * stiffness - angVel.y * damping,
        z: axisZ * angle * stiffness - angVel.z * damping
      },
      true
    );
  }

  private lerpAngle(a: number, b: number, t: number): number {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }

  public syncVisuals(dt: number): void {
    // Torso
    const tPos = this.torsoBody.translation();
    const tRot = this.torsoBody.rotation();
    this.torsoGroup.position.set(tPos.x, tPos.y, tPos.z);
    this.torsoGroup.quaternion.set(tRot.x, tRot.y, tRot.z, tRot.w);

    // Head
    const hPos = this.headBody.translation();
    const hRot = this.headBody.rotation();
    this.headGroup.position.set(hPos.x, hPos.y, hPos.z);
    this.headGroup.quaternion.set(hRot.x, hRot.y, hRot.z, hRot.w);

    // Facial expression
    const vel = this.torsoBody.linvel();
    const speedMag = Math.hypot(vel.x, vel.y, vel.z);
    const isSurprised =
      this.isRagdolled ||
      (this.seatedOn !== null && (this.seatedOn.kind === 'slide' || speedMag > 6.2)) ||
      (!this.seatedOn && !this.isGrounded && Math.abs(vel.y) > 4.2);
    this.smileMesh.visible = !isSurprised;
    this.surpriseMouthMesh.visible = isSurprised;

    // Propeller hat spin
    if (this.propellerBlade) {
      const speed = Math.hypot(vel.x, vel.z);
      this.propellerBlade.rotation.y += dt * (7 + speed * 2.5);
    }

    // Procedural legs swing / seated pose
    const horizSpeed = Math.hypot(vel.x, vel.z);
    if (this.seatedOn) {
      const kick = Math.sin(this.sitTime * 4.5) * 0.14;
      if (this.seatedOn.kind === 'carousel') {
        // Straddling the carousel horse saddle!
        this.leftLegPivot.rotation.x = 0.72 + kick * 0.4;
        this.rightLegPivot.rotation.x = 0.72 - kick * 0.4;
        this.leftLegPivot.rotation.z = -0.36;
        this.rightLegPivot.rotation.z = 0.36;
      } else {
        // Sitting with legs out forward!
        this.leftLegPivot.rotation.x = 1.32 + kick;
        this.rightLegPivot.rotation.x = 1.32 - kick;
        this.leftLegPivot.rotation.z = -0.06;
        this.rightLegPivot.rotation.z = 0.06;
      }
    } else if (this.isRagdolled) {
      const flop = Math.sin(this.walkCycle * 2.5) * 0.45;
      this.leftLegPivot.rotation.x = flop;
      this.rightLegPivot.rotation.x = -flop;
      this.leftLegPivot.rotation.z *= Math.exp(-10 * dt);
      this.rightLegPivot.rotation.z *= Math.exp(-10 * dt);
    } else if (!this.isGrounded) {
      this.leftLegPivot.rotation.x = 0.55;
      this.rightLegPivot.rotation.x = -0.35;
      this.leftLegPivot.rotation.z *= Math.exp(-10 * dt);
      this.rightLegPivot.rotation.z *= Math.exp(-10 * dt);
    } else if (horizSpeed > 0.35) {
      const amp = Math.min(0.85, horizSpeed * 0.13);
      this.leftLegPivot.rotation.x = Math.sin(this.walkCycle) * amp;
      this.rightLegPivot.rotation.x = -Math.sin(this.walkCycle) * amp;
      this.leftLegPivot.rotation.z *= Math.exp(-10 * dt);
      this.rightLegPivot.rotation.z *= Math.exp(-10 * dt);
    } else {
      this.leftLegPivot.rotation.x *= Math.exp(-10 * dt);
      this.rightLegPivot.rotation.x *= Math.exp(-10 * dt);
      this.leftLegPivot.rotation.z *= Math.exp(-10 * dt);
      this.rightLegPivot.rotation.z *= Math.exp(-10 * dt);
    }

    // Hands and stretchy tube arms
    this.syncHandVisual(this.leftHand, -1);
    this.syncHandVisual(this.rightHand, 1);
  }

  private syncHandVisual(hand: HandGrabState, sideSign: number): void {
    const hPos = hand.body.translation();
    const handVec = new THREE.Vector3(hPos.x, hPos.y, hPos.z);
    hand.mesh.position.copy(handVec);

    const shoulderWorld = new THREE.Vector3(sideSign * 0.35, 0.2, 0)
      .applyQuaternion(this.torsoGroup.quaternion)
      .add(this.torsoGroup.position);

    const mid = shoulderWorld.clone().add(handVec).multiplyScalar(0.5);
    const armVec = handVec.clone().sub(shoulderWorld);
    const len = Math.max(0.05, armVec.length());

    hand.armMesh.position.copy(mid);
    hand.armMesh.scale.set(1, len, 1);
    hand.armMesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      armVec.normalize()
    );
  }
}
