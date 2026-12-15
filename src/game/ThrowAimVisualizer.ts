import * as THREE from 'three';

export interface ThrowSolution {
  startPos: THREE.Vector3;
  velocity: THREE.Vector3;
  lockedToHoop: boolean;
  impactPoint: THREE.Vector3;
}

const GRAVITY_Y = -18.5;
const PROP_LINEAR_DAMPING = 0.25;

/**
 * Simulates a point mass matching Rapier3D's 60Hz integration + linear damping.
 */
export function simulateBallisticPoint(
  start: THREE.Vector3,
  vel0: THREE.Vector3,
  flightTime: number
): THREE.Vector3 {
  const dt = 1 / 60;
  const steps = Math.max(1, Math.round(flightTime / dt));
  const dampFactor = 1 / (1 + PROP_LINEAR_DAMPING * dt);
  const p = start.clone();
  const v = vel0.clone();

  for (let i = 0; i < steps; i++) {
    v.y += GRAVITY_Y * dt;
    v.multiplyScalar(dampFactor);
    p.addScaledVector(v, dt);
  }
  return p;
}

/**
 * Solves initial velocity so a prop thrown from `start` arcs cleanly down into `target`
 * (entering from above with a nice basketball parabola).
 */
export function solveBasketVelocity(
  start: THREE.Vector3,
  hoopCenter: THREE.Vector3
): THREE.Vector3 {
  // Aim slightly above the center of the rim so the ball drops cleanly through the net
  const target = new THREE.Vector3(hoopCenter.x, hoopCenter.y + 0.22, hoopCenter.z);
  const horizDist = Math.hypot(target.x - start.x, target.z - start.z);
  const flightTime = THREE.MathUtils.clamp(0.68 + horizDist * 0.068, 0.72, 1.38);

  // Initial undamped guess
  const vel = new THREE.Vector3(
    (target.x - start.x) / flightTime,
    (target.y - start.y - 0.5 * GRAVITY_Y * flightTime * flightTime) / flightTime,
    (target.z - start.z) / flightTime
  );

  // 3 corrective iterations using the exact damped stepper -> <1cm error!
  for (let iter = 0; iter < 3; iter++) {
    const reached = simulateBallisticPoint(start, vel, flightTime);
    const err = target.clone().sub(reached);
    vel.addScaledVector(err, 1 / (flightTime * 0.92));
  }

  return vel;
}

export class ThrowAimVisualizer {
  private readonly group: THREE.Group;
  private readonly dots: THREE.Mesh[] = [];
  private readonly impactRing: THREE.Mesh;
  private readonly hoopLockRing: THREE.Mesh;

  private readonly normalMat: THREE.MeshBasicMaterial;
  private readonly chargedMat: THREE.MeshBasicMaterial;
  private readonly lockedMat: THREE.MeshBasicMaterial;
  private readonly ringMat: THREE.MeshBasicMaterial;

  private readonly dotCount = 26;

  constructor(scene: THREE.Scene) {
    this.group = new THREE.Group();
    this.group.visible = false;

    this.normalMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.85
    });
    this.chargedMat = new THREE.MeshBasicMaterial({
      color: '#ffd93b',
      transparent: true,
      opacity: 0.95
    });
    this.lockedMat = new THREE.MeshBasicMaterial({
      color: '#22c55e',
      transparent: true,
      opacity: 0.96
    });
    this.ringMat = new THREE.MeshBasicMaterial({
      color: '#ffd93b',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide
    });

    const dotGeo = new THREE.SphereGeometry(0.085, 8, 8);
    for (let i = 0; i < this.dotCount; i++) {
      const m = new THREE.Mesh(dotGeo, this.normalMat);
      const scale = 1.0 - (i / this.dotCount) * 0.48;
      m.scale.setScalar(scale);
      this.dots.push(m);
      this.group.add(m);
    }

    // Ground/target landing ring
    this.impactRing = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.38, 24),
      this.ringMat
    );
    this.impactRing.rotation.x = -Math.PI / 2;
    this.group.add(this.impactRing);

    // Bright pulsing lock-on ring around the basketball hoop!
    this.hoopLockRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.065, 10, 32),
      new THREE.MeshBasicMaterial({
        color: '#22c55e',
        transparent: true,
        opacity: 0.95
      })
    );
    this.hoopLockRing.rotation.x = Math.PI / 2;
    this.hoopLockRing.visible = false;
    this.group.add(this.hoopLockRing);

    scene.add(this.group);
  }

  public hide(): void {
    this.group.visible = false;
    this.hoopLockRing.visible = false;
  }

  public update(
    solution: ThrowSolution,
    isCharging: boolean,
    hoopCenter: THREE.Vector3,
    timeSec: number
  ): void {
    this.group.visible = true;

    const activeMat = solution.lockedToHoop
      ? this.lockedMat
      : isCharging
        ? this.chargedMat
        : this.normalMat;

    this.ringMat.color.set(
      solution.lockedToHoop ? '#22c55e' : isCharging ? '#ffd93b' : '#4cc9f0'
    );

    // Step along exact trajectory and place animated marching dots
    const dt = 1 / 60;
    const dampFactor = 1 / (1 + PROP_LINEAR_DAMPING * dt);
    const p = solution.startPos.clone();
    const v = solution.velocity.clone();

    const stepsPerDot = 3; // every 0.05s -> 1.3s preview arc
    const phaseOffset = (timeSec * 12) % stepsPerDot;
    let dotIdx = 0;
    let landed = false;
    const impact = solution.impactPoint.copy(p);

    for (let step = 1; step <= this.dotCount * stepsPerDot + 4; step++) {
      v.y += GRAVITY_Y * dt;
      v.multiplyScalar(dampFactor);
      p.addScaledVector(v, dt);

      if (!landed && p.y <= 0.08) {
        landed = true;
        impact.set(p.x, 0.08, p.z);
      }

      if (dotIdx < this.dotCount && Math.floor(step - phaseOffset) % stepsPerDot === 0) {
        const dot = this.dots[dotIdx];
        if (landed) {
          dot.visible = false;
        } else {
          dot.visible = true;
          dot.material = activeMat;
          dot.position.copy(p);
        }
        dotIdx++;
      }
    }

    for (; dotIdx < this.dotCount; dotIdx++) {
      this.dots[dotIdx].visible = false;
    }

    if (solution.lockedToHoop) {
      this.impactRing.visible = false;
      this.hoopLockRing.visible = true;
      this.hoopLockRing.position.set(hoopCenter.x, hoopCenter.y + 0.16, hoopCenter.z);
      const pulse = 1 + Math.sin(timeSec * 8) * 0.08;
      this.hoopLockRing.scale.setScalar(pulse);
    } else {
      this.hoopLockRing.visible = false;
      this.impactRing.visible = landed;
      if (landed) {
        this.impactRing.position.copy(impact);
        const pulse = 1 + Math.sin(timeSec * 6) * 0.07;
        this.impactRing.scale.setScalar(pulse);
      }
    }
  }
}
