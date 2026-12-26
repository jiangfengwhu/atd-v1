import {
  clampImageFocusValue,
  hasCustomImageFocus,
  imageFocusToObjectPosition,
  imageFocusToPercent,
  isDefaultImageFocus,
  normalizeImageFocus,
  type PostImageFocus,
  pointerRatioToImageFocus,
} from '@shared/image-focus';
import { Check, Crosshair, RotateCcw } from 'lucide-react';
import * as React from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

const KEYBOARD_STEP = 0.05;
const KEYBOARD_LARGE_STEP = 0.15;
const DEFAULT_FOCUS: PostImageFocus = { x: 0, y: 0 };

export interface ImageFocalPointDialogProps {
  open: boolean;
  imageSrc: string | null;
  imageAlt?: string;
  initialFocus?: PostImageFocus;
  onClose: () => void;
  onConfirm: (focus: PostImageFocus | undefined) => void;
}

export function ImageFocalPointDialog({
  open,
  imageSrc,
  imageAlt = '配图预览',
  initialFocus,
  onClose,
  onConfirm,
}: ImageFocalPointDialogProps) {
  const [focus, setFocus] = React.useState<PostImageFocus>(
    () => normalizeImageFocus(initialFocus) ?? DEFAULT_FOCUS,
  );
  const [dragging, setDragging] = React.useState(false);
  const stageRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    void imageSrc;
    if (open) {
      setFocus(normalizeImageFocus(initialFocus) ?? DEFAULT_FOCUS);
      setDragging(false);
    }
  }, [open, imageSrc, initialFocus]);

  const updateFocusFromClientPoint = React.useCallback(
    (clientX: number, clientY: number) => {
      const stage = stageRef.current;
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const ratioX = (clientX - rect.left) / rect.width;
      const ratioY = (clientY - rect.top) / rect.height;
      setFocus(pointerRatioToImageFocus(ratioX, ratioY));
    },
    [],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore environments where pointer capture is unavailable
    }
    updateFocusFromClientPoint(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.preventDefault();
    updateFocusFromClientPoint(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore environments where pointer capture is unavailable
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? KEYBOARD_LARGE_STEP : KEYBOARD_STEP;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setFocus((prev) => ({
        x: clampImageFocusValue(prev.x - step),
        y: prev.y,
      }));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setFocus((prev) => ({
        x: clampImageFocusValue(prev.x + step),
        y: prev.y,
      }));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setFocus((prev) => ({
        x: prev.x,
        y: clampImageFocusValue(prev.y + step),
      }));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setFocus((prev) => ({
        x: prev.x,
        y: clampImageFocusValue(prev.y - step),
      }));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setFocus(DEFAULT_FOCUS);
    }
  };

  const handleReset = () => {
    setFocus(DEFAULT_FOCUS);
  };

  const handleConfirm = () => {
    onConfirm(isDefaultImageFocus(focus) ? undefined : focus);
    onClose();
  };

  const { xPercent, yPercent } = imageFocusToPercent(focus);
  const objectPosition = imageFocusToObjectPosition(focus);
  const hasCustom = hasCustomImageFocus(focus);
  const coordAnnouncement = `水平 ${Math.round(xPercent)}%，垂直 ${Math.round(yPercent)}%`;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        data-testid="image-focal-point-dialog"
        className="max-w-2xl max-h-dvh-92 overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Crosshair
              className="h-4 w-4 text-accent-text"
              aria-hidden="true"
            />
            <span>设置缩略图焦点</span>
          </DialogTitle>
          <DialogDescription>
            点击或拖拽图片中的十字准星定位信息流缩略图展示中心（支持方向键微调）。原图与灯箱视图将完整保留，不会被裁剪。
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          {/* Interactive Focal Point Canvas */}
          <div className="flex min-h-[220px] items-center justify-center rounded-2xl border border-line-subtle bg-zinc-950/95 p-3">
            {imageSrc && (
              <div
                ref={stageRef}
                role="slider"
                tabIndex={0}
                data-testid="focal-point-stage"
                aria-label="缩略图焦点选择画布，点击、拖拽或使用方向键移动焦点，按 Home 键重置居中"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(xPercent)}
                aria-valuetext={coordAnnouncement}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onKeyDown={handleKeyDown}
                className={cn(
                  'relative inline-block max-w-full touch-none select-none overflow-hidden rounded-lg ring-1 ring-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  dragging ? 'cursor-grabbing' : 'cursor-crosshair',
                )}
              >
                <img
                  src={imageSrc}
                  alt={imageAlt}
                  draggable={false}
                  referrerPolicy="no-referrer"
                  className="pointer-events-none block max-h-[300px] max-w-full w-auto h-auto select-none"
                />

                {/* Subtle rule-of-thirds guide lines */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                >
                  <div className="absolute inset-x-0 top-1/3 h-px bg-white/15" />
                  <div className="absolute inset-x-0 top-2/3 h-px bg-white/15" />
                  <div className="absolute inset-y-0 left-1/3 w-px bg-white/15" />
                  <div className="absolute inset-y-0 left-2/3 w-px bg-white/15" />
                </div>

                {/* Crosshair Indicator */}
                <div
                  data-testid="focal-point-marker"
                  data-focus-x={focus.x}
                  data-focus-y={focus.y}
                  aria-hidden="true"
                  style={{
                    left: `${xPercent}%`,
                    top: `${yPercent}%`,
                  }}
                  className={cn(
                    'pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-transform',
                    dragging && 'scale-110',
                  )}
                >
                  <span className="relative flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-accent/35 shadow-[0_0_0_2px_rgba(0,0,0,0.65)] backdrop-blur-[1px]">
                    <span className="h-2 w-2 rounded-full bg-white shadow-sm" />
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Coordinate Status + Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line-subtle bg-surface-subtle px-3 py-2">
            <div
              data-testid="focal-point-readout"
              aria-live="polite"
              className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary"
            >
              <span className="font-semibold text-ink-primary">当前焦点：</span>
              <span className="tabular-nums">{coordAnnouncement}</span>
              <span className="text-[11px] text-ink-muted tabular-nums">
                ({focus.x.toFixed(2)}, {focus.y.toFixed(2)})
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              data-testid="focal-point-reset-btn"
              onClick={handleReset}
              disabled={!hasCustom}
              className="h-7 gap-1 px-2.5 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              重置居中
            </Button>
          </div>

          {/* Multi-Aspect Live Thumbnail Previews */}
          {imageSrc && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-ink-secondary">
                多比例缩略图实时预览
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <span className="block text-[11px] text-ink-muted">
                    信息流单图 (16:10)
                  </span>
                  <div className="aspect-[16/10] w-full overflow-hidden rounded-xl border border-line-subtle bg-surface-muted">
                    <img
                      src={imageSrc}
                      alt="单图横幅裁切预览"
                      data-testid="focal-preview-banner"
                      referrerPolicy="no-referrer"
                      style={{ objectPosition }}
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <span className="block text-[11px] text-ink-muted">
                    多图网格 (4:3)
                  </span>
                  <div className="aspect-[4/3] w-full overflow-hidden rounded-xl border border-line-subtle bg-surface-muted">
                    <img
                      src={imageSrc}
                      alt="多图网格裁切预览"
                      data-testid="focal-preview-grid"
                      referrerPolicy="no-referrer"
                      style={{ objectPosition }}
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <span className="block text-[11px] text-ink-muted">
                    方形引用 (1:1)
                  </span>
                  <div className="aspect-square max-h-28 w-full overflow-hidden rounded-xl border border-line-subtle bg-surface-muted sm:max-h-none">
                    <img
                      src={imageSrc}
                      alt="方形缩略图裁切预览"
                      data-testid="focal-preview-square"
                      referrerPolicy="no-referrer"
                      style={{ objectPosition }}
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              data-testid="focal-point-cancel-btn"
              onClick={onClose}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="gradient"
              data-testid="focal-point-confirm-btn"
              onClick={handleConfirm}
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              确认焦点
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
