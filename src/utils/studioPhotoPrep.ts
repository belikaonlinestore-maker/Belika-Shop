export type StudioBackdropPreset = 'white' | 'ivory' | 'stone' | 'editorial';

export interface StudioPrepOptions {
  backdrop: StudioBackdropPreset;
  removeBackground: boolean;
  addLookbookOverlay?: boolean;
  title?: string;
  subtitle?: string;
  priceEtb?: number;
  colors?: Array<{ name: string; hex: string }>;
}

const BACKDROP_PALETTES: Record<
  StudioBackdropPreset,
  { top: string; bottom: string; ink: string; muted: string; badgeBg: string }
> = {
  white: {
    top: '#FFFFFF',
    bottom: '#F7F7F5',
    ink: '#0B0B0A',
    muted: '#666664',
    badgeBg: '#FFFFFF',
  },
  ivory: {
    top: '#FAF8F3',
    bottom: '#EFEAE0',
    ink: '#0B0B0A',
    muted: '#6A6258',
    badgeBg: '#FAF8F3',
  },
  stone: {
    top: '#F0EFEA',
    bottom: '#E2E0D9',
    ink: '#0B0B0A',
    muted: '#5A5852',
    badgeBg: '#F4F3EF',
  },
  editorial: {
    top: '#EAE6DF',
    bottom: '#D9D2C7',
    ink: '#0B0B0A',
    muted: '#4D4841',
    badgeBg: '#FFFFFF',
  },
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load product image for studio prep.'));
    img.src = src;
  });
}

function colorDistSq(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
}

/**
 * Conservative outer-border background removal:
 * Only strips connected outer background pixels similar to border seeds while strictly
 * protecting the central garment box & high-gradient fabric edges so the garment itself
 * stays 100% intact.
 */
function buildCleanSubjectCutout(img: HTMLImageElement): HTMLCanvasElement {
  const maxDim = 900;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(24, Math.round(img.width * scale));
  const h = Math.max(24, Math.round(img.height * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  if (!ctx) return work;

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const total = w * h;

  const lum = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    const o = i * 4;
    lum[i] = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
  }

  const grad = new Float32Array(total);
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const idx = y * w + x;
      const gx =
        -lum[idx - w - 1] +
        lum[idx - w + 1] -
        2 * lum[idx - 1] +
        2 * lum[idx + 1] -
        lum[idx + w - 1] +
        lum[idx + w + 1];
      const gy =
        -lum[idx - w - 1] -
        2 * lum[idx - w] -
        lum[idx - w + 1] +
        lum[idx + w - 1] +
        2 * lum[idx + w] +
        lum[idx + w + 1];
      grad[idx] = Math.hypot(gx, gy);
    }
  }

  // Sample outer corners & borders only
  const seeds: Array<[number, number, number]> = [];
  const stepX = Math.max(1, Math.floor(w / 18));
  const stepY = Math.max(1, Math.floor(h / 18));
  const addSeed = (x: number, y: number) => {
    const o = (y * w + x) * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    if (!seeds.some((s) => colorDistSq(s[0], s[1], s[2], r, g, b) < 180)) {
      seeds.push([r, g, b]);
    }
  };
  for (let x = 0; x < w; x += stepX) {
    addSeed(x, 0);
    addSeed(x, h - 1);
  }
  for (let y = 0; y < h; y += stepY) {
    addSeed(0, y);
    addSeed(w - 1, y);
  }

  const matchesSeed = (idx: number, maxSq: number) => {
    const o = idx * 4;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    for (let i = 0; i < seeds.length; i += 1) {
      if (colorDistSq(r, g, b, seeds[i][0], seeds[i][1], seeds[i][2]) <= maxSq) return true;
    }
    return false;
  };

  const isBg = new Uint8Array(total);
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  for (let x = 0; x < w; x += 1) {
    for (const idx of [x, (h - 1) * w + x]) {
      if (!visited[idx]) {
        visited[idx] = 1;
        isBg[idx] = 1;
        queue[tail++] = idx;
      }
    }
  }
  for (let y = 0; y < h; y += 1) {
    for (const idx of [y * w, y * w + (w - 1)]) {
      if (!visited[idx]) {
        visited[idx] = 1;
        isBg[idx] = 1;
        queue[tail++] = idx;
      }
    }
  }

  // Strict center garment zone — much tighter thresholds inside to protect fabric & silhouettes
  const coreL = Math.floor(w * 0.24);
  const coreR = Math.ceil(w * 0.76);
  const coreT = Math.floor(h * 0.14);
  const coreB = Math.ceil(h * 0.88);

  while (head < tail) {
    const curr = queue[head++];
    const cx = curr % w;
    const cy = Math.floor(curr / w);
    const co = curr * 4;
    const cr = data[co];
    const cg = data[co + 1];
    const cb = data[co + 2];

    for (let d = 0; d < 4; d += 1) {
      const nx = d === 0 ? cx - 1 : d === 1 ? cx + 1 : cx;
      const ny = d === 2 ? cy - 1 : d === 3 ? cy + 1 : cy;
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
      const nIdx = ny * w + nx;
      if (visited[nIdx]) continue;
      visited[nIdx] = 1;

      const inCore = nx >= coreL && nx <= coreR && ny >= coreT && ny <= coreB;
      if (grad[nIdx] > (inCore ? 26 : 52)) continue;

      const no = nIdx * 4;
      const stepDiff = colorDistSq(cr, cg, cb, data[no], data[no + 1], data[no + 2]);
      if (stepDiff <= (inCore ? 190 : 460) && matchesSeed(nIdx, inCore ? 340 : 880)) {
        isBg[nIdx] = 1;
        queue[tail++] = nIdx;
      }
    }
  }

  let fgCount = 0;
  for (let i = 0; i < total; i += 1) {
    if (!isBg[i]) fgCount += 1;
  }

  // Safety guard: if background flood removed too much (< 18% left), keep original untouched
  if (fgCount < total * 0.18 || fgCount > total * 0.98) {
    return work;
  }

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = y * w + x;
      let alpha = isBg[idx] ? 0 : 255;
      if (x > 0 && x < w - 1 && y > 0 && y < h - 1) {
        let bgN = 0;
        if (isBg[idx - 1]) bgN += 1;
        if (isBg[idx + 1]) bgN += 1;
        if (isBg[idx - w]) bgN += 1;
        if (isBg[idx + w]) bgN += 1;
        if (!isBg[idx] && bgN > 0) alpha = Math.max(120, 255 - bgN * 32);
      }
      data[idx * 4 + 3] = alpha;
      if (alpha > 40) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  if (maxX <= minX || maxY <= minY) return work;

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const trimmed = document.createElement('canvas');
  trimmed.width = cropW;
  trimmed.height = cropH;
  const tCtx = trimmed.getContext('2d');
  if (!tCtx) return work;
  tCtx.drawImage(work, minX, minY, cropW, cropH, 0, 0, cropW, cropH);
  return trimmed;
}

