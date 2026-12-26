import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { AudioManager } from './AudioManager';
import { BeachParkIsland } from './BeachParkIsland';
import { BeachZone } from './BeachZone';
import { ChocolateFactory } from './ChocolateFactory';
import { ChurchBuilding } from './ChurchBuilding';
import { DeepPool } from './DeepPool';
import { DinoBattleState, DinoIsland } from './DinoIsland';
import { EgyptIsland } from './EgyptIsland';
import { GardenMazeIsland } from './GardenMazeIsland';
import { HighwayChallenge } from './HighwayChallenge';
import { MansionAndPorsche } from './MansionAndPorsche';
import { MeteorShower } from './MeteorShower';
import { MineableNode, MiningCaveIsland } from './MiningCaveIsland';
import { PetFollowers } from './PetFollowers';
import { HollowBuildingOptions, SecondIsland } from './SecondIsland';
import { ShoppingMall } from './ShoppingMall';
import { SkyParkour } from './SkyParkour';
import { SolarSystem } from './SolarSystem';
import { ThirdIsland } from './ThirdIsland';
import { TribalIsland } from './TribalIsland';
import { WeatherSystem } from './WeatherSystem';
import { ZooIsland } from './ZooIsland';
import { SchoolIsland } from './SchoolIsland';
import { ZiplineIsland } from './ZiplineIsland';
import { CableCarIsland } from './CableCarIsland';
import { DinoParkIsland } from './DinoParkIsland';
import { AirportIsland } from './AirportIsland';
import { CondoIsland } from './CondoIsland';
import { WorldCupStadium } from './WorldCupStadium';
import { FishingLake } from './FishingLake';
import { SpecialtyShopsIsland } from './SpecialtyShopsIsland';
import { GasStation } from './GasStation';
import { RaceTrackIsland } from './RaceTrackIsland';
import { SkyCockatielIsland } from './SkyCockatielIsland';
import { SkyBudgieIsland } from './SkyBudgieIsland';
import { MonsterIsland } from './MonsterIsland';
import { GrabbableProp, IslandZone, PropKind, RideSeat, ShopItem } from './types';
import {
  COLLISION_GROUP_PROP,
  COLLISION_GROUP_WORLD,
  WobblyCharacter,
  makeCollisionGroups
} from './WobblyCharacter';

interface ConfettiParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotSpeed: THREE.Vector3;
  life: number;
}

interface PetInstance {
  prop: GrabbableProp;
  kind: 'cockatiel' | 'dog' | 'cat' | 'turtle';
  homePos: THREE.Vector3;
  roamRadius: number;
  phase: number;
  nextActionTime: number;
  heading: number;
  tail?: THREE.Object3D;
  wingLeft?: THREE.Object3D;
  wingRight?: THREE.Object3D;
  head?: THREE.Object3D;
}

export class PlaygroundWorld {
  public props: GrabbableProp[] = [];
  public seats: RideSeat[] = [];
  private nextPropId = 1;

  // Dynamic contraptions
  private spinnerBody!: RAPIER.RigidBody;
  private spinnerMesh!: THREE.Group;
  private spinnerAngle = 0;

  private seesawBody!: RAPIER.RigidBody;
  private seesawMesh!: THREE.Mesh;

  private pizzaSign!: THREE.Object3D;
  private oceanMesh!: THREE.Mesh;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private playerFillLight!: THREE.PointLight;
  private isNight = false;
  private onDayNightChange?: (isNight: boolean) => void;
  private secondIsland!: SecondIsland;
  private thirdIsland!: ThirdIsland;
  private beachZone!: BeachZone;
  private skyParkour!: SkyParkour;
  private deepPool!: DeepPool;
  private shoppingMall!: ShoppingMall;
  private dinoIsland!: DinoIsland;
  private tribalIsland!: TribalIsland;
  private egyptIsland!: EgyptIsland;
  private gardenMazeIsland!: GardenMazeIsland;
  private miningCaveIsland!: MiningCaveIsland;
  private solarSystem!: SolarSystem;
  private churchBuilding!: ChurchBuilding;
  private highwayChallenge!: HighwayChallenge;
  private mansionAndPorsche!: MansionAndPorsche;
  private chocolateFactory!: ChocolateFactory;
  private beachParkIsland!: BeachParkIsland;
  private zooIsland!: ZooIsland;
  private schoolIsland!: SchoolIsland;
  private ziplineIsland!: ZiplineIsland;
  private cableCarIsland!: CableCarIsland;
  private dinoParkIsland!: DinoParkIsland;
  private airportIsland!: AirportIsland;
  private condoIsland!: CondoIsland;
  private worldCupStadium!: WorldCupStadium;
  private fishingLake!: FishingLake;
  private specialtyShopsIsland!: SpecialtyShopsIsland;
  private gasStation!: GasStation;
  private raceTrackIsland!: RaceTrackIsland;
  private skyCockatielIsland!: SkyCockatielIsland;
  private skyBudgieIsland!: SkyBudgieIsland;
  private monsterIsland!: MonsterIsland;
  private meteorShower!: MeteorShower;
  private weatherSystem!: WeatherSystem;
  private petFollowers!: PetFollowers;
  public isSwimmingInPool = false;
  private onParkourMessage?: (msg: string) => void;
  private onCoinCollected?: (amount: number) => void;
  private onDinoBattleMessage?: (msg: string) => void;
  private onDinoVictory?: () => void;
  private onRainChange?: (isRaining: boolean) => void;
  private clouds: THREE.Group[] = [];
  private confetti: ConfettiParticle[] = [];
  private pets: PetInstance[] = [];

  // Interactive zones
  private readonly trampolineCenter = new THREE.Vector3(10.5, 0.35, 3.5);
  private readonly trampolineRadius = 2.4;

  private readonly hoopCenter = new THREE.Vector3(-12.0, 3.55, -5.2);
  private readonly hoopRadius = 0.86;
  private hoopScore = 0;
  private onScoreChange?: (score: number, label: string) => void;

  private elapsed = 0;

