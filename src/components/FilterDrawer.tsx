import React from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { COPY, Department, Language, PriceBand, SortOption } from '../data/belikaCatalog';

interface FilterDrawerProps {
  open: boolean;
  language: Language;
  department: Department;
  availableColors: Array<{ name: string; hex: string }>;
  availableSizes: string[];
  colorFilter: string;
  sizeFilter: string;
  priceBand: PriceBand;
  sortBy: SortOption;
  dealsOnly: boolean;
  inStockOnly: boolean;
  resultCount: number;
  departmentLabel: (dep: Department) => string;
  onClose: () => void;
  onSetDepartment: (dep: Department) => void;
  onSetColor: (color: string) => void;
  onSetSize: (size: string) => void;
  onSetPriceBand: (band: PriceBand) => void;
  onSetSortBy: (sort: SortOption) => void;
  onSetDealsOnly: (val: boolean) => void;
  onSetInStockOnly: (val: boolean) => void;
  onResetAll: () => void;
}

export function FilterDrawer({
  open,
  language,
  department,
  availableColors,
  availableSizes,
  colorFilter,
  sizeFilter,
  priceBand,
  sortBy,
  dealsOnly,
  inStockOnly,
  resultCount,
  departmentLabel,
  onClose,
  onSetDepartment,
  onSetColor,
  onSetSize,
  onSetPriceBand,
  onSetSortBy,
  onSetDealsOnly,
  onSetInStockOnly,
  onResetAll,
}: FilterDrawerProps) {
  if (!open) return null;
  const t = COPY[language];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#111111]/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-sm flex-col border-l border-[#E5E7EB] bg-[#FFFFFF] shadow-2xl"
        aria-label="Catalog filters"
      >
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[#F97316]" />
            <h2 className="font-display text-xl font-bold text-[#111111]">
              {t.filters} & {t.sortBy}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filters"
            className="flex h-9 w-9 items-center justify-center rounded-[2px] border border-[#E5E7EB] bg-[#FFFFFF] text-[#111111] hover:border-[#111111]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {/* Department */}
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#52525B]">
              {t.departments}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(['All', 'Women', 'Men', 'Kids'] as Department[]).map((dep) => (
                <button
                  key={dep}
                  type="button"
                  onClick={() => onSetDepartment(dep)}
                  className={`min-h-[38px] rounded-[2px] border px-3 text-xs font-semibold transition-colors ${
                    department === dep
                      ? 'border-[#111111] bg-[#111111] text-[#FFFFFF]'
                      : 'border-[#E5E7EB] bg-[#FFFFFF] text-[#111111] hover:border-[#F97316]'
                  }`}
                >
                  {departmentLabel(dep)}
                </button>
              ))}
            </div>
          </div>

          {/* Sort */}
          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-[0.12em] text-[#52525B]">
              {t.sortBy}
            </label>
            <select
              value={sortBy}
              onChange={(e) => onSetSortBy(e.target.value as SortOption)}
              className="min-h-[40px] w-full rounded-[2px] border border-[#E5E7EB] bg-[#FAFAFA] px-3 text-xs font-semibold text-[#111111] focus:border-[#F97316] focus:outline-none"
            >
              <option value="featured">
                {language === 'en' ? 'Featured & Curated' : 'የተመረጡ'}
              </option>
              <option value="bestselling">
                {language === 'en' ? 'Best Selling' : 'ብዙ የተሸጡ'}
              </option>
              <option value="newest">
                {language === 'en' ? 'Newest Drops' : 'አዲስ የገቡ'}
              </option>
              <option value="price-asc">
                {language === 'en' ? 'Price: Low to High' : 'ዋጋ፡ ከዝቅተኛ ወደ ከፍተኛ'}
              </option>
              <option value="price-desc">
                {language === 'en' ? 'Price: High to Low' : 'ዋጋ፡ ከከፍተኛ ወደ ዝቅተኛ'}
              </option>
              <option value="rating">
                {language === 'en' ? 'Top Rated' : 'ከፍተኛ ደረጃ'}
              </option>
            </select>
          </div>

          {/* Availability & Deals Toggles */}
          <div className="space-y-2 border-y border-[#E5E7EB] py-4">
            <label className="flex cursor-pointer items-center justify-between text-xs font-semibold text-[#111111]">
              <span>{language === 'en' ? 'Markdowns & Offers Only' : 'በቅናሽ ያሉ ብቻ'}</span>
              <input
                type="checkbox"
                checked={dealsOnly}
                onChange={(e) => onSetDealsOnly(e.target.checked)}
                className="h-4 w-4 accent-[#F97316]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between text-xs font-semibold text-[#111111]">
              <span>{language === 'en' ? 'In-Stock Items Only' : 'በክምችት ያሉ ብቻ'}</span>
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => onSetInStockOnly(e.target.checked)}
                className="h-4 w-4 accent-[#111111]"
              />
            </label>
          </div>

          {/* Color Filter */}
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#52525B]">
              {t.colorFilter}
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onSetColor('All')}
                className={`rounded-[2px] border px-2.5 py-1.5 text-[11px] font-semibold ${
                  colorFilter === 'All'
                    ? 'border-[#111111] bg-[#111111] text-[#FFFFFF]'
                    : 'border-[#E5E7EB] bg-[#FFFFFF] text-[#111111]'
                }`}
              >
                {t.all}
              </button>
              {availableColors.slice(0, 14).map((sw) => (
                <button
                  key={sw.name}
                  type="button"
                  onClick={() => onSetColor(colorFilter === sw.name ? 'All' : sw.name)}
                  className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1.5 text-[11px] font-medium ${
                    colorFilter === sw.name
                      ? 'border-[#F97316] bg-[#111111] text-[#FFFFFF]'
                      : 'border-[#E5E7EB] bg-[#FFFFFF] text-[#111111]'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-black/20"
                    style={{ backgroundColor: sw.hex }}
                  />
                  <span>{sw.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Size Filter */}
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#52525B]">
              {t.sizeFilter}
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onSetSize('All')}
                className={`rounded-[2px] border px-2.5 py-1.5 text-[11px] font-semibold ${
                  sizeFilter === 'All'
                    ? 'border-[#111111] bg-[#111111] text-[#FFFFFF]'
                    : 'border-[#E5E7EB] bg-[#FFFFFF] text-[#111111]'
                }`}
              >
                {t.all}
              </button>
              {availableSizes.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => onSetSize(sizeFilter === sz ? 'All' : sz)}
                  className={`min-w-[40px] rounded-[2px] border px-2.5 py-1.5 text-[11px] font-semibold ${
                    sizeFilter === sz
                      ? 'border-[#F97316] bg-[#111111] text-[#FFFFFF]'
                      : 'border-[#E5E7EB] bg-[#FFFFFF] text-[#111111]'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          {/* Price Band */}
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#52525B]">
              {t.priceFilter}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'all', label: t.all },
                  { id: 'under-2500', label: '< ETB 2,500' },
                  { id: 'under-5000', label: language === 'en' ? '< ETB 5,000' : '< 5,000 ብር' },
                  { id: '2500-5000', label: 'ETB 2.5k – 5k' },
                  { id: 'over-5000', label: 'ETB 5,000+' },
                ] as const
              ).map((band) => (
                <button
                  key={band.id}
                  type="button"
                  onClick={() => onSetPriceBand(band.id)}
                  className={`rounded-[2px] border px-3 py-2 text-[11px] font-semibold ${
                    priceBand === band.id
                      ? 'border-[#F97316] bg-[#111111] text-[#FFFFFF]'
                      : 'border-[#E5E7EB] bg-[#FFFFFF] text-[#111111]'
                  }`}
                >
                  {band.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 border-t border-[#E5E7EB] p-5">
          <button
            type="button"
            onClick={onResetAll}
            className="min-h-[44px] flex-1 rounded-[2px] border border-[#E5E7EB] bg-[#FFFFFF] text-xs font-semibold text-[#111111] hover:border-[#111111]"
          >
            {t.clearFilters}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] flex-1 rounded-[2px] bg-[#F97316] text-xs font-semibold text-[#FFFFFF] hover:bg-[#EA580C] tabular-nums"
          >
            {language === 'en' ? `Show ${resultCount} items` : `${resultCount} ምርቶችን እይ`}
          </button>
        </div>
      </aside>
    </div>
  );
}
