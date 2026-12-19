import { useEffect } from 'react';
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

  return (
    <div
      className="animate-belika-fade fixed inset-0 z-50 flex justify-end bg-charcoal/50 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Catalog filters"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="animate-belika-drawer-right flex h-full w-full max-w-sm flex-col border-l border-border bg-[#FFFFFF] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-4 w-4 text-accent-strong" />
            <h2 className="font-display text-xl font-bold text-charcoal">
              {t.filters} &amp; {t.sortBy}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filters"
            className="flex h-10 w-10 items-center justify-center rounded-[2px] border border-border bg-[#FFFFFF] text-charcoal transition-colors hover:border-accent-strong hover:text-accent-strong"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain p-5">
          {/* Department */}
          <div>
            <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#52525B]">
              {t.departments}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(['All', 'Women', 'Men', 'Kids'] as Department[]).map((dep) => (
                <button
                  key={dep}
                  type="button"
                  aria-pressed={department === dep}
                  onClick={() => onSetDepartment(dep)}
                  className={`min-h-[42px] rounded-[2px] border px-3 text-xs font-semibold transition-colors ${
                    department === dep
                      ? 'border-charcoal bg-charcoal text-[#FFFFFF]'
                      : 'border-border bg-[#FFFFFF] text-charcoal hover:border-accent-strong'
                  }`}
                >
                  {departmentLabel(dep)}
                </button>
              ))}
            </div>
          </div>

          {/* Sort */}
          <div>
            <label
              htmlFor="belika-filter-sort"
              className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#52525B]"
            >
              {t.sortBy}
            </label>
            <select
              id="belika-filter-sort"
              value={sortBy}
              onChange={(e) => onSetSortBy(e.target.value as SortOption)}
              className="min-h-[44px] w-full rounded-[2px] border border-border bg-background px-3 text-xs font-semibold text-charcoal focus:border-accent-strong focus:outline-none"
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
          <div className="divide-y divide-border border-y border-border">
            <label className="flex min-h-[46px] cursor-pointer items-center justify-between py-2 text-xs font-semibold text-charcoal">
              <span>{language === 'en' ? 'Seasonal Offers Only' : 'በቅናሽ ያሉ ብቻ'}</span>
              <input
                type="checkbox"
                checked={dealsOnly}
                onChange={(e) => onSetDealsOnly(e.target.checked)}
                className="h-4 w-4 accent-accent-strong"
              />
            </label>
            <label className="flex min-h-[46px] cursor-pointer items-center justify-between py-2 text-xs font-semibold text-charcoal">
              <span>{language === 'en' ? 'In-Stock Items Only' : 'በክምችት ያሉ ብቻ'}</span>
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => onSetInStockOnly(e.target.checked)}
                className="h-4 w-4 accent-accent-strong"
              />
            </label>
          </div>

          {/* Color Filter (Preserves authentic garment color swatches) */}
          <div>
            <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#52525B]">
              {t.colorFilter}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={colorFilter === 'All'}
                onClick={() => onSetColor('All')}
                className={`min-h-[36px] rounded-[2px] border px-3 py-1.5 text-[11.5px] font-semibold transition-colors ${
                  colorFilter === 'All'
                    ? 'border-charcoal bg-charcoal text-[#FFFFFF]'
                    : 'border-border bg-[#FFFFFF] text-charcoal hover:border-accent-strong'
                }`}
              >
                {language === 'en' ? 'All Colors' : 'ሁሉም ቀለሞች'}
              </button>
              {availableColors.slice(0, 14).map((sw) => (
                <button
                  key={sw.name}
                  type="button"
                  aria-pressed={colorFilter === sw.name}
                  onClick={() => onSetColor(colorFilter === sw.name ? 'All' : sw.name)}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[2px] border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors ${
                    colorFilter === sw.name
                      ? 'border-accent-strong bg-accent-soft font-semibold text-accent-strong'
                      : 'border-border bg-[#FFFFFF] text-charcoal hover:border-accent-strong'
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-full border border-black/20"
                    style={{ backgroundColor: sw.hex }}
                  />
                  <span>{sw.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Size Filter */}
          <div>
            <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#52525B]">
              {t.sizeFilter}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={sizeFilter === 'All'}
                onClick={() => onSetSize('All')}
                className={`min-h-[38px] rounded-[2px] border px-3 py-1.5 text-[11.5px] font-semibold transition-colors ${
                  sizeFilter === 'All'
                    ? 'border-charcoal bg-charcoal text-[#FFFFFF]'
                    : 'border-border bg-[#FFFFFF] text-charcoal hover:border-accent-strong'
                }`}
              >
                {language === 'en' ? 'All Sizes' : 'ሁሉም መጠኖች'}
              </button>
              {availableSizes.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  aria-pressed={sizeFilter === sz}
                  onClick={() => onSetSize(sizeFilter === sz ? 'All' : sz)}
                  className={`min-h-[38px] min-w-[44px] rounded-[2px] border px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors ${
                    sizeFilter === sz
                      ? 'border-charcoal bg-charcoal text-[#FFFFFF]'
                      : 'border-border bg-[#FFFFFF] text-charcoal hover:border-accent-strong'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          {/* Price Band */}
          <div>
            <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#52525B]">
              {t.priceFilter}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'all', label: language === 'en' ? 'Any Price' : 'ማንኛውም ዋጋ' },
                  { id: 'under-2500', label: '< ETB 2,500' },
                  { id: 'under-5000', label: language === 'en' ? '< ETB 5,000' : '< 5,000 ብር' },
                  { id: '2500-5000', label: 'ETB 2.5k – 5k' },
                  { id: 'over-5000', label: 'ETB 5,000+' },
                ] as const
              ).map((band) => (
                <button
                  key={band.id}
                  type="button"
                  aria-pressed={priceBand === band.id}
                  onClick={() => onSetPriceBand(band.id)}
                  className={`min-h-[42px] rounded-[2px] border px-3 py-2 text-[11.5px] font-semibold tabular-nums transition-colors ${
                    priceBand === band.id
                      ? 'border-charcoal bg-charcoal text-[#FFFFFF]'
                      : 'border-border bg-[#FFFFFF] text-charcoal hover:border-accent-strong'
                  }`}
                >
                  {band.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 border-t border-border bg-[#FFFFFF] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
          <button
            type="button"
            onClick={onResetAll}
            className="min-h-[46px] flex-1 rounded-[2px] border border-border bg-[#FFFFFF] text-xs font-semibold text-charcoal transition-colors hover:border-charcoal"
          >
            {t.clearFilters}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] flex-1 rounded-[2px] bg-charcoal text-xs font-semibold text-[#FFFFFF] transition-colors hover:bg-accent-strong tabular-nums"
          >
            {language === 'en' ? `Show ${resultCount} pieces` : `${resultCount} ምርቶችን እይ`}
          </button>
        </div>
      </aside>
    </div>
  );
}
