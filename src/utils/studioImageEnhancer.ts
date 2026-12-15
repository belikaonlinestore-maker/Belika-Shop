import { removeBackground } from '@imgly/background-removal';

function trimTransparentPixels(bitmap: ImageBitmap): HTMLCanvasElement {
  const temp = document.createElement('canvas');
  temp.width = bitmap.width;
  temp.height = bitmap.height;
  const tCtx = temp.getContext('2d');
  if (!tCtx) return temp;
  tCtx.drawImage(bitmap, 0, 0);

  const { data, width, height } = tCtx.getImageData(0, 0, temp.width, temp.height);
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX + 10 || maxY <= minY + 10) return temp;

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const cropped = document.createElement('canvas');
  cropped.width = cropW;
  cropped.height = cropH;
  const cCtx = cropped.getContext('2d');
  if (cCtx) {
    cCtx.drawImage(temp, minX, minY, cropW, cropH, 0, 0, cropW, cropH);
  }
  return cropped;
}

async function fallbackColorPolishOnly(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      if (!iw || !ih) return resolve(dataUrl);
      const outW = 900;
      const outH = 1125;
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(dataUrl);

      const wallGrad = ctx.createLinearGradient(0, 0, 0, outH);
      wallGrad.addColorStop(0, '#E4DDD3');
      wallGrad.addColorStop(1, '#CFC5B8');
      ctx.fillStyle = wallGrad;
      ctx.fillRect(0, 0, outW, outH);

      const scale = Math.min((outW * 0.88) / iw, (outH * 0.88) / ih);
      const dw = Math.round(iw * scale);
      const dh = Math.round(ih * scale);
      const dx = Math.round((outW - dw) / 2);
      const dy = Math.round((outH - dh) / 2);

      ctx.save();
      ctx.filter = 'contrast(1.06) saturate(1.06) brightness(1.03)';
      ctx.drawImage(img, dx, dy, dw, dh);
      ctx.restore();
      resolve(canvas.toDataURL('image/webp', 0.92));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export async function polishProductToStudio(
  sourceDataUrl: string,
  options: { withPedestal?: boolean } = { withPedestal: true },
): Promise<string> {
  if (typeof document === 'undefined') return sourceDataUrl;

  try {
    const cutoutBlob = await removeBackground(sourceDataUrl, {
      model: 'isnet_fp16',
      output: { format: 'image/png', quality: 0.95 },
    });

    const rawBitmap = await createImageBitmap(cutoutBlob);
    const trimmedProduct = trimTransparentPixels(rawBitmap);
    if (typeof rawBitmap.close === 'function') rawBitmap.close();

    const W = 900;
    const H = 1125;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return sourceDataUrl;

    const wallGrad = ctx.createLinearGradient(0, 0, 0, H);
    wallGrad.addColorStop(0, '#E4DDD3');
    wallGrad.addColorStop(0.65, '#D7CEC1');
    wallGrad.addColorStop(1, '#C8BEB0');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, W, H);

    const spot = ctx.createRadialGradient(W * 0.5, H * 0.42, 90, W * 0.5, H * 0.45, W * 0.85);
    spot.addColorStop(0, 'rgba(255, 252, 246, 0.34)');
    spot.addColorStop(1, 'rgba(40, 34, 28, 0.12)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, W, H);

    const maxW = W * 0.78;
    const maxH = H * 0.65;
    const scale = Math.min(maxW / trimmedProduct.width, maxH / trimmedProduct.height);
    const drawW = Math.round(trimmedProduct.width * scale);
    const drawH = Math.round(trimmedProduct.height * scale);
    const drawX = Math.round((W - drawW) / 2);
    const baselineY = options.withPedestal ? Math.round(H * 0.77) : Math.round(H * 0.81);
    const drawY = baselineY - drawH;

    if (options.withPedestal) {
      const pedTopY = baselineY - 36;
      const pedFrontY = baselineY + 34;

      const topGrad = ctx.createLinearGradient(0, pedTopY, 0, pedFrontY);
      topGrad.addColorStop(0, '#DFD8CD');
      topGrad.addColorStop(1, '#ECE6DC');
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, pedTopY, W, pedFrontY - pedTopY);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
      ctx.fillRect(0, pedFrontY, W, 2);

      const frontGrad = ctx.createLinearGradient(0, pedFrontY + 2, 0, H);
      frontGrad.addColorStop(0, '#D3CBBF');
      frontGrad.addColorStop(1, '#BEB5A8');
      ctx.fillStyle = frontGrad;
      ctx.fillRect(0, pedFrontY + 2, W, H - pedFrontY);
    }

    ctx.save();
    ctx.filter = 'blur(24px)';
    ctx.fillStyle = 'rgba(32, 26, 20, 0.24)';
    ctx.beginPath();
    ctx.ellipse(W / 2, baselineY - 4, drawW * 0.44, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.filter = 'blur(8px)';
    ctx.fillStyle = 'rgba(20, 16, 12, 0.36)';
    ctx.beginPath();
    ctx.ellipse(W / 2, baselineY - 3, drawW * 0.35, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.filter = 'contrast(1.07) saturate(1.06) brightness(1.03)';
    ctx.drawImage(trimmedProduct, drawX, drawY, drawW, drawH);
    ctx.restore();

    return canvas.toDataURL('image/webp', 0.92);
  } catch {
    return fallbackColorPolishOnly(sourceDataUrl);
  }
}
