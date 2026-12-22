import type { Area } from 'react-easy-crop';

export const MAX_IMAGE_EXPORT_BYTES = 2 * 1024 * 1024; // 2MB

export function formatImageSize(bytes: number): string {
  if (bytes >= 100 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))}KB`;
}

function createImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.addEventListener('load', () => resolve(img));
    img.addEventListener('error', (err) => reject(err));
    if (
      !url.startsWith('blob:') &&
      !url.startsWith('data:') &&
      !url.startsWith('/')
    ) {
      img.crossOrigin = 'anonymous';
    }
    img.src = url;
  });
}

function getRadianAngle(degreeValue: number): number {
  return (degreeValue * Math.PI) / 180;
}

function rotateSize(width: number, height: number, rotation: number) {
  const rotRad = getRadianAngle(rotation);
  return {
    width:
      Math.abs(Math.cos(rotRad) * width) + Math.abs(Math.sin(rotRad) * height),
    height:
      Math.abs(Math.sin(rotRad) * width) + Math.abs(Math.cos(rotRad) * height),
  };
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

async function exportCanvasWithinLimit(
  canvas: HTMLCanvasElement,
  fileName: string,
  options?: { preferPng?: boolean; maxBytes?: number },
): Promise<File> {
  const maxBytes = options?.maxBytes ?? MAX_IMAGE_EXPORT_BYTES;
  const preferPng = options?.preferPng ?? true;
  const baseName = fileName.replace(/\.[^.]+$/, '') || 'image';

  if (preferPng) {
    const pngBlob = await canvasToBlob(canvas, 'image/png');
    if (pngBlob && pngBlob.size <= maxBytes) {
      return new File([pngBlob], `${baseName}.png`, { type: 'image/png' });
    }
  }

  const targetWidth = canvas.width;
  const targetHeight = canvas.height;

  // Fill white background for JPEG export in case source had transparency
  const jpegCanvas = document.createElement('canvas');
  jpegCanvas.width = targetWidth;
  jpegCanvas.height = targetHeight;
  const jpegCtx = jpegCanvas.getContext('2d');
  if (jpegCtx) {
    jpegCtx.fillStyle = '#ffffff';
    jpegCtx.fillRect(0, 0, targetWidth, targetHeight);
    jpegCtx.drawImage(canvas, 0, 0);
  }
  const sourceForJpeg = jpegCtx ? jpegCanvas : canvas;

  for (const quality of [0.92, 0.82, 0.7, 0.56, 0.42]) {
    const blob = await canvasToBlob(sourceForJpeg, 'image/jpeg', quality);
    if (blob && blob.size <= maxBytes) {
      return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
    }
  }

  // Iteratively downscale to fit within maxBytes
  for (const scale of [0.75, 0.6, 0.45, 0.32, 0.22]) {
    const smallCanvas = document.createElement('canvas');
    smallCanvas.width = Math.max(1, Math.round(targetWidth * scale));
    smallCanvas.height = Math.max(1, Math.round(targetHeight * scale));
    const smallCtx = smallCanvas.getContext('2d');
    if (!smallCtx) continue;
    smallCtx.drawImage(
      sourceForJpeg,
      0,
      0,
      smallCanvas.width,
      smallCanvas.height,
    );

    for (const quality of [0.8, 0.66, 0.5]) {
      const scaledBlob = await canvasToBlob(smallCanvas, 'image/jpeg', quality);
      if (scaledBlob && scaledBlob.size <= maxBytes) {
        return new File([scaledBlob], `${baseName}.jpg`, {
          type: 'image/jpeg',
        });
      }
    }
  }

  throw new Error(
    '图片体积过大，自动压缩后仍超过 2MB，请选择更小的图片或尝试裁剪',
  );
}

export async function compressImageFile(
  file: File,
  maxBytes = MAX_IMAGE_EXPORT_BYTES,
): Promise<{ file: File; compressed: boolean }> {
  if (file.size <= maxBytes) {
    return { file, compressed: false };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await createImage(objectUrl);
    const width = Math.max(1, image.naturalWidth || image.width);
    const height = Math.max(1, image.naturalHeight || image.height);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('浏览器不支持 Canvas 2D 图片压缩');
    }

    ctx.drawImage(image, 0, 0, width, height);
    const mime = (file.type || '').toLowerCase();
    const preferPng = mime === 'image/png';
    const compressedFile = await exportCanvasWithinLimit(
      canvas,
      file.name || 'image.jpg',
      {
        preferPng,
        maxBytes,
      },
    );
    return { file: compressedFile, compressed: true };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function getCroppedImageFile(
  imageSrc: string,
  pixelCrop: Area | null,
  rotation = 0,
  fileName = 'cropped-image.jpg',
): Promise<File> {
  const image = await createImage(imageSrc);
  const rotRad = getRadianAngle(rotation);

  const { width: bBoxWidth, height: bBoxHeight } = rotateSize(
    image.naturalWidth || image.width,
    image.naturalHeight || image.height,
    rotation,
  );

  const stageCanvas = document.createElement('canvas');
  stageCanvas.width = Math.max(1, Math.round(bBoxWidth));
  stageCanvas.height = Math.max(1, Math.round(bBoxHeight));
  const stageCtx = stageCanvas.getContext('2d');
  if (!stageCtx) {
    throw new Error('浏览器不支持 Canvas 2D 编辑');
  }

  stageCtx.translate(stageCanvas.width / 2, stageCanvas.height / 2);
  stageCtx.rotate(rotRad);
  stageCtx.translate(-image.width / 2, -image.height / 2);
  stageCtx.drawImage(image, 0, 0);

  const crop = pixelCrop ?? {
    x: 0,
    y: 0,
    width: stageCanvas.width,
    height: stageCanvas.height,
  };

  const targetWidth = Math.max(1, Math.round(crop.width));
  const targetHeight = Math.max(1, Math.round(crop.height));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetWidth;
  outCanvas.height = targetHeight;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    throw new Error('无法创建输出画布');
  }

  outCtx.drawImage(
    stageCanvas,
    Math.round(crop.x),
    Math.round(crop.y),
    targetWidth,
    targetHeight,
    0,
    0,
    targetWidth,
    targetHeight,
  );

  return exportCanvasWithinLimit(outCanvas, fileName, {
    preferPng: true,
    maxBytes: MAX_IMAGE_EXPORT_BYTES,
  });
}
