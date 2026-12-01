import { describe, expect, it } from 'vitest';
import { FONT_PAIR_IDS } from '../../data/fonts';
import { SAMPLES } from '../../data/samples';
import { EMPTY_CONTENT, LAYOUT_IDS } from '../design';
import { buildScene } from '../layouts';
import { SIZE_IDS } from '../sizes';
import type { SceneText } from '../scene';
import { makeDesign, realMeasurer } from './helpers';

/**
 * The core promise: text is never silently clipped. For every layout × size ×
 * font pairing × sample content (plus stress content), each text block either
 * stays inside the card's safe area or a warning names that field.
 */
const m = realMeasurer();

const STRESS = {
  eyebrow: 'An unusually long eyebrow label that keeps going',
  title: 'This title is deliberately far too long for any reasonable cover image layout, it just keeps going and going and going well past the point of good taste',
  subtitle: 'And the subtitle is just as verbose, adding several more clauses than anyone would ever want to read on a small social card in a busy feed',
  author: 'A very long author and brand line · example.com',
  code: Array.from({ length: 24 }, (_, i) => `const value${i} = compute(${i}, options);`).join('\n'),
  number: '1,234,567,890',
  numberLabel: 'a label that is much longer than a label should ever be in a big number card',
  tags: Array.from({ length: 14 }, (_, i) => `Tag number ${i}`).join(', '),
  leftLabel: 'A first label that is far too long for a panel',
  left: 'The first side keeps going with many more words than a comparison panel could ever hold at a readable size, repeated. '.repeat(3),
  rightLabel: 'Second',
  right: 'Short.',
  items: Array.from({ length: 9 }, (_, i) => `Checklist item ${i} with a fairly long description that wraps onto more lines`).join('\n'),
  stats: Array.from({ length: 6 }, (_, i) => `${i}00,000,000 | a long stat label that needs several lines to show`).join('\n'),
};

/** Latin Extended, Cyrillic, Greek, and Vietnamese text, plus characters no bundled font has. */
const UNICODE = {
  ...EMPTY_CONTENT,
  eyebrow: 'Łódź · Привет · Ελλάδα',
  title: 'Größenänderung ohne Überlauf — Тест на кириллице',
  subtitle: 'Tiếng Việt có dấu và ελληνικά γράμματα',
  author: 'Zoë Ørsted',
  code: 'const naïve = "ça va";',
  number: '№ 42',
  numberLabel: 'дизайн',
  tags: 'Ünïcödé, Кириллица, Ελληνικά',
  leftLabel: 'Før',
  left: 'Ärger mit Größen',
  rightLabel: 'Après',
  right: 'Ça marche',
  items: 'Première\nВторой\nΤρίτο',
  stats: '42 | ключей\n7 | κλειδιά',
};

const contents = [...SAMPLES.map((s) => s.content), { ...EMPTY_CONTENT, ...STRESS }, UNICODE];

describe('invariant: text is never silently clipped', () => {
  for (const layoutId of LAYOUT_IDS) {
    for (const sizeId of SIZE_IDS) {
      it(`${layoutId} @ ${sizeId}`, () => {
        for (const fontPairId of FONT_PAIR_IDS) {
          for (const content of contents) {
            const scene = buildScene(makeDesign({ layoutId, sizeId, fontPairId, content }), m);
            const safe = scene.safeArea;
            const texts = scene.nodes.filter((n): n is SceneText => n.kind === 'text' && n.field !== null);
            for (const t of texts) {
              const warned = scene.warnings.some(
                (w) => (w.field === t.field && w.kind !== 'contrast' && w.kind !== 'below-min') || w.kind === 'overflow-height',
              );
              const b = t.bounds;
              const inside =
                b.x >= safe.x - 1 &&
                b.x + b.w <= safe.x + safe.w + 1 &&
                b.y >= safe.y - 1 &&
                b.y + b.h <= safe.y + safe.h + 1;
              if (!inside) {
                expect(
                  warned,
                  `${t.field} escapes the safe area without a warning (${layoutId}/${sizeId}/${fontPairId}): ${JSON.stringify(b)}`,
                ).toBe(true);
              }
            }
          }
        }
      });
    }
  }

  it('every sample renders without fit warnings at its own size', () => {
    for (const s of SAMPLES) {
      const scene = buildScene({ ...s, id: 's', createdAt: 0, updatedAt: 0 }, m);
      const fitWarnings = scene.warnings.filter((w) => w.severity === 'warning');
      expect(fitWarnings, s.name).toEqual([]);
    }
  });
});
