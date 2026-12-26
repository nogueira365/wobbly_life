import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { WobblyCharacter } from './WobblyCharacter';

interface ActiveMeteor {
  group: THREE.Group;
  core: THREE.Mesh;
  vel: THREE.Vector3;
  targetY: number;
}

interface ImpactRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface ImpactSpark {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

/**
 * Map-wide fiery Meteor Shower streaking across the sky over all 7 islands, beach, pool, mall & mansion!
 * - Diagonal blazing 3D meteors with fiery tails
 * - Expanding shockwave rings, fiery spark bursts & rumble audio on impact
 * - Playful physics nudge if a meteor crashes right next to the player
 */
export class MeteorShower {
  private meteors: ActiveMeteor[] = [];
  private rings: ImpactRing[] = [];
  private sparks: ImpactSpark[] = [];
  private spawnTimer = 1.2;

  private readonly rockGeo = new THREE.DodecahedronGeometry(0.72, 0);
  private readonly rockMat = new THREE.MeshStandardMaterial({
    color: '#292524',
    emissive: '#ea580c',
    emissiveIntensity: 1.2,
    roughness: 0.7,
    flatShading: true
  });
  private readonly tailGeo = new THREE.ConeGeometry(0.75, 5.2, 8);
  private readonly tailMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#ff5500',
    emissiveIntensity: 1.8,
    transparent: true,
    opacity: 0.85
  });
  private readonly sparkGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  private readonly sparkMat = new THREE.MeshStandardMaterial({
    color: '#fde047',
    emissive: '#f97316',
    emissiveIntensity: 1.6
  });

  constructor(
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager
  ) {}

  private spawnMeteor(nearPlayerPos?: THREE.Vector3): void {
    // Choose an impact spot either across the whole map or within dramatic viewing range of the player!
    let landX: number;
    let landZ: number;
    if (nearPlayerPos && Math.random() < 0.72) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 8 + Math.random() * 44;
      landX = THREE.MathUtils.clamp(nearPlayerPos.x + Math.cos(angle) * dist, -52, 440);
      landZ = THREE.MathUtils.clamp(nearPlayerPos.z + Math.sin(angle) * dist, -52, 58);
    } else {
      landX = -50 + Math.random() * 490;
      landZ = -50 + Math.random() * 105;
    }

    const startHeight = 58 + Math.random() * 26;
    const offsetX = (Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 22);
    const offsetZ = (Math.random() - 0.5) * 28;

    const startPos = new THREE.Vector3(landX + offsetX, startHeight, landZ + offsetZ);
    const endPos = new THREE.Vector3(landX, 0.3, landZ);
    const dir = endPos.clone().sub(startPos).normalize();
    const speed = 26 + Math.random() * 14;
    const vel = dir.clone().multiplyScalar(speed);

    const group = new THREE.Group();
    group.position.copy(startPos);

    const core = new THREE.Mesh(this.rockGeo, this.rockMat);
    const scale = 0.75 + Math.random() * 0.65;
    core.scale.setScalar(scale);
    core.castShadow = true;

    // Fiery tail pointing directly opposite velocity!
    const tail = new THREE.Mesh(this.tailGeo, this.tailMat);
    tail.scale.set(scale, scale, scale);
    const backDir = dir.clone().negate();
    tail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), backDir);
    tail.position.copy(backDir).multiplyScalar(2.4 * scale);

    group.add(core, tail);
    this.scene.add(group);

    this.meteors.push({ group, core, vel, targetY: 0.35 });
  }

  private spawnImpact(pos: THREE.Vector3, charPos: THREE.Vector3, character: WobblyCharacter): void {
    // 1. Expanding fiery shockwave ring on the ground
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#ff6b00',
      emissive: '#ff4500',
      emissiveIntensity: 1.6,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 1.05, 22), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, 0.14, pos.z);
    this.scene.add(ring);
    this.rings.push({ mesh: ring, life: 0.75, maxLife: 0.75 });

    // 2. Burst of glowing fiery sparks!
    for (let i = 0; i < 10; i++) {
      const sp = new THREE.Mesh(this.sparkGeo, this.sparkMat);
      sp.position.set(pos.x, 0.45, pos.z);
      this.scene.add(sp);
      const a = Math.random() * Math.PI * 2;
      const spd = 3.5 + Math.random() * 6.5;
      this.sparks.push({
        mesh: sp,
        vel: new THREE.Vector3(Math.cos(a) * spd, 4.5 + Math.random() * 6.5, Math.sin(a) * spd),
        life: 0.8 + Math.random() * 0.5
      });
    }

    // 3. Impact sound & playful blast nudge if very close!
    const dist = Math.hypot(charPos.x - pos.x, charPos.z - pos.z);
    if (dist < 42 && charPos.y < 30) {
      this.audio.playImpact(Math.max(0.25, 1 - dist / 42));
    }
    if (dist < 3.4 && charPos.y < 3.0 && !character.seatedOn) {
      const push = charPos.clone().sub(pos);
      push.y = 0;
      if (push.lengthSq() < 0.01) push.set(1, 0, 0);
      push.normalize();
      const m = character.torsoBody.mass();
      character.torsoBody.applyImpulse(
        { x: push.x * 7.5 * m, y: 5.2 * m, z: push.z * 7.5 * m },
        true
      );
    }
  }

  public update(dt: number, character: WobblyCharacter): void {
    const charPos = character.getPosition();

    // Spawn meteors continuously across the whole map (keep up to 8 streaking at once!)
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.meteors.length < 8) {
      this.spawnTimer = 0.75 + Math.random() * 0.95;
      this.spawnMeteor(charPos);
    }

    // Update falling meteors
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.group.position.addScaledVector(m.vel, dt);
      m.core.rotation.x += dt * 5.5;
      m.core.rotation.z += dt * 4.2;

      if (m.group.position.y <= m.targetY) {
        const impactPos = m.group.position.clone();
        this.scene.remove(m.group);
        this.meteors.splice(i, 1);
        this.spawnImpact(impactPos, charPos, character);
      }
    }

    // Update shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        r.mesh.geometry.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const prog = 1 - r.life / r.maxLife;
      r.mesh.scale.setScalar(1 + prog * 4.2);
      (r.mesh.material as THREE.MeshStandardMaterial).opacity = (1 - prog) * 0.85;
    }

    // Update impact sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.sparks.splice(i, 1);
        continue;
      }
      s.vel.y -= 14.5 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += dt * 8;
      s.mesh.rotation.y += dt * 7;
      s.mesh.scale.setScalar(Math.max(0.01, s.life));
    }
  }
}
