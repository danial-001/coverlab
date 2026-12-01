import type { FaceId } from '../data/fonts.js';
import type { Paint } from '../data/themes.js';
import type { Field } from './design.js';

export type Rect = { x: number; y: number; w: number; h: number };

export type TextLine = { text: string; x: number; y: number };

export type SceneText = {
  kind: 'text';
  field: Field | null;
  face: FaceId;
  size: number;
  fill: string;
  anchor: 'start' | 'middle' | 'end';
  /** Letter spacing in em. */
  tracking: number;
  lines: TextLine[];
  bounds: Rect;
  preserveSpace?: boolean;
};

export type SceneRect = {
  kind: 'rect';
  x: number;
  y: number;
  w: number;
  h: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  rx?: number;
  opacity?: number;
};

export type SceneImage = {
  kind: 'image';
  /** Which picture: the design image or the brand logo. */
  src: 'image' | 'logo';
  x: number;
  y: number;
  w: number;
  h: number;
  clip: Rect & { rx: number };
};

export type ScenePath = {
  kind: 'path';
  d: string;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
};

/** A soft radial glow (decor): colour at the centre fading to transparent at r. */
export type SceneGlow = {
  kind: 'glow';
  cx: number;
  cy: number;
  r: number;
  color: string;
  opacity: number;
};

export type SceneNode = SceneText | SceneRect | SceneImage | ScenePath | SceneGlow;

export type WarningKind =
  | 'overflow-lines'
  | 'overflow-height'
  | 'word-too-long'
  | 'below-min'
  | 'code-too-wide'
  | 'contrast'
  | 'missing-glyph'
  | 'font-missing'
  | 'image-missing';

export type Warning = {
  id: string;
  field: Field | null;
  kind: WarningKind;
  severity: 'warning' | 'info';
  message: string;
  fix: string;
};

export type BlockReport = {
  field: Field;
  label: string;
  bounds: Rect;
  size: number;
  lines: number;
  ok: boolean;
};

export type Scene = {
  width: number;
  height: number;
  background: Paint;
  nodes: SceneNode[];
  warnings: Warning[];
  blocks: BlockReport[];
  /** Safe area (padding box) for the guides overlay. */
  safeArea: Rect;
  ariaLabel: string;
};
