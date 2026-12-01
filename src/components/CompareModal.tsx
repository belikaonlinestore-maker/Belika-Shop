import React from 'react';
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
  if (!open) return null;
  const t = COPY[language];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0B0A]/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-[2px] border border-[#E3DFD8] bg-[#FFFFFF] p-6 shadow-2xl sm:p-8"
      >
        <div className="flex items-center justify-between border-b border-[#E3DFD8] pb-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#0B0B0A]">{t.compareTitle}</h2>
            <p className="mt-0.5 text-xs text-[#57534E]">{t.compareMax}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="flex h-10 w-10 items-center justify-center rounded-[2px] border border-[#E3DFD8] bg-[#FFFFFF] text-[#0B0B0A] hover:border-[#0B0B0A]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {compareIds.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#57534E]">{t.compareEmpty}</div>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-4 sm:gap-6">
            {compareIds.map((id) => {
              const product = products.find((p) => p.id === id);
              if (!product) return null;
              const totalStock = (product.variants ?? []).reduce((sum, v) => sum + v.stock, 0);
              const swatches = product.colorSwatches ?? [];

              return (
                <div
                  key={product.id}
                  className="relative space-y-3 rounded-[2px] border border-[#E3DFD8] bg-[#F7F5F0] p-4 sm:p-5"
                >
                  <button
                    type="button"
                    onClick={() => onRemoveCompare(product.id)}
                    aria-label="Remove from comparison"
                    className="absolute top-3 right-3 z-10 flex h-7 w-7 items-center justify-center rounded-[2px] border border-[#E3DFD8] bg-[#FFFFFF] text-[#0B0B0A] hover:border-[#9E3B2B] hover:text-[#9E3B2B]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>

                  <div className="aspect-[4/3] w-full overflow-hidden border border-[#E3DFD8] bg-[#FFFFFF]">
                    {product.images?.[0] ? (
                      <img
                        src={product.images[0]}
                        alt={product.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <Store className="h-8 w-8 text-[#57534E]" />
                      </div>
                    )}
                  </div>

                  <div>
                    <span className="block truncate text-[11px] text-[#57534E]">
                      {departmentLabel(product.department)} · {product.category}
                    </span>
                    <h3 className="mt-1 line-clamp-2 font-display text-base font-bold text-[#0B0B0A] sm:text-lg">
                      {language === 'en' ? product.name : product.nameAm}
                    </h3>
                  </div>

                  <div className="space-y-1.5 border-t border-[#E3DFD8] pt-2.5 text-xs">
                    <div className="flex justify-between border-b border-[#EFECE5] py-1">
                      <span className="text-[#57534E]">Price</span>
                      <span className="font-bold text-[#0B0B0A] tabular-nums">
                        ETB {product.price.toLocaleString('en-US')}
                      </span>
                    </div>
                    <div className="flex justify-between border-b border-[#EFECE5] py-1">
                      <span className="text-[#57534E]">Fabric</span>
                      <span className="text-right font-medium text-[#0B0B0A]">
                        {product.fabric || 'Cotton Blend'}
                      </span>
                    </div>
                    <div className="flex justify-between border-b border-[#EFECE5] py-1">
                      <span className="text-[#57534E]">Care</span>
                      <span className="text-right font-medium text-[#0B0B0A]">
                        {product.careInstructions || 'Gentle wash'}
                      </span>
                    </div>
                    <div className="flex justify-between border-b border-[#EFECE5] py-1">
                      <span className="text-[#57534E]">Sizes</span>
                      <span className="font-medium text-[#0B0B0A]">{product.sizes}</span>
                    </div>
                    <div className="flex justify-between border-b border-[#EFECE5] py-1">
                      <span className="text-[#57534E]">Rating</span>
                      <span className="font-medium text-[#0B0B0A] tabular-nums">
                        ★ {product.rating ?? 4.8}
                      </span>
                    </div>
                    <div className="flex justify-between border-b border-[#EFECE5] py-1">
                      <span className="text-[#57534E]">Stock</span>
                      <span
                        className={`font-bold tabular-nums ${
                          totalStock > 0 ? 'text-[#2E5A44]' : 'text-[#9E3B2B]'
                        }`}
                      >
                        {totalStock > 0 ? `${totalStock} pcs` : t.outOfStock}
                      </span>
                    </div>
                    <div className="py-1">
                      <span className="mb-1 block text-[#57534E]">Colors</span>
                      <div className="flex flex-wrap gap-1.5">
                        {swatches.map((sw) => (
                          <span
                            key={sw.name}
                            className="inline-flex items-center gap-1 rounded-[2px] border border-[#E3DFD8] bg-[#FFFFFF] px-2 py-0.5 text-[10px] font-medium text-[#0B0B0A]"
                          >
                            <span
                              className="h-2 w-2 rounded-full border border-black/20"
                              style={{ backgroundColor: sw.hex }}
                            />
                            {sw.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onViewProduct(product);
                    }}
                    className="w-full rounded-[2px] bg-[#0B0B0A] py-2.5 text-xs font-semibold text-[#FFFFFF] hover:bg-[#262421]"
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
