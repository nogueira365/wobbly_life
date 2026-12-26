import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { WorldBuilderHelpers } from './SecondIsland';
import { RideSeat } from './types';
import { COLLISION_GROUP_WORLD, makeCollisionGroups } from './WobblyCharacter';

interface ZiplineLine {
  id: string;
  label: string;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  pulleyGroup: THREE.Group;
  riding: boolean;
  progress: number;
  duration: number;
}

/**
 * Builds Bridge 9->10 (x = 579..597, z = 0) and Island 10 — "🪂 Ilha da Tirolesa" (x ∈ [597, 647], z ∈ [-25, 25]):
 * - 2 Giant Interactive Ziplines crisscrossing over a sparkling canyon lagoon!
 *   1. Tirolesa Gigante (North-West 12.5m Tower -> South-East Landing Deck, 43m zip!)
 *   2. Tirolesa de Volta (North-East 8.5m Tower -> South-West Landing Deck!)
 * - Easy walkable wooden staircases up to both launch towers!
 * - Press C at the top of either tower to grab the pulley handle & fly across!
 */
export class ZiplineIsland {
  public readonly centerX = 622;
  public readonly centerZ = 0;
  public readonly seats: RideSeat[] = [];

  private lines: ZiplineLine[] = [];
  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager,
    private readonly helpers: WorldBuilderHelpers
  ) {
    this.buildZiplineBridge();
    this.buildIslandBaseAndLagoon();
    this.buildMainZiplineTowerAndCable();
    this.buildReturnZiplineTowerAndCable();
    this.buildPineTrees();
  }

  private buildZiplineBridge(): void {
    const deckColor = '#92400e';
    const railColor = '#f97316';

    this.helpers.addStaticBox(581.5, 0.26, 0, 3.15, 0.16, 2.65, deckColor, new THREE.Euler(0, 0, 0.085), 0.95);
    this.helpers.addStaticBox(588.0, 0.52, 0, 3.65, 0.16, 2.65, deckColor, undefined, 0.95);
    this.helpers.addStaticBox(594.5, 0.26, 0, 3.15, 0.16, 2.65, deckColor, new THREE.Euler(0, 0, -0.085), 0.95);

    for (const side of [-2.55, 2.55]) {
      this.helpers.addStaticBox(588.0, 1.05, side, 9.2, 0.42, 0.14, railColor);
    }
  }

  private buildIslandBaseAndLagoon(): void {
    const cx = this.centerX;
    const cz = this.centerZ;

    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(cx, -1.0, cz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(25, 1.0, 25)
        .setFriction(0.88)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const grass = new THREE.Mesh(
      new THREE.BoxGeometry(50, 2, 50),
      new THREE.MeshStandardMaterial({ color: '#4d7c0f', roughness: 0.88 })
    );
    grass.position.set(cx, -1, cz);
    grass.receiveShadow = true;
    this.scene.add(grass);

    const sand = new THREE.Mesh(
      new THREE.BoxGeometry(56, 1.4, 56),
      new THREE.MeshStandardMaterial({ color: '#f7df99', roughness: 0.9 })
    );
    sand.position.set(cx, -1.55, cz);
    this.scene.add(sand);

    // Sparkling turquoise canyon lagoon in the middle (visual pond you fly right over!)
    const lagoon = new THREE.Mesh(
      new THREE.CylinderGeometry(11.5, 12.0, 0.14, 28),
      new THREE.MeshStandardMaterial({ color: '#06b6d4', roughness: 0.18, transparent: true, opacity: 0.86 })
    );
    lagoon.position.set(cx, 0.08, 0);
    this.scene.add(lagoon);

    // Wooden footbridge across the lagoon along z = 0 so you can walk straight to Island 11 too!
    this.helpers.addStaticBox(cx, 0.22, 0, 13.5, 0.16, 2.2, '#b45309');

    // Perimeter fences (open West & East at z ∈ [-3.2, 3.2])
    const fenceColor = '#78350f';
    this.helpers.addStaticBox(cx, 0.65, -24.4, 24.4, 0.14, 0.1, fenceColor);
    this.helpers.addStaticBox(cx, 0.65, 24.4, 24.4, 0.14, 0.1, fenceColor);
    this.helpers.addStaticBox(597.6, 0.65, -13.8, 0.1, 0.14, 10.6, fenceColor);
    this.helpers.addStaticBox(597.6, 0.65, 13.8, 0.1, 0.14, 10.6, fenceColor);
    this.helpers.addStaticBox(646.4, 0.65, -13.8, 0.1, 0.14, 10.6, fenceColor);
    this.helpers.addStaticBox(646.4, 0.65, 13.8, 0.1, 0.14, 10.6, fenceColor);
  }

  private buildTowerWithRamp(
    tx: number,
    tz: number,
    deckY: number,
    rampDirX: number,
    color: string
  ): void {
    // 4 Sturdy Timber Support Legs
    const legMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 });
    for (const dx of [-2.4, 2.4]) {
      for (const dz of [-2.4, 2.4]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, deckY, 0.45), legMat);
        leg.position.set(tx + dx, deckY * 0.5, tz + dz);
        leg.castShadow = true;
        this.scene.add(leg);
      }
    }

    // Top Launch Platform (6m x 6m)
    this.helpers.addStaticBox(tx, deckY - 0.2, tz, 3.0, 0.22, 3.0, color);

    // Easy Walkable Switchback Ramp climbing from y = 0 up to deckY!
    const midY = deckY * 0.5;
    const rampRun = 9.5;
    const rampLen = Math.hypot(rampRun, midY);
    const slopeAngle = Math.atan2(midY, rampRun);

    // Lower flight: z = tz - 4.2, climbing from ground to mid-landing
    const lowerX = tx + rampDirX * (rampRun * 0.5);
    this.helpers.addStaticBox(
      lowerX,
      midY * 0.5 - 0.1,
      tz - 4.2,
      rampLen * 0.5 + 0.3,
      0.16,
      1.35,
      '#b45309',
      new THREE.Euler(0, 0, -rampDirX * slopeAngle),
      1.0
    );

    // Mid-landing platform
    this.helpers.addStaticBox(tx + rampDirX * (rampRun + 1.2), midY - 0.15, tz - 2.1, 1.8, 0.18, 3.4, color);

    // Upper flight: z = tz, climbing from mid-landing to top deck!
    this.helpers.addStaticBox(
      lowerX + rampDirX * 1.4,
      midY + midY * 0.5 - 0.1,
      tz,
      rampLen * 0.5 + 0.3,
      0.16,
      1.35,
      '#d97706',
      new THREE.Euler(0, 0, rampDirX * slopeAngle),
      1.0
    );
  }

  private createZiplineCableAndSeat(
    id: string,
    label: string,
    startPos: THREE.Vector3,
    endPos: THREE.Vector3,
    duration: number
  ): void {
    // Visual Steel Cable connecting Start Arch -> End Arch (1.9m above rider head!)
    const cableStart = startPos.clone().add(new THREE.Vector3(0, 2.0, 0));
    const cableEnd = endPos.clone().add(new THREE.Vector3(0, 2.0, 0));
    const diff = cableEnd.clone().sub(cableStart);
    const cableLen = diff.length();

    const cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, cableLen, 8),
      new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.75, roughness: 0.3 })
    );
    cable.position.copy(cableStart).addScaledVector(diff, 0.5);
    cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.clone().normalize());
    this.scene.add(cable);

    // Overhead launch & landing metal arches
    const archMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.45 });
    for (const p of [startPos, endPos]) {
      for (const side of [-1.2, 1.2]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.5, 8), archMat);
        post.position.set(p.x + side, p.y + 1.1, p.z);
        this.scene.add(post);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.22, 0.22), archMat);
      bar.position.set(p.x, p.y + 2.35, p.z);
      this.scene.add(bar);
    }

    // Animated Pulley & Handlebar Group
    const pulleyGroup = new THREE.Group();
    const wheel = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.36, 0.42),
      new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.4, roughness: 0.3 })
    );
    wheel.position.y = 1.95;
    const rope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 1.1, 6),
      new THREE.MeshStandardMaterial({ color: '#0f172a' })
    );
    rope.position.y = 1.35;
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 1.1, 8),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 })
    );
    handle.rotation.z = Math.PI / 2;
    handle.position.y = 0.85;
    pulleyGroup.add(wheel, rope, handle);
    pulleyGroup.position.copy(startPos);
    this.scene.add(pulleyGroup);

    const line: ZiplineLine = {
      id,
      label,
      startPos,
      endPos,
      pulleyGroup,
      riding: false,
      progress: 0,
      duration
    };
    this.lines.push(line);

    const yaw = Math.atan2(endPos.x - startPos.x, endPos.z - startPos.z);
    this.seats.push({
      id,
      kind: 'slide',
      label,
      actionHint: 'Voando na Tirolesa! | C ou Espaço: Soltar',
      maxInteractDist: 3.8,
      dismountBoost: 4.5,
      onEnter: () => {
        line.riding = true;
        line.progress = 0;
        this.audio.playBounce();
      },
      onExit: () => {
        line.riding = false;
        line.progress = 0;
        line.pulleyGroup.position.copy(line.startPos);
      },
      onControl: (_fwd, _right, sprint, dt) => {
        const speedMult = sprint ? 1.35 : 1.0;
        line.progress += (dt / line.duration) * speedMult;
        if (line.progress >= 1.0) {
          line.progress = 1.0;
          return true; // auto-dismount right onto landing platform!
        }
        return false;
      },
      getPose: (outPos, outQuat, outVel) => {
        const t = THREE.MathUtils.clamp(line.progress, 0, 1);
        const eased = t < 0.2 ? (t / 0.2) * 0.14 : 0.14 + ((t - 0.2) / 0.8) * 0.86;
        outPos.lerpVectors(line.startPos, line.endPos, eased);
        // Subtle natural cable sag in the middle!
        outPos.y -= Math.sin(eased * Math.PI) * 1.1;
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
        outVel.copy(diff).multiplyScalar(1 / line.duration);
      }
    });
  }

  private buildMainZiplineTowerAndCable(): void {
    // 1. GIANT ZIPLINE: North-West Tower (606, 12.0, -14) -> South-East Landing Deck (638, 2.2, 14)
    this.buildTowerWithRamp(606, -14, 12.0, 1, '#f97316');
    // Landing deck at SE (638, 2.2, 14) + short stairs down to ground
    this.helpers.addStaticBox(638, 1.1, 14, 3.2, 1.1, 3.2, '#fb923c');
    this.helpers.addStaticBox(634.0, 0.9, 14, 2.2, 0.18, 1.6, '#b45309', new THREE.Euler(0, 0, 0.42), 1.0);

    this.createZiplineCableAndSeat(
      'zipline-giant',
      'Tirolesa Gigante 🪂',
      new THREE.Vector3(606, 12.2, -14),
      new THREE.Vector3(638, 2.5, 14),
      4.2
    );
  }

  private buildReturnZiplineTowerAndCable(): void {
    // 2. RETURN ZIPLINE: North-East Tower (638, 8.2, -14) -> South-West Landing Deck (606, 2.0, 14)
    this.buildTowerWithRamp(638, -14, 8.2, -1, '#0ea5e9');
    this.helpers.addStaticBox(606, 1.0, 14, 3.2, 1.0, 3.2, '#38bdf8');
    this.helpers.addStaticBox(610.0, 0.85, 14, 2.2, 0.18, 1.6, '#b45309', new THREE.Euler(0, 0, -0.4), 1.0);

    this.createZiplineCableAndSeat(
      'zipline-return',
      'Tirolesa Rápida 🪂',
      new THREE.Vector3(638, 8.4, -14),
      new THREE.Vector3(606, 2.3, 14),
      3.8
    );
  }

  private buildPineTrees(): void {
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.85 });
    const coords = [
      [602, -21],
      [642, -21],
      [602, 21],
      [642, 21],
      [622, -20],
      [622, 20]
    ];
    for (const [x, z] of coords) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 2.6, 8), trunkMat);
      trunk.position.set(x, 1.3, z);
      const cone1 = new THREE.Mesh(new THREE.ConeGeometry(1.9, 3.4, 8), leafMat);
      cone1.position.set(x, 3.8, z);
      const cone2 = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.6, 8), leafMat);
      cone2.position.set(x, 5.6, z);
      this.scene.add(trunk, cone1, cone2);
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;
    for (const line of this.lines) {
      if (line.riding) {
        const t = THREE.MathUtils.clamp(line.progress, 0, 1);
        const eased = t < 0.2 ? (t / 0.2) * 0.14 : 0.14 + ((t - 0.2) / 0.8) * 0.86;
        line.pulleyGroup.position.lerpVectors(line.startPos, line.endPos, eased);
        line.pulleyGroup.position.y -= Math.sin(eased * Math.PI) * 1.1;
      } else {
        line.pulleyGroup.position.copy(line.startPos);
        line.pulleyGroup.rotation.z = Math.sin(this.elapsed * 2.2) * 0.08;
      }
    }
  }
}
