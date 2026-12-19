import React, { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, Sparkles, Store, Upload, X } from 'lucide-react';
import {
  AiVisualSearchResult,
  Department,
  getProductThumbnail,
  Language,
  Product,
} from '../data/belikaCatalog';
import {
  canvasFrameToDataUrl,
  downscaleDataUrlForAi,
  fetchAiJsonWithRetry,
  fileToOptimizedDataUrl,
} from '../utils/imageHelper';

interface CameraSearchModalProps {
  open: boolean;
  language: Language;
  products: Product[];
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
  onApplyColorFilter?: (colorName: string) => void;
}

export function CameraSearchModal({
  open,
  language,
  products,
  onClose,
  onSelectProduct,
  onApplyColorFilter,
}: CameraSearchModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AiVisualSearchResult | null>(null);
  const [departmentFilter, setDepartmentFilter] = useState<Department>('All');

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
    }
    return () => stopCamera();
  }, [open]);

  if (!open) return null;

  const startCamera = async () => {
    setCameraError(null);
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        language === 'en'
          ? 'Camera stream is unavailable in this browser. Upload a photo instead.'
          : 'በዚህ ብራውዘር ውስጥ ካሜራ መጠቀም አይቻልም፤ እባክዎ ፎቶ ይጫኑ።',
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 40);
    } catch {
      setCameraError(
        language === 'en'
          ? 'Camera permission denied or no camera detected. You can upload any outfit photo below.'
          : 'የካሜራ ፈቃድ አልተሰጠም ወይም ካሜራ አልተገኘም። ከታች ፎቶ መጫን ይችላሉ።',
      );
    }
  };

  const runVisualSearch = async (dataUrl: string, deptOverride?: Department) => {
    const activeDepartment = deptOverride ?? departmentFilter;
    setCapturedImage(dataUrl);
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const aiImage = await downscaleDataUrlForAi(dataUrl, 640, 0.74);
      const parsed = await fetchAiJsonWithRetry<AiVisualSearchResult & { error?: string }>(
        '/api/ai/visual-search',
        {
          imageBase64: aiImage,
          department: activeDepartment,
        },
        1,
        undefined,
        70000,
      );
      if (parsed.ok && parsed.data) {
        setResult(parsed.data);
        return;
      }

      const serverReason =
        parsed.data?.error ||
        parsed.errorText ||
        (language === 'en'
          ? `Visual search unavailable (${parsed.status}).`
          : `የፎቶ ፍለጋ አልተሳካም (${parsed.status})።`);
      setError(serverReason);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : language === 'en'
            ? 'Could not analyze photo.'
            : 'ፎቶውን መተንተን አልተቻለም።',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCaptureFrame = () => {
    if (!videoRef.current) return;
    try {
      const frame = canvasFrameToDataUrl(videoRef.current);
      stopCamera();
      void runVisualSearch(frame);
    } catch {
      setError(language === 'en' ? 'Failed to capture camera frame.' : 'ፎቶ ማንሳት አልተቻለም።');
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    stopCamera();
    try {
      const dataUrl = await fileToOptimizedDataUrl(file);
      void runVisualSearch(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load image.');
    } finally {
      event.target.value = '';
    }
  };

  const matchedProducts = (result?.matches ?? [])
    .map((m) => ({
      match: m,
      product: products.find((p) => p.id === m.id),
    }))
    .filter((entry): entry is { match: AiVisualSearchResult['matches'][number]; product: Product } =>
      Boolean(entry.product),
    );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-charcoal/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={() => {
        stopCamera();
        onClose();
      }}
    >
      <div
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-[2px] border border-[#E5E7EB] bg-[#FFFFFF] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E5E7EB] bg-[#FFFFFF]/95 px-5 py-3.5 backdrop-blur-sm">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[2px] bg-charcoal text-[#FFFFFF]">
              <Camera className="h-4 w-4 text-white" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-charcoal">
                {language === 'en' ? 'Camera & Visual Search' : 'የAI ካሜራ እና ፎቶ ፍለጋ'}
              </h2>
              <p className="text-[11px] text-[#52525B]">
                {language === 'en'
                  ? 'Snap or upload an outfit to match garment type, colors, and in-store pieces'
                  : 'ማንኛውንም ልብስ ፎቶ ያንሱ ወይም ይጫኑ፤ ቀለሙን እና ተመሳሳይ እቃዎችን ያግኙ'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[2px] border border-[#E5E7EB] bg-[#FFFFFF] text-charcoal hover:border-charcoal sm:h-9 sm:w-9"
            aria-label="Close visual search"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {/* Action controls */}
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={cameraActive ? stopCamera : () => void startCamera()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-charcoal px-4 py-2 text-xs font-semibold text-[#FFFFFF] hover:bg-accent-strong"
            >
              <Camera className="h-4 w-4" />
              <span>
                {cameraActive
                  ? language === 'en'
                    ? 'Stop Camera'
                    : 'ካሜራ አቁም'
                  : language === 'en'
                    ? 'Open Live Camera'
                    : 'ቀጥታ ካሜራ ክፈት'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[2px] border border-[#E5E7EB] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-charcoal hover:border-charcoal"
            >
              <Upload className="h-4 w-4" />
              <span>{language === 'en' ? 'Upload Clothing Photo' : 'የልብስ ፎቶ ይጫኑ'}</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
          </div>

          {/* Department Filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-semibold text-[#52525B]">
              {language === 'en' ? 'Department:' : 'ክፍል:'}
            </span>
            {(
              [
                { id: 'All', en: 'All', am: 'ሁሉም' },
                { id: 'Women', en: 'Women', am: 'ሴቶች' },
                { id: 'Men', en: 'Men', am: 'ወንዶች' },
                { id: 'Kids', en: 'Kids', am: 'ልጆች' },
              ] as const
            ).map((dept) => {
              const active = departmentFilter === dept.id;
              return (
                <button
                  key={dept.id}
                  type="button"
                  disabled={loading}
                  aria-pressed={active}
                  onClick={() => {
                    setDepartmentFilter(dept.id);
                    if (capturedImage && !loading) {
                      void runVisualSearch(capturedImage, dept.id);
                    }
                  }}
                  className={`min-h-[34px] rounded-[2px] border px-3 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                    active
                      ? 'border-charcoal bg-charcoal text-white'
                      : 'border-[#E5E7EB] bg-white text-charcoal hover:border-charcoal'
                  }`}
                >
                  {language === 'en' ? dept.en : dept.am}
                </button>
              );
            })}
          </div>

          {cameraError && (
            <div className="rounded-[2px] border border-accent-border bg-accent-soft px-4 py-3 text-xs text-accent-strong">
              {cameraError}
            </div>
          )}

          {cameraActive && (
            <div className="overflow-hidden rounded-[2px] border border-[#E5E7EB] bg-black">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="max-h-[300px] w-full object-cover"
              />
              <div className="flex items-center justify-center bg-charcoal p-3">
                <button
                  type="button"
                  onClick={handleCaptureFrame}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[2px] bg-charcoal px-5 py-2 text-xs font-bold text-white hover:bg-accent-strong"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>{language === 'en' ? 'Snap & Identify Outfit' : 'ፎቶ አንሳ እና ፈልግ'}</span>
                </button>
              </div>
            </div>
          )}

          {capturedImage && (
            <div className="grid gap-4 rounded-[2px] border border-[#E5E7EB] bg-background p-4 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <div className="aspect-square overflow-hidden border border-[#E5E7EB] bg-[#FFFFFF]">
                  <img
                    src={capturedImage}
                    alt="Visual search preview"
                    width={400}
                    height={400}
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>

              <div className="flex flex-col justify-center sm:col-span-8">
                {loading && (
                  <div className="flex items-center gap-2.5 text-sm font-semibold text-charcoal">
                    <Loader2 className="h-4 w-4 animate-spin text-accent-strong" />
                    <span>
                      {language === 'en'
                        ? 'Identifying garment style & fabric colors…'
                        : 'የልብሱን አይነት እና ቀለሞች በመለየት ላይ…'}
                    </span>
                  </div>
                )}

                {error && (
                  <div className="rounded-[2px] border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#DC2626]">
                    {error}
                  </div>
                )}

                {result && (
                  <div className="space-y-3">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent-strong">
                        {result.department} · {result.category}
                      </span>
                      <h3 className="mt-0.5 text-base font-bold text-charcoal">
                        {language === 'en' ? result.detectedItem : result.detectedItemAm}
                      </h3>
                    </div>

                    <div>
                      <p className="mb-1.5 text-[11px] font-semibold text-[#52525B]">
                        {language === 'en' ? 'Identified Colors' : 'የተለዩ ቀለሞች'}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {result.colors.map((c, idx) => (
                          <button
                            key={`${c.name}-${idx}`}
                            type="button"
                            onClick={() => {
                              if (onApplyColorFilter) {
                                onApplyColorFilter(c.name);
                                onClose();
                              }
                            }}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[2px] border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-1.5 text-xs font-medium text-charcoal hover:border-charcoal sm:min-h-[34px] sm:py-1"
                          >
                            <span
                              className="h-3.5 w-3.5 rounded-full border border-black/15"
                              style={{ backgroundColor: c.hex || '#D4D4D8' }}
                            />
                            <span>{language === 'en' ? c.name : c.nameAm}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {result.styleKeywords.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {result.styleKeywords.map((kw) => (
                          <button
                            key={kw}
                            type="button"
                            onClick={() => {
                              if (onApplyColorFilter) {
                                onApplyColorFilter(kw);
                                onClose();
                              }
                            }}
                            className="inline-flex min-h-[38px] items-center rounded-[2px] border border-[#E5E7EB] bg-[#FFFFFF] px-3 py-1.5 text-[11px] font-semibold text-charcoal transition-colors hover:border-accent-strong hover:text-accent-strong sm:min-h-[34px] sm:py-1"
                          >
                            {kw}
                          </button>
                        ))}
                      </div>
                    )}

                    {result.aiSource?.label && (
                      <p className="text-[11px] font-medium text-success">
                        {language === 'en'
                          ? `Source: ${result.aiSource.label}`
                          : `ምንጭ: ${result.aiSource.label}`}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {result && (
            <div>
              <h3 className="mb-3 text-sm font-bold text-charcoal">
                {language === 'en'
                  ? `Shop Matches (${matchedProducts.length})`
                  : `ከመደብራችን የተገኙ ተመሳሳይ እቃዎች (${matchedProducts.length})`}
              </h3>
              {matchedProducts.length === 0 ? (
                <p className="rounded-[2px] border border-[#E5E7EB] bg-background p-4 text-xs text-[#52525B]">
                  {language === 'en'
                    ? 'No close matches found in current stock.'
                    : 'በአሁኑ ክምችት ውስጥ ተመሳሳይ እቃ አልተገኘም።'}
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {matchedProducts.map(({ match, product }) => (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => {
                        onSelectProduct(product);
                        onClose();
                      }}
                      className="flex gap-3 rounded-[2px] border border-[#E5E7EB] bg-[#FFFFFF] p-3 text-left transition-colors hover:border-accent-strong"
                    >
                      <div className="h-20 w-20 shrink-0 overflow-hidden bg-background">
                        {product.images?.[0] ? (
                          <img
                            src={getProductThumbnail(product, 0)}
                            alt={language === 'en' ? product.name : product.nameAm}
                            width={160}
                            height={200}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <Store className="h-5 w-5 text-[#52525B]" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="leading-snug text-xs font-bold text-charcoal">
                            {language === 'en' ? product.name : product.nameAm}
                          </span>
                          <span className="shrink-0 rounded-[2px] bg-charcoal px-1.5 py-0.5 text-[10px] font-bold text-[#FFFFFF] tabular-nums">
                            {match.score}%
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs font-bold text-accent-strong tabular-nums">
                          ETB {product.price.toLocaleString('en-US')}
                        </p>
                        <p className="mt-1 line-clamp-2 text-[11px] text-[#52525B]">
                          {language === 'en' ? match.reason : match.reasonAm}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
