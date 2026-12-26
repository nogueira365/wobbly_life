import * as THREE from 'three';
import { WobblyCharacter } from './WobblyCharacter';

/**
 * Automatic Rain Weather System across the entire map:
 * - Rains for 35 seconds every 2 minutes (120s cycle: rain during 120..155s, 240..275s, etc. — and also
 *   starts cleanly on a 120s interval so every 2 minutes a fresh rain shower falls!)
 * - 650 falling 3D raindrops following the player's region (pauses automatically in outer space y > 55m!)
 */
export class WeatherSystem {
  public isRaining = false;

  private rainMesh!: THREE.LineSegments;
  private rainPositions!: Float32Array;
  private readonly dropCount = 650;
  private readonly areaSize = 42;
  private readonly maxHeight = 26;
  private elapsed = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly onRainChange?: (raining: boolean) => void
  ) {
    this.buildRainMesh();
  }

  private buildRainMesh(): void {
    // Each raindrop is a 2-vertex vertical streak line segment
    this.rainPositions = new Float32Array(this.dropCount * 6);
    for (let i = 0; i < this.dropCount; i++) {
      const rx = (Math.random() - 0.5) * this.areaSize;
      const ry = Math.random() * this.maxHeight;
      const rz = (Math.random() - 0.5) * this.areaSize;
      const idx = i * 6;
      this.rainPositions[idx] = rx;
      this.rainPositions[idx + 1] = ry;
      this.rainPositions[idx + 2] = rz;
      this.rainPositions[idx + 3] = rx - 0.12;
      this.rainPositions[idx + 4] = ry - 0.95;
      this.rainPositions[idx + 5] = rz;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.68
    });
    this.rainMesh = new THREE.LineSegments(geo, mat);
    this.rainMesh.visible = false;
    this.rainMesh.frustumCulled = false;
    this.scene.add(this.rainMesh);
  }

  public update(dt: number, character: WobblyCharacter): void {
    this.elapsed += dt;

    // Rain every 2 minutes (120s): rains for 35 seconds starting at 120s, 240s, 360s...
    const cyclePos = this.elapsed % 120;
    const shouldRain = this.elapsed >= 120 && cyclePos < 35;

    if (shouldRain !== this.isRaining) {
      this.isRaining = shouldRain;
      this.onRainChange?.(shouldRain);
    }

    const charPos = character.getPosition();
    const visible = this.isRaining && charPos.y < 55;
    this.rainMesh.visible = visible;
    if (!visible) return;

    // Keep rain cloud centered around the player!
    this.rainMesh.position.set(charPos.x, 0, charPos.z);

    const fallSpeed = 24.0 * dt;
    const arr = this.rainPositions;
    for (let i = 0; i < this.dropCount; i++) {
      const idx = i * 6;
      let y = arr[idx + 1] - fallSpeed;
      if (y < 0.2) {
        y = this.maxHeight + Math.random() * 4;
        const rx = (Math.random() - 0.5) * this.areaSize;
        const rz = (Math.random() - 0.5) * this.areaSize;
        arr[idx] = rx;
        arr[idx + 2] = rz;
        arr[idx + 3] = rx - 0.12;
        arr[idx + 5] = rz;
      }
      arr[idx + 1] = y;
      arr[idx + 4] = y - 0.95;
    }
    this.rainMesh.geometry.attributes.position.needsUpdate = true;
  }
}
