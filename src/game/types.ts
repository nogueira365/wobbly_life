import type RAPIER from '@dimforge/rapier3d-compat';
import type * as THREE from 'three';

export type PropKind =
  | 'crate'
  | 'ball'
  | 'basketball'
  | 'pizza'
  | 'barrel'
  | 'duck'
  | 'pin'
  | 'plank'
  | 'stool'
  | 'burger'
  | 'cake'
  | 'soda'
  | 'can'
  | 'pitball'
  | 'cockatiel'
  | 'dog'
  | 'cat'
  | 'turtle';

export interface GrabbableProp {
  id: number;
  label: string;
  kind: PropKind;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  mesh: THREE.Object3D;
  mass: number;
  spawnPos: { x: number; y: number; z: number };
  isBall?: boolean;
  lastScoredTime?: number;
}

export type IslandZone =
  | 'plaza'
  | 'bridge'
  | 'amusement'
  | 'petbridge'
  | 'petshop'
  | 'dinobridge'
  | 'dino'
  | 'tribalbridge'
  | 'tribal'
  | 'egyptbridge'
  | 'egypt'
  | 'gardenbridge'
  | 'garden'
  | 'minebridge'
  | 'mine'
  | 'schoolbridge'
  | 'school'
  | 'ziplinebridge'
  | 'zipline'
  | 'cablecarbridge'
  | 'cablecar'
  | 'beach'
  | 'pool'
  | 'mall'
  | 'mansion'
  | 'chocolate'
  | 'highway'
  | 'beachpark'
  | 'zoo'
  | 'dinopark'
  | 'airport'
  | 'condo'
  | 'stadium'
  | 'fishinglake'
  | 'shops'
  | 'gasstation'
  | 'racetrack'
  | 'skycockatiels'
  | 'skybudgies'
  | 'monsters'
  | 'space'
  | 'moon'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'neptune';

export interface ShopItem {
  id: string;
  label: string;
  price: number;
  pos: THREE.Vector3;
  kind: 'prop' | 'hat';
  propKinds?: PropKind[];
  hatId?: HatType;
}

export type SeatKind = 'swing' | 'carousel' | 'ferris' | 'seesaw' | 'slide' | 'stool' | 'rocket';

export interface RideSeat {
  id: string;
  kind: SeatKind;
  label: string;
  actionHint: string;
  maxInteractDist?: number;
  getPose: (outPos: THREE.Vector3, outQuat: THREE.Quaternion, outVel: THREE.Vector3) => void;
  onEnter?: (entryYaw: number) => void;
  onExit?: () => void;
  /** Returns true if the ride wants the character to auto-dismount (e.g. end of slide) */
  onControl?: (forward: number, right: number, sprint: boolean, dt: number) => boolean | void;
  dismountBoost?: number;
  disableSpaceExit?: boolean;
  isAvailable?: () => boolean;
}

export type HatType = 'none' | 'tophat' | 'chef' | 'crown' | 'propeller' | 'cap';

export interface CharacterColors {
  name: string;
  hex: string;
}

export const WOBBLY_COLORS: CharacterColors[] = [
  { name: 'Amarelo Clássico', hex: '#ffd93b' },
  { name: 'Coral', hex: '#ff595e' },
  { name: 'Azul Céu', hex: '#4cc9f0' },
  { name: 'Menta', hex: '#2ec4b6' },
  { name: 'Roxo', hex: '#9b5de5' },
  { name: 'Rosa Chiclete', hex: '#ff70a6' },
  { name: 'Laranja', hex: '#ff924c' },
  { name: 'Verde Limão', hex: '#8ac926' },
  { name: 'Branco Neve', hex: '#f8fafc' },
  { name: 'Grafite', hex: '#334155' },
  { name: 'Dourado', hex: '#f59e0b' },
  { name: 'Lavanda', hex: '#a78bfa' }
];

export const WOBBLY_HATS: { id: HatType; label: string }[] = [
  { id: 'none', label: '🚫 Nenhum' },
  { id: 'cap', label: '🧢 Boné' },
  { id: 'tophat', label: '🎩 Cartola' },
  { id: 'chef', label: '👨‍🍳 Chef' },
  { id: 'crown', label: '👑 Coroa' },
  { id: 'propeller', label: '🚁 Hélice' }
];