  constructor(
    private readonly world: RAPIER.World,
    private readonly scene: THREE.Scene,
    private readonly audio: AudioManager
  ) {
    this.setupLightingAndSky();
    this.buildIslandBase();
    this.buildBuildings();
    this.buildTreesAndPropsDecor();
    this.buildTrampoline();
    this.buildSeesaw();
    this.buildSpinnerObstacle();
    this.buildRampPlatform();
    this.buildBasketballHoop();
    this.buildGiantGlasses();
    this.spawnInitialProps();

    // Connect Island 1 to Island 2 (Suspension Bridge + Wobbly Bistrô + Amusement Park!)
    this.secondIsland = new SecondIsland(this.world, this.scene, {
      addStaticBox: this.addStaticBox.bind(this),
      addHollowBuilding: this.addHollowBuilding.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
    this.seats.push(...this.secondIsland.seats);

    // Connect Island 2 to Island 3 (Pet Bridge + Wobbly Pet Shop & 4 Pet Habitats!)
    this.thirdIsland = new ThirdIsland(this.world, this.scene, {
      addStaticBox: this.addStaticBox.bind(this),
      addHollowBuilding: this.addHollowBuilding.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
    this.seats.push(...this.thirdIsland.seats);

    // Connect Island 1 South edge directly to Wobbly Beach (walkable sand, shallow water & 20 NPCs!)
    this.beachZone = new BeachZone(this.world, this.scene, this.audio, {
      addStaticBox: this.addStaticBox.bind(this),
      addHollowBuilding: this.addHollowBuilding.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
    this.seats.push(...this.beachZone.seats);

    // Build Epic 5-stage Sky Parkour rising up to the clouds (y = 40.5m!)
    this.skyParkour = new SkyParkour(
      this.world,
      this.scene,
      this.audio,
      {
        addStaticBox: this.addStaticBox.bind(this),
        addHollowBuilding: this.addHollowBuilding.bind(this),
        spawnProp: this.spawnProp.bind(this)
      },
      {
        onCheckpoint: (idx) => {
          this.onParkourMessage?.(`🚩 Checkpoint ${idx} ativado! (Aperte P se cair)`);
        },
        onFinish: () => {
          this.onParkourMessage?.('🏆 PARABÉNS! Você chegou ao Topo do Céu!');
        },
        spawnConfetti: this.spawnConfetti.bind(this)
      }
    );
    this.seats.push(...this.skyParkour.seats);

    // Connect Island 1 West edge directly to the 4.5m-Deep Swimming Pool Club!
    this.deepPool = new DeepPool(this.world, this.scene, this.audio, {
      addStaticBox: this.addStaticBox.bind(this),
      addHollowBuilding: this.addHollowBuilding.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
    this.seats.push(...this.deepPool.seats);

    // Connect Island 1 North edge directly to the Wobbly Shopping Mall & Giant Shark Aquarium!
    this.shoppingMall = new ShoppingMall(this.world, this.scene, this.audio, {
      addStaticBox: this.addStaticBox.bind(this),
      addHollowBuilding: this.addHollowBuilding.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
    this.seats.push(...this.shoppingMall.seats);

    // Connect Island 3 East edge to Island 4 — Dino Island & Erupting Volcano!
    this.dinoIsland = new DinoIsland(
      this.world,
      this.scene,
      this.audio,
      {
        addStaticBox: this.addStaticBox.bind(this),
        addHollowBuilding: this.addHollowBuilding.bind(this),
        spawnProp: this.spawnProp.bind(this)
      },
      {
        onMessage: (msg) => this.onDinoBattleMessage?.(msg),
        onVictory: () => this.onDinoVictory?.(),
        spawnConfetti: this.spawnConfetti.bind(this)
      }
    );
    this.seats.push(...this.dinoIsland.seats);

    // Connect Island 4 East edge to Island 5 — Aldeia Indígena (Ocas, Fogueira, Canoa & 18 NPCs!)
    this.tribalIsland = new TribalIsland(this.world, this.scene, {
      addStaticBox: this.addStaticBox.bind(this),
      addHollowBuilding: this.addHollowBuilding.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
    this.seats.push(...this.tribalIsland.seats);

    // Connect Island 5 East edge to Island 6 — Egypt Island (Giant Walk-in Pyramid & Giant Pharaoh!)
    this.egyptIsland = new EgyptIsland(this.world, this.scene, this.audio, {
      addStaticBox: this.addStaticBox.bind(this),
      addHollowBuilding: this.addHollowBuilding.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
    this.seats.push(...this.egyptIsland.seats);

    // Connect Island 6 East edge to Island 7 — Giant Flower Garden & Monster Hedge Maze!
    this.gardenMazeIsland = new GardenMazeIsland(
      this.world,
      this.scene,
      this.audio,
      {
        addStaticBox: this.addStaticBox.bind(this),
        addHollowBuilding: this.addHollowBuilding.bind(this),
        spawnProp: this.spawnProp.bind(this)
      },
      (msg) => this.onDinoBattleMessage?.(msg)
    );
    this.seats.push(...this.gardenMazeIsland.seats);

    // Connect Island 7 East edge to Island 8 — Underground Mining Cave Island!
    this.miningCaveIsland = new MiningCaveIsland(
      this.world,
      this.scene,
      this.audio,
      {
        addStaticBox: this.addStaticBox.bind(this),
        addHollowBuilding: this.addHollowBuilding.bind(this),
        spawnProp: this.spawnProp.bind(this)
      },
      this.spawnConfetti.bind(this),
      (msg) => this.onDinoBattleMessage?.(msg)
    );
    this.seats.push(...this.miningCaveIsland.seats);

    // Build Wobbly Solar System high in the sky + Flyable Space Rocket on Island 1!
    this.solarSystem = new SolarSystem(this.world, this.scene, this.audio);
    this.seats.push(...this.solarSystem.seats);

    // Build Walk-in Wobbly Church (full of people, with Jesus & the Pastor!) on Island 1 SW!
    this.churchBuilding = new ChurchBuilding(this.scene, {
      addStaticBox: this.addStaticBox.bind(this),
      addHollowBuilding: this.addHollowBuilding.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
    this.seats.push(...this.churchBuilding.seats);

    // Build 6-Lane Highway Crossing Challenge connected to Island 2 South edge!
    this.highwayChallenge = new HighwayChallenge(
      this.world,
      this.scene,
      this.audio,
      {
        addStaticBox: this.addStaticBox.bind(this),
        addHollowBuilding: this.addHollowBuilding.bind(this),
        spawnProp: this.spawnProp.bind(this)
      },
      {
        onMessage: (msg) => this.onDinoBattleMessage?.(msg),
        onFinish: (reward) => this.onCoinCollected?.(reward),
        spawnConfetti: this.spawnConfetti.bind(this)
      }
    );
    this.seats.push(...this.highwayChallenge.seats);

    // Build Giant 2-Story Luxury Mansion & Drivable Porsche 911 Turbo on West side of Shopping Plaza!
    this.mansionAndPorsche = new MansionAndPorsche(this.world, this.scene, this.audio, {
      addStaticBox: this.addStaticBox.bind(this),
      addHollowBuilding: this.addHollowBuilding.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
    this.seats.push(...this.mansionAndPorsche.seats);

    // Build Walk-in Wobbly Chocolate Factory on East side of Shopping Plaza!
    this.chocolateFactory = new ChocolateFactory(this.world, this.scene, {
      addStaticBox: this.addStaticBox.bind(this),
      addHollowBuilding: this.addHollowBuilding.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
    this.seats.push(...this.chocolateFactory.seats);

    // Connect Island 3 South edge to Beach Park Waterpark Island (O Insano, Wave Pool & 22 Guests!)
    this.beachParkIsland = new BeachParkIsland(
      this.world,
      this.scene,
      this.audio,
      {
        addStaticBox: this.addStaticBox.bind(this),
        addHollowBuilding: this.addHollowBuilding.bind(this),
        spawnProp: this.spawnProp.bind(this)
      },
      this.spawnConfetti.bind(this)
    );
    this.seats.push(...this.beachParkIsland.seats);

    // Connect Island 3 North edge to Zoo Island (Giraffe, Hippo, Ocelot, Ema + Eggs, Capybara, Snake, Crocodile!)
    this.zooIsland = new ZooIsland(this.world, this.scene, {
      addStaticBox: this.addStaticBox.bind(this),
      addHollowBuilding: this.addHollowBuilding.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
    this.seats.push(...this.zooIsland.seats);

    // Connect Island 8 East -> Island 9 (School) -> Island 10 (Zipline) -> Island 11 (Cable Car / Bondinho)!
    this.schoolIsland = new SchoolIsland(this.world, this.scene, {
      addStaticBox: this.addStaticBox.bind(this),
      addHollowBuilding: this.addHollowBuilding.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
    this.seats.push(...this.schoolIsland.seats);

    this.ziplineIsland = new ZiplineIsland(this.world, this.scene, this.audio, {
      addStaticBox: this.addStaticBox.bind(this),
      addHollowBuilding: this.addHollowBuilding.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
    this.seats.push(...this.ziplineIsland.seats);

    this.cableCarIsland = new CableCarIsland(this.world, this.scene, {
      addStaticBox: this.addStaticBox.bind(this),
      addHollowBuilding: this.addHollowBuilding.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
    this.seats.push(...this.cableCarIsland.seats);

    // Connect Island 4 North edge -> Giant 100m x 80m Dinosaur Theme Park & 3-Station Metro!
    this.dinoParkIsland = new DinoParkIsland(this.world, this.scene, {
      addStaticBox: this.addStaticBox.bind(this),
      addHollowBuilding: this.addHollowBuilding.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
    this.seats.push(...this.dinoParkIsland.seats);

    // Connect West Beach -> Wobbly International Airport & Flyable Commercial Jetliner!
    this.airportIsland = new AirportIsland(this.world, this.scene, this.audio, {
      addStaticBox: this.addStaticBox.bind(this),
      addHollowBuilding: this.addHollowBuilding.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
    this.seats.push(...this.airportIsland.seats);

    // Connect West Mansion Driveway -> Gated Condominium & Houses Island!
    this.condoIsland = new CondoIsland(this.world, this.scene, {
      addStaticBox: this.addStaticBox.bind(this),
      addHollowBuilding: this.addHollowBuilding.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
    this.seats.push(...this.condoIsland.seats);

    // Connect North of Shopping Mall -> World Cup Soccer Stadium (Playable Match + 144 Seated Fans!)
    this.worldCupStadium = new WorldCupStadium(
      this.world,
      this.scene,
      this.audio,
      {
        addStaticBox: this.addStaticBox.bind(this),
        addHollowBuilding: this.addHollowBuilding.bind(this),
        spawnProp: this.spawnProp.bind(this)
      },
      this.spawnConfetti.bind(this),
      (msg) => this.onDinoBattleMessage?.(msg)
    );
    this.seats.push(...this.worldCupStadium.seats);

    // Connect North of Island 2 -> Interactive Fishing Lake!
    this.fishingLake = new FishingLake(
      this.world,
      this.scene,
      this.audio,
      {
        addStaticBox: this.addStaticBox.bind(this),
        addHollowBuilding: this.addHollowBuilding.bind(this),
        spawnProp: this.spawnProp.bind(this)
      },
      this.spawnConfetti.bind(this),
      (msg) => this.onDinoBattleMessage?.(msg)
    );
    this.seats.push(...this.fishingLake.seats);

    // Connect South of Island 4 -> Specialty Shops Island (3D Print Shop, Car Dealership & Phone Case Shop!)
    this.specialtyShopsIsland = new SpecialtyShopsIsland(this.world, this.scene, this.audio, {
      addStaticBox: this.addStaticBox.bind(this),
      addHollowBuilding: this.addHollowBuilding.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
    this.seats.push(...this.specialtyShopsIsland.seats);

    // Build Wobbly Gas Station & 10-Coin Tire Calibrator between Beach East & Highway West!
    this.gasStation = new GasStation(
      this.world,
      this.scene,
      this.audio,
      {
        addStaticBox: this.addStaticBox.bind(this),
        addHollowBuilding: this.addHollowBuilding.bind(this),
        spawnProp: this.spawnProp.bind(this)
      },
      this.spawnConfetti.bind(this)
    );

    // Connect South of Island 5 -> 4-Participant Kart Race Track Island!
    this.raceTrackIsland = new RaceTrackIsland(
      this.world,
      this.scene,
      this.audio,
      {
        addStaticBox: this.addStaticBox.bind(this),
        addHollowBuilding: this.addHollowBuilding.bind(this),
        spawnProp: this.spawnProp.bind(this)
      },
      this.spawnConfetti.bind(this),
      (msg) => this.onDinoBattleMessage?.(msg),
      (amount) => this.onCoinCollected?.(amount)
    );
    this.seats.push(...this.raceTrackIsland.seats);

    // Floating Sky Island of 30 Cockatiels, 2 Armchairs & 1 Plant right above Island 1 (y = 44m)!
    this.skyCockatielIsland = new SkyCockatielIsland(this.world, this.scene, {
      addStaticBox: this.addStaticBox.bind(this),
      addHollowBuilding: this.addHollowBuilding.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
    this.seats.push(...this.skyCockatielIsland.seats);

    // Tall Sky Staircase & Floating Australian Parakeet (Periquito Australiano) Island at (34, 38, -14.5)!
    this.skyBudgieIsland = new SkyBudgieIsland(this.world, this.scene, {
      addStaticBox: this.addStaticBox.bind(this),
      addHollowBuilding: this.addHollowBuilding.bind(this),
      spawnProp: this.spawnProp.bind(this)
    });
    this.seats.push(...this.skyBudgieIsland.seats);

    // Connect North of Island 6 (Egypt) -> Ground Monster Island (6 Animated Monsters & Haunted Castle!)
    this.monsterIsland = new MonsterIsland(
      this.world,
      this.scene,
      this.audio,
      {
        addStaticBox: this.addStaticBox.bind(this),
        addHollowBuilding: this.addHollowBuilding.bind(this),
        spawnProp: this.spawnProp.bind(this)
      },
      this.spawnConfetti.bind(this),
      (msg) => this.onDinoBattleMessage?.(msg)
    );

    // Map-wide fiery Meteor Shower across the entire sky!
    this.meteorShower = new MeteorShower(this.scene, this.audio);

    // Automatic Rain Shower every 2 minutes across the entire map!
    this.weatherSystem = new WeatherSystem(this.scene, (isRaining) => {
      this.onRainChange?.(isRaining);
    });

    // Adorable Companion Pets + Rideable Pet Dinosaur!
    this.petFollowers = new PetFollowers(this.scene);
    this.seats.push(...this.petFollowers.seats);
  }

  public placeMansionDecor(
    kind: 'armchair' | 'plant' | 'lamp' | 'trophy' | 'speaker' | 'rug',
    charPos: THREE.Vector3,
    forward: THREE.Vector3
  ): string {
    const label = this.mansionAndPorsche.placeDecoration(kind, charPos, forward);
    this.spawnConfetti(charPos.clone().addScaledVector(forward, 2.2).add(new THREE.Vector3(0, 1.0, 0)), 10);
    return label;
  }

  public clearMansionDecor(): void {
    this.mansionAndPorsche.clearDecorations();
  }

  public setMansionAccentColor(hex: string): void {
    this.mansionAndPorsche.setMansionAccentColor(hex);
  }

  public togglePetFollowers(): boolean {
    this.petFollowers.setEnabled(!this.petFollowers.enabled);
    return this.petFollowers.enabled;
  }

  public setRainCallback(cb: (isRaining: boolean) => void): void {
    this.onRainChange = cb;
  }

  public setDayNightCallback(cb: (isNight: boolean) => void): void {
    this.onDayNightChange = cb;
  }

  public findBestMineableNode(charPos: THREE.Vector3): MineableNode | null {
    return this.miningCaveIsland ? this.miningCaveIsland.findBestMineableNode(charPos) : null;
  }

  public tryMineAt(charPos: THREE.Vector3): MineableNode | null {
    return this.miningCaveIsland ? this.miningCaveIsland.tryMineAt(charPos) : null;
  }

  public tryHitCaveCreature(charPos: THREE.Vector3): { label: string; reward: number } | null {
    const caveHit = this.miningCaveIsland ? this.miningCaveIsland.tryHitCaveCreature(charPos) : null;
    if (caveHit) return caveHit;
    return this.monsterIsland ? this.monsterIsland.tryHitMonster(charPos) : null;
  }

  public tryFishAt(charPos: THREE.Vector3, facingYaw: number): number | null {
    return this.fishingLake ? this.fishingLake.tryFishAt(charPos, facingYaw) : null;
  }

  public isNearTireCalibrator(pos: THREE.Vector3): boolean {
    return this.gasStation ? this.gasStation.isNearCalibrator(pos) : false;
  }

  public calibrateCarsAt(pos: THREE.Vector3): void {
    if (this.gasStation) this.gasStation.triggerCalibrationEffect(pos);
    if (this.mansionAndPorsche) this.mansionAndPorsche.setCalibratedBoost(true);
    if (this.specialtyShopsIsland) this.specialtyShopsIsland.setCalibratedBoost(true);
  }

  public canStartRaceAt(pos: THREE.Vector3): boolean {
    return this.raceTrackIsland ? this.raceTrackIsland.canStartRaceAt(pos) : false;
  }

  public startRace(): void {
    if (this.raceTrackIsland) this.raceTrackIsland.startRace();
  }

  public getHighwayHudText(): string | null {
    return this.highwayChallenge ? this.highwayChallenge.getChallengeHudText() : null;
  }

  public setCoinCallback(cb: (amount: number) => void): void {
    this.onCoinCollected = cb;
  }

  public findBestShopItem(charPos: THREE.Vector3): ShopItem | null {
    const mallItem = this.shoppingMall ? this.shoppingMall.findBestShopItem(charPos) : null;
    if (mallItem) return mallItem;
    if (this.specialtyShopsIsland) {
      let best: ShopItem | null = null;
      let bestD = 4.2;
      for (const item of this.specialtyShopsIsland.shopItems) {
        const d = Math.hypot(charPos.x - item.pos.x, charPos.z - item.pos.z);
        if (d < bestD) {
          bestD = d;
          best = item;
        }
      }
      if (best) return best;
    }
    if (this.thirdIsland) {
      let best: ShopItem | null = null;
      let bestD = 3.2;
      for (const item of this.thirdIsland.shopItems) {
        const d = Math.hypot(charPos.x - item.pos.x, charPos.z - item.pos.z);
        if (d < bestD) {
          bestD = d;
          best = item;
        }
      }
      if (best) return best;
    }
    return null;
  }

  public setDinoBattleCallbacks(
    onMessage: (msg: string) => void,
    onVictory: () => void
  ): void {
    this.onDinoBattleMessage = onMessage;
    this.onDinoVictory = onVictory;
  }

  public getDinoBattleState(): DinoBattleState | null {
    return this.dinoIsland ? this.dinoIsland.getBattleState() : null;
  }

  public tryDinoMeleeAttack(character: WobblyCharacter): boolean {
    return this.dinoIsland ? this.dinoIsland.tryPlayerMeleeAttack(character) : false;
  }

  public setParkourCallback(cb: (msg: string) => void): void {
    this.onParkourMessage = cb;
  }

  public getParkourCheckpoint(): THREE.Vector3 | null {
    return this.skyParkour ? this.skyParkour.getLatestCheckpointPos() : null;
  }

  public getZoneAt(x: number, z = 0, y = 0): IslandZone {
    if (this.solarSystem && y > 58) {
      const spaceZone = this.solarSystem.getSpaceZoneAt(new THREE.Vector3(x, y, z));
      if (spaceZone) return spaceZone;
    }
    if (y >= 42.5 && y <= 57.5 && Math.abs(x) <= 14.0 && Math.abs(z) <= 14.0) return 'skycockatiels';
    if (y >= 36.5 && y <= 55.0 && Math.abs(x - 34) <= 14.0 && Math.abs(z + 14.5) <= 14.0) return 'skybudgies';
    if (z <= -54.5 && x >= -39.0 && x <= 39.0) return 'stadium';
    if (z < -15.5 && x <= -56.5) return 'condo';
    if (z < -24.8 && x < -20.2 && x > -56.5) return 'mansion';
    if (z < -24.8 && x > 20.2 && x < 56.5) return 'chocolate';
    if (z < -24.8 && Math.abs(x) < 21.0) return 'mall';
    if (x >= 108.5 && x <= 163.5 && z > 24.6) return 'beachpark';
    if (x >= 173.5 && x <= 234.5 && z > 24.6) return 'shops';
    if (x >= 243.5 && x <= 324.5 && z > 24.6) return 'racetrack';
    if (x >= 108.5 && x <= 163.5 && z < -24.6) return 'zoo';
    if (x >= 59.5 && x <= 104.5 && z < -24.6) return 'fishinglake';
    if (x >= 173.5 && x <= 274.5 && z < -24.6) return 'dinopark';
    if (x >= 307.5 && x <= 372.5 && z < -24.6) return 'monsters';
    if (x >= 45.5 && x <= 90.5 && z > 24.6) return 'highway';
    if (x >= 24.5 && x < 45.5 && z >= 24.6 && z <= 46.0) return 'gasstation';
    if (x < -24.8 && Math.abs(z) < 11.0) return 'pool';
    if (x <= -24.5 && z >= 24.5) return 'airport';
    if (x < 25.5 && z > 24.6) return 'beach';
    if (x < 24.8) return 'plaza';
    if (x <= 43.2) return 'bridge';
    if (x < 92.8) return 'amusement';
    if (x <= 111.2) return 'petbridge';
    if (x < 160.8) return 'petshop';
    if (x <= 179.2) return 'dinobridge';
    if (x < 228.8) return 'dino';
    if (x <= 247.2) return 'tribalbridge';
    if (x < 296.8) return 'tribal';
    if (x <= 315.2) return 'egyptbridge';
    if (x < 364.8) return 'egypt';
    if (x <= 383.2) return 'gardenbridge';
    if (x < 442.8) return 'garden';
    if (x <= 461.2) return 'minebridge';
    if (x < 511.2) return 'mine';
    if (x <= 529.2) return 'schoolbridge';
    if (x < 579.2) return 'school';
    if (x <= 597.2) return 'ziplinebridge';
    if (x < 647.2) return 'zipline';
    if (x <= 665.2) return 'cablecarbridge';
    return 'cablecar';
  }

  public setScoreCallback(cb: (score: number, label: string) => void): void {
    this.onScoreChange = cb;
  }

  public getHoopCenter(): THREE.Vector3 {
    return this.hoopCenter;
  }

  private setupLightingAndSky(): void {
    this.scene.background = new THREE.Color('#74ccff');
    this.scene.fog = new THREE.FogExp2('#8cd8ff', 0.0042);

    const hemi = new THREE.HemisphereLight('#ffffff', '#63b868', 0.85);
    hemi.position.set(0, 30, 0);
    this.scene.add(hemi);
    this.hemiLight = hemi;

    // Single lightweight roving interior/night fill light following the player (keeps WebGL super fast!)
    this.playerFillLight = new THREE.PointLight('#fff4d6', 2.2, 22, 1.2);
    this.playerFillLight.position.set(0, 4, 7.5);
    this.scene.add(this.playerFillLight);

    const sun = new THREE.DirectionalLight('#fff8e6', 1.45);
    sun.position.set(22, 34, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 110;
    const d = 36;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0004;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sunLight = sun;

    // Stylized drifting fluffy clouds across both islands
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.9,
      flatShading: true
    });
    const cloudCoords = [
      [-24, 18, -20],
      [18, 21, -24],
      [28, 17, 10],
      [-28, 19, 14],
      [0, 23, -30],
      [-10, 20, 26],
      [54, 22, -22],
      [78, 24, 14],
      [94, 20, -14],
      [122, 22, -18],
      [146, 24, 16],
      [162, 20, -10],
      [194, 24, -18],
      [216, 26, 12],
      [258, 22, -16],
      [284, 24, 14],
      [328, 26, -16],
      [352, 24, 12],
      [402, 24, -18],
      [428, 26, 14],
      [478, 24, -16],
      [502, 25, 14]
    ];
    for (const [cx, cy, cz] of cloudCoords) {
      const group = new THREE.Group();
      const puffs = [
        [0, 0, 0, 2.3],
        [-2.0, -0.3, 0.3, 1.7],
        [2.1, -0.25, -0.2, 1.8],
        [0.4, 0.7, 0.4, 1.6]
      ];
      for (const [x, y, z, r] of puffs) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), cloudMat);
        m.position.set(x, y, z);
        group.add(m);
      }
      group.position.set(cx, cy, cz);
      this.clouds.push(group);
      this.scene.add(group);
    }
  }

  private addStaticBox(
    x: number,
    y: number,
    z: number,
    hx: number,
    hy: number,
    hz: number,
    color: string,
    rotEuler?: THREE.Euler,
    friction = 0.8
  ): THREE.Mesh {
    const bodyDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z);
    if (rotEuler) {
      const q = new THREE.Quaternion().setFromEuler(rotEuler);
      bodyDesc.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    }
    const body = this.world.createRigidBody(bodyDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
      .setFriction(friction)
      .setRestitution(0.1)
      .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff));
    this.world.createCollider(colDesc, body);

    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2),
      new THREE.MeshStandardMaterial({ color, roughness: 0.72 })
    );
    mesh.position.set(x, y, z);
    if (rotEuler) mesh.rotation.copy(rotEuler);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    return mesh;
  }

  private addHollowBuilding(opts: HollowBuildingOptions): void {
    const {
      x,
      z,
      hx,
      height,
      hz,
      wallColor,
      floorColor,
      doorOffsetX = 0,
      doorWidth = 2.3,
      doorHeight = 2.7,
      doorColor = '#7f4f24',
      doubleDoor = false
    } = opts;

    const ht = 0.14; // half wall thickness (0.28m thick walls)
    const halfH = height * 0.5;

    // 1. Back wall (-Z), Left wall (-X), Right wall (+X)
    this.addStaticBox(x, halfH, z - hz + ht, hx, halfH, ht, wallColor);
    this.addStaticBox(x - hx + ht, halfH, z, ht, halfH, hz, wallColor);
    this.addStaticBox(x + hx - ht, halfH, z, ht, halfH, hz, wallColor);

    // 2. Front wall (+Z) split around open doorway!
    const doorLeft = doorOffsetX - doorWidth * 0.5;
    const doorRight = doorOffsetX + doorWidth * 0.5;
    const frontZ = z + hz - ht;

    const leftSpan = doorLeft - -hx;
    if (leftSpan > 0.12) {
      this.addStaticBox(x - hx + leftSpan * 0.5, halfH, frontZ, leftSpan * 0.5, halfH, ht, wallColor);
    }

    const rightSpan = hx - doorRight;
    if (rightSpan > 0.12) {
      this.addStaticBox(x + doorRight + rightSpan * 0.5, halfH, frontZ, rightSpan * 0.5, halfH, ht, wallColor);
    }

    // Lintel above doorway
    const lintelH = height - doorHeight;
    if (lintelH > 0.1) {
      this.addStaticBox(
        x + doorOffsetX,
        doorHeight + lintelH * 0.5,
        frontZ,
        doorWidth * 0.5 + 0.05,
        lintelH * 0.5,
        ht,
        wallColor
      );
    }

    // 3. Ceiling slab
    this.addStaticBox(x, height - 0.12, z, hx, 0.12, hz, wallColor);

    // 4. Cozy interior floor visual
    const floorMesh = new THREE.Mesh(
      new THREE.BoxGeometry((hx - ht) * 2, 0.08, (hz - ht) * 2),
      new THREE.MeshStandardMaterial({ color: floorColor, roughness: 0.8 })
    );
    floorMesh.position.set(x, 0.04, z);
    floorMesh.receiveShadow = true;
    this.scene.add(floorMesh);

    // 5. Doorway frame trim & swung-open welcoming door leaf(s)!
    const frameMat = new THREE.MeshStandardMaterial({ color: doorColor, roughness: 0.65 });
    const leafMat = new THREE.MeshStandardMaterial({ color: doorColor, roughness: 0.6 });
    const knobMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.5, roughness: 0.3 });

    const topTrim = new THREE.Mesh(new THREE.BoxGeometry(doorWidth + 0.24, 0.14, 0.34), frameMat);
    topTrim.position.set(x + doorOffsetX, doorHeight + 0.04, frontZ);
    this.scene.add(topTrim);

    if (doubleDoor) {
      const leafW = doorWidth * 0.48;
      for (const side of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(x + doorOffsetX + side * (doorWidth * 0.5), 0, frontZ - 0.06);
        pivot.rotation.y = side * 1.25; // swung wide open inward!
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, doorHeight - 0.08, 0.08), leafMat);
        leaf.position.set(-side * (leafW * 0.5), (doorHeight - 0.08) * 0.5 + 0.04, 0);
        leaf.castShadow = true;
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), knobMat);
        knob.position.set(-side * (leafW - 0.16), 1.15, 0.06);
        pivot.add(leaf, knob);
        this.scene.add(pivot);
      }
    } else {
      const leafW = doorWidth * 0.92;
      const pivot = new THREE.Group();
      pivot.position.set(x + doorOffsetX - doorWidth * 0.5, 0, frontZ - 0.06);
      pivot.rotation.y = -1.25; // swung wide open inward!
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, doorHeight - 0.08, 0.08), leafMat);
      leaf.position.set(leafW * 0.5, (doorHeight - 0.08) * 0.5 + 0.04, 0);
      leaf.castShadow = true;
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), knobMat);
      knob.position.set(leafW - 0.18, 1.15, 0.06);
      pivot.add(leaf, knob);
      this.scene.add(pivot);
    }

    // 6. Interior illumination is handled by the roving playerFillLight for fast WebGL performance!
  }

  private buildIslandBase(): void {
    // Main grassy island ground (50x50m)
    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(0, -1.0, 0)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(25, 1.0, 25)
        .setFriction(0.85)
        .setRestitution(0.08)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      groundBody
    );

    const grassMat = new THREE.MeshStandardMaterial({ color: '#6fd056', roughness: 0.85 });
    const islandMesh = new THREE.Mesh(new THREE.BoxGeometry(50, 2, 50), grassMat);
    islandMesh.position.set(0, -1, 0);
    islandMesh.receiveShadow = true;
    this.scene.add(islandMesh);

    // Sandy beach collar around island
    const sandMat = new THREE.MeshStandardMaterial({ color: '#f7df99', roughness: 0.9 });
    const sandMesh = new THREE.Mesh(new THREE.BoxGeometry(56, 1.4, 56), sandMat);
    sandMesh.position.set(0, -1.55, 0);
    sandMesh.receiveShadow = true;
    this.scene.add(sandMesh);

    // Central sunny cobblestone plaza circle
    const plaza = new THREE.Mesh(
      new THREE.CylinderGeometry(9.5, 9.8, 0.08, 36),
      new THREE.MeshStandardMaterial({ color: '#f2e8cf', roughness: 0.85 })
    );
    plaza.position.set(0, 0.02, 0);
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    // Colorful plaza center tile ring
    const innerRing = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.2, 0.09, 28),
      new THREE.MeshStandardMaterial({ color: '#ffd166', roughness: 0.75 })
    );
    innerRing.position.set(0, 0.025, 0);
    innerRing.receiveShadow = true;
    this.scene.add(innerRing);

    // Pathways radiating out (North to Shopping Mall, South to Beach, West to Pool, East to Bridge!)
    const pathMat = new THREE.MeshStandardMaterial({ color: '#e9dcc0', roughness: 0.85 });
    const pathNS = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.06, 50), pathMat);
    pathNS.position.set(0, 0.015, 0);
    pathNS.receiveShadow = true;
    this.scene.add(pathNS);

    const pathEW = new THREE.Mesh(new THREE.BoxGeometry(50, 0.06, 3.8), pathMat);
    pathEW.position.set(0, 0.015, 0);
    pathEW.receiveShadow = true;
    this.scene.add(pathEW);

    // Turquoise Ocean (expanded to surround all 8 islands!)
    const oceanGeo = new THREE.PlaneGeometry(1520, 1520, 28, 28);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new THREE.MeshStandardMaterial({
      color: '#20b2e8',
      roughness: 0.25,
      metalness: 0.08,
      transparent: true,
      opacity: 0.92
    });
    this.oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    this.oceanMesh.position.set(255, -1.65, 0);
    this.scene.add(this.oceanMesh);

    // Low wooden safety fences along Island 1 edges — with OPEN GATEWAYS on East (Bridge) and South (Beach)!
    const fenceColor = '#d49a6a';
    const postColor = '#a97142';
    const edge = 24.4;
    for (let i = -22; i <= 22; i += 4) {
      // North fence posts (skip Shopping Mall entrance at x ∈ [-5, 5])
      if (Math.abs(i) >= 6) {
        this.addStaticBox(i, 0.5, -edge, 0.14, 0.5, 0.14, postColor);
      }
      // South fence posts (skip wide 12m beach entrance at x ∈ [-6, 6])
      if (Math.abs(i) >= 6) {
        this.addStaticBox(i, 0.5, edge, 0.14, 0.5, 0.14, postColor);
      }
      // West fence posts (skip pool entrance at z ∈ [-4, 4])
      if (Math.abs(i) >= 4) {
        this.addStaticBox(-edge, 0.5, i, 0.14, 0.5, 0.14, postColor);
      }
      // East fence posts (skip bridge opening at z ∈ [-3, 3])
      if (Math.abs(i) >= 4) {
        this.addStaticBox(edge, 0.5, i, 0.14, 0.5, 0.14, postColor);
      }
    }
    // North fence split cleanly around the Shopping Mall entrance (x ∈ [-5, 5])
    this.addStaticBox(-14.7, 0.65, -edge, 9.7, 0.12, 0.08, fenceColor);
    this.addStaticBox(14.7, 0.65, -edge, 9.7, 0.12, 0.08, fenceColor);
    // South fence split cleanly around the wide beach entrance (x ∈ [-6, 6])
    this.addStaticBox(-15.2, 0.65, edge, 9.2, 0.12, 0.08, fenceColor);
    this.addStaticBox(15.2, 0.65, edge, 9.2, 0.12, 0.08, fenceColor);
    // West fence split cleanly around the Deep Pool Club entrance (z ∈ [-4, 4])
    this.addStaticBox(-edge, 0.65, -14.2, 0.08, 0.12, 10.2, fenceColor);
    this.addStaticBox(-edge, 0.65, 14.2, 0.08, 0.12, 10.2, fenceColor);
    // East fence split cleanly around the bridge entrance
    this.addStaticBox(edge, 0.65, -13.8, 0.08, 0.12, 10.6, fenceColor);
    this.addStaticBox(edge, 0.65, 13.8, 0.08, 0.12, 10.6, fenceColor);

    // Bridge entrance gateway pillars on Island 1 East edge
    const gatePillarMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.45 });
    const gateTopMat = new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.4 });
    for (const zSign of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 3.6, 12), gatePillarMat);
      p.position.set(23.8, 1.8, zSign * 3.0);
      p.castShadow = true;
      this.scene.add(p);

      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), gateTopMat);
      orb.position.set(23.8, 3.75, zSign * 3.0);
      this.scene.add(orb);
    }
  }

  private buildBuildings(): void {
    // 1. Wobbly Pizza Shop (North-West — Walk-in Interior!)
    const px = -11;
    const pz = -16.5;
    this.addHollowBuilding({
      x: px,
      z: pz,
      hx: 4.4,
      height: 5.2,
      hz: 3.2,
      wallColor: '#fff1e6',
      floorColor: '#f5d0a9',
      doorOffsetX: -1.6,
      doorWidth: 2.2,
      doorHeight: 2.7,
      doorColor: '#6b4423'
    });
    // Roof trim
    this.addStaticBox(px, 5.4, pz, 4.7, 0.35, 3.5, '#e63946');

    // Striped Awning
    for (let i = 0; i < 6; i++) {
      const col = i % 2 === 0 ? '#ef4444' : '#ffffff';
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 0.16, 1.6),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 })
      );
      stripe.position.set(px - 3.25 + i * 1.3, 2.95, pz + 3.9);
      stripe.rotation.x = 0.25;
      stripe.castShadow = true;
      this.scene.add(stripe);
    }

    // Exterior front window
    const windowMesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, 1.5, 0.12),
      new THREE.MeshStandardMaterial({ color: '#90e0ef', roughness: 0.2, metalness: 0.1 })
    );
    windowMesh.position.set(px + 1.4, 1.65, pz + 3.22);
    this.scene.add(windowMesh);

    // Counter table outside pizza shop
    this.addStaticBox(px + 1.6, 0.5, pz + 4.3, 1.5, 0.5, 0.65, '#f4a261');

    // --- PIZZA SHOP INTERIOR ---
    // Brick Pizza Oven against back-left wall with glowing orange fire!
    this.addStaticBox(px - 2.4, 0.95, pz - 2.1, 1.15, 0.95, 0.85, '#b91c1c');
    const ovenFire = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.72, 0.16),
      new THREE.MeshStandardMaterial({
        color: '#fb923c',
        emissive: '#f97316',
        emissiveIntensity: 1.2
      })
    );
    ovenFire.position.set(px - 2.4, 1.05, pz - 1.22);
    this.scene.add(ovenFire);

