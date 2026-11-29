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
    ink: '#111111',
    muted: '#666666',
    badgeBg: '#FFFFFF',
  },
  ivory: {
    top: '#FAF8F3',
    bottom: '#EFEAE0',
    ink: '#1A1816',
    muted: '#6A6258',
    badgeBg: '#FAF8F3',
  },
  stone: {
    top: '#F0EFEA',
    bottom: '#E2E0D9',
    ink: '#111111',
    muted: '#5A5852',
    badgeBg: '#F4F3EF',
  },
  editorial: {
    top: '#EAE6DF',
    bottom: '#D9D2C7',
    ink: '#111111',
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

  // 1. Clean studio backdrop gradient + subtle soft-box lighting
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

  const topReserve = options.addLookbookOverlay ? 92 : 56;
  const bottomReserve = options.addLookbookOverlay ? 190 : 76;
  const availW = outW - 88;
  const availH = outH - topReserve - bottomReserve;
  const fitScale = Math.min(availW / img.width, availH / img.height);
  const drawW = Math.round(img.width * fitScale);
  const drawH = Math.round(img.height * fitScale);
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
  shadowGrad.addColorStop(0, 'rgba(17,17,17,0.24)');
  shadowGrad.addColorStop(0.5, 'rgba(17,17,17,0.08)');
  shadowGrad.addColorStop(1, 'rgba(17,17,17,0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(outW / 2, shadowY, drawW * 0.48, 28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Draw the exact original garment untouched with soft drop shadow framing
  ctx.save();
  ctx.shadowColor = 'rgba(17,17,17,0.16)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 12;
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  ctx.restore();

  // 3. Optional Boutique Lookbook editorial presentation post overlay
  if (options.addLookbookOverlay) {
    ctx.fillStyle = palette.muted;
    ctx.font = '700 18px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('BELIKA STUDIO · ADDIS ABABA', 48, 52);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#C83228';
    ctx.fillText('NEW LOOKBOOK', outW - 48, 52);

    // Bottom architectural spec bar
    const barY = outH - 164;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.fillRect(42, barY, outW - 84, 120);
    ctx.strokeStyle = 'rgba(17, 17, 17, 0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(42, barY, outW - 84, 120);

    const titleText = (options.title?.trim() || 'Belika Boutique Selection').slice(0, 38);
    ctx.fillStyle = palette.ink;
    ctx.font = '700 28px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(titleText, 68, barY + 48);

    const sub = (options.subtitle?.trim() || 'Original Product · Authentic Stock').slice(0, 48);
    ctx.fillStyle = palette.muted;
    ctx.font = '500 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(sub, 68, barY + 84);

    if (options.priceEtb && options.priceEtb > 0) {
      ctx.fillStyle = palette.ink;
      ctx.font = '800 26px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`ETB ${options.priceEtb.toLocaleString('en-US')}`, outW - 68, barY + 48);
    }

    if (options.colors?.length) {
      let cx = outW - 68;
      for (let i = Math.min(4, options.colors.length) - 1; i >= 0; i -= 1) {
        const hex = options.colors[i].hex || '#111111';
        ctx.beginPath();
        ctx.arc(cx - 10, barY + 82, 10, 0, Math.PI * 2);
        ctx.fillStyle = hex;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.24)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        cx -= 28;
      }
    }
  }

  return out.toDataURL('image/jpeg', 0.9);
}
