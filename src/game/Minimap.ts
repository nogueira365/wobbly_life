import * as THREE from 'three';

interface MapRect {
  x: number; // center X
  z: number; // center Z
  w: number;
  h: number;
  color: string;
  label?: string;
}

interface MapPin {
  x: number;
  z: number;
  icon: string;
  label?: string;
}

/**
 * Live 2D Canvas Minimap showing all 7 islands, bridges, side zones, player position & facing arrow!
 * - Automatically switches to Solar System Space Radar when flying above y > 58m!
 * - Supports toggling between 'follow' (zoomed near player) and 'world' (full map overview) via M key or click!
 */
export class Minimap {
  private ctx: CanvasRenderingContext2D;
  public showFullWorld = false;

  private readonly regions: MapRect[] = [
    // Bridges
    { x: 34, z: 0, w: 18, h: 6, color: '#d99b66' },
    { x: 102, z: 0, w: 18, h: 6, color: '#2ec4b6' },
    { x: 170, z: 0, w: 18, h: 6, color: '#92400e' },
    { x: 238, z: 0, w: 18, h: 6, color: '#c28b52' },
    { x: 306, z: 0, w: 18, h: 6, color: '#e6c280' },
    { x: 374, z: 0, w: 18, h: 6, color: '#f472b6' },
    { x: 452, z: 0, w: 18, h: 6, color: '#78350f' },
    { x: 520, z: 19.5, w: 18, h: 6, color: '#eab308' },
    { x: 588, z: 0, w: 18, h: 6, color: '#f97316' },
    { x: 656, z: 0, w: 18, h: 6, color: '#ef4444' },

    // Side Zones around Island 1 & 2
    { x: -34.5, z: 0, w: 19, h: 20, color: '#38bdf8', label: '🏊' },      // Deep Pool
    { x: 0, z: 40.5, w: 48, h: 31, color: '#f9e29c', label: '🏖️' },     // Beach
    { x: -28, z: 34, w: 8, h: 6, color: '#94a3b8' },                     // Airport Bridge
    { x: -72, z: 45, w: 80, h: 40, color: '#475569', label: '✈️' },     // Airport & Flyable Airplane!
    { x: 0, z: -39.5, w: 40, h: 29, color: '#cbd5e1', label: '🛍️' },    // Shopping Mall
    { x: 18.5, z: -58, w: 6.5, h: 8, color: '#16a34a' },                 // World Cup Bridge
    { x: 0, z: -88, w: 76, h: 52, color: '#16a34a', label: '🏟️' },      // World Cup Soccer Stadium!
    { x: -38, z: -39.5, w: 36, h: 29, color: '#4ade80', label: '🏰' },  // Mansion & Porsche
    { x: -60, z: -30, w: 8, h: 6, color: '#475569' },                    // Condo Avenue Bridge
    { x: -99, z: -41, w: 70, h: 50, color: '#5ec956', label: '🏘️' },    // Gated Condo & Houses Island!
    { x: 38, z: -39.5, w: 36, h: 29, color: '#f472b6', label: '🍫' },   // Chocolate Factory
    { x: 82, z: -26.5, w: 6, h: 4, color: '#b45309' },                   // Fishing Lake Bridge
    { x: 82, z: -46, w: 44, h: 36, color: '#0284c7', label: '🎣' },     // Interactive Fishing Lake!
    { x: 68, z: 43, w: 44, h: 36, color: '#334155', label: '🛣️' },      // Highway Challenge
    { x: 35, z: 35, w: 22, h: 20, color: '#16a34a', label: '⛽' },      // Gas Station & 10-Coin Calibrator!
    { x: 34, z: -14.5, w: 14, h: 14, color: '#22c55e', label: '🪜' },   // Tall Sky Staircase -> Australian Parakeets!
    { x: 136, z: 59, w: 54, h: 52, color: '#22d3ee', label: '🌊' },     // Beach Park Waterpark Island!
    { x: 204, z: 29, w: 7, h: 8, color: '#cbd5e1' },                     // Shops Avenue Bridge
    { x: 204, z: 53, w: 60, h: 40, color: '#ec4899', label: '🏪' },     // 3D Print, Car & Phone Case Shops!
    { x: 272, z: 29, w: 7, h: 8, color: '#475569' },                     // Race Track Bridge
    { x: 284, z: 63, w: 80, h: 60, color: '#ef4444', label: '🏁' },     // 4-Participant Race Track!
    { x: 123, z: -29, w: 7, h: 8, color: '#d99b66' },                    // Zoo Safari Bridge
    { x: 136, z: -65, w: 54, h: 64, color: '#65a30d', label: '🦒' },    // Zoo Island (+ Elephant!)
    { x: 192, z: -30, w: 7, h: 10, color: '#78350f' },                   // Jurassic Park Gate Bridge
    { x: 224, z: -75, w: 100, h: 80, color: '#3f6212', label: '🚇' },   // Giant Dino Park & Metro!
    { x: 324, z: -29, w: 7, h: 8, color: '#4c1d95' },                    // Monster Island Bridge
    { x: 340, z: -63, w: 64, h: 60, color: '#4c1d95', label: '👾' },    // Ground Monster Island!

    // Main 7 Islands
    { x: 0, z: 0, w: 50, h: 50, color: '#6fd056', label: '🏝️' },        // Island 1 Plaza
    { x: 68, z: 0, w: 50, h: 50, color: '#78d65e', label: '🎡' },       // Island 2 Amusement
    { x: 136, z: 0, w: 50, h: 50, color: '#7ce063', label: '🐾' },      // Island 3 Pet Shop
    { x: 204, z: 0, w: 50, h: 50, color: '#4d7c0f', label: '🦖' },      // Island 4 Dinos
    { x: 272, z: 0, w: 50, h: 50, color: '#65a30d', label: '🏕️' },      // Island 5 Tribal
    { x: 340, z: 0, w: 50, h: 50, color: '#f3d082', label: '🔺' },      // Island 6 Egypt
    { x: 413, z: 0, w: 60, h: 60, color: '#65d654', label: '🌸' },      // Island 7 Garden Maze
    { x: 486, z: 0, w: 50, h: 50, color: '#78716c', label: '⛏️' },      // Island 8 Mining Cave
    { x: 554, z: 0, w: 50, h: 50, color: '#74d658', label: '🏫' },      // Island 9 School
    { x: 622, z: 0, w: 50, h: 50, color: '#4d7c0f', label: '🪂' },      // Island 10 Zipline
    { x: 695, z: 0, w: 60, h: 50, color: '#65a30d', label: '🚡' }       // Island 11 Cable Car (Bondinho)
  ];