    // Interior kitchen prep counter + fresh pizzas inside!
    this.addStaticBox(px + 0.6, 0.52, pz - 2.1, 1.6, 0.52, 0.65, '#d97706');
    this.spawnProp('pizza', px + 0.1, 1.2, pz - 2.1);
    this.spawnProp('pizza', px + 1.1, 1.2, pz - 2.1);

    // Indoor dining table + 2 sittable red pizzeria booths!
    const pTableX = px + 2.3;
    const pTableZ = pz + 0.6;
    this.addStaticBox(pTableX, 0.45, pTableZ, 0.95, 0.45, 0.65, '#ffffff');
    for (const zSide of [-1, 1]) {
      const bz = pTableZ + zSide * 1.15;
      this.addStaticBox(pTableX, 0.34, bz, 0.9, 0.34, 0.36, '#ef4444');
      this.seats.push({
        id: `pizzeria-seat-${zSide}`,
        kind: 'stool',
        label: 'Mesa da Pizzaria',
        actionHint: 'Aproveite uma pizza! | C ou Espaço: Levantar',
        maxInteractDist: 2.5,
        dismountBoost: 5.5,
        getPose: (outPos, outQuat, outVel) => {
          outPos.set(pTableX, 0.86, bz);
          outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), zSide < 0 ? Math.PI : 0);
          outVel.set(0, 0, 0);
        }
      });
    }

    // Giant spinning rooftop Pizza Sign!
    const pizzaGroup = new THREE.Group();
    pizzaGroup.position.set(px, 7.1, pz + 1.5);
    const crust = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.45, 0.22, 20),
      new THREE.MeshStandardMaterial({ color: '#e9a752', roughness: 0.7 })
    );
    crust.rotation.x = Math.PI / 2;
    const cheese = new THREE.Mesh(
      new THREE.CylinderGeometry(1.22, 1.22, 0.24, 20),
      new THREE.MeshStandardMaterial({ color: '#ffd166', roughness: 0.5 })
    );
    cheese.rotation.x = Math.PI / 2;
    pizzaGroup.add(crust, cheese);

    const pepMat = new THREE.MeshStandardMaterial({ color: '#d62828', roughness: 0.5 });
    const pepCoords = [
      [0, 0.45],
      [-0.5, -0.2],
      [0.52, -0.22],
      [-0.4, 0.35],
      [0.42, 0.32],
      [0, -0.55]
    ];
    for (const [rx, ry] of pepCoords) {
      const pep = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.27, 10), pepMat);
      pep.rotation.x = Math.PI / 2;
      pep.position.set(rx, ry, 0);
      pizzaGroup.add(pep);
    }
    this.pizzaSign = pizzaGroup;
    this.scene.add(pizzaGroup);

    // 2. Colorful Toy House / Casa Colorida (North-East — Walk-in Interior!)
    const tx = 11.5;
    const tz = -16.5;
    this.addHollowBuilding({
      x: tx,
      z: tz,
      hx: 4.0,
      height: 5.0,
      hz: 3.2,
      wallColor: '#a8dadc',
      floorColor: '#deb887',
      doorOffsetX: 0,
      doorWidth: 2.2,
      doorHeight: 2.7,
      doorColor: '#ff595e'
    });
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(5.8, 2.6, 4),
      new THREE.MeshStandardMaterial({ color: '#ff9f1c', roughness: 0.65 })
    );
    roof.position.set(tx, 6.2, tz);
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    this.scene.add(roof);

    // --- TOY HOUSE INTERIOR ---
    // Colorful living room rug
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.04, 2.4),
      new THREE.MeshStandardMaterial({ color: '#fb7185', roughness: 0.9 })
    );
    rug.position.set(tx - 0.5, 0.09, tz + 0.1);
    rug.receiveShadow = true;
    this.scene.add(rug);

    // Cozy Sittable Living-Room Sofa (left side)
    const sofaX = tx - 2.7;
    const sofaZ = tz - 0.3;
    this.addStaticBox(sofaX, 0.35, sofaZ, 0.55, 0.35, 1.35, '#3b82f6');
    this.addStaticBox(sofaX - 0.42, 0.72, sofaZ, 0.16, 0.45, 1.35, '#2563eb');
    this.seats.push({
      id: 'house-sofa',
      kind: 'stool',
      label: 'Sofá da Casa',
      actionHint: 'Relaxe assistindo TV! | C ou Espaço: Levantar',
      maxInteractDist: 2.6,
      dismountBoost: 5.5,
      getPose: (outPos, outQuat, outVel) => {
        outPos.set(sofaX + 0.12, 0.88, sofaZ);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
        outVel.set(0, 0, 0);
      }
    });

    // Coffee table + cake & milkshake
    this.addStaticBox(tx - 0.8, 0.28, tz - 0.3, 0.55, 0.28, 0.85, '#f59e0b');
    this.spawnProp('cake', tx - 0.8, 0.82, tz - 0.5);
    this.spawnProp('soda', tx - 0.8, 0.82, tz + 0.1);

    // TV Stand & TV on back wall
    this.addStaticBox(tx - 0.4, 0.4, tz - 2.55, 1.2, 0.4, 0.35, '#78350f');
    const tv = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.95, 0.1),
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        emissive: '#38bdf8',
        emissiveIntensity: 0.35
      })
    );
    tv.position.set(tx - 0.4, 1.35, tz - 2.6);
    this.scene.add(tv);

    // Cozy Sittable Bed (right side)
    const bedX = tx + 2.4;
    const bedZ = tz - 1.2;
    this.addStaticBox(bedX, 0.34, bedZ, 0.95, 0.34, 1.45, '#fde047');
    const pillow = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.18, 0.48),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7 })
    );
    pillow.position.set(bedX, 0.76, bedZ - 1.0);
    this.scene.add(pillow);
    this.seats.push({
      id: 'house-bed',
      kind: 'stool',
      label: 'Cama da Casa',
      actionHint: 'Descansando na cama! | C ou Espaço: Levantar',
      maxInteractDist: 2.7,
      dismountBoost: 6.2,
      getPose: (outPos, outQuat, outVel) => {
        outPos.set(bedX, 0.86, bedZ + 0.2);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
        outVel.set(0, 0, 0);
      }
    });
  }

  private buildTreesAndPropsDecor(): void {
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#8d5b4c', roughness: 0.9 });
    const leafColors = ['#43aa8b', '#52b788', '#74c69d'];
    const treePositions = [
      [-20, -18],
      [-20, -6],
      [18, 18],
      [20, 4],
      [20, -12],
      [-5.5, -21]
    ];

    treePositions.forEach(([x, z], idx) => {
      // Static trunk collider
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(x, 1.2, z)
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.cylinder(1.2, 0.38).setCollisionGroups(
          makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)
        ),
        body
      );

      const group = new THREE.Group();
      group.position.set(x, 0, z);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 2.4, 8), trunkMat);
      trunk.position.y = 1.2;
      trunk.castShadow = true;
      group.add(trunk);

      const leafMat = new THREE.MeshStandardMaterial({
        color: leafColors[idx % leafColors.length],
        roughness: 0.8,
        flatShading: true
      });
      const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.55, 0), leafMat);
      crown1.position.set(0, 3.1, 0);
      crown1.castShadow = true;
      const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), leafMat);
      crown2.position.set(0.6, 3.85, 0.35);
      crown2.castShadow = true;
      group.add(crown1, crown2);
      this.scene.add(group);
    });
  }

  private buildTrampoline(): void {
    const { x, z } = this.trampolineCenter;
    // Frame ring
    const frameBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(x, 0.22, z)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(0.22, this.trampolineRadius)
        .setRestitution(1.25)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      frameBody
    );

    const outer = new THREE.Mesh(
      new THREE.CylinderGeometry(this.trampolineRadius + 0.15, this.trampolineRadius + 0.25, 0.44, 28),
      new THREE.MeshStandardMaterial({ color: '#ff595e', roughness: 0.45 })
    );
    outer.position.set(x, 0.22, z);
    outer.castShadow = true;
    outer.receiveShadow = true;
    this.scene.add(outer);

    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(this.trampolineRadius - 0.2, this.trampolineRadius - 0.2, 0.48, 28),
      new THREE.MeshStandardMaterial({ color: '#2ec4b6', roughness: 0.4 })
    );
    pad.position.set(x, 0.24, z);
    pad.receiveShadow = true;
    this.scene.add(pad);

    // Center bounce star ring
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.1, 0.1, 8, 24),
      new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.35 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, 0.49, z);
    this.scene.add(ring);
  }

  private buildSeesaw(): void {
    const sx = 10.5;
    const sz = -6.5;

    // Fulcrum static body
    const fulcrumBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(sx, 0.55, sz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.35, 0.55, 0.85).setCollisionGroups(
        makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)
      ),
      fulcrumBody
    );

    const fulcrumMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.55, 1.1, 6),
      new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.6 })
    );
    fulcrumMesh.position.set(sx, 0.55, sz);
    fulcrumMesh.castShadow = true;
    this.scene.add(fulcrumMesh);

    // Dynamic seesaw plank hinged around Z axis
    this.seesawBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(sx, 1.15, sz)
        .setAngularDamping(1.2)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(3.4, 0.14, 0.72)
        .setDensity(2.2)
        .setFriction(0.95)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      this.seesawBody
    );

    const jointData = RAPIER.JointData.revolute(
      { x: 0, y: 0.55, z: 0 },
      { x: 0, y: -0.05, z: 0 },
      { x: 0, y: 0, z: 1 }
    );
    const joint = this.world.createImpulseJoint(jointData, fulcrumBody, this.seesawBody, true);
    joint.setContactsEnabled(false);

    this.seesawMesh = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.28, 1.44),
      new THREE.MeshStandardMaterial({ color: '#ff924c', roughness: 0.55 })
    );
    this.seesawMesh.castShadow = true;
    this.seesawMesh.receiveShadow = true;

    // Add colorful seat cushions & handlebars on both ends of the seesaw!
    const cushionMat = new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.45 });
    const handleMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4, metalness: 0.3 });
    for (const side of [-1, 1]) {
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 1.05), cushionMat);
      cushion.position.set(side * 2.65, 0.18, 0);
      cushion.castShadow = true;
      this.seesawMesh.add(cushion);

      const handlePost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.55, 8), handleMat);
      handlePost.position.set(side * 2.05, 0.4, 0);
      const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.72, 8), handleMat);
      handleBar.rotation.x = Math.PI / 2;
      handleBar.position.set(side * 2.05, 0.65, 0);
      this.seesawMesh.add(handlePost, handleBar);

      const localX = side * 2.65;
      this.seats.push({
        id: `seesaw-${side < 0 ? 'left' : 'right'}`,
        kind: 'seesaw',
        label: 'Gangorra',
        actionHint: 'W/S: Balançar para cima e para baixo | Espaço: Pular',
        maxInteractDist: 2.9,
        dismountBoost: 8.2,
        onControl: (forward, _right, sprint, dt) => {
          this.seesawBody.wakeUp();
          // Player's weight naturally tips their side down, and W/S rocks up & down!
          const weightTorque = -side * 12;
          const pumpTorque = forward * (sprint ? 56 : 38) * side;
          this.seesawBody.applyTorqueImpulse(
            { x: 0, y: 0, z: (weightTorque + pumpTorque) * dt },
            true
          );
        },
        getPose: (outPos, outQuat, outVel) => {
          const p = this.seesawBody.translation();
          const r = this.seesawBody.rotation();
          const v = this.seesawBody.linvel();
          const av = this.seesawBody.angvel();
          const bodyQuat = new THREE.Quaternion(r.x, r.y, r.z, r.w);

          const rel = new THREE.Vector3(localX, 0.56, 0).applyQuaternion(bodyQuat);
          outPos.set(p.x + rel.x, p.y + rel.y, p.z + rel.z);

          // Face toward the center of the seesaw!
          const faceYaw = side < 0 ? -Math.PI / 2 : Math.PI / 2;
          const faceQuat = new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 1, 0),
            faceYaw
          );
          outQuat.copy(bodyQuat).multiply(faceQuat);

          // Linear velocity = v + omega x rel
          const omega = new THREE.Vector3(av.x, av.y, av.z);
          outVel.set(v.x, v.y, v.z).add(omega.cross(rel));
        }
      });
    }

    this.scene.add(this.seesawMesh);
  }

  private buildSpinnerObstacle(): void {
    const cx = 0;
    const cz = -7.2;

    // Central post visual & collider
    this.addStaticBox(cx, 0.55, cz, 0.45, 0.55, 0.45, '#f59e0b');

    // Kinematic rotating sweeper arm
    this.spinnerBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(cx, 0.68, cz)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(3.6, 0.24, 0.24)
        .setFriction(0.3)
        .setRestitution(0.9)
        .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
      this.spinnerBody
    );

    this.spinnerMesh = new THREE.Group();
    this.spinnerMesh.position.set(cx, 0.68, cz);
    const bar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 7.2, 16),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 })
    );
    bar.rotation.z = Math.PI / 2;
    bar.castShadow = true;
    this.spinnerMesh.add(bar);

    for (const endX of [-3.5, 3.5]) {
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 12),
        new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.35 })
      );
      cap.position.x = endX;
      cap.castShadow = true;
      this.spinnerMesh.add(cap);
    }
    this.scene.add(this.spinnerMesh);
  }

  private buildRampPlatform(): void {
    // Raised stage on South-East side + smooth ramp up to it
    this.addStaticBox(13.5, 0.9, 13.5, 3.6, 0.9, 3.6, '#9b5de5');
    // Ramp leading up from -X direction
    this.addStaticBox(
      7.4,
      0.85,
      13.5,
      3.1,
      0.18,
      2.2,
      '#f15bb5',
      new THREE.Euler(0, 0, 0.29)
    );
  }

  private buildBasketballHoop(): void {
    const hx = this.hoopCenter.x;
    const hz = this.hoopCenter.z;

    // Pole
    this.addStaticBox(hx, 2.25, hz - 1.15, 0.16, 2.25, 0.16, '#334155');
    // Backboard
    this.addStaticBox(hx, 4.15, hz - 0.85, 1.35, 0.9, 0.08, '#ffffff');

    // Red shooter square on backboard
    const sq = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.65, 0.1),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.5 })
    );
    sq.position.set(hx, 4.0, hz - 0.83);
    this.scene.add(sq);

    // Visual Orange Rim (generous arcade diameter for satisfying swishes!)
    const rimMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.82, 0.055, 10, 28),
      new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.35, metalness: 0.3 })
    );
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.set(hx, this.hoopCenter.y + 0.15, hz);
    rimMesh.castShadow = true;
    this.scene.add(rimMesh);

    // Physics rim approximated with 8 small static segments around the ring so balls can bounce off rim & go through!
    const segs = 8;
    for (let i = 0; i < segs; i++) {
      const angle = (i / segs) * Math.PI * 2;
      const rx = hx + Math.cos(angle) * 0.88;
      const rz = hz + Math.sin(angle) * 0.88;
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed().setTranslation(rx, this.hoopCenter.y + 0.15, rz)
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.ball(0.055)
          .setRestitution(0.55)
          .setCollisionGroups(makeCollisionGroups(COLLISION_GROUP_WORLD, 0xffff)),
        body
      );
    }

    // Translucent net cone
    const net = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78, 0.52, 0.82, 14, 1, true),
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        wireframe: true,
        transparent: true,
        opacity: 0.75
      })
    );
    net.position.set(hx, this.hoopCenter.y - 0.25, hz);
    this.scene.add(net);

    // Court markings on grass
    const court = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.05, 8.2),
      new THREE.MeshStandardMaterial({ color: '#3a86ff', roughness: 0.8 })
    );
    court.position.set(hx, 0.025, hz + 3.0);
    court.receiveShadow = true;
    this.scene.add(court);
  }

  public spawnProp(kind: PropKind, x: number, y: number, z: number): GrabbableProp {
    const id = this.nextPropId++;
    const propGroups = makeCollisionGroups(COLLISION_GROUP_PROP, 0xffff);

    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setLinearDamping(0.25)
      .setAngularDamping(0.45)
      .setCcdEnabled(true);
    const body = this.world.createRigidBody(bodyDesc);

    let colliderDesc: RAPIER.ColliderDesc;
    let mesh: THREE.Object3D;
    let label = 'Objeto';
    let isBall = false;

    if (kind === 'crate') {
      label = 'Caixa de Madeira';
      colliderDesc = RAPIER.ColliderDesc.cuboid(0.42, 0.42, 0.42)
        .setDensity(1.5)
        .setFriction(0.8)
        .setRestitution(0.15);
      const group = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.84, 0.84, 0.84),
        new THREE.MeshStandardMaterial({ color: '#d49a59', roughness: 0.8 })
      );
      box.castShadow = true;
      box.receiveShadow = true;
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(0.88, 0.14, 0.88),
        new THREE.MeshStandardMaterial({ color: '#a87039', roughness: 0.85 })
      );
      trim.castShadow = true;
      group.add(box, trim);
      mesh = group;
    } else if (kind === 'ball') {
      label = 'Bola de Praia';
      isBall = true;
      colliderDesc = RAPIER.ColliderDesc.ball(0.48)
        .setDensity(0.55)
        .setFriction(0.5)
        .setRestitution(0.88);
      const group = new THREE.Group();
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.48, 20, 16),
        new THREE.MeshStandardMaterial({ color: '#ff595e', roughness: 0.35 })
      );
      sphere.castShadow = true;
      const stripe1 = new THREE.Mesh(
        new THREE.TorusGeometry(0.475, 0.055, 8, 24),
        new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.35 })
      );
      const stripe2 = new THREE.Mesh(
        new THREE.TorusGeometry(0.475, 0.055, 8, 24),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 })
      );
      stripe2.rotation.y = Math.PI / 2;
      group.add(sphere, stripe1, stripe2);
      mesh = group;
    } else if (kind === 'basketball') {
      label = 'Bola de Basquete';
      isBall = true;
      colliderDesc = RAPIER.ColliderDesc.ball(0.32)
        .setDensity(1.1)
        .setFriction(0.7)
        .setRestitution(0.82);
      const group = new THREE.Group();
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 18, 14),
        new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.6 })
      );
      sphere.castShadow = true;
      const seam = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.018, 6, 20),
        new THREE.MeshStandardMaterial({ color: '#1e293b' })
      );
      const seam2 = seam.clone();
      seam2.rotation.x = Math.PI / 2;
      group.add(sphere, seam, seam2);
      mesh = group;
    } else if (kind === 'pizza') {
      label = 'Caixa de Pizza';
      colliderDesc = RAPIER.ColliderDesc.cuboid(0.38, 0.075, 0.38)
        .setDensity(1.2)
        .setFriction(0.75)
        .setRestitution(0.1);
      const group = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.15, 0.76),
        new THREE.MeshStandardMaterial({ color: '#fff7ed', roughness: 0.8 })
      );
      box.castShadow = true;
      box.receiveShadow = true;
      const logo = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 0.16, 14),
        new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.5 })
      );
      group.add(box, logo);
      mesh = group;
    } else if (kind === 'barrel') {
      label = 'Barril Pesado';
      colliderDesc = RAPIER.ColliderDesc.cylinder(0.52, 0.36)
        .setDensity(3.2)
        .setFriction(0.75)
        .setRestitution(0.2);
      const group = new THREE.Group();
      const cyl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.36, 1.04, 16),
        new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.45, metalness: 0.2 })
      );
      cyl.castShadow = true;
      cyl.receiveShadow = true;
      const band1 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.38, 0.1, 16),
        new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.4 })
      );
      band1.position.y = 0.26;
      const band2 = band1.clone();
      band2.position.y = -0.26;
      group.add(cyl, band1, band2);
      mesh = group;
    } else if (kind === 'duck') {
      label = 'Pato de Borracha';
      colliderDesc = RAPIER.ColliderDesc.ball(0.42)
        .setDensity(0.95)
        .setFriction(0.6)
        .setRestitution(0.55);
      const group = new THREE.Group();
      const yellowMat = new THREE.MeshStandardMaterial({ color: '#ffe135', roughness: 0.35 });
      const orangeMat = new THREE.MeshStandardMaterial({ color: '#fb8500', roughness: 0.4 });
      const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2 });

      const duckBody = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 14), yellowMat);
      duckBody.scale.set(1.0, 0.82, 1.2);
      duckBody.castShadow = true;
      const duckHead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), yellowMat);
      duckHead.position.set(0, 0.34, -0.22);
      duckHead.castShadow = true;
      const beak = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.18), orangeMat);
      beak.position.set(0, 0.31, -0.46);
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
      eyeL.position.set(-0.1, 0.4, -0.4);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.1;
      group.add(duckBody, duckHead, beak, eyeL, eyeR);
      mesh = group;
    } else if (kind === 'pin') {
      label = 'Pino de Boliche';
      colliderDesc = RAPIER.ColliderDesc.cylinder(0.45, 0.14)
        .setDensity(1.1)
        .setFriction(0.6)
        .setRestitution(0.35);
      const group = new THREE.Group();
      const pinMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.09, 0.15, 0.9, 12),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 })
      );
      pinMesh.castShadow = true;
      const stripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.12, 0.14, 12),
        new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 })
      );
      stripe.position.y = 0.2;
      group.add(pinMesh, stripe);
      mesh = group;
    } else if (kind === 'plank') {
      label = 'Tábua';
      colliderDesc = RAPIER.ColliderDesc.cuboid(1.1, 0.08, 0.28)
        .setDensity(1.4)
        .setFriction(0.8)
        .setRestitution(0.1);
      const plank = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 0.16, 0.56),
        new THREE.MeshStandardMaterial({ color: '#e9c46a', roughness: 0.8 })
      );
      plank.castShadow = true;
      plank.receiveShadow = true;
      mesh = plank;
    } else if (kind === 'burger') {
      label = 'Hambúrguer';
      colliderDesc = RAPIER.ColliderDesc.cylinder(0.24, 0.34)
        .setDensity(1.0)
        .setFriction(0.7)
        .setRestitution(0.25);
      const group = new THREE.Group();
      const bunMat = new THREE.MeshStandardMaterial({ color: '#f4a261', roughness: 0.65 });
      const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.11, 14), bunMat);
      b1.position.y = -0.14;
      const patty = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.34, 0.1, 14),
        new THREE.MeshStandardMaterial({ color: '#6b3e26', roughness: 0.8 })
      );
      patty.position.y = -0.04;
      const cheese = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.04, 0.5),
        new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.45 })
      );
      cheese.position.y = 0.03;
      cheese.rotation.y = Math.PI / 4;
      const lettuce = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.33, 0.05, 10),
        new THREE.MeshStandardMaterial({ color: '#52b788', roughness: 0.7 })
      );
      lettuce.position.y = 0.07;
      const topBun = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
        bunMat
      );
      topBun.position.y = 0.09;
      b1.castShadow = topBun.castShadow = true;
      group.add(b1, patty, cheese, lettuce, topBun);
      mesh = group;
    } else if (kind === 'cake') {
      label = 'Bolo de Festa';
      colliderDesc = RAPIER.ColliderDesc.cylinder(0.24, 0.34)
        .setDensity(1.1)
        .setFriction(0.7)
        .setRestitution(0.2);
      const group = new THREE.Group();
      const sponge = new THREE.Mesh(
        new THREE.CylinderGeometry(0.33, 0.34, 0.34, 16),
        new THREE.MeshStandardMaterial({ color: '#fbcfe8', roughness: 0.55 })
      );
      sponge.castShadow = true;
      const icing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.34, 0.1, 16),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 })
      );
      icing.position.y = 0.16;
      const cherry = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 10, 10),
        new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.25 })
      );
      cherry.position.y = 0.25;
      group.add(sponge, icing, cherry);
      mesh = group;
    } else if (kind === 'soda') {
      label = 'Milkshake';
      colliderDesc = RAPIER.ColliderDesc.cylinder(0.26, 0.16)
        .setDensity(0.9)
        .setFriction(0.65)
        .setRestitution(0.25);
      const group = new THREE.Group();
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.17, 0.12, 0.42, 12),
        new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 })
      );
      cup.castShadow = true;
      const lid = new THREE.Mesh(
        new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 })
      );
      lid.position.y = 0.2;
      const straw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 0.28, 6),
        new THREE.MeshStandardMaterial({ color: '#ffd93b', roughness: 0.4 })
      );
      straw.position.set(0.05, 0.34, 0);
      straw.rotation.z = -0.22;
      group.add(cup, lid, straw);
      mesh = group;
    } else if (kind === 'can') {
      label = 'Lata de Parque';
      colliderDesc = RAPIER.ColliderDesc.cylinder(0.21, 0.14)
        .setDensity(0.85)
        .setFriction(0.65)
        .setRestitution(0.4);
      const colors = ['#ff595e', '#4cc9f0', '#ffd93b', '#9b5de5', '#2ec4b6'];
      const can = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 0.42, 14),
        new THREE.MeshStandardMaterial({
          color: colors[id % colors.length],
          roughness: 0.35,
          metalness: 0.35
        })
      );
      can.castShadow = true;
      mesh = can;
    } else if (kind === 'pitball') {
      label = 'Bolinha Colorida';
      isBall = true;
      colliderDesc = RAPIER.ColliderDesc.ball(0.29)
        .setDensity(0.45)
        .setFriction(0.4)
        .setRestitution(0.92);
      const colors = ['#ff595e', '#ffd93b', '#4cc9f0', '#2ec4b6', '#9b5de5', '#ff70a6', '#8ac926'];
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.29, 14, 12),
        new THREE.MeshStandardMaterial({ color: colors[id % colors.length], roughness: 0.3 })
      );
      ball.castShadow = true;
      mesh = ball;
    } else if (kind === 'cockatiel') {
      label = 'Calopsita';
      colliderDesc = RAPIER.ColliderDesc.ball(0.26)
        .setDensity(0.7)
        .setFriction(0.6)
        .setRestitution(0.35);
      mesh = this.buildCockatielMesh(id);
    } else if (kind === 'dog') {
      label = 'Cachorro';
      colliderDesc = RAPIER.ColliderDesc.cuboid(0.24, 0.24, 0.36)
        .setDensity(1.0)
        .setFriction(0.7)
        .setRestitution(0.2);
      mesh = this.buildDogMesh(id);
    } else if (kind === 'cat') {
      label = 'Gato';
      colliderDesc = RAPIER.ColliderDesc.cuboid(0.21, 0.22, 0.32)
        .setDensity(0.9)
        .setFriction(0.65)
        .setRestitution(0.25);
      mesh = this.buildCatMesh(id);
    } else if (kind === 'turtle') {
      label = 'Tartaruga';
      colliderDesc = RAPIER.ColliderDesc.cylinder(0.18, 0.32)
        .setDensity(1.4)
        .setFriction(0.7)
        .setRestitution(0.15);
      mesh = this.buildTurtleMesh(id);
    } else {
      label = 'Banquinho';
      colliderDesc = RAPIER.ColliderDesc.cylinder(0.3, 0.3)
        .setDensity(1.6)
        .setFriction(0.75)
        .setRestitution(0.15);
      const stool = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.28, 0.6, 14),
        new THREE.MeshStandardMaterial({ color: '#ff70a6', roughness: 0.55 })
      );
      stool.castShadow = true;
      mesh = stool;
    }

    colliderDesc.setCollisionGroups(propGroups);
    const collider = this.world.createCollider(colliderDesc, body);
    this.scene.add(mesh);

    const prop: GrabbableProp = {
      id,
      label,
      kind,
      body,
      collider,
      mesh,
      mass: body.mass(),
      spawnPos: { x, y, z },
      isBall
    };
    this.props.push(prop);

    if (kind === 'cockatiel' || kind === 'dog' || kind === 'cat' || kind === 'turtle') {
      const ud = mesh.userData as {
        tail?: THREE.Object3D;
        wingLeft?: THREE.Object3D;
        wingRight?: THREE.Object3D;
        head?: THREE.Object3D;
      };
      this.pets.push({
        prop,
        kind,
        homePos: new THREE.Vector3(x, y, z),
        roamRadius: kind === 'turtle' ? 2.6 : kind === 'cockatiel' ? 3.2 : 4.2,
        phase: Math.random() * Math.PI * 2,
        nextActionTime: this.elapsed + 1.0 + Math.random() * 2.0,
        heading: Math.random() * Math.PI * 2,
        tail: ud.tail,
        wingLeft: ud.wingLeft,
        wingRight: ud.wingRight,
        head: ud.head
      });
    }

    // Every stool is sittable! (Wobbly Bistrô & Plaza)
    if (kind === 'stool') {
      let stoolYaw = 0;
      this.seats.push({
        id: `stool-${id}`,
        kind: 'stool',
        label: 'Banquinho',
        actionHint: 'A/D: Girar no banquinho | C ou Espaço: Levantar',
        maxInteractDist: 2.35,
        dismountBoost: 6.2,
        isAvailable: () => {
          const r = prop.body.rotation();
          const up = new THREE.Vector3(0, 1, 0).applyQuaternion(
            new THREE.Quaternion(r.x, r.y, r.z, r.w)
          );
          return up.y > 0.65;
        },
        onEnter: (entryYaw) => {
          stoolYaw = entryYaw;
        },
        onControl: (_forward, right, _sprint, dt) => {
          stoolYaw -= right * dt * 2.4;
          // Keep stool gently stabilized while seated
          prop.body.setLinvel({ x: 0, y: prop.body.linvel().y, z: 0 }, true);
          prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        },
        getPose: (outPos, outQuat, outVel) => {
          const p = prop.body.translation();
          const v = prop.body.linvel();
          outPos.set(p.x, p.y + 0.62, p.z);
          outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), stoolYaw);
          outVel.set(v.x, v.y, v.z);
        }
      });
    }

    return prop;
  }

  private buildCockatielMesh(variant: number): THREE.Group {
    const group = new THREE.Group();
    const isLutino = variant % 2 === 0;
    const bodyMat = new THREE.MeshStandardMaterial({
      color: isLutino ? '#fef08a' : '#cbd5e1',
      roughness: 0.5
    });
    const headMat = new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.45 });
    const wingMat = new THREE.MeshStandardMaterial({
      color: isLutino ? '#ffffff' : '#64748b',
      roughness: 0.55
    });
    const cheekMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.45 });
    const beakMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.4 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2 });

    // Plump oval bird body
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), bodyMat);
    body.scale.set(0.92, 1.12, 1.18);
    body.castShadow = true;
    group.add(body);

    // Cute head with iconic cockatiel yellow crest (topete!) & orange cheeks!
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.2, -0.09);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), headMat);
    head.castShadow = true;
    headGroup.add(head);

    // Signature curved yellow crest feathers!
    for (let i = 0; i < 3; i++) {
      const feather = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.14 - i * 0.02, 6), headMat);
      feather.position.set(0, 0.14 + i * 0.01, -0.01 + i * 0.03);
      feather.rotation.x = -0.35 - i * 0.18;
      headGroup.add(feather);
    }

    // Orange cheek patches + eyes
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), cheekMat);
      cheek.scale.set(0.4, 1, 1);
      cheek.position.set(side * 0.115, -0.02, -0.04);
      headGroup.add(cheek);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat);
      eye.position.set(side * 0.095, 0.035, -0.085);
      headGroup.add(eye);
    }

    // Curved beak
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.085, 6), beakMat);
    beak.rotation.x = -Math.PI / 2 - 0.3;
    beak.position.set(0, -0.01, -0.14);
    headGroup.add(beak);
    group.add(headGroup);

    // Flapping wings
    const wingLeft = new THREE.Group();
    wingLeft.position.set(-0.15, 0.04, 0.02);
    const wMeshL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.28), wingMat);
    wMeshL.position.set(-0.04, -0.04, 0.05);
    wMeshL.castShadow = true;
    wingLeft.add(wMeshL);

    const wingRight = new THREE.Group();
    wingRight.position.set(0.15, 0.04, 0.02);
    const wMeshR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.28), wingMat);
    wMeshR.position.set(0.04, -0.04, 0.05);
    wMeshR.castShadow = true;
    wingRight.add(wMeshR);
    group.add(wingLeft, wingRight);

    // Long slender tail
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.34), wingMat);
    tail.position.set(0, -0.08, 0.28);
    tail.rotation.x = -0.35;
    group.add(tail);

    // Tiny feet
    const footMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.6 });
    for (const side of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.08), footMat);
      foot.position.set(side * 0.065, -0.21, -0.02);
      group.add(foot);
    }

    group.userData = { head: headGroup, wingLeft, wingRight, tail };
    return group;
  }

  private buildDogMesh(variant: number): THREE.Group {
    const group = new THREE.Group();
    const furColors = ['#e9a85b', '#d97706', '#f5deb3', '#a16207'];
    const furMat = new THREE.MeshStandardMaterial({
      color: furColors[variant % furColors.length],
      roughness: 0.65
    });
    const earMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.7 });
    const collarMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 });
    const noseMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2 });

    // Body
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.56), furMat);
    body.position.y = 0.04;
    body.castShadow = true;
    group.add(body);

    // Collar + golden tag
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.06, 12), collarMat);
    collar.position.set(0, 0.15, -0.22);
    collar.rotation.x = 0.35;
    group.add(collar);

    // Head + snout + floppy ears
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.26, -0.27);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.26, 0.28), furMat);
    head.castShadow = true;
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.16), furMat);
    snout.position.set(0, -0.05, -0.18);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), noseMat);
    nose.position.set(0, -0.01, -0.26);
    const tongue = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.08, 0.03),
      new THREE.MeshStandardMaterial({ color: '#fb7185', roughness: 0.5 })
    );
    tongue.position.set(0, -0.11, -0.22);
    headGroup.add(head, snout, nose, tongue);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), noseMat);
      eye.position.set(side * 0.08, 0.04, -0.145);
      headGroup.add(eye);

      // Cute floppy ears
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.19, 0.12), earMat);
      ear.position.set(side * 0.17, -0.02, -0.02);
      ear.rotation.z = side * 0.18;
      headGroup.add(ear);
    }
    group.add(headGroup);

    // 4 cute legs
    for (const sx of [-0.12, 0.12]) {
      for (const sz of [-0.18, 0.18]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.22, 8), furMat);
        leg.position.set(sx, -0.14, sz);
        leg.castShadow = true;
        group.add(leg);
      }
    }

    // Wagging tail pivot!
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.13, 0.28);
    const tailMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.26, 8), earMat);
    tailMesh.position.set(0, 0.1, 0.06);
    tailMesh.rotation.x = 0.55;
    tailPivot.add(tailMesh);
    group.add(tailPivot);

    group.userData = { head: headGroup, tail: tailPivot };
    return group;
  }

  private buildCatMesh(variant: number): THREE.Group {
    const group = new THREE.Group();
    const catColors = ['#fb923c', '#f8fafc', '#475569', '#fde68a'];
    const furMat = new THREE.MeshStandardMaterial({
      color: catColors[variant % catColors.length],
      roughness: 0.6
    });
    const accentMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 });
    const pinkMat = new THREE.MeshStandardMaterial({ color: '#f472b6', roughness: 0.4 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#10b981', roughness: 0.2 });
    const pupilMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2 });

    // Sleek body
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.24, 0.48), furMat);
    body.position.y = 0.02;
    body.castShadow = true;
    group.add(body);

    // Head + pointy ears + whiskers
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.22, -0.24);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), furMat);
    head.scale.set(1.08, 0.92, 0.95);
    head.castShadow = true;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), pinkMat);
    nose.position.set(0, -0.02, -0.155);
    headGroup.add(head, nose);

    for (const side of [-1, 1]) {
      // Pointy cat ears
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 4), furMat);
      ear.position.set(side * 0.1, 0.14, -0.01);
      ear.rotation.z = -side * 0.2;
      headGroup.add(ear);

      // Bright green eyes
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
      eye.position.set(side * 0.068, 0.03, -0.13);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 6), pupilMat);
      pupil.position.set(side * 0.068, 0.03, -0.156);
      headGroup.add(eye, pupil);

      // Cute whiskers
      const whisker = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.01, 0.01), accentMat);
      whisker.position.set(side * 0.12, -0.03, -0.14);
      headGroup.add(whisker);
    }
    group.add(headGroup);

    // 4 slender paws
    for (const sx of [-0.1, 0.1]) {
      for (const sz of [-0.16, 0.16]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.2, 8), accentMat);
        leg.position.set(sx, -0.13, sz);
        leg.castShadow = true;
        group.add(leg);
      }
    }

    // Tall swaying curved tail
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.1, 0.23);
    const tail1 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.034, 0.32, 8), furMat);
    tail1.position.set(0, 0.15, 0.04);
    tail1.rotation.x = 0.25;
    tailPivot.add(tail1);
    group.add(tailPivot);

    group.userData = { head: headGroup, tail: tailPivot };
    return group;
  }

  private buildTurtleMesh(variant: number): THREE.Group {
    const group = new THREE.Group();
    const shellColors = ['#15803d', '#0f766e'];
    const shellMat = new THREE.MeshStandardMaterial({
      color: shellColors[variant % shellColors.length],
      roughness: 0.45,
      flatShading: true
    });
    const rimMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.6 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#84cc16', roughness: 0.55 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.2 });

    // Domed turtle shell + yellow rim
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      shellMat
    );
    shell.scale.set(0.95, 0.82, 1.12);
    shell.position.y = -0.04;
    shell.castShadow = true;
    const belly = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.08, 12), rimMat);
    belly.position.y = -0.08;
    group.add(shell, belly);

    // Cute round turtle head poking out forward
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.01, -0.34);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), skinMat);
    head.scale.set(0.95, 0.88, 1.15);
    head.castShadow = true;
    headGroup.add(head);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat);
      eye.position.set(side * 0.068, 0.03, -0.075);
      headGroup.add(eye);
    }
    group.add(headGroup);

    // 4 cute little stubby legs/flippers
    for (const sx of [-0.24, 0.24]) {
      for (const sz of [-0.18, 0.18]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.15), skinMat);
        leg.position.set(sx, -0.12, sz);
        leg.castShadow = true;
        group.add(leg);
      }
    }

    // Tiny tail
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 6), skinMat);
    tail.rotation.x = Math.PI / 2;
    tail.position.set(0, -0.07, 0.34);
    group.add(tail);

    group.userData = { head: headGroup, tail };
    return group;
  }

  private updatePets(dt: number, character: WobblyCharacter): void {
    const held = new Set(character.getHeldProps());

    for (const pet of this.pets) {
      const t = this.elapsed + pet.phase;
      // 1. Procedural animations (always alive even when held in your arms!)
      if (pet.kind === 'dog' && pet.tail) {
        pet.tail.rotation.z = Math.sin(t * 14) * 0.55;
      } else if (pet.kind === 'cat' && pet.tail) {
        pet.tail.rotation.z = Math.sin(t * 3.8) * 0.38;
      } else if (pet.kind === 'cockatiel') {
        const flap = held.has(pet.prop) ? Math.sin(t * 18) * 0.75 : Math.sin(t * 9) * 0.25;
        if (pet.wingLeft) pet.wingLeft.rotation.z = Math.abs(flap);
        if (pet.wingRight) pet.wingRight.rotation.z = -Math.abs(flap);
        if (pet.head) pet.head.rotation.y = Math.sin(t * 3.2) * 0.28;
      } else if (pet.kind === 'turtle' && pet.head) {
        pet.head.position.z = -0.32 + Math.sin(t * 2.2) * 0.03;
      }

      if (held.has(pet.prop)) continue;

      // 2. Keep pet gently upright when roaming freely
      const r = pet.prop.body.rotation();
      const curQ = new THREE.Quaternion(r.x, r.y, r.z, r.w);
      const desiredQ = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        pet.heading
      );
      const errQ = desiredQ.clone().multiply(curQ.invert());
      if (errQ.w < 0) {
        errQ.x = -errQ.x;
        errQ.y = -errQ.y;
        errQ.z = -errQ.z;
        errQ.w = -errQ.w;
      }
      const sinHalf = Math.hypot(errQ.x, errQ.y, errQ.z);
      if (sinHalf > 0.01) {
        const angle = 2 * Math.atan2(sinHalf, errQ.w);
        const av = pet.prop.body.angvel();
        const k = 4.5 * pet.prop.mass;
        const d = 1.2 * pet.prop.mass;
        pet.prop.body.applyTorqueImpulse(
          {
            x: ((errQ.x / sinHalf) * angle * k - av.x * d) * dt,
            y: ((errQ.y / sinHalf) * angle * k - av.y * d) * dt,
            z: ((errQ.z / sinHalf) * angle * k - av.z * d) * dt
          },
          true
        );
      }

      // 3. Cute periodic roaming hop / flutter / waddle inside their habitat!
      if (this.elapsed >= pet.nextActionTime) {
        const p = pet.prop.body.translation();
        const dx = pet.homePos.x - p.x;
        const dz = pet.homePos.z - p.z;
        const distFromHome = Math.hypot(dx, dz);

        if (distFromHome > pet.roamRadius) {
          // Turn back toward home area
          pet.heading = Math.atan2(-dx, -dz) + (Math.random() - 0.5) * 0.6;
        } else {
          pet.heading += (Math.random() - 0.5) * 1.8;
        }

        const fwdX = -Math.sin(pet.heading);
        const fwdZ = -Math.cos(pet.heading);
        const m = pet.prop.body.mass();

        if (pet.kind === 'cockatiel') {
          // Playful little flutter hop!
          pet.prop.body.applyImpulse({ x: fwdX * 1.6 * m, y: 3.4 * m, z: fwdZ * 1.6 * m }, true);
          pet.nextActionTime = this.elapsed + 1.6 + Math.random() * 2.2;
        } else if (pet.kind === 'dog') {
          // Energetic puppy hop!
          pet.prop.body.applyImpulse({ x: fwdX * 2.4 * m, y: 2.2 * m, z: fwdZ * 2.4 * m }, true);
          pet.nextActionTime = this.elapsed + 1.4 + Math.random() * 1.8;
        } else if (pet.kind === 'cat') {
          // Graceful little prowl!
          pet.prop.body.applyImpulse({ x: fwdX * 1.8 * m, y: 1.4 * m, z: fwdZ * 1.8 * m }, true);
          pet.nextActionTime = this.elapsed + 2.2 + Math.random() * 2.5;
        } else {
          // Slow adorable turtle waddle!
          pet.prop.body.applyImpulse({ x: fwdX * 0.9 * m, y: 0.4 * m, z: fwdZ * 0.9 * m }, true);
          pet.nextActionTime = this.elapsed + 2.6 + Math.random() * 2.4;
        }
      }
    }
  }

  private buildGiantGlasses(): void {
    // Giant 11m-wide Iconic 3D Sunglasses Monument on Island 1 Plaza (-8.5, 0, 14.5)!
    const gx = -8.5;
    const gz = 14.5;
    const rotY = 0.35;

    const group = new THREE.Group();
    group.position.set(gx, 0, gz);
    group.rotation.y = rotY;

    const frameMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.22,
      metalness: 0.45
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      roughness: 0.25,
      metalness: 0.72
    });
    const lensMat = new THREE.MeshStandardMaterial({
      color: '#06b6d4',
      emissive: '#0284c7',
      emissiveIntensity: 0.35,
      roughness: 0.08,
      metalness: 0.55,
      transparent: true,
      opacity: 0.62
    });

    // Left & Right Giant Aviator Frames + Tinted Reflective Lenses!
    for (const side of [-1, 1]) {
      const lx = side * 2.75;
      const ly = 2.35;

      const frameRing = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.28, 12, 32), frameMat);
      frameRing.position.set(lx, ly, 0);
      frameRing.castShadow = true;

      const goldRim = new THREE.Mesh(new THREE.TorusGeometry(1.82, 0.09, 8, 28), goldMat);
      goldRim.position.set(lx, ly, 0.08);

      const lens = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.14, 28), lensMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(lx, ly, 0);

      const glare = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 2.5, 0.18),
        new THREE.MeshStandardMaterial({
          color: '#ffffff',
          transparent: true,
          opacity: 0.42
        })
      );
      glare.position.set(lx - 0.55, ly + 0.15, 0.02);
      glare.rotation.z = -0.55;

      const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.45), goldMat);
      hinge.position.set(side * 4.85, 3.15, -0.15);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 7.6), frameMat);
      arm.position.set(side * 4.95, 2.35, -3.95);
      arm.rotation.x = -0.22;
      arm.castShadow = true;

      const earTip = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.45, 0.38), goldMat);
      earTip.position.set(side * 4.95, 0.72, -7.65);
      earTip.rotation.x = 0.28;

      group.add(frameRing, goldRim, lens, glare, hinge, arm, earTip);
    }

    // Double Metallic Gold Nose Bridge connecting both lenses!
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.4, 10), goldMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.set(0, 3.65, 0);
    const noseBridge = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.15, 8, 16, Math.PI), goldMat);
    noseBridge.position.set(0, 2.45, 0);
    group.add(topBar, noseBridge);

    this.scene.add(group);

    // Sittable Seat right on the Giant Glasses Bridge (C / tablet button)!
    this.seats.push({
      id: 'giant-glasses-seat',
      kind: 'stool',
      label: 'Óculos Gigante 🕶️',
      actionHint: 'Sentado nos Óculos Gigantes estilosos! | C ou Espaço: Descer',
      maxInteractDist: 4.5,
      dismountBoost: 5.5,
      getPose: (outPos, outQuat, outVel) => {
        outPos.set(gx, 3.35, gz);
        outQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
        outVel.set(0, 0, 0);
      }
    });
  }

  private spawnInitialProps(): void {
    // 1. Stackable Crate Pyramid in center-right plaza
    const crateCoords = [
      [3.2, 0.45, 2.2],
      [4.15, 0.45, 2.2],
      [5.1, 0.45, 2.2],
      [3.68, 1.32, 2.2],
      [4.62, 1.32, 2.2],
      [4.15, 2.19, 2.2]
    ];
    for (const [x, y, z] of crateCoords) {
      this.spawnProp('crate', x, y, z);
    }

    // 2. Basketballs near the basketball court
    this.spawnProp('basketball', -11.5, 0.5, -1.0);
    this.spawnProp('basketball', -12.8, 0.5, -0.3);
    this.spawnProp('basketball', -10.4, 0.5, -2.2);

    // 3. Bouncy Beach Balls
    this.spawnProp('ball', 0.5, 0.7, 2.0);
    this.spawnProp('ball', 8.8, 1.8, 3.5);

    // 4. Pizza boxes stacked outside Wobbly Pizza Shop
    this.spawnProp('pizza', -9.7, 1.12, -12.2);
    this.spawnProp('pizza', -9.7, 1.3, -12.2);
    this.spawnProp('pizza', -9.7, 1.48, -12.2);
    this.spawnProp('pizza', -8.8, 1.12, -12.2);

    // 5. Heavy Barrels near seesaw & plaza
    this.spawnProp('barrel', 7.4, 0.65, -6.5);
    this.spawnProp('barrel', -4.2, 0.65, 4.5);

    // 6. Giant Rubber Ducks!
    this.spawnProp('duck', -2.6, 0.6, 2.4);
    this.spawnProp('duck', 13.5, 2.4, 13.5);

    // 7. Bowling Pin Triangle (South-West plaza)
    const pinBaseX = -5.5;
    const pinBaseZ = 10.5;
    let row = 0;
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c <= r; c++) {
        const px = pinBaseX + (c - r * 0.5) * 0.62;
        const pz = pinBaseZ + r * 0.58;
        this.spawnProp('pin', px, 0.5, pz);
      }
      row++;
    }
    void row;

    // 8. Planks & Stools
    this.spawnProp('plank', 0.5, 0.4, -2.2);
    this.spawnProp('stool', -2.2, 0.4, -2.6);
  }

  public spawnRandomToyInFront(pos: THREE.Vector3, forward: THREE.Vector3, kind?: PropKind): GrabbableProp {
    const kinds: PropKind[] = [
      'crate',
      'ball',
      'basketball',
      'pizza',
      'barrel',
      'duck',
      'stool',
      'burger',
      'cake',
      'soda',
      'cockatiel',
      'dog',
      'cat',
      'turtle'
    ];
    const chosen = kind ?? kinds[Math.floor(Math.random() * kinds.length)];
    const spawnPos = pos
      .clone()
      .addScaledVector(forward, 2.4)
      .add(new THREE.Vector3(0, 1.4, 0));
    const prop = this.spawnProp(chosen, spawnPos.x, spawnPos.y, spawnPos.z);
    this.spawnConfetti(spawnPos, 10);
    this.audio.playGrab();
    return prop;
  }

  public resetProps(): void {
    // Keep original props reset to spawnPos and remove extra spawned ones beyond initial count?
    // Even cleaner: reset all existing props to their spawnPos!
    for (const prop of this.props) {
      prop.body.setTranslation(prop.spawnPos, true);
      prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      prop.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      prop.body.wakeUp();
    }
  }

  public spawnConfetti(origin: THREE.Vector3, count = 24): void {
    const colors = ['#ffd93b', '#ff595e', '#4cc9f0', '#2ec4b6', '#9b5de5', '#ff924c'];
    const geo = new THREE.BoxGeometry(0.14, 0.14, 0.04);

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: colors[i % colors.length],
        roughness: 0.4
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(origin);
      this.scene.add(mesh);

      const angle = Math.random() * Math.PI * 2;
      const speed = 2.5 + Math.random() * 4.5;
      this.confetti.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(angle) * speed,
          3.5 + Math.random() * 5.0,
          Math.sin(angle) * speed
        ),
        rotSpeed: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        life: 1.6 + Math.random() * 0.7
      });
    }
  }

  public update(
    dt: number,
    character: WobblyCharacter,
    swimUpHeld = false,
    diveDownHeld = false,
    rocketDownHeld = false
  ): void {
    this.elapsed += dt;

    // 1. Rotate kinematic sweeper bar
    this.spinnerAngle += dt * 1.45;
    const spinQuat = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      this.spinnerAngle
    );
    this.spinnerBody.setNextKinematicRotation({
      x: spinQuat.x,
      y: spinQuat.y,
      z: spinQuat.z,
      w: spinQuat.w
    });
    this.spinnerMesh.quaternion.copy(spinQuat);

    // Check if spinner smacks character hard -> comical ragdoll knockdown!
    const charPos = character.getPosition();
    const spinCenter = this.spinnerBody.translation();
    const dxS = charPos.x - spinCenter.x;
    const dzS = charPos.z - spinCenter.z;
    const distFromSpinner = Math.hypot(dxS, dzS);
    if (distFromSpinner < 3.7 && Math.abs(charPos.y - spinCenter.y) < 0.85) {
      // Check distance to rotating bar axis
      const barDir = new THREE.Vector3(Math.cos(this.spinnerAngle), 0, -Math.sin(this.spinnerAngle));
      const rel = new THREE.Vector3(dxS, 0, dzS);
      const along = rel.dot(barDir);
      const perpVec = rel.clone().addScaledVector(barDir, -along);
      if (
        Math.abs(along) < 3.6 &&
        perpVec.length() < 0.55 &&
        !character.isRagdolled &&
        !character.seatedOn
      ) {
        const tangent = new THREE.Vector3(-dzS, 0.45, dxS).normalize();
        const m = character.torsoBody.mass();
        character.triggerKnockdown(1.5);
        character.torsoBody.applyImpulse(
          { x: tangent.x * 8.5 * m, y: 5.5 * m, z: tangent.z * 8.5 * m },
          true
        );
      }
    }

    // 2. Sync Seesaw visual
    const sPos = this.seesawBody.translation();
    const sRot = this.seesawBody.rotation();
    this.seesawMesh.position.set(sPos.x, sPos.y, sPos.z);
    this.seesawMesh.quaternion.set(sRot.x, sRot.y, sRot.z, sRot.w);

    // 3. Trampoline bounce check for character
    if (!character.seatedOn) {
      const distTramp = Math.hypot(
        charPos.x - this.trampolineCenter.x,
        charPos.z - this.trampolineCenter.z
      );
      if (distTramp < this.trampolineRadius && charPos.y < 1.55 && charPos.y > 0.35) {
        const v = character.torsoBody.linvel();
        if (v.y < 3.0) {
          character.launchUpward(15.5);
        }
      }
    }

    // 4. Sync Grabbable Props + Trampoline + Hoop Score + Ocean Rescue
    for (const prop of this.props) {
      const p = prop.body.translation();
      const r = prop.body.rotation();
      prop.mesh.position.set(p.x, p.y, p.z);
      prop.mesh.quaternion.set(r.x, r.y, r.z, r.w);

      // Respawn prop if it somehow flew off the island into ocean
      if (p.y < -5.5) {
        prop.body.setTranslation(prop.spawnPos, true);
        prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }

      // Trampoline bounce for props too!
      const pDistTramp = Math.hypot(
        p.x - this.trampolineCenter.x,
        p.z - this.trampolineCenter.z
      );
      if (pDistTramp < this.trampolineRadius && p.y < 1.1 && p.y > 0.25) {
        const pv = prop.body.linvel();
        if (pv.y < 2.0) {
          prop.body.setLinvel({ x: pv.x, y: 12.5, z: pv.z }, true);
          this.audio.playBounce();
        }
      }

      // Basketball hoop score detection (any ball or duck or box falling through the hoop!)
      const distHoopXZ = Math.hypot(p.x - this.hoopCenter.x, p.z - this.hoopCenter.z);
      const pv = prop.body.linvel();
      if (
        distHoopXZ < this.hoopRadius &&
        Math.abs(p.y - (this.hoopCenter.y - 0.15)) < 0.42 &&
        pv.y < -0.5
      ) {
        const last = prop.lastScoredTime ?? -10;
        if (this.elapsed - last > 2.2) {
          prop.lastScoredTime = this.elapsed;
          this.hoopScore++;
          this.audio.playScore();
          this.spawnConfetti(this.hoopCenter.clone(), 28);
          this.onScoreChange?.(this.hoopScore, prop.label);
        }
      }
    }

    // 5. Ambient animations + Island 2 & 3 updates + Pets AI + dynamic shadow following
    this.updatePets(dt, character);
    if (this.secondIsland) {
      this.secondIsland.update(dt);
    }
    if (this.thirdIsland) {
      this.thirdIsland.update(dt);
    }
    if (this.beachZone) {
      this.beachZone.update(dt, character);
    }
    if (this.skyParkour) {
      this.skyParkour.update(dt, character);
    }
    if (this.deepPool) {
      this.isSwimmingInPool = this.deepPool.update(
        dt,
        character,
        this.props,
        swimUpHeld,
        diveDownHeld
      );
    }
    if (this.shoppingMall) {
      this.shoppingMall.update(dt, character, (amount) => {
        this.onCoinCollected?.(amount);
      });
    }
    if (this.dinoIsland) {
      this.dinoIsland.update(dt, character, this.props);
    }
    if (this.tribalIsland) {
      this.tribalIsland.update(dt, character);
    }
    if (this.egyptIsland) {
      this.egyptIsland.update(dt, character, (amount) => {
        this.onCoinCollected?.(amount);
      });
    }
    if (this.gardenMazeIsland) {
      this.gardenMazeIsland.update(dt, character, (amount) => {
        this.onCoinCollected?.(amount);
      });
    }
    if (this.miningCaveIsland) {
      this.miningCaveIsland.update(dt, character);
    }
    // 60s Day -> 60s Night cycle (120s full cycle, with smooth 6s sunset/sunrise transitions!)
    const cycleT = this.elapsed % 120;
    let nightFactor = 0;
    let sunsetFactor = 0;
    if (cycleT >= 54 && cycleT < 60) {
      // Sunset transition (54s..60s)
      const t = (cycleT - 54) / 6;
      nightFactor = t;
      sunsetFactor = Math.sin(t * Math.PI);
    } else if (cycleT >= 60 && cycleT < 114) {
      // Full starry night (60s..114s)
      nightFactor = 1;
    } else if (cycleT >= 114) {
      // Sunrise transition (114s..120s)
      const t = (cycleT - 114) / 6;
      nightFactor = 1 - t;
      sunsetFactor = Math.sin(t * Math.PI);
    }

    const nowNight = nightFactor > 0.55;
    if (nowNight !== this.isNight) {
      this.isNight = nowNight;
      this.onDayNightChange?.(nowNight);
    }

    if (this.hemiLight) {
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.85, 0.36, nightFactor);
    }
    if (this.sunLight) {
      this.sunLight.intensity = THREE.MathUtils.lerp(1.45, 0.55, nightFactor);
      const dayCol = new THREE.Color('#fff8e6');
      const sunsetCol = new THREE.Color('#ff8a4c');
      const moonCol = new THREE.Color('#93c5fd');
      this.sunLight.color.copy(dayCol).lerp(moonCol, nightFactor).lerp(sunsetCol, sunsetFactor * 0.75);
    }

    if (this.solarSystem) {
      this.solarSystem.setVerticalInputs(swimUpHeld, rocketDownHeld);
      this.solarSystem.update(dt, character, nightFactor, sunsetFactor);
    }
    if (this.churchBuilding) {
      this.churchBuilding.update(dt, character);
    }
    if (this.highwayChallenge) {
      this.highwayChallenge.update(dt, character);
    }
    if (this.mansionAndPorsche) {
      this.mansionAndPorsche.update(dt, character);
    }
    if (this.chocolateFactory) {
      this.chocolateFactory.update(dt);
    }
    if (this.beachParkIsland) {
      this.beachParkIsland.update(dt, character);
    }
    if (this.zooIsland) {
      this.zooIsland.update(dt);
    }
    if (this.schoolIsland) {
      this.schoolIsland.update(dt);
    }
    if (this.ziplineIsland) {
      this.ziplineIsland.update(dt);
    }
    if (this.cableCarIsland) {
      this.cableCarIsland.update(dt);
    }
    if (this.dinoParkIsland) {
      this.dinoParkIsland.update(dt);
    }
    if (this.airportIsland) {
      this.airportIsland.setVerticalInputs(swimUpHeld, rocketDownHeld);
      this.airportIsland.update(dt);
    }
    if (this.condoIsland) {
      this.condoIsland.update(dt);
    }
    if (this.worldCupStadium) {
      this.worldCupStadium.update(dt, character);
    }
    if (this.fishingLake) {
      this.fishingLake.update(dt, character);
    }
    if (this.specialtyShopsIsland) {
      this.specialtyShopsIsland.update(dt);
    }
    if (this.gasStation) {
      this.gasStation.update(dt);
    }
    if (this.raceTrackIsland) {
      this.raceTrackIsland.update(dt, character);
    }
    if (this.skyCockatielIsland) {
      this.skyCockatielIsland.update(dt);
    }
    if (this.skyBudgieIsland) {
      this.skyBudgieIsland.update(dt);
    }
    if (this.monsterIsland) {
      this.monsterIsland.update(dt, character);
    }
    if (this.meteorShower) {
      this.meteorShower.update(dt, character);
    }
    if (this.weatherSystem) {
      this.weatherSystem.update(dt, character);
    }
    if (this.petFollowers) {
      this.petFollowers.update(dt, character);
    }
    if (this.sunLight) {
      this.sunLight.position.set(charPos.x + 22, 34, charPos.z + 18);
      this.sunLight.target.position.set(charPos.x, 0, charPos.z);
    }
    if (this.playerFillLight) {
      this.playerFillLight.position.set(charPos.x, charPos.y + 2.8, charPos.z);
    }
    if (this.pizzaSign) {
      this.pizzaSign.rotation.y += dt * 0.9;
    }
    this.oceanMesh.position.y = -1.65 + Math.sin(this.elapsed * 1.4) * 0.08;
    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].position.x += dt * (0.35 + (i % 3) * 0.15);
      if (this.clouds[i].position.x > 750) {
        this.clouds[i].position.x = -42;
      }
    }

    // 6. Confetti particles
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.life -= dt;
      if (c.life <= 0) {
        this.scene.remove(c.mesh);
        this.confetti.splice(i, 1);
        continue;
      }
      c.vel.y -= 9.8 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.rotSpeed.x * dt;
      c.mesh.rotation.y += c.rotSpeed.y * dt;
      c.mesh.rotation.z += c.rotSpeed.z * dt;
      if (c.life < 0.4) {
        const s = c.life / 0.4;
        c.mesh.scale.setScalar(Math.max(0.01, s));
      }
    }
  }
}
