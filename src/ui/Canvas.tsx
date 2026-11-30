import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Scene } from '../engine/scene';
import { SIZES } from '../engine/sizes';
import { sceneToSvg } from '../render/svg';
import { useEditor } from '../store/editor';
import { useScene, useUi } from './state';

export function Canvas() {
  const current = useEditor((s) => s.current);
  const imageUrls = useEditor((s) => s.imageUrls);
  const showGuides = useEditor((s) => s.showGuides);
  const fontError = useUi((s) => s.fontError);
  const scene = useScene(current);
  const boardRef = useRef<HTMLDivElement>(null);
  const [board, setBoard] = useState({ w: 800, h: 600 });

  useLayoutEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setBoard({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const size = current ? SIZES[current.sizeId] : SIZES.og;
  const ratio = size.width / size.height;
  const cardWidth = Math.max(160, Math.min(board.w - 48, (board.h - 72) * ratio));

  const imageHref = current?.image ? (imageUrls[current.image.blobId] ?? null) : null;
  const svg = useMemo(() => (scene ? sceneToSvg(scene, { imageHref, idPrefix: 'pv' }) : ''), [scene, imageHref]);

  useWarningAnnouncements(scene);

  return (
    <div ref={boardRef} className="pasteboard relative flex flex-1 items-center justify-center overflow-hidden p-6">
      <div className="flex flex-col items-center gap-3">
        <div
          className="card-frame relative shadow-[0_1px_2px_rgba(0,0,0,0.08),0_12px_32px_rgba(0,0,0,0.12)]"
          style={{ width: cardWidth, aspectRatio: `${size.width} / ${size.height}` }}
        >
          {fontError ? (
            <div role="alert" className="flex h-full items-center justify-center bg-white p-6 text-center text-sm text-err">
              {fontError}
            </div>
          ) : scene ? (
            <>
              <div className="card-svg" data-testid="card-preview" dangerouslySetInnerHTML={{ __html: svg }} />
              {showGuides && <Guides scene={scene} />}
            </>
          ) : (
            <div className="h-full w-full animate-pulse bg-white/70" aria-label="Loading fonts" role="status" />
          )}
        </div>
        <StatusLine scene={scene} />
        {showGuides && scene && <GuidesLegend scene={scene} />}
        <p className="max-w-xs text-center text-xs text-muted md:hidden">
          You can preview and export here. Editing needs a tablet or larger screen.
        </p>
      </div>
    </div>
  );
}

function StatusLine({ scene }: { scene: Scene | null }) {
  const current = useEditor((s) => s.current);
  if (!scene || !current) return <div className="h-6" />;
  const size = SIZES[current.sizeId];
  const warnings = scene.warnings.filter((w) => w.severity === 'warning');
  return (
    <div className="flex items-center gap-3 font-mono text-xs text-muted">
      <span data-testid="dimensions">
        {size.width} × {size.height} · {size.ratioLabel}
      </span>
      <span aria-hidden="true">·</span>
      {warnings.length === 0 ? (
        <span className="rounded bg-ok-bg px-1.5 py-0.5 text-ok-fg" data-testid="fit-status">
          All text fits
        </span>
      ) : (
        <a href="#checks" className="rounded bg-warn-bg px-1.5 py-0.5 text-warn-fg underline-offset-2 hover:underline" data-testid="fit-status">
          {warnings.length} check{warnings.length === 1 ? '' : 's'}
        </a>
      )}
    </div>
  );
}

function GuidesLegend({ scene }: { scene: Scene }) {
  const showCrop = scene.width / 1.91 < scene.height - 1;
  const item = (color: string, dashed: boolean, text: string) => (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-block h-0 w-4 border-t-2" style={{ borderColor: color, borderStyle: dashed ? 'dashed' : 'solid' }} />
      {text}
    </span>
  );
  return (
    <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] text-muted" aria-label="Guides legend">
      {item('#00B3FF', true, 'Safe margin + 12-col grid')}
      {item('#00B3FF', false, 'Text blocks')}
      {item('#F59E0B', true, 'Needs attention')}
      {showCrop && item('#FF3DCB', true, '1.91:1 link-preview crop')}
    </div>
  );
}

function useWarningAnnouncements(scene: Scene | null) {
  const count = scene?.warnings.filter((w) => w.severity === 'warning').length ?? null;
  const prev = useRef<number | null>(null);
  useEffect(() => {
    if (count === null) return;
    const before = prev.current;
    prev.current = count;
    if (before === null || before === count) return;
    const t = setTimeout(
      () => useUi.getState().announce(count === 0 ? 'All text fits.' : `${count} layout check${count === 1 ? '' : 's'} open.`),
      600,
    );
    return () => clearTimeout(t);
  }, [count]);
}

/** Overlay that is never exported: safe area, 12-column grid, text blocks, and the link-preview crop band. */
function Guides({ scene }: { scene: Scene }) {
  const { width: W, height: H, safeArea: s } = scene;
  const col = s.w / 12;
  const cropH = W / 1.91;
  const showCrop = cropH < H - 1;
  const stroke = Math.max(W, H) / 600;
  return (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox={`0 0 ${W} ${H}`}
      aria-hidden="true"
      data-testid="guides"
    >
      {Array.from({ length: 13 }, (_, i) => (
        <line key={i} x1={s.x + i * col} x2={s.x + i * col} y1={0} y2={H} stroke="#00B3FF" strokeOpacity={0.25} strokeWidth={stroke} />
      ))}
      <rect x={s.x} y={s.y} width={s.w} height={s.h} fill="none" stroke="#00B3FF" strokeWidth={stroke * 1.5} strokeDasharray={`${stroke * 6} ${stroke * 4}`} />
      {showCrop && (
        <rect x={0} y={(H - cropH) / 2} width={W} height={cropH} fill="none" stroke="#FF3DCB" strokeWidth={stroke * 1.5} strokeDasharray={`${stroke * 2} ${stroke * 3}`} />
      )}
      {scene.blocks.map((b) => (
        <rect
          key={b.field}
          x={b.bounds.x}
          y={b.bounds.y}
          width={Math.max(b.bounds.w, 1)}
          height={b.bounds.h}
          fill={b.ok ? 'rgba(0,179,255,0.06)' : 'rgba(245,158,11,0.12)'}
          stroke={b.ok ? '#00B3FF' : '#F59E0B'}
          strokeWidth={stroke * (b.ok ? 1 : 2.5)}
          strokeDasharray={b.ok ? undefined : `${stroke * 5} ${stroke * 3}`}
        />
      ))}
    </svg>
  );
}
