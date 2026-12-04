import { useEffect } from 'react';
import { Store, X } from 'lucide-react';
import { COPY, Department, Language, Product } from '../data/belikaCatalog';

interface CompareModalProps {
  open: boolean;
  language: Language;
  compareIds: string[];
  products: Product[];
  departmentLabel: (dep: Department) => string;
  onClose: () => void;
  onRemoveCompare: (id: string) => void;
  onViewProduct: (product: Product) => void;
}

export function CompareModal({
  open,
  language,
  compareIds,
  products,
  departmentLabel,
  onClose,
  onRemoveCompare,
  onViewProduct,
}: CompareModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;
  const t = COPY[language];
  const isEn = language === 'en';
  const comparedProducts = compareIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p));

  const lowestPrice =
    comparedProducts.length === 2
      ? Math.min(comparedProducts[0].price, comparedProducts[1].price)
      : null;

  return (
    <div
      className="animate-belika-fade fixed inset-0 z-50 flex items-center justify-center bg-[#242024]/55 p-3 backdrop-blur-xs sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t.compareTitle}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-belika-sheet-up relative max-h-[90vh] w-full max-w-4xl overflow-y-auto overscroll-contain rounded-[4px] border border-[#E7E1DA] bg-[#FFFFFF] p-4 shadow-2xl sm:p-7"
      >
        <div className="flex items-center justify-between border-b border-[#E7E1DA] pb-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#242024]">{t.compareTitle}</h2>
            <p className="mt-0.5 text-xs text-[#52525B]">{t.compareMax}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="flex h-10 w-10 items-center justify-center rounded-[2px] border border-[#E7E1DA] bg-[#FFFFFF] text-[#242024] transition-colors hover:border-[#70243A] hover:text-[#70243A]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {comparedProducts.length === 0 ? (
          <div className="py-14 text-center text-sm text-[#52525B]">{t.compareEmpty}</div>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-6">
            {comparedProducts.map((product) => {
              const totalStock = (product.variants ?? []).reduce((sum, v) => sum + v.stock, 0);
              const swatches = product.colorSwatches ?? [];
              const isBestValue =
                lowestPrice !== null &&
                comparedProducts[0].price !== comparedProducts[1].price &&
                product.price === lowestPrice;

              return (
                <div
                  key={product.id}
                  className="relative flex flex-col justify-between space-y-3 rounded-[4px] border border-[#E7E1DA] bg-[#FAF7F2] p-3 sm:p-5"
                >
                  <button
                    type="button"
                    onClick={() => onRemoveCompare(product.id)}
                    aria-label="Remove from comparison"
                    className="absolute top-2.5 right-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-[#E7E1DA] bg-[#FFFFFF]/95 text-[#242024] transition-colors hover:border-[#DC2626] hover:text-[#DC2626] sm:top-3.5 sm:right-3.5"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>

                  <div className="space-y-3">
                    <div className="aspect-[3/4] w-full overflow-hidden rounded-[2px] border border-[#E7E1DA] bg-[#F4EFE8]">
                      {product.images?.[0] ? (
                        <img
                          src={product.images[0]}
                          alt={isEn ? product.name : product.nameAm}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover object-top"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <Store className="h-8 w-8 text-[#52525B]" />
                        </div>
                      )}
                    </div>

                    <div>
                      <span className="block truncate text-[10.5px] leading-snug text-[#71717A]">
                        {departmentLabel(product.department)} · {product.category}
                      </span>
                      <h3 className="mt-1 line-clamp-2 min-h-[2.4em] font-display text-[15px] leading-snug font-bold text-[#242024] sm:text-lg">
                        {isEn ? product.name : product.nameAm}
                      </h3>
                    </div>

                    <div className="space-y-1 border-t border-[#E7E1DA] pt-2.5 text-[11.5px] sm:text-xs">
                      <div className="flex flex-wrap items-baseline justify-between gap-1 border-b border-[#EFEAE2] py-1.5">
                        <span className="text-[#52525B]">{isEn ? 'Price' : 'ዋጋ'}</span>
                        <span className="text-right font-bold text-[#242024] tabular-nums">
                          ETB {product.price.toLocaleString('en-US')}
                          {isBestValue && (
                            <span className="ml-1.5 text-[10px] font-semibold text-[#166534]">
                              · {isEn ? 'Lower price' : 'ቅናሽ ዋጋ'}
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2 border-b border-[#EFEAE2] py-1.5">
                        <span className="shrink-0 text-[#52525B]">{isEn ? 'Fabric' : 'ጨርቅ'}</span>
                        <span className="truncate text-right font-medium text-[#242024]">
                          {product.fabric || (isEn ? 'Cotton Blend' : 'የጥጥ ድብልቅ')}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2 border-b border-[#EFEAE2] py-1.5">
                        <span className="shrink-0 text-[#52525B]">{isEn ? 'Care' : 'እንክብካቤ'}</span>
                        <span className="truncate text-right font-medium text-[#242024]">
                          {product.careInstructions || (isEn ? 'Gentle wash' : 'ለስላሳ እጥበት')}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2 border-b border-[#EFEAE2] py-1.5">
                        <span className="shrink-0 text-[#52525B]">{isEn ? 'Sizes' : 'መጠኖች'}</span>
                        <span className="text-right font-medium text-[#242024]">{product.sizes}</span>
                      </div>
                      <div className="flex justify-between gap-2 border-b border-[#EFEAE2] py-1.5">
                        <span className="shrink-0 text-[#52525B]">{isEn ? 'Rating' : 'ደረጃ'}</span>
                        <span className="font-medium text-[#242024] tabular-nums">
                          <span className="text-[#C5A46D]">★</span> {(product.rating ?? 4.8).toFixed(1)}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2 border-b border-[#EFEAE2] py-1.5">
                        <span className="shrink-0 text-[#52525B]">{isEn ? 'Stock' : 'ክምችት'}</span>
                        <span
                          className={`font-bold tabular-nums ${
                            totalStock > 0 ? 'text-[#166534]' : 'text-[#DC2626]'
                          }`}
                        >
                          {totalStock > 0
                            ? `${totalStock} ${isEn ? 'pcs' : 'ፍሬ'}`
                            : t.outOfStock}
                        </span>
                      </div>
                      <div className="py-1.5">
                        <span className="mb-1.5 block text-[#52525B]">
                          {isEn ? 'Colors' : 'ቀለሞች'}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {swatches.map((sw) => (
                            <span
                              key={sw.name}
                              className="inline-flex items-center gap-1 rounded-[2px] border border-[#E7E1DA] bg-[#FFFFFF] px-2 py-0.5 text-[10px] font-medium text-[#242024]"
                            >
                              <span
                                className="h-2.5 w-2.5 rounded-full border border-black/20"
                                style={{ backgroundColor: sw.hex }}
                              />
                              {sw.name}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onViewProduct(product);
                    }}
                    className="min-h-[42px] w-full rounded-[2px] bg-[#70243A] py-2.5 text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-[#57192C]"
                  >
                    {t.viewDetails}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
