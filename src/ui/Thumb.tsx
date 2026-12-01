import { memo, useMemo } from 'react';
import type { Design } from '../engine/design';
import { buildScene } from '../engine/layouts';
import { SIZES, type SizeId } from '../engine/sizes';
import { sceneToSvg } from '../render/svg';
import { cx } from './primitives';
import { usePictureHrefs, useUi } from './state';

let thumbCounter = 0;

/**
 * A live thumbnail of a design, rendered with the same engine and serializer
 * as the canvas (so thumbnails never disagree with the artwork).
 */
export const Thumb = memo(function Thumb({ design, sizeId, className }: { design: Design; sizeId?: SizeId; className?: string }) {
  const fonts = useUi((s) => s.fonts);
  const version = useUi((s) => s.fontsVersion);
  const { imageHref, logoHref } = usePictureHrefs(design);
  const size = SIZES[sizeId ?? design.sizeId];
  const prefix = useMemo(() => `t${++thumbCounter}`, []);
  const svg = useMemo(() => {
    if (!fonts) return '';
    return sceneToSvg(buildScene(sizeId ? { ...design, sizeId } : design, fonts.measurer), { imageHref, logoHref, idPrefix: prefix });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [design, sizeId, fonts, imageHref, logoHref, version, prefix]);
  return (
    <div
      className={cx('card-svg overflow-hidden rounded-md bg-sunken ring-1 ring-line', className)}
      style={{ aspectRatio: `${size.width} / ${size.height}` }}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
});
