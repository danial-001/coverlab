import type { FaceId } from '../data/fonts';
import type { Paint } from '../data/themes';
import type { Field } from './design';

export type Rect = { x: number; y: number; w: number; h: number };

export type TextLine = { text: string; x: number; y: number };

export type SceneText = {
  kind: 'text';
  field: Field | null;
  face: FaceId;
  size: number;
  fill: string;
  anchor: 'start' | 'middle';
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
  x: number;
  y: number;
  w: number;
  h: number;
  clip: Rect & { rx: number };
};

export type SceneNode = SceneText | SceneRect | SceneImage;

export type WarningKind =
  | 'overflow-lines'
  | 'overflow-height'
  | 'word-too-long'
  | 'below-min'
  | 'code-too-wide'
  | 'contrast'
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
