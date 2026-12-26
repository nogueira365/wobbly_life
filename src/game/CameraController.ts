import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { COLLISION_GROUP_PLAYER, COLLISION_GROUP_WORLD, makeCollisionGroups } from './WobblyCharacter';

export class CameraController {
  public yaw = 0; // radians around Y
  public pitch = 0.28; // radians down/up
  public distance = 6.2;
  private readonly minDistance = 3.0;
  private readonly maxDistance = 12.0;
  private readonly minPitch = -0.35;
  private readonly maxPitch = 1.15;

  private smoothTarget = new THREE.Vector3(0, 1.5, 0);
  private smoothPos = new THREE.Vector3(0, 3.5, 7);
  private initialized = false;

  public isPointerLocked = false;
  private isDraggingFallback = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  constructor(private readonly domElement: HTMLElement) {
    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement === this.domElement;
    });

    window.addEventListener('mousemove', (e) => {
      if (this.isPointerLocked) {
        this.yaw -= e.movementX * 0.0028;
        this.pitch = THREE.MathUtils.clamp(
          this.pitch + e.movementY * 0.0026,
          this.minPitch,
          this.maxPitch
        );
      } else if (this.isDraggingFallback) {
        const dx = e.clientX - this.lastMouseX;
        const dy = e.clientY - this.lastMouseY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.yaw -= dx * 0.004;
        this.pitch = THREE.MathUtils.clamp(
          this.pitch + dy * 0.004,
          this.minPitch,
          this.maxPitch
        );
      }
    });

    // Middle-mouse drag fallback if user isn't pointer locked
    this.domElement.addEventListener('mousedown', (e) => {
      if (!this.isPointerLocked && e.button === 1) {
        this.isDraggingFallback = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 1) {
        this.isDraggingFallback = false;
      }
    });

    window.addEventListener(
      'wheel',
      (e) => {
        this.distance = THREE.MathUtils.clamp(
          this.distance + e.deltaY * 0.004,
          this.minDistance,
          this.maxDistance
        );
      },
      { passive: true }
    );
  }

  public requestLock(): void {
    try {
      this.domElement.requestPointerLock();
    } catch {
      // ignore if unsupported
    }
  }

  public exitLock(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  public addLookDelta(dx: number, dy: number): void {
    this.yaw -= dx * 0.0052;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch + dy * 0.0046,
      this.minPitch,
      this.maxPitch
    );
  }

  /** Horizontal forward direction projected onto XZ plane */
  public getForwardXZ(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
  }

  /** Horizontal right direction projected onto XZ plane */
  public getRightXZ(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();
  }

  /** Full 3D look direction from camera */
  public getLookDirection(out = new THREE.Vector3()): THREE.Vector3 {
    const cosPitch = Math.cos(this.pitch);
    return out
      .set(-Math.sin(this.yaw) * cosPitch, -Math.sin(this.pitch), -Math.cos(this.yaw) * cosPitch)
      .normalize();
  }

  public update(
    camera: THREE.PerspectiveCamera,
    targetPos: THREE.Vector3,
    dt: number,
    physicsWorld?: RAPIER.World
  ): void {
    const desiredTarget = targetPos.clone().add(new THREE.Vector3(0, 0.78, 0));

    const offsetX = Math.sin(this.yaw) * Math.cos(this.pitch) * this.distance;
    const offsetY = Math.sin(this.pitch) * this.distance;
    const offsetZ = Math.cos(this.yaw) * Math.cos(this.pitch) * this.distance;

    const rawDesiredPos = new THREE.Vector3(
      desiredTarget.x + offsetX,
      Math.max(0.55, desiredTarget.y + offsetY),
      desiredTarget.z + offsetZ
    );

    // Raycast against world geometry (walls/roofs) so camera smoothly zooms inside buildings!
    const desiredPos = rawDesiredPos.clone();
    if (physicsWorld) {
      const toCam = rawDesiredPos.clone().sub(desiredTarget);
      const maxDist = toCam.length();
      if (maxDist > 0.1) {
        const dir = toCam.clone().divideScalar(maxDist);
        const ray = new RAPIER.Ray(
          { x: desiredTarget.x, y: desiredTarget.y, z: desiredTarget.z },
          { x: dir.x, y: dir.y, z: dir.z }
        );
        const worldOnlyFilter = makeCollisionGroups(COLLISION_GROUP_PLAYER, COLLISION_GROUP_WORLD);
        const hit = physicsWorld.castRay(ray, maxDist, true, undefined, worldOnlyFilter);
        if (hit !== null && hit.timeOfImpact < maxDist) {
          const safeDist = Math.max(1.15, hit.timeOfImpact - 0.35);
          desiredPos.copy(desiredTarget).addScaledVector(dir, safeDist);
        }
      }
    }

    if (!this.initialized) {
      this.smoothTarget.copy(desiredTarget);
      this.smoothPos.copy(desiredPos);
      this.initialized = true;
    } else {
      const alpha = 1 - Math.exp(-16 * dt);
      this.smoothTarget.lerp(desiredTarget, alpha);
      this.smoothPos.lerp(desiredPos, alpha);
    }

    camera.position.copy(this.smoothPos);
    camera.lookAt(this.smoothTarget);
  }
}