  private readonly pins: MapPin[] = [
    { x: -16.5, z: 16.5, icon: '⛪' },
    { x: 18.5, z: 18.0, icon: '🚀' },
    { x: -16.5, z: 5.5, icon: '☁️' },
    { x: -29.5, z: -30.2, icon: '🏎️' },
    { x: 214, z: -12.5, icon: '🌋' },
    { x: 421, z: 0, icon: '👾' }
  ];

  private readonly spaceBodies: { x: number; z: number; r: number; color: string; icon: string }[] = [
    { x: 0, z: -38, r: 12, color: '#facc15', icon: '☀️' },
    { x: 22, z: 18, r: 7.5, color: '#e2e8f0', icon: '🌙' },
    { x: 60, z: -8, r: 8.6, color: '#dc2626', icon: '🦖' },
    { x: 102, z: 18, r: 10.8, color: '#f59e0b', icon: '🦜' },
    { x: 42, z: -58, r: 9.0, color: '#eab308', icon: '🪐' },
    { x: -36, z: -14, r: 8.2, color: '#2563eb', icon: '🔵' }
  ];

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize Minimap 2D context');
    }
    this.ctx = context;
  }

  public toggleZoom(): void {
    this.showFullWorld = !this.showFullWorld;
  }

  public update(playerPos: THREE.Vector3, lookYaw: number): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const inSpace = playerPos.y > 58;

    // 1. Background (Ocean blue or Deep Space)
    ctx.fillStyle = inSpace ? '#070d24' : '#0ea5e9';
    ctx.fillRect(0, 0, w, h);

    // Subtle grid lines
    ctx.strokeStyle = inSpace ? 'rgba(148, 163, 184, 0.14)' : 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx < w; gx += 32) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let gy = 0; gy < h; gy += 32) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    // 2. Choose world-to-minimap projection
    let centerX = playerPos.x;
    let centerZ = playerPos.z;
    let scale = 1.45; // pixels per world meter

    if (inSpace) {
      centerX = 34;
      centerZ = -18;
      scale = 1.15;
    } else if (this.showFullWorld) {
      centerX = 335;
      centerZ = 0;
      scale = 0.29; // fits all 11 islands (-56..725) inside 236px!
    }

    const toScreenX = (wx: number) => w * 0.5 + (wx - centerX) * scale;
    const toScreenY = (wz: number) => h * 0.5 + (wz - centerZ) * scale;

    if (inSpace) {
      // Draw Solar System planets!
      for (const b of this.spaceBodies) {
        const sx = toScreenX(b.x);
        const sy = toScreenY(b.z);
        const sr = Math.max(5, b.r * scale);
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.icon, sx, sy);
      }
    } else {
      // Draw all islands, bridges & zones!
      for (const r of this.regions) {
        const sx = toScreenX(r.x - r.w * 0.5);
        const sy = toScreenY(r.z - r.h * 0.5);
        const sw = r.w * scale;
        const sh = r.h * scale;

        ctx.fillStyle = r.color;
        ctx.fillRect(sx, sy, sw, sh);
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(sx, sy, sw, sh);

        if (r.label && sw >= 10) {
          ctx.font = this.showFullWorld ? '10px sans-serif' : '14px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(r.label, sx + sw * 0.5, sy + sh * 0.5);
        }
      }

      // Draw extra landmark pins in zoomed mode
      if (!this.showFullWorld) {
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const pin of this.pins) {
          const sx = toScreenX(pin.x);
          const sy = toScreenY(pin.z);
          if (sx > -10 && sx < w + 10 && sy > -10 && sy < h + 10) {
            ctx.fillText(pin.icon, sx, sy);
          }
        }
      }
    }

    // 3. Draw Player Arrow Marker (bright red/yellow directional triangle!)
    const px = THREE.MathUtils.clamp(toScreenX(playerPos.x), 10, w - 10);
    const py = THREE.MathUtils.clamp(toScreenY(playerPos.z), 10, h - 10);

    // Pulsing white ring around player
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, 8, 0, Math.PI * 2);
    ctx.stroke();

    // Directional arrow pointing along camera look direction (-sin(yaw), -cos(yaw))
    ctx.save();
    ctx.translate(px, py);
    // In canvas 2D: +X is right, +Y is down (+Z). Forward = (-sin(yaw), -cos(yaw))
    const angle = Math.atan2(-Math.cos(lookYaw), -Math.sin(lookYaw));
    ctx.rotate(angle);

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-5, -5.5);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(-5, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }
}