export async function generateStudioProductPhoto(
  sourceDataUrl: string,
  options: StudioPrepOptions,
): Promise<string> {
  const img = await loadImage(sourceDataUrl);
  const palette = BACKDROP_PALETTES[options.backdrop];

  const outW = 900;
  const outH = 1125; // 4:5 boutique fashion portrait
  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceDataUrl;

  const bgGrad = ctx.createLinearGradient(0, 0, 0, outH);
  bgGrad.addColorStop(0, palette.top);
  bgGrad.addColorStop(1, palette.bottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, outW, outH);

  const glow = ctx.createRadialGradient(outW / 2, outH * 0.42, 40, outW / 2, outH * 0.42, outW * 0.62);
  glow.addColorStop(0, 'rgba(255,255,255,0.65)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, outW, outH);

  const subjectCanvas = options.removeBackground ? buildCleanSubjectCutout(img) : null;
  const drawSrc = subjectCanvas || img;
  const srcW = subjectCanvas ? subjectCanvas.width : img.width;
  const srcH = subjectCanvas ? subjectCanvas.height : img.height;

  const topReserve = options.addLookbookOverlay ? 92 : 56;
  const bottomReserve = options.addLookbookOverlay ? 190 : 76;
  const availW = outW - 88;
  const availH = outH - topReserve - bottomReserve;
  const fitScale = Math.min(availW / srcW, availH / srcH);
  const drawW = Math.round(srcW * fitScale);
  const drawH = Math.round(srcH * fitScale);
  const drawX = Math.round((outW - drawW) / 2);
  const drawY = Math.round(topReserve + (availH - drawH) / 2);

  // Realistic soft floor contact shadow underneath the garment
  ctx.save();
  const shadowY = drawY + drawH - 8;
  const shadowGrad = ctx.createRadialGradient(
    outW / 2,
    shadowY,
    drawW * 0.08,
    outW / 2,
    shadowY,
    drawW * 0.48,
  );
  shadowGrad.addColorStop(0, 'rgba(17,17,17,0.22)');
  shadowGrad.addColorStop(0.5, 'rgba(17,17,17,0.08)');
  shadowGrad.addColorStop(1, 'rgba(17,17,17,0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(outW / 2, shadowY, drawW * 0.48, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  if (!options.removeBackground) {
    ctx.shadowColor = 'rgba(17,17,17,0.16)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
  }
  ctx.drawImage(drawSrc, drawX, drawY, drawW, drawH);
  ctx.restore();

  if (options.addLookbookOverlay) {
    ctx.fillStyle = palette.muted;
    ctx.font = '700 18px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('BELIKA STUDIO · ADDIS ABABA', 48, 52);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#C5A059';
    ctx.fillText('NEW LOOKBOOK', outW - 48, 52);

    const barY = outH - 164;
    ctx.fillStyle = 'rgba(11, 11, 10, 0.94)';
    ctx.fillRect(42, barY, outW - 84, 120);
    ctx.strokeStyle = 'rgba(197, 160, 89, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(42, barY, outW - 84, 120);

    const titleText = (options.title?.trim() || 'Belika Boutique Selection').slice(0, 38);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 28px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(titleText, 68, barY + 48);

    const sub = (options.subtitle?.trim() || 'Original Product · Authentic Stock').slice(0, 48);
    ctx.fillStyle = '#C5C2BA';
    ctx.font = '500 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(sub, 68, barY + 84);

    if (options.priceEtb && options.priceEtb > 0) {
      ctx.fillStyle = '#C5A059';
      ctx.font = '800 26px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`ETB ${options.priceEtb.toLocaleString('en-US')}`, outW - 68, barY + 48);
    }

    if (options.colors?.length) {
      let cx = outW - 68;
      for (let i = Math.min(4, options.colors.length) - 1; i >= 0; i -= 1) {
        const hex = options.colors[i].hex || '#FFFFFF';
        ctx.beginPath();
        ctx.arc(cx - 10, barY + 82, 10, 0, Math.PI * 2);
        ctx.fillStyle = hex;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        cx -= 28;
      }
    }
  }

  const webp = out.toDataURL('image/webp', 0.86);
  return webp.startsWith('data:image/webp') ? webp : out.toDataURL('image/jpeg', 0.88);
}
