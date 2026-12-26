import './style.css';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './game/AudioManager';
import { CameraController } from './game/CameraController';
import { Minimap } from './game/Minimap';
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
  const coinCountEl = document.getElementById('coin-count') as HTMLDivElement;
  const zoneIconEl = document.getElementById('zone-icon') as HTMLSpanElement;
  const zoneNameEl = document.getElementById('zone-name') as HTMLSpanElement;
  const timeIconEl = document.getElementById('time-icon') as HTMLSpanElement;
  const timeLabelEl = document.getElementById('time-label') as HTMLSpanElement;
  const ragdollBadge = document.getElementById('ragdoll-badge') as HTMLDivElement;
  const ragdollStatus = document.getElementById('ragdoll-status') as HTMLSpanElement;
  const crosshair = document.getElementById('crosshair') as HTMLDivElement;
  const powerBarWrap = document.getElementById('power-bar-wrap') as HTMLDivElement;
  const powerBarFill = document.getElementById('power-bar-fill') as HTMLDivElement;
  const hoopLockBadge = document.getElementById('hoop-lock-badge') as HTMLDivElement;
  const dinoBattleHud = document.getElementById('dino-battle-hud') as HTMLDivElement;
  const battlePlayerHearts = document.getElementById('battle-player-hearts') as HTMLSpanElement;
  const battleDinoHearts = document.getElementById('battle-dino-hearts') as HTMLSpanElement;
  const battleTip = document.getElementById('battle-tip') as HTMLDivElement;
  const buyPrompt = document.getElementById('buy-prompt') as HTMLDivElement;
  const sitPrompt = document.getElementById('sit-prompt') as HTMLDivElement;
  const grabPrompt = document.getElementById('grab-prompt') as HTMLDivElement;
  const rideBanner = document.getElementById('ride-banner') as HTMLDivElement;
  const rideBannerTitle = document.getElementById('ride-banner-title') as HTMLDivElement;
  const rideBannerHint = document.getElementById('ride-banner-hint') as HTMLDivElement;
  const handLeftUI = document.getElementById('hand-left-ui') as HTMLDivElement;
  const handRightUI = document.getElementById('hand-right-ui') as HTMLDivElement;
  const throwHint = document.getElementById('throw-hint') as HTMLDivElement;
  const toastContainer = document.getElementById('toast-container') as HTMLDivElement;

  const btnCustomize = document.getElementById('btn-customize') as HTMLButtonElement;
  const btnSpawn = document.getElementById('btn-spawn') as HTMLButtonElement;
  const btnReset = document.getElementById('btn-reset') as HTMLButtonElement;
  const minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
  const minimapZoomBtn = document.getElementById('minimap-zoom-btn') as HTMLButtonElement;
  const drawerClose = document.getElementById('drawer-close') as HTMLButtonElement;
  const drawerResume = document.getElementById('drawer-resume') as HTMLButtonElement;
  const colorSwatches = document.getElementById('color-swatches') as HTMLDivElement;
  const hatOptions = document.getElementById('hat-options') as HTMLDivElement;

  const isTouchDevice =
    'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches;
  if (isTouchDevice) {
    document.body.classList.add('is-touch');
  }

  // Renderer & Scene (auto-tuned for smooth 60fps on Android tablets!)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouchDevice, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, isTouchDevice ? 1.25 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = isTouchDevice ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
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
  const minimap = new Minimap(minimapCanvas);

  function toggleMinimapMode(): void {
    minimap.toggleZoom();
    minimapZoomBtn.textContent = minimap.showFullWorld ? 'Mapa Todo (M)' : 'Perto (M)';
  }
  minimapZoomBtn.addEventListener('click', toggleMinimapMode);

  function showToast(text: string): void {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    toastContainer.appendChild(el);
    setTimeout(() => el.remove(), 2250);
  }

  let coins = 150;
  function addCoins(delta: number): void {
    coins = Math.max(0, coins + delta);
    coinCountEl.textContent = String(coins);
  }

  playground.setScoreCallback((score, label) => {
    hoopScoreEl.textContent = String(score);
    addCoins(25);
    showToast(`🏀 CESTA! (${label}) — +25 🪙 (${score} pts!)`);
  });
  playground.setParkourCallback((msg) => {
    addCoins(20);
    showToast(msg);
  });
  playground.setCoinCallback((amount) => {
    addCoins(amount);
    showToast(`🪙 +${amount} moedas coletadas!`);
  });
  playground.setDinoBattleCallbacks(
    (msg) => showToast(msg),
    () => addCoins(100)
  );
  let isNightNow = false;
  let isRainingNow = false;
  function updateTimeWeatherBadge(): void {
    if (isRainingNow) {
      timeIconEl.textContent = '🌧️';
      timeLabelEl.textContent = isNightNow ? 'Noite Chuvosa' : 'Chovendo';
    } else if (isNightNow) {
      timeIconEl.textContent = '🌙';
      timeLabelEl.textContent = 'Noite';
    } else {
      timeIconEl.textContent = '☀️';
      timeLabelEl.textContent = 'Dia';
    }
  }

  playground.setDayNightCallback((isNight) => {
    isNightNow = isNight;
    updateTimeWeatherBadge();
    showToast(isNight ? '🌙 A noite estrelada chegou!' : '☀️ Amanheceu! Bom dia!');
  });
  playground.setRainCallback((isRaining) => {
    isRainingNow = isRaining;
    updateTimeWeatherBadge();
    showToast(isRaining ? '🌧️ Começou a chover pelo mapa!' : '🌤️ A chuva passou!');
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

  // Android / Tablet Multi-Touch virtual input states
  let touchJoyX = 0;
  let touchJoyY = 0;
  let touchJumpHeld = false;
  let touchSprintHeld = false;
  let touchGrabHeld = false;
  let touchDownHeld = false;

  const touchControlsEl = document.getElementById('touch-controls') as HTMLDivElement | null;
  const touchJoyZone = document.getElementById('touch-joy-zone') as HTMLDivElement | null;
  const touchJoyKnob = document.getElementById('touch-joy-knob') as HTMLDivElement | null;
  if (isTouchDevice && touchControlsEl) {
    touchControlsEl.classList.remove('hidden');
  }

  function setDrawerOpen(open: boolean): void {
    isDrawerOpen = open;
    drawer.classList.toggle('hidden', !open);
    if (isPlaying) {
      hud.classList.toggle('hidden', open);
    }
    if (isTouchDevice && touchControlsEl) {
      touchControlsEl.classList.toggle('hidden', open);
    }
    if (open) {
      camController.exitLock();
    } else if (isPlaying && !isTouchDevice) {
      camController.requestLock();
    }
  }

  function startPlaying(): void {
    audio.unlock();
    isPlaying = true;
    startOverlay.classList.add('hidden');
    hud.classList.remove('hidden');
    setDrawerOpen(false);
    if (!isTouchDevice) {
      camController.requestLock();
    }
  }

  playBtn.addEventListener('click', startPlaying);

  // Multi-Touch Virtual Analog Joystick (Left Thumb)
  if (touchJoyZone && touchJoyKnob) {
    let joyTouchId: number | null = null;
    const maxRadius = 46;

    const updateJoyFromPoint = (clientX: number, clientY: number) => {
      const rect = touchJoyZone.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxRadius);
      const nx = dist > 0.01 ? (dx / dist) * (clamped / maxRadius) : 0;
      const ny = dist > 0.01 ? (dy / dist) * (clamped / maxRadius) : 0;
      touchJoyX = nx;
      touchJoyY = -ny; // up on screen = forward (+1)
      touchJoyKnob.style.transform = `translate(${nx * maxRadius}px, ${ny * maxRadius}px)`;
    };

    touchJoyZone.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        audio.unlock();
        if (joyTouchId === null && e.changedTouches.length > 0) {
          const t = e.changedTouches[0];
          joyTouchId = t.identifier;
          updateJoyFromPoint(t.clientX, t.clientY);
        }
      },
      { passive: false }
    );
    window.addEventListener(
      'touchmove',
      (e) => {
        if (joyTouchId === null) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === joyTouchId) {
            updateJoyFromPoint(t.clientX, t.clientY);
            break;
          }
        }
      },
      { passive: true }
    );
    const endJoy = (e: TouchEvent) => {
      if (joyTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === joyTouchId) {
          joyTouchId = null;
          touchJoyX = 0;
          touchJoyY = 0;
          touchJoyKnob.style.transform = 'translate(0px, 0px)';
          break;
        }
      }
    };
    window.addEventListener('touchend', endJoy);
    window.addEventListener('touchcancel', endJoy);
  }

  // Multi-Touch Drag-to-Look Camera on Canvas!
  {
    let lookTouchId: number | null = null;
    let lastLookX = 0;
    let lastLookY = 0;

    canvas.addEventListener(
      'touchstart',
      (e) => {
        if (!isPlaying) return;
        if (isDrawerOpen) {
          setDrawerOpen(false);
          return;
        }
        e.preventDefault();
        audio.unlock();
        if (lookTouchId === null && e.changedTouches.length > 0) {
          const t = e.changedTouches[0];
          lookTouchId = t.identifier;
          lastLookX = t.clientX;
          lastLookY = t.clientY;
        }
      },
      { passive: false }
    );
    window.addEventListener(
      'touchmove',
      (e) => {
        if (lookTouchId === null || !isPlaying || isDrawerOpen) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === lookTouchId) {
            camController.addLookDelta(t.clientX - lastLookX, t.clientY - lastLookY);
            lastLookX = t.clientX;
            lastLookY = t.clientY;
            break;
          }
        }
      },
      { passive: true }
    );
    const endLook = (e: TouchEvent) => {
      if (lookTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === lookTouchId) {
          lookTouchId = null;
          break;
        }
      }
    };
    window.addEventListener('touchend', endLook);
    window.addEventListener('touchcancel', endLook);
  }

  // Wire Touch Action Buttons!
  const bindHoldTouchBtn = (id: string, onChange: (down: boolean) => void) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
        audio.unlock();
        el.classList.add('active');
        onChange(true);
      },
      { passive: false }
    );
    const release = (e: TouchEvent) => {
      e.preventDefault();
      el.classList.remove('active');
      onChange(false);
    };
    el.addEventListener('touchend', release, { passive: false });
    el.addEventListener('touchcancel', release, { passive: false });
  };

  const bindTapAction = (id: string, action: () => void) => {
    const el = document.getElementById(id);
    if (!el) return;
    let lastTrigger = 0;
    const fire = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      const now = performance.now();
      if (now - lastTrigger < 220) return;
      lastTrigger = now;
      audio.unlock();
      if (!isPlaying || isDrawerOpen) return;
      action();
    };
    el.addEventListener('touchstart', fire, { passive: false });
    el.addEventListener('click', fire);
  };

  bindHoldTouchBtn('tbtn-jump', (down) => {
    touchJumpHeld = down;
    if (down) jumpQueued = true;
  });
  bindHoldTouchBtn('tbtn-sprint', (down) => {
    touchSprintHeld = down;
  });
  bindHoldTouchBtn('tbtn-down', (down) => {
    touchDownHeld = down;
  });

  bindTapAction('tbtn-grab', () => {
    touchGrabHeld = !touchGrabHeld;
  });

  bindTapAction('tbtn-sit', () => {
    if (character.seatedOn) {
      character.standUp(false, false);
    } else {
      const seat = character.findBestSeatCandidate(playground.seats, camLookDir);
      if (seat) {
        character.sitOn(seat);
        showToast(`🎡 Sentado em: ${seat.label}!`);
      }
    }
  });

  bindTapAction('tbtn-buy', () => {
    const cPos = character.getPosition();
    if (playground.isNearTireCalibrator(cPos)) {
      if (coins < 10) {
        showToast('🪙 Precisa de 10 moedas para calibrar os pneus!');
      } else {
        addCoins(-10);
        playground.calibrateCarsAt(cPos);
        showToast('⚙️ Pneus calibrados (32 PSI)! (-10 🪙 | Carro +35% mais rápido!)');
      }
      return;
    }
    const item = playground.findBestShopItem(cPos);
    if (item) {
      if (coins < item.price) {
        showToast(`🪙 Moedas insuficientes! Precisa de ${item.price} moedas.`);
      } else {
        addCoins(-item.price);
        audio.playBuy();
        if (item.kind === 'hat' && item.hatId) {
          character.setHat(item.hatId);
          playground.spawnConfetti(cPos.clone().add(new THREE.Vector3(0, 1.3, 0)), 22);
          showToast(`🛍️ Comprou e equipou: ${item.label}!`);
        } else if (item.propKinds) {
          for (const pk of item.propKinds) {
            playground.spawnRandomToyInFront(cPos, camController.getForwardXZ(), pk);
          }
          showToast(`🛍️ Comprou: ${item.label}!`);
        }
      }
    }
  });

  bindTapAction('tbtn-action', () => {
    if (character.getHeldProps().length > 0) {
      touchGrabHeld = false;
      const hoopShot = character.computeThrowSolution(camLookDir, playground.getHoopCenter(), 0.72, true);
      if (hoopShot && hoopShot.lockedToHoop) {
        pendingThrowSolution = hoopShot;
      } else {
        pendingThrowSolution = character.computeThrowSolution(
          camLookDir,
          playground.getHoopCenter(),
          0.72,
          false
        );
      }
      return;
    }
    const cPos = character.getPosition();
    const hitCreature = playground.tryHitCaveCreature(cPos);
    if (hitCreature) {
      addCoins(hitCreature.reward);
      showToast(`⚔️ Derrotou ${hitCreature.label}! (+${hitCreature.reward} 🪙)`);
      return;
    }
    const mined = playground.tryMineAt(cPos);
    if (mined) {
      addCoins(mined.reward);
      showToast(`⛏️ Minerou ${mined.label}! (+${mined.reward} 🪙)`);
      return;
    }
    const fishReward = playground.tryFishAt(cPos, character.facingYaw);
    if (fishReward !== null) {
      if (fishReward > 0) addCoins(fishReward);
      return;
    }
    if (playground.canStartRaceAt(cPos)) {
      playground.startRace();
      return;
    }
    playground.tryDinoMeleeAttack(character);
  });

  bindTapAction('tbtn-checkpoint', () => {
    const cp = playground.getParkourCheckpoint();
    if (cp) {
      character.resetToSpawn(cp);
      showToast('🚩 Voltou ao último Checkpoint do Parkour!');
    }
  });

  const tbtnSit = document.getElementById('tbtn-sit') as HTMLButtonElement | null;
  const tbtnBuy = document.getElementById('tbtn-buy') as HTMLButtonElement | null;
  const tbtnAction = document.getElementById('tbtn-action') as HTMLButtonElement | null;
  const tbtnGrab = document.getElementById('tbtn-grab') as HTMLButtonElement | null;
  const tbtnCheckpoint = document.getElementById('tbtn-checkpoint') as HTMLButtonElement | null;
  const tbtnDown = document.getElementById('tbtn-down') as HTMLButtonElement | null;
  const tbtnJumpLabel = document.getElementById('tbtn-jump-label') as HTMLSpanElement | null;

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
      } else {
        const hitCreature = playground.tryHitCaveCreature(character.getPosition());
        if (hitCreature) {
          addCoins(hitCreature.reward);
          showToast(`⚔️ Derrotou ${hitCreature.label}! (+${hitCreature.reward} 🪙)`);
        } else {
          const mined = playground.tryMineAt(character.getPosition());
          if (mined) {
            addCoins(mined.reward);
            showToast(`⛏️ Minerou ${mined.label}! (+${mined.reward} 🪙)`);
          } else {
            const fishReward = playground.tryFishAt(character.getPosition(), character.facingYaw);
            if (fishReward !== null) {
              if (fishReward > 0) addCoins(fishReward);
            } else if (playground.canStartRaceAt(character.getPosition())) {
              playground.startRace();
            } else {
              playground.tryDinoMeleeAttack(character);
            }
          }
        }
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
    if (e.code === 'KeyC' && !e.repeat) {
      if (character.seatedOn) {
        character.standUp(false, false);
      } else {
        const seat = character.findBestSeatCandidate(playground.seats, camLookDir);
        if (seat) {
          character.sitOn(seat);
          showToast(`🎡 Sentado em: ${seat.label}!`);
        } else {
          showToast('🪑 Chegue perto de um brinquedo ou banquinho para sentar!');
        }
      }
    }
    if (e.code === 'KeyB' && !e.repeat) {
      const charPos = character.getPosition();
      if (playground.isNearTireCalibrator(charPos)) {
        if (coins < 10) {
          showToast('🪙 Precisa de 10 moedas para calibrar os pneus!');
        } else {
          addCoins(-10);
          playground.calibrateCarsAt(charPos);
          showToast('⚙️ Pneus calibrados (32 PSI)! (-10 🪙 | Seu carro ficou +35% mais rápido!)');
        }
        return;
      }
      const item = playground.findBestShopItem(charPos);
      if (item) {
        if (coins < item.price) {
          showToast(`🪙 Moedas insuficientes! Precisa de ${item.price} moedas.`);
        } else {
          addCoins(-item.price);
          audio.playBuy();
          if (item.kind === 'hat' && item.hatId) {
            character.setHat(item.hatId);
            playground.spawnConfetti(character.getPosition().add(new THREE.Vector3(0, 1.3, 0)), 22);
            showToast(`🛍️ Comprou e equipou: ${item.label}!`);
          } else if (item.propKinds) {
            for (const pk of item.propKinds) {
              playground.spawnRandomToyInFront(
                character.getPosition(),
                camController.getForwardXZ(),
                pk
              );
            }
            showToast(`🛍️ Comprou: ${item.label}!`);
          }
        }
      }
    }
    if (e.code === 'KeyM' && !e.repeat) {
      toggleMinimapMode();
    }
    if (e.code === 'KeyP' && !e.repeat) {
      const cp = playground.getParkourCheckpoint();
      if (cp) {
        character.resetToSpawn(cp);
        showToast('🚩 Voltou ao último Checkpoint do Parkour!');
      } else {
        showToast('☁️ Ative um Checkpoint no Parkour do Céu primeiro!');
      }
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
  const closeDrawerHandler = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
    setDrawerOpen(false);
  };
  drawerClose.addEventListener('click', closeDrawerHandler);
  drawerClose.addEventListener('touchend', closeDrawerHandler, { passive: false });
  drawerResume.addEventListener('click', closeDrawerHandler);
  drawerResume.addEventListener('touchend', closeDrawerHandler, { passive: false });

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

  // Mansion Decorator buttons inside drawer
  document.querySelectorAll<HTMLButtonElement>('#decor-options [data-decor]').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.unlock();
      const kind = btn.dataset.decor as 'armchair' | 'plant' | 'lamp' | 'trophy' | 'speaker' | 'rug';
      const label = playground.placeMansionDecor(
        kind,
        character.getPosition(),
        camController.getForwardXZ()
      );
      showToast(`🏰 Colocou: ${label}!`);
    });
  });

  const btnClearDecor = document.getElementById('btn-clear-decor') as HTMLButtonElement;
  btnClearDecor?.addEventListener('click', () => {
    playground.clearMansionDecor();
    showToast('🗑️ Decorações removidas!');
  });

  const btnToggleFollowers = document.getElementById('btn-toggle-followers') as HTMLButtonElement;
  btnToggleFollowers?.addEventListener('click', () => {
    const on = playground.togglePetFollowers();
    btnToggleFollowers.classList.toggle('active', on);
    btnToggleFollowers.textContent = on ? '🐾 Pets Seguidores: ON' : '🐾 Pets Seguidores: OFF';
    showToast(on ? '🐾 Seus 10 animais estão te seguindo!' : '🐾 Pets seguidores pausados.');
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

    // Ragdoll / Seated badge
    ragdollBadge.classList.toggle('ragdolled', character.isRagdolled);
    ragdollStatus.textContent = character.isRagdolled
      ? 'RAGDOLL! (R)'
      : character.seatedOn
        ? `SENTADO (C)`
        : 'EM PÉ';

    // Seated ride banner / Swimming banner & Sit candidate prompt
    if (character.seatedOn) {
      rideBanner.classList.remove('hidden');
      rideBannerTitle.textContent = `🎡 ${character.seatedOn.label}`;
      rideBannerHint.textContent = `${character.seatedOn.actionHint}  |  C: Sair`;
      sitPrompt.classList.add('hidden');
    } else {
      const highwayText = playground.getHighwayHudText();
      if (highwayText) {
        rideBanner.classList.remove('hidden');
        rideBannerTitle.textContent = '🛣️ Desafio da Estrada Maluca';
        rideBannerHint.textContent = highwayText;
      } else if (playground.isSwimmingInPool) {
        rideBanner.classList.remove('hidden');
        rideBannerTitle.textContent = '🏊 Nadando na Piscina Funda';
        rideBannerHint.textContent =
          'WASD: Nadar  |  Segure Espaço: Subir / Sair  |  Shift: Mergulhar Fundo  |  C: Subir na Boia';
      } else {
        rideBanner.classList.add('hidden');
      }
      const seatCandidate = !character.isRagdolled
        ? character.findBestSeatCandidate(playground.seats, camLookDir)
        : null;
      if (seatCandidate) {
        sitPrompt.innerHTML = `🎡 Aperte <kbd>C</kbd> para sentar: ${seatCandidate.label}`;
        sitPrompt.classList.remove('hidden');
      } else {
        sitPrompt.classList.add('hidden');
      }
    }

    // Shopping Mall buy prompt OR Mining Cave mine prompt
    const shopCandidate = !character.isRagdolled
      ? playground.findBestShopItem(charPos)
      : null;
    const mineCandidate =
      !character.isRagdolled && !shopCandidate
        ? playground.findBestMineableNode(charPos)
        : null;

    if (shopCandidate) {
      buyPrompt.innerHTML = `🛍️ Aperte <kbd>B</kbd> para comprar: ${shopCandidate.label} (🪙 ${shopCandidate.price})`;
      buyPrompt.classList.remove('hidden');
    } else if (mineCandidate) {
      buyPrompt.innerHTML = `⛏️ Aperte <kbd>F</kbd> para minerar: ${mineCandidate.label} (+${mineCandidate.reward} 🪙)`;
      buyPrompt.classList.remove('hidden');
    } else {
      buyPrompt.classList.add('hidden');
    }

    // Dino Island 3-Lives Battle HUD
    const battle = playground.getDinoBattleState();
    if (battle && battle.active) {
      dinoBattleHud.classList.remove('hidden');
      battlePlayerHearts.textContent =
        '❤️'.repeat(battle.playerLives) + '🖤'.repeat(battle.maxLives - battle.playerLives);
      battleDinoHearts.textContent =
        '💚'.repeat(battle.dinoLives) + '🖤'.repeat(battle.maxLives - battle.dinoLives);
      battleTip.innerHTML = battle.defeated
        ? '🏆 T-Rex derrotado! Ele vai se levantar em breve para a revanche!'
        : 'Jogue objetos (<kbd>F</kbd>), dê golpe perto (<kbd>F</kbd>) ou dê chifrada de Tricerátopo (<kbd>C</kbd> + <kbd>Shift</kbd>)!';
    } else {
      dinoBattleHud.classList.add('hidden');
    }

    // Island / Space Zone indicator
    const zone = playground.getZoneAt(charPos.x, charPos.z, charPos.y);
    if (zone !== currentZone) {
      currentZone = zone;
      if (zone === 'moon') {
        zoneIconEl.textContent = '🌙';
        zoneNameEl.textContent = 'Lua';
        showToast('🌙 Você pousou na Lua! (Aperte C para sair e pular em baixa gravidade!)');
      } else if (zone === 'mars') {
        zoneIconEl.textContent = '🦖';
        zoneNameEl.textContent = 'Marte — Planeta dos Dinossauros';
        showToast('🦖 Bem-vindo a Marte — o Planeta dos Dinossauros!');
      } else if (zone === 'jupiter') {
        zoneIconEl.textContent = '🦜';
        zoneNameEl.textContent = 'Júpiter — Planeta das Calopsitas';
        showToast('🦜 Bem-vindo a Júpiter — o Planeta das Calopsitas!');
      } else if (zone === 'saturn') {
        zoneIconEl.textContent = '🪐';
        zoneNameEl.textContent = 'Planeta Saturno';
        showToast('🪐 Bem-vindo a Saturno e seus anéis!');
      } else if (zone === 'neptune') {
        zoneIconEl.textContent = '🔵';
        zoneNameEl.textContent = 'Planeta Netuno';
        showToast('🔵 Bem-vindo ao gelado Netuno!');
      } else if (zone === 'space') {
        zoneIconEl.textContent = '🌌';
        zoneNameEl.textContent = 'Espaço Sideral';
        showToast('🌌 Você entrou no Espaço Sideral!');
      } else if (zone === 'skycockatiels') {
        zoneIconEl.textContent = '🦜';
        zoneNameEl.textContent = 'Ilha no Céu das 30 Calopsitas';
        showToast('☁️🦜 Bem-vindo à Ilha no Céu com 30 Calopsitas, 2 Poltronas e 1 Planta!');
      } else if (zone === 'skybudgies') {
        zoneIconEl.textContent = '🦜';
        zoneNameEl.textContent = 'Ilha dos Periquitos Australianos no Céu';
        showToast('🪜🦜 Bem-vindo à Ilha no Céu dos Periquitos Australianos!');
      } else if (zone === 'mansion') {
        zoneIconEl.textContent = '🏰';
        zoneNameEl.textContent = 'Sua Mansão Gigante & Porsche';
        showToast('🏰 Bem-vindo à sua Mansão Gigante! Aperte C na Porsche para dirigir!');
      } else if (zone === 'condo') {
        zoneIconEl.textContent = '🏘️';
        zoneNameEl.textContent = 'Ilha do Condomínio & Casas';
        showToast('🏘️ Bem-vindo à Ilha do Condomínio! Você pode entrar em todas as casas e no prédio!');
      } else if (zone === 'chocolate') {
        zoneIconEl.textContent = '🍫';
        zoneNameEl.textContent = 'Fábrica de Chocolate';
        showToast('🍫 Bem-vindo à Fábrica de Chocolate Wobbly!');
      } else if (zone === 'beachpark') {
        zoneIconEl.textContent = '🌊';
        zoneNameEl.textContent = 'Ilha do Beach Park';
        showToast('🌊 Bem-vindo ao Beach Park! Experimente o toboágua O INSANO (C)!');
      } else if (zone === 'zoo') {
        zoneIconEl.textContent = '🦒';
        zoneNameEl.textContent = 'Ilha do Zoológico';
        showToast('🦒 Bem-vindo ao Zoológico Wobbly!');
      } else if (zone === 'fishinglake') {
        zoneIconEl.textContent = '🎣';
        zoneNameEl.textContent = 'Lago da Pescaria';
        showToast('🎣 Bem-vindo ao Lago da Pescaria! Suba no píer e aperte F para pescar!');
      } else if (zone === 'shops') {
        zoneIconEl.textContent = '🏪';
        zoneNameEl.textContent = 'Avenida das Lojas (3D, Carros & Capinhas)';
        showToast('🏪 Bem-vindo às Lojas de 3D, Carros e Capinhas! Aperte B para comprar ou C no Carro!');
      } else if (zone === 'racetrack') {
        zoneIconEl.textContent = '🏁';
        zoneNameEl.textContent = 'Circuito de Corrida (4 Participantes)';
        showToast('🏁 Bem-vindo à Corrida! Entre no Kart Amarelo (C) para largar contra os 3 rivais!');
      } else if (zone === 'dinopark') {
        zoneIconEl.textContent = '🚇';
        zoneNameEl.textContent = 'Parque dos Dinossauros & Metrô';
        showToast('🦕 Bem-vindo ao Parque dos Dinossauros! Aperte C no Metrô para viajar entre as estações!');
      } else if (zone === 'monsters') {
        zoneIconEl.textContent = '👾';
        zoneNameEl.textContent = 'Ilha dos Monstros';
        showToast('👾 Bem-vindo à Ilha dos Monstros! Aperte F para derrotar os monstros e ganhar moedas!');
      } else if (zone === 'highway') {
        zoneIconEl.textContent = '🛣️';
        zoneNameEl.textContent = 'Desafio da Estrada Maluca';
        showToast('🛣️ Desafio da Estrada Maluca! Atravesse as 6 pistas sem ser atingido!');
      } else if (zone === 'gasstation') {
        zoneIconEl.textContent = '⛽';
        zoneNameEl.textContent = 'Posto de Gasolina Wobbly';
        showToast('⛽ Bem-vindo ao Posto! Encoste no Calibrador azul e aperte B para calibrar seu carro (10 🪙)!');
      } else if (zone === 'mall') {
        zoneIconEl.textContent = '🛍️';
        zoneNameEl.textContent = 'Wobbly Shopping & Aquário';
        showToast('🛍️ Bem-vindo ao Wobbly Shopping & Aquário dos Tubarões!');
      } else if (zone === 'stadium') {
        zoneIconEl.textContent = '🏟️';
        zoneNameEl.textContent = 'Estádio da Copa do Mundo';
        showToast('⚽ Bem-vindo à Copa do Mundo! Corra na bola para driblar e fazer GOL!');
      } else if (zone === 'pool') {
        zoneIconEl.textContent = '🏊';
        zoneNameEl.textContent = 'Clube da Piscina Funda';
        showToast('🏊 Bem-vindo à Piscina Funda! (Shift mergulha, Espaço sobe)');
      } else if (zone === 'beach') {
        zoneIconEl.textContent = '🏖️';
        zoneNameEl.textContent = 'Praia Wobbly';
        showToast('🏖️ Bem-vindo à Praia Wobbly!');
      } else if (zone === 'airport') {
        zoneIconEl.textContent = '✈️';
        zoneNameEl.textContent = 'Aeroporto Wobbly';
        showToast('✈️ Bem-vindo ao Aeroporto! Entre no Avião (C) para dirigir, decolar (Espaço) e voar!');
      } else if (zone === 'plaza') {
        zoneIconEl.textContent = '🏝️';
        zoneNameEl.textContent = 'Ilha da Praça';
        showToast('🏝️ Ilha da Praça');
      } else if (zone === 'bridge') {
        zoneIconEl.textContent = '🌉';
        zoneNameEl.textContent = 'Ponte Suspensa';
      } else if (zone === 'amusement') {
        zoneIconEl.textContent = '🎡';
        zoneNameEl.textContent = 'Ilha Diversão & Bistrô';
        showToast('🎡 Bem-vindo à Ilha Diversão & Wobbly Bistrô!');
      } else if (zone === 'petbridge') {
        zoneIconEl.textContent = '🌉';
        zoneNameEl.textContent = 'Ponte dos Pets';
      } else if (zone === 'petshop') {
        zoneIconEl.textContent = '🐾';
        zoneNameEl.textContent = 'Ilha dos Pets & Pet Shop';
        showToast('🐾 Bem-vindo à Ilha dos Pets & Wobbly Pet Shop!');
      } else if (zone === 'dinobridge') {
        zoneIconEl.textContent = '🌋';
        zoneNameEl.textContent = 'Ponte Jurássica';
      } else if (zone === 'dino') {
        zoneIconEl.textContent = '🦖';
        zoneNameEl.textContent = 'Ilha dos Dinossauros & Vulcão';
        showToast('🦖 Bem-vindo à Ilha dos Dinossauros & Vulcão!');
      } else if (zone === 'tribalbridge') {
        zoneIconEl.textContent = '🪶';
        zoneNameEl.textContent = 'Ponte da Aldeia';
      } else if (zone === 'tribal') {
        zoneIconEl.textContent = '🏕️';
        zoneNameEl.textContent = 'Ilha da Aldeia Indígena';
        showToast('🏕️ Bem-vindo à Ilha da Aldeia Indígena!');
      } else if (zone === 'egyptbridge') {
        zoneIconEl.textContent = '🏺';
        zoneNameEl.textContent = 'Ponte do Egito';
      } else if (zone === 'egypt') {
        zoneIconEl.textContent = '🔺';
        zoneNameEl.textContent = 'Ilha do Egito — Pirâmide & Faraó';
        showToast('🔺 Bem-vindo à Ilha do Egito! Entre na Pirâmide Gigante!');
      } else if (zone === 'gardenbridge') {
        zoneIconEl.textContent = '🌺';
        zoneNameEl.textContent = 'Ponte das Flores';
      } else if (zone === 'garden') {
        zoneIconEl.textContent = '🌸';
        zoneNameEl.textContent = 'Jardim das Flores & Labirinto';
        showToast('🌸 Bem-vindo ao Jardim das Flores! Cuidado com o Monstro no Labirinto!');
      } else if (zone === 'minebridge') {
        zoneIconEl.textContent = '🏮';
        zoneNameEl.textContent = 'Ponte da Mina';
      } else if (zone === 'mine') {
        zoneIconEl.textContent = '⛏️';
        zoneNameEl.textContent = 'Ilha da Caverna de Mineração';
        showToast('⛏️ Bem-vindo à Caverna de Mineração! Aperte F nos minérios e fósseis!');
      } else if (zone === 'schoolbridge') {
        zoneIconEl.textContent = '🚌';
        zoneNameEl.textContent = 'Ponte da Escola';
      } else if (zone === 'school') {
        zoneIconEl.textContent = '🏫';
        zoneNameEl.textContent = 'Ilha da Escola Wobbly';
        showToast('🏫 Bem-vindo à Escola Wobbly! Entre na sala e sente nas carteiras (C)!');
      } else if (zone === 'ziplinebridge') {
        zoneIconEl.textContent = '🧗';
        zoneNameEl.textContent = 'Ponte da Tirolesa';
      } else if (zone === 'zipline') {
        zoneIconEl.textContent = '🪂';
        zoneNameEl.textContent = 'Ilha da Tirolesa';
        showToast('🪂 Bem-vindo à Ilha da Tirolesa! Suba na torre e aperte C para voar!');
      } else if (zone === 'cablecarbridge') {
        zoneIconEl.textContent = '🌉';
        zoneNameEl.textContent = 'Ponte do Bondinho';
      } else {
        zoneIconEl.textContent = '🚡';
        zoneNameEl.textContent = 'Ilha do Bondinho';
        showToast('🚡 Bem-vindo à Ilha do Bondinho! Aperte C dentro do bondinho para subir o morro!');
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

    // Dynamic Contextual Touch Buttons (ONLY appear when the action can be performed!)
    if (isTouchDevice) {
      const isFlying = character.seatedOn?.kind === 'rocket';
      const isSwimming = playground.isSwimmingInPool;
      const holdingAny = character.getHeldProps().length > 0;
      const nearCalibrator = playground.isNearTireCalibrator(charPos);

      // 1. Sit / Enter / Exit button
      if (tbtnSit) {
        if (character.seatedOn) {
          tbtnSit.textContent = '🚪 Sair';
          tbtnSit.classList.remove('hidden');
        } else {
          const seatNear = !character.isRagdolled
            ? character.findBestSeatCandidate(playground.seats, camLookDir)
            : null;
          if (seatNear) {
            tbtnSit.textContent = `🎡 ${seatNear.label}`;
            tbtnSit.classList.remove('hidden');
          } else {
            tbtnSit.classList.add('hidden');
          }
        }
      }

      // 2. Buy / Calibrate button
      if (tbtnBuy) {
        if (nearCalibrator) {
          tbtnBuy.textContent = '⚙️ Calibrar Pneus (10 🪙)';
          tbtnBuy.classList.remove('hidden');
        } else if (shopCandidate) {
          tbtnBuy.textContent = `🛍️ Comprar (${shopCandidate.price} 🪙)`;
          tbtnBuy.classList.remove('hidden');
        } else {
          tbtnBuy.classList.add('hidden');
        }
      }

      // 3. Contextual Action button (Fish / Mine / Attack / Throw / Basket)
      if (tbtnAction) {
        if (holdingAny && lockedToHoop) {
          tbtnAction.textContent = '🏀 Fazer Cesta!';
          tbtnAction.classList.remove('hidden');
        } else if (holdingAny) {
          tbtnAction.textContent = '🎯 Arremessar';
          tbtnAction.classList.remove('hidden');
        } else if (mineCandidate) {
          tbtnAction.textContent = `⛏️ Minerar ${mineCandidate.label}`;
          tbtnAction.classList.remove('hidden');
        } else if (zone === 'fishinglake') {
          tbtnAction.textContent = '🎣 Pescar / Puxar';
          tbtnAction.classList.remove('hidden');
        } else if (playground.canStartRaceAt(charPos)) {
          tbtnAction.textContent = '🏁 Começar Corrida!';
          tbtnAction.classList.remove('hidden');
        } else if (zone === 'mine') {
          tbtnAction.textContent = '⛏️ Minerar / Bater';
          tbtnAction.classList.remove('hidden');
        } else if (zone === 'monsters') {
          tbtnAction.textContent = '⚔️ Atacar Monstro';
          tbtnAction.classList.remove('hidden');
        } else if (battle && battle.active && !battle.defeated) {
          tbtnAction.textContent = '⚔️ Atacar T-Rex';
          tbtnAction.classList.remove('hidden');
        } else {
          tbtnAction.classList.add('hidden');
        }
      }

      // 4. Grab / Drop button
      if (tbtnGrab) {
        if (holdingAny) {
          tbtnGrab.textContent = '✋ Soltar';
          tbtnGrab.classList.remove('hidden');
        } else if (candidate) {
          tbtnGrab.textContent = `✋ Pegar ${candidate.label}`;
          tbtnGrab.classList.remove('hidden');
        } else {
          tbtnGrab.classList.add('hidden');
          touchGrabHeld = false;
        }
      }

      // 5. Parkour Checkpoint button (only when a checkpoint exists!)
      if (tbtnCheckpoint) {
        tbtnCheckpoint.classList.toggle('hidden', playground.getParkourCheckpoint() === null);
      }

      // 6. Descend / Dive button (only when flying or swimming!)
      if (tbtnDown) {
        tbtnDown.classList.toggle('hidden', !isFlying && !isSwimming);
      }
      if (tbtnJumpLabel) {
        tbtnJumpLabel.textContent = isFlying || isSwimming ? 'Subir' : 'Pular';
      }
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
      const kbForward =
        (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
        (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const kbRight =
        (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
        (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const forward =
        isPlaying && !isDrawerOpen ? THREE.MathUtils.clamp(kbForward + touchJoyY, -1, 1) : 0;
      const right =
        isPlaying && !isDrawerOpen ? THREE.MathUtils.clamp(kbRight + touchJoyX, -1, 1) : 0;

      const keepLeftForCharge = isChargingThrow && character.leftHand.grabbedProp !== null;
      const keepRightForCharge = isChargingThrow && character.rightHand.grabbedProp !== null;

      const input: CharacterInput = {
        forward,
        right,
        sprint: isPlaying && !isDrawerOpen && (keys.has('ShiftLeft') || keys.has('ShiftRight') || touchSprintHeld),
        jumpPressed: jumpQueued,
        leftGrab: isPlaying && !isDrawerOpen && (mouseLeftDown || keys.has('KeyQ') || keepLeftForCharge),
        rightGrab: isPlaying && !isDrawerOpen && (mouseRightDown || keys.has('KeyE') || touchGrabHeld || keepRightForCharge),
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
      const swimUpHeld = isPlaying && !isDrawerOpen && (keys.has('Space') || touchJumpHeld);
      const diveDownHeld =
        isPlaying && !isDrawerOpen && (keys.has('ShiftLeft') || keys.has('ShiftRight') || touchSprintHeld);
      const rocketDownHeld =
        isPlaying &&
        !isDrawerOpen &&
        (keys.has('KeyZ') || keys.has('ControlLeft') || keys.has('ControlRight') || touchDownHeld);
      playground.update(fixedDt, character, swimUpHeld, diveDownHeld, rocketDownHeld);

      accumulator -= fixedDt;
    }

    character.syncVisuals(rawDt);
    character.getPosition(charPos);
    camController.update(camera, charPos, rawDt, physicsWorld);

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
      minimap.update(charPos, camController.yaw);
    }

    renderer.render(scene, camera);
  }

  requestAnimationFrame(animate);
}

bootstrap().catch((err) => {
  console.error('Failed to initialize Wobbly Playground:', err);
});

const isLocalDev =
  window.location.hostname === 'localhost' ||
  window.location.hostname === '127.0.0.1' ||
  window.location.hostname.startsWith('192.168.');

if (!isLocalDev && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // ignore if service worker registration is blocked
    });
  });
}
