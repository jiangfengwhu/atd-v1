import { Check, Loader2, RotateCcw, RotateCw, ZoomIn } from 'lucide-react';
import * as React from 'react';
import Cropper, { type Area, type Point } from 'react-easy-crop';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { getCroppedImageFile } from '@/lib/image-crop';
import { cn } from '@/lib/utils';

const ASPECT_OPTIONS: Array<{ label: string; value: number }> = [
  { label: '1:1', value: 1 },
  { label: '4:3', value: 4 / 3 },
  { label: '3:4', value: 3 / 4 },
  { label: '16:9', value: 16 / 9 },
];

interface ImageCropDialogProps {
  open: boolean;
  imageSrc: string | null;
  mode?: 'post' | 'avatar' | 'banner';
  fileName?: string;
  onClose: () => void;
  onConfirm: (croppedFile: File) => void;
}

function getDefaultAspect(mode: 'post' | 'avatar' | 'banner'): number {
  if (mode === 'avatar') return 1;
  if (mode === 'banner') return 3;
  return 4 / 3;
}

export function ImageCropDialog({
  open,
  imageSrc,
  mode = 'post',
  fileName = 'image.png',
  onClose,
  onConfirm,
}: ImageCropDialogProps) {
  const [crop, setCrop] = React.useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = React.useState(1);
  const [rotation, setRotation] = React.useState(0);
  const [aspect, setAspect] = React.useState<number>(() =>
    getDefaultAspect(mode),
  );
  const [croppedAreaPixels, setCroppedAreaPixels] = React.useState<Area | null>(
    null,
  );
  const [processing, setProcessing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    void imageSrc;
    if (open) {
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      setRotation(0);
      setAspect(getDefaultAspect(mode));
      setCroppedAreaPixels(null);
      setError(null);
    }
  }, [open, mode, imageSrc]);

  const handleReset = () => {
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setRotation(0);
    setAspect(getDefaultAspect(mode));
  };

  const handleConfirm = async () => {
    if (!imageSrc) return;
    setProcessing(true);
    setError(null);
    try {
      const file = await getCroppedImageFile(
        imageSrc,
        croppedAreaPixels,
        rotation,
        fileName,
      );
      onConfirm(file);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '图片裁剪失败，请重试');
    } finally {
      setProcessing(false);
    }
  };

  const lockedAspect = mode === 'avatar' ? 1 : mode === 'banner' ? 3 : aspect;
  const dialogTitle =
    mode === 'avatar'
      ? '裁剪个人头像'
      : mode === 'banner'
        ? '裁剪主页封面'
        : '编辑与裁剪图片';
  const dialogDescription =
    mode === 'avatar'
      ? '拖拽与缩放调整头像构图，保存后自动压缩至 2MB 以内。'
      : mode === 'banner'
        ? '拖拽与缩放调整 3:1 横幅封面构图，保存后自动压缩至 2MB 以内。'
        : '支持拖拽构图、缩放、90° 旋转与常见比例切换。';

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{dialogTitle}</DialogTitle>
          <DialogDescription>{dialogDescription}</DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          <div className="relative h-72 sm:h-80 w-full overflow-hidden rounded-2xl bg-zinc-900">
            {imageSrc && (
              <Cropper
                image={imageSrc}
                crop={crop}
                zoom={zoom}
                rotation={rotation}
                aspect={lockedAspect}
                cropShape={mode === 'avatar' ? 'round' : 'rect'}
                showGrid={mode !== 'avatar'}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onRotationChange={setRotation}
                onCropComplete={(_, areaPixels) =>
                  setCroppedAreaPixels(areaPixels)
                }
              />
            )}
          </div>

          {mode === 'post' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-semibold text-ink-muted">
                比例
              </span>
              {ASPECT_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setAspect(opt.value)}
                  className={cn(
                    'rounded-full px-3 py-1 text-xs font-semibold transition',
                    Math.abs(aspect - opt.value) < 0.01
                      ? 'bg-accent text-accent-foreground'
                      : 'bg-surface-muted text-ink-secondary hover:bg-surface-muted/80 hover:text-ink-primary',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-3 rounded-2xl border border-line-subtle bg-surface-subtle p-3">
            <div className="flex items-center gap-3">
              <ZoomIn className="h-4 w-4 shrink-0 text-ink-muted" />
              <span className="text-xs font-medium text-ink-secondary">
                缩放
              </span>
              <input
                type="range"
                aria-label="缩放比例"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="flex-1 accent-accent"
              />
              <span className="w-10 text-right text-xs tabular-nums text-ink-muted">
                {zoom.toFixed(1)}x
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setRotation((r) => (r - 90) % 360)}
                  className="h-8 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  向左旋转
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="h-8 text-xs"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  向右旋转
                </Button>
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={handleReset}
                className="h-8 text-xs"
              >
                重置
              </Button>
            </div>
          </div>

          {error && <Banner variant="danger">{error}</Banner>}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              disabled={processing}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="gradient"
              onClick={handleConfirm}
              disabled={processing}
            >
              {processing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  处理中...
                </>
              ) : (
                <>
                  <Check className="h-4 w-4" />
                  确认裁剪
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
