import { loadCorsSafeImage } from "../../../utils/imageHelper";

export async function cropDataUrlByBox2d(
  dataUrl: string,
  box2d?: [number, number, number, number],
): Promise<string> {
  if (!box2d || box2d.length !== 4 || typeof document === "undefined") return dataUrl;
  const [ymin, xmin, ymax, xmax] = box2d;
  if (ymax <= ymin + 20 || xmax <= xmin + 20) return dataUrl;
  const loaded = await loadCorsSafeImage(dataUrl);
  if (!loaded) return dataUrl;
  try {
    const { img } = loaded;
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) return dataUrl;
    const padY = Math.round((ymax - ymin) * 0.06);
    const padX = Math.round((xmax - xmin) * 0.06);
    const top = Math.max(0, Math.floor(((ymin - padY) / 1000) * h));
    const left = Math.max(0, Math.floor(((xmin - padX) / 1000) * w));
    const bottom = Math.min(h, Math.ceil(((ymax + padY) / 1000) * h));
    const right = Math.min(w, Math.ceil(((xmax + padX) / 1000) * w));
    const cropW = Math.max(32, right - left);
    const cropH = Math.max(32, bottom - top);
    const canvas = document.createElement("canvas");
    canvas.width = cropW;
    canvas.height = cropH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return dataUrl;
    ctx.drawImage(img, left, top, cropW, cropH, 0, 0, cropW, cropH);
    return canvas.toDataURL("image/webp", 0.88);
  } catch {
    return dataUrl;
  } finally {
    loaded.release();
  }
}

export async function computePhotoFingerprint(dataUrl: string): Promise<string> {
  if (typeof document === "undefined") return dataUrl.slice(-64);
  const loaded = await loadCorsSafeImage(dataUrl);
  if (!loaded) return dataUrl.slice(-64);
  try {
    const { img } = loaded;
    const w = img.naturalWidth || img.width || 64;
    const h = img.naturalHeight || img.height || 64;
    const sx = Math.floor(w * 0.1);
    const sy = Math.floor(h * 0.1);
    const sw = Math.max(16, Math.floor(w * 0.8));
    const sh = Math.max(16, Math.floor(h * 0.8));
    const canvas = document.createElement("canvas");
    canvas.width = 9;
    canvas.height = 8;
    const ctx = canvas.getContext("2d");
    if (!ctx) return dataUrl.slice(-64);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, 9, 8);
    const px = ctx.getImageData(0, 0, 9, 8).data;
    let bits = "";
    for (let y = 0; y < 8; y += 1) {
      for (let x = 0; x < 8; x += 1) {
        const i1 = (y * 9 + x) * 4;
        const i2 = (y * 9 + x + 1) * 4;
        bits +=
          px[i1] * 0.3 + px[i1 + 1] * 0.59 + px[i1 + 2] * 0.11 >
          px[i2] * 0.3 + px[i2 + 1] * 0.59 + px[i2 + 2] * 0.11
            ? "1"
            : "0";
      }
    }
    return bits;
  } catch {
    return dataUrl.slice(-64);
  } finally {
    loaded.release();
  }
}

export function hammingDistance(a: string, b: string): number {
  if (a.length !== b.length) return 999;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) diff += 1;
  return diff;
}

export async function transformUploadedPhoto(
  srcUrl: string,
  mode: "rotate" | "crop34" | "studio",
): Promise<{ full: string; thumbnail: string } | null> {
  if (typeof document === "undefined") return null;
  const loaded = await loadCorsSafeImage(srcUrl);
  if (!loaded) return null;
  try {
    const { img } = loaded;
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    if (!natW || !natH) return null;

    let outW = natW;
    let outH = natH;
    const fullCanvas = document.createElement("canvas");
    const ctx = fullCanvas.getContext("2d");
    if (!ctx) return null;

    if (mode === "rotate") {
      outW = natH;
      outH = natW;
      const scale = Math.min(1, 1100 / Math.max(outW, outH));
      fullCanvas.width = Math.max(1, Math.round(outW * scale));
      fullCanvas.height = Math.max(1, Math.round(outH * scale));
      ctx.save();
      ctx.translate(fullCanvas.width / 2, fullCanvas.height / 2);
      ctx.rotate(Math.PI / 2);
      ctx.drawImage(
        img,
        -fullCanvas.height / 2,
        -fullCanvas.width / 2,
        fullCanvas.height,
        fullCanvas.width,
      );
      ctx.restore();
    } else if (mode === "crop34") {
      const targetRatio = 3 / 4;
      const srcRatio = natW / natH;
      let sx = 0;
      let sy = 0;
      let sw = natW;
      let sh = natH;
      if (srcRatio > targetRatio) {
        sw = Math.round(natH * targetRatio);
        sx = Math.round((natW - sw) / 2);
      } else if (srcRatio < targetRatio) {
        sh = Math.round(natW / targetRatio);
        sy = Math.round((natH - sh) / 2);
      }
      const scale = Math.min(1, 900 / sw);
      fullCanvas.width = Math.max(1, Math.round(sw * scale));
      fullCanvas.height = Math.max(1, Math.round(sh * scale));
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, fullCanvas.width, fullCanvas.height);
    } else {
      // 'studio': editorial 3:4 warm studio canvas frame + crisp tone polish
      const targetW = 900;
      const targetH = 1200;
      fullCanvas.width = targetW;
      fullCanvas.height = targetH;
      ctx.fillStyle = "#FAF8F5";
      ctx.fillRect(0, 0, targetW, targetH);
      const pad = 28;
      const innerW = targetW - pad * 2;
      const innerH = targetH - pad * 2;
      const srcRatio = natW / natH;
      const innerRatio = innerW / innerH;
      let sx = 0;
      let sy = 0;
      let sw = natW;
      let sh = natH;
      if (srcRatio > innerRatio) {
        sw = Math.round(natH * innerRatio);
        sx = Math.round((natW - sw) / 2);
      } else if (srcRatio < innerRatio) {
        sh = Math.round(natW / innerRatio);
        sy = Math.round((natH - sh) / 2);
      }
      ctx.save();
      ctx.filter = "brightness(1.04) contrast(1.06) saturate(1.05)";
      ctx.drawImage(img, sx, sy, sw, sh, pad, pad, innerW, innerH);
      ctx.restore();
      ctx.strokeStyle = "#E8E2D9";
      ctx.lineWidth = 2;
      ctx.strokeRect(pad, pad, innerW, innerH);
    }

    const full = fullCanvas.toDataURL("image/webp", 0.86);
    const thumbScale = Math.min(1, 380 / fullCanvas.width);
    const thumbCanvas = document.createElement("canvas");
    thumbCanvas.width = Math.max(1, Math.round(fullCanvas.width * thumbScale));
    thumbCanvas.height = Math.max(1, Math.round(fullCanvas.height * thumbScale));
    const tCtx = thumbCanvas.getContext("2d");
    tCtx?.drawImage(fullCanvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
    const thumbnail = thumbCanvas.toDataURL("image/webp", 0.78);
    return { full, thumbnail };
  } catch {
    return null;
  } finally {
    loaded.release();
  }
}
