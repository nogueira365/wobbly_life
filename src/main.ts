import './style.css';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './game/AudioManager';
import { CameraController } from './game/CameraController';
import { ThrowAimVisualizer, ThrowSolution } from './game/ThrowAimVisualizer';
import { CharacterInput, WobblyCharacter } from './game/WobblyCharacter';
import { PlaygroundWorld } from './game/World';
import { HatType, IslandZone, PropKind, WOBBLY_COLORS, WOBBLY_HATS } from './game/types';

async function bootstrap() {
  await RAPIER.init();

  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const startOverlay = document.getElementById('start-overlay') as HTMLDivElement;
  const playBtn = document.getElementById('play-btn') as HTMLButtonElement;
  const hud = document.getElementById('hud') as HTMLDivElement;
  const drawer = document.getElementById('drawer') as HTMLDivElement;

  const hoopScoreEl = document.getElementById('hoop-score') as HTMLDivElement;
  const zoneIconEl = document.getElementById('zone-icon') as HTMLSpanElement;
  const zoneNameEl = document.getElementById('zone-name') as HTMLSpanElement;
  const ragdollBadge = document.getElementById('ragdoll-badge') as HTMLDivElement;
  const ragdollStatus = document.getElementById('ragdoll-status') as HTMLSpanElement;
  const crosshair = document.getElementById('crosshair') as HTMLDivElement;
  const powerBarWrap = document.getElementById('power-bar-wrap') as HTMLDivElement;
  const powerBarFill = document.getElementById('power-bar-fill') as HTMLDivElement;
  const hoopLockBadge = document.getElementById('hoop-lock-badge') as HTMLDivElement;
  const grabPrompt = document.getElementById('grab-prompt') as HTMLDivElement;
  const handLeftUI = document.getElementById('hand-left-ui') as HTMLDivElement;
  const handRightUI = document.getElementById('hand-right-ui') as HTMLDivElement;
  const throwHint = document.getElementById('throw-hint') as HTMLDivElement;
  const toastContainer = document.getElementById('toast-container') as HTMLDivElement;

  const btnCustomize = document.getElementById('btn-customize') as HTMLButtonElement;
  const btnSpawn = document.getElementById('btn-spawn') as HTMLButtonElement;
  const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
  const drawerClose = document.getElementById('drawer-close') as HTMLButtonElement;
  const drawerResume = document.getElementById('drawer-resume') as HTMLButtonElement;
  const colorSwatches = document.getElementById('color-swatches') as HTMLDivElement;
  const hatOptions = document.getElementById('hat-options') as HTMLDivElement;

  // Renderer & Scene
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    60,
    window.innerWidth / window.innerHeight,
    0.1,
    650
  );

  // Physics world (fixed timestep 60Hz)
  const gravity = { x: 0.0, y: -18.5, z: 0.0 };
  const physicsWorld = new RAPIER.World(gravity);

  const audio = new AudioManager();
  const camController = new CameraController(canvas);
  const playground = new PlaygroundWorld(physicsWorld, scene, audio);
  const character = new WobblyCharacter(physicsWorld, scene, audio);
  const aimVisualizer = new ThrowAimVisualizer(scene);

  function showToast(text: string): void {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    toastContainer.appendChild(el);
    setTimeout(() => el.remove(), 2250);
  }

  playground.setScoreCallback((score, label) => {
    hoopScoreEl.textContent = String(score);
    showToast(`🏀 CESTA! (${label}) — ${score} pts!`);
  });

  // Game UI state
  let isPlaying = false;
  let isDrawerOpen = false;
  let currentZone: IslandZone = 'plaza';

  const keys = new Set<string>();
  let mouseLeftDown = false;
  let mouseRightDown = false;
  let jumpQueued = false;
  let isChargingThrow = false;
  let throwCharge = 0.45;
  let pendingThrowSolution: ThrowSolution | null = null;
  let currentAimSolution: ThrowSolution | null = null;
  let basketShotQueued = false;
  let ragdollToggleQueued = false;

  function setDrawerOpen(open: boolean): void {
    isDrawerOpen = open;
    drawer.classList.toggle('hidden', !open);
    if (open) {
      camController.exitLock();
    } else if (isPlaying) {
      camController.requestLock();
    }
  }

  function startPlaying(): void {
    audio.unlock();
    isPlaying = true;
    startOverlay.classList.add('hidden');
    hud.classList.remove('hidden');
    setDrawerOpen(false);
    camController.requestLock();
  }

  playBtn.addEventListener('click', startPlaying);

  canvas.addEventListener('mousedown', (e) => {
    if (!isPlaying || isDrawerOpen) return;
    audio.unlock();
    if (!camController.isPointerLocked) {
      camController.requestLock();
    }
    if (e.button === 0) mouseLeftDown = true;
    if (e.button === 2) mouseRightDown = true;
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouseLeftDown = false;
    if (e.button === 2) mouseRightDown = false;
  });

  window.addEventListener('contextmenu', (e) => {
    if (isPlaying) e.preventDefault();
  });

  window.addEventListener('keydown', (e) => {
    if (!isPlaying) return;

    if (e.code === 'Tab') {
      e.preventDefault();
      setDrawerOpen(!isDrawerOpen);
      return;
    }

    if (isDrawerOpen) {
      if (e.code === 'Escape') {
        setDrawerOpen(false);
      }
      return;
    }

    if (e.code === 'Space' && !e.repeat) {
      jumpQueued = true;
    }
    if (e.code === 'KeyF' && !e.repeat) {
      if (character.getHeldProps().length > 0) {
        isChargingThrow = true;
        throwCharge = 0.28;
      }
    }
    if (e.code === 'KeyV' && !e.repeat) {
      if (character.getHeldProps().length > 0) {
        basketShotQueued = true;
      } else {
        showToast('🤚 Segure uma bola primeiro para arremessar na cesta!');
      }
    }
    if (e.code === 'KeyR' && !e.repeat) {
      ragdollToggleQueued = true;
    }
    if (e.code === 'KeyT' && !e.repeat) {
      const prop = playground.spawnRandomToyInFront(
        character.getPosition(),
        camController.getForwardXZ()
      );
      showToast(`🎁 +${prop.label}!`);
    }
    if (e.code === 'Backspace' && !e.repeat) {
      playground.resetProps();
      character.resetToSpawn();
      showToast('🔄 Playground reiniciado!');
    }

    keys.add(e.code);
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyF' && isChargingThrow) {
      isChargingThrow = false;
      const chargeToUse = throwCharge < 0.34 ? 0.48 : throwCharge;
      pendingThrowSolution = character.computeThrowSolution(
        camController.getLookDirection(),
        playground.getHoopCenter(),
        chargeToUse,
        false
      );
      throwCharge = 0.45;
    }
    keys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
    mouseLeftDown = false;
    mouseRightDown = false;
    isChargingThrow = false;
    throwCharge = 0.45;
  });

  // Top-right HUD buttons
  btnCustomize.addEventListener('click', () => setDrawerOpen(!isDrawerOpen));
  btnSpawn.addEventListener('click', () => {
    audio.unlock();
    const prop = playground.spawnRandomToyInFront(
      character.getPosition(),
      camController.getForwardXZ()
    );
    showToast(`🎁 +${prop.label}!`);
  });
  btnReset.addEventListener('click', () => {
    audio.unlock();
    playground.resetProps();
    character.resetToSpawn();
    showToast('🔄 Playground reiniciado!');
  });
  drawerClose.addEventListener('click', () => setDrawerOpen(false));
  drawerResume.addEventListener('click', () => setDrawerOpen(false));

  // Build color swatches
  WOBBLY_COLORS.forEach((c, idx) => {
    const btn = document.createElement('button');
    btn.className = 'swatch' + (idx === 0 ? ' active' : '');
    btn.style.background = c.hex;
    btn.title = c.name;
    btn.addEventListener('click', () => {
      colorSwatches.querySelectorAll('.swatch').forEach((s) => s.classList.remove('active'));
      btn.classList.add('active');
      character.setColor(c.hex);
      audio.playGrab();
    });
    colorSwatches.appendChild(btn);
  });

  // Build hat options
  WOBBLY_HATS.forEach((h) => {
    const btn = document.createElement('button');
    btn.className = 'chip-btn' + (h.id === 'cap' ? ' active' : '');
    btn.textContent = h.label;
    btn.addEventListener('click', () => {
      hatOptions.querySelectorAll('.chip-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      character.setHat(h.id as HatType);
      audio.playGrab();
    });
    hatOptions.appendChild(btn);
  });

  // Toy spawner buttons inside drawer
  document.querySelectorAll<HTMLButtonElement>('#spawn-options [data-spawn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.unlock();
      const kind = btn.dataset.spawn as PropKind;
      const prop = playground.spawnRandomToyInFront(
        character.getPosition(),
        camController.getForwardXZ(),
        kind
      );
      showToast(`🎁 Gerou: ${prop.label}!`);
    });
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Main fixed-step simulation loop
  const fixedDt = 1 / 60;
  let accumulator = 0;
  let lastTime = performance.now();

  const camForwardXZ = new THREE.Vector3();
  const camRightXZ = new THREE.Vector3();
  const camLookDir = new THREE.Vector3();
  const charPos = new THREE.Vector3();

  function updateHUD(): void {
    // Hand states
    const leftStateEl = handLeftUI.querySelector('.hand-state') as HTMLSpanElement;
    const rightStateEl = handRightUI.querySelector('.hand-state') as HTMLSpanElement;

    handLeftUI.classList.toggle('reaching', character.leftHand.reaching && !character.leftHand.grabbedProp);
    handLeftUI.classList.toggle('holding', character.leftHand.grabbedProp !== null);
    leftStateEl.textContent = character.leftHand.grabbedProp
      ? character.leftHand.grabbedProp.label
      : character.leftHand.reaching
        ? 'Esticando...'
        : 'Livre';

    handRightUI.classList.toggle('reaching', character.rightHand.reaching && !character.rightHand.grabbedProp);
    handRightUI.classList.toggle('holding', character.rightHand.grabbedProp !== null);
    rightStateEl.textContent = character.rightHand.grabbedProp
      ? character.rightHand.grabbedProp.label
      : character.rightHand.reaching
        ? 'Esticando...'
        : 'Livre';

    const holdingAny =
      character.leftHand.grabbedProp !== null || character.rightHand.grabbedProp !== null;
    throwHint.classList.toggle('active', holdingAny);

    // Charging bar & basket lock-on badge
    powerBarWrap.classList.toggle('hidden', !holdingAny || !isChargingThrow);
    if (holdingAny && isChargingThrow) {
      powerBarFill.style.width = `${Math.round(throwCharge * 100)}%`;
    }

    const lockedToHoop = Boolean(holdingAny && currentAimSolution?.lockedToHoop);
    crosshair.classList.toggle('hoop-locked', lockedToHoop);
    hoopLockBadge.classList.toggle('hidden', !lockedToHoop);

    // Ragdoll badge
    ragdollBadge.classList.toggle('ragdolled', character.isRagdolled);
    ragdollStatus.textContent = character.isRagdolled ? 'RAGDOLL! (R)' : 'EM PÉ';

    // Island Zone indicator
    const zone = playground.getZoneAt(charPos.x);
    if (zone !== currentZone) {
      currentZone = zone;
      if (zone === 'plaza') {
        zoneIconEl.textContent = '🏝️';
        zoneNameEl.textContent = 'Ilha da Praça';
        showToast('🏝️ Ilha da Praça');
      } else if (zone === 'bridge') {
        zoneIconEl.textContent = '🌉';
        zoneNameEl.textContent = 'Ponte Suspensa';
      } else {
        zoneIconEl.textContent = '🎡';
        zoneNameEl.textContent = 'Ilha Diversão & Bistrô';
        showToast('🎡 Bem-vindo à Ilha Diversão & Wobbly Bistrô!');
      }
    }

    // Grab candidate prompt
    const candidate =
      !character.isRagdolled && (!character.leftHand.grabbedProp || !character.rightHand.grabbedProp)
        ? character.findBestGrabCandidate(playground.props, camLookDir)
        : null;

    crosshair.classList.toggle('can-grab', candidate !== null && !lockedToHoop);
    if (candidate && !lockedToHoop) {
      grabPrompt.textContent = `Agarrar ${candidate.label} (Clique Esq/Dir ou Q/E)`;
      grabPrompt.classList.remove('hidden');
    } else {
      grabPrompt.classList.add('hidden');
    }
  }

  function animate(now: number): void {
    requestAnimationFrame(animate);

    const rawDt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    // Gentle orbit camera on title screen
    if (!isPlaying) {
      camController.yaw += rawDt * 0.25;
      camController.pitch = 0.34;
      camController.distance = 8.4;
    }

    camController.getForwardXZ(camForwardXZ);
    camController.getRightXZ(camRightXZ);
    camController.getLookDirection(camLookDir);

    // Advance throw power charge while holding F
    if (isPlaying && !isDrawerOpen && isChargingThrow) {
      if (character.getHeldProps().length === 0) {
        isChargingThrow = false;
        throwCharge = 0.45;
      } else {
        throwCharge = Math.min(1.0, throwCharge + rawDt * 0.85);
      }
    }

    // One-button easy basket shot (V)
    if (basketShotQueued) {
      basketShotQueued = false;
      isChargingThrow = false;
      const hoopShot = character.computeThrowSolution(
        camLookDir,
        playground.getHoopCenter(),
        0.6,
        true
      );
      if (hoopShot && hoopShot.lockedToHoop) {
        pendingThrowSolution = hoopShot;
      } else if (hoopShot) {
        showToast('🏀 Chegue mais perto da quadra de basquete para usar o V!');
        pendingThrowSolution = hoopShot;
      }
    }

    accumulator += rawDt;
    while (accumulator >= fixedDt) {
      const forward =
        isPlaying && !isDrawerOpen
          ? (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
            (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0)
          : 0;
      const right =
        isPlaying && !isDrawerOpen
          ? (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
            (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0)
          : 0;

      const keepLeftForCharge = isChargingThrow && character.leftHand.grabbedProp !== null;
      const keepRightForCharge = isChargingThrow && character.rightHand.grabbedProp !== null;

      const input: CharacterInput = {
        forward,
        right,
        sprint: isPlaying && !isDrawerOpen && (keys.has('ShiftLeft') || keys.has('ShiftRight')),
        jumpPressed: jumpQueued,
        leftGrab: isPlaying && !isDrawerOpen && (mouseLeftDown || keys.has('KeyQ') || keepLeftForCharge),
        rightGrab: isPlaying && !isDrawerOpen && (mouseRightDown || keys.has('KeyE') || keepRightForCharge),
        throwSolution: pendingThrowSolution,
        ragdollToggled: ragdollToggleQueued
      };

      jumpQueued = false;
      pendingThrowSolution = null;
      ragdollToggleQueued = false;

      character.updatePhysics(
        fixedDt,
        input,
        camForwardXZ,
        camRightXZ,
        camLookDir,
        playground.props
      );

      physicsWorld.step();
      playground.update(fixedDt, character);

      accumulator -= fixedDt;
    }

    character.syncVisuals(rawDt);
    character.getPosition(charPos);
    camController.update(camera, charPos, rawDt);

    // Update live 3D aiming trajectory arc whenever holding an object!
    if (isPlaying && !isDrawerOpen && !character.isRagdolled && character.getHeldProps().length > 0) {
      const previewCharge = isChargingThrow ? throwCharge : 0.48;
      currentAimSolution = character.computeThrowSolution(
        camLookDir,
        playground.getHoopCenter(),
        previewCharge,
        false
      );
      if (currentAimSolution) {
        aimVisualizer.update(
          currentAimSolution,
          isChargingThrow,
          playground.getHoopCenter(),
          now * 0.001
        );
      } else {
        aimVisualizer.hide();
      }
    } else {
      currentAimSolution = null;
      aimVisualizer.hide();
    }

    if (isPlaying) {
      updateHUD();
    }

    renderer.render(scene, camera);
  }

  requestAnimationFrame(animate);
}

bootstrap().catch((err) => {
  console.error('Failed to initialize Wobbly Playground:', err);
});
