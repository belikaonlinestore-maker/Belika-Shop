import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, LayoutGrid, Search, Store, X } from 'lucide-react';
import {
  CATEGORY_THUMBNAILS,
  COPY,
  Department,
  Language,
  Product,
  StoreCategory,
} from '../data/belikaCatalog';

interface CategoryDrawerProps {
  open: boolean;
  language: Language;
  activeDepartment: Department;
  selectedCategory: string;
  categories: StoreCategory[];
  products: Product[];
  departmentLabel: (dep: Department) => string;
  onClose: () => void;
  onSelectCategory: (dep: Department, category: string, subcategory?: string) => void;
}

export function CategoryDrawer({
  open,
  language,
  activeDepartment,
  selectedCategory,
  categories,
  products,
  departmentLabel,
  onClose,
  onSelectCategory,
}: CategoryDrawerProps) {
  const [browseDep, setBrowseDep] = useState<Department>(activeDepartment);
  const [catQuery, setCatQuery] = useState('');
  const [categoryViewMode, setCategoryViewMode] = useState<'grid' | 'expanded'>('grid');

  useEffect(() => {
    if (open) {
      setBrowseDep(activeDepartment);
      setCatQuery('');
    }
  }, [open, activeDepartment]);

  const depProductCount = useMemo(
    () =>
      products.filter(
        (p) => p.status !== 'draft' && (browseDep === 'All' || p.department === browseDep),
      ).length,
    [products, browseDep],
  );

  const visibleCats = useMemo(() => {
    const q = catQuery.trim().toLowerCase();
    const filtered = categories.filter((cat) => {
      const matchesDep =
        browseDep === 'All' || cat.department === 'All' || cat.department === browseDep;
      if (!matchesDep) return false;
      if (!q) return true;
      return (
        cat.name.toLowerCase().includes(q) ||
        cat.nameAm.toLowerCase().includes(q) ||
        cat.subcategories.some((sub) => sub.toLowerCase().includes(q))
      );
    });

    return [...filtered].sort((a, b) => {
      const countA = products.filter(
        (p) =>
          p.status !== 'draft' &&
          (browseDep === 'All' || p.department === browseDep) &&
          p.category.toLowerCase() === a.name.toLowerCase(),
      ).length;
      const countB = products.filter(
        (p) =>
          p.status !== 'draft' &&
          (browseDep === 'All' || p.department === browseDep) &&
          p.category.toLowerCase() === b.name.toLowerCase(),
      ).length;
      if (countA === 0 && countB > 0) return 1;
      if (countB === 0 && countA > 0) return -1;
      return countB - countA;
    });
  }, [categories, products, browseDep, catQuery]);

  if (!open) return null;
  const t = COPY[language];
  const normalizedQuery = catQuery.trim().toLowerCase();

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#FFFFFF]"
      role="dialog"
      aria-modal="true"
      aria-label="Category directory"
    >
      {/* Top Bar + Quick Category Search */}
      <div className="border-b border-[#E3DFD8] bg-[#FFFFFF] px-3.5 pt-3 pb-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <LayoutGrid className="h-4 w-4 text-[#0B0B0A]" />
            <h2 className="font-display text-xl font-bold text-[#0B0B0A]">{t.categories}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close categories"
            className="flex h-8 w-8 items-center justify-center rounded-[2px] border border-[#E3DFD8] bg-[#FFFFFF] text-[#0B0B0A] transition-colors hover:border-[#0B0B0A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative mt-2.5">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#57534E]" />
          <input
            type="text"
            value={catQuery}
            onChange={(e) => setCatQuery(e.target.value)}
            placeholder={
              language === 'en'
                ? 'Search categories or styles (e.g. Polo, Kemis, Shoes)…'
                : 'ምድቦችን ይፈልጉ (ለምሳሌ ቀሚስ፣ ጫማ)…'
            }
            className="h-9 w-full rounded-[2px] border border-[#E3DFD8] bg-[#F7F5F0] pr-8 pl-8 text-xs text-[#0B0B0A] placeholder:text-[#78716C] focus:border-[#0B0B0A] focus:bg-[#FFFFFF] focus:outline-none"
          />
          {catQuery && (
            <button
              type="button"
              onClick={() => setCatQuery('')}
              aria-label="Clear category search"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#57534E] hover:text-[#0B0B0A]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Split Category Browser */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Department Rail */}
        <aside className="w-[84px] shrink-0 overflow-y-auto border-r border-[#E3DFD8] bg-[#F7F5F0] py-1 sm:w-28">
          {(['All', 'Women', 'Men', 'Kids'] as Department[]).map((dep) => {
            const active = browseDep === dep;
            return (
              <button
                key={`cat-rail-${dep}`}
                type="button"
                onClick={() => setBrowseDep(dep)}
                className={`relative flex w-full items-center justify-center px-2 py-3.5 text-center text-xs font-semibold transition-colors ${
                  active ? 'bg-[#FFFFFF] font-bold text-[#0B0B0A]' : 'text-[#57534E] hover:text-[#0B0B0A]'
                }`}
              >
                {active && (
                  <span className="absolute top-2 bottom-2 left-0 w-[3px] bg-[#C5A059]" />
                )}
                <span>
                  {dep === 'All'
                    ? language === 'en'
                      ? 'All'
                      : 'ሁሉም'
                    : dep === 'Women'
                      ? language === 'en'
                        ? 'Women'
                        : 'ሴቶች'
                      : dep === 'Men'
                        ? language === 'en'
                          ? 'Men'
                          : 'ወንዶች'
                        : language === 'en'
                          ? 'Kids'
                          : 'ልጆች'}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Right Visual Pane */}
        <div className="flex-1 overflow-y-auto px-3.5 py-3 pb-10 sm:px-4">
          {/* Shop All Banner */}
          <button
            type="button"
            onClick={() => {
              onSelectCategory(browseDep, 'All', 'All');
              onClose();
            }}
            className="mb-3.5 flex w-full items-center justify-between rounded-[2px] bg-[#0B0B0A] px-3.5 py-2.5 text-xs font-semibold tracking-[0.04em] text-[#FFFFFF] transition-colors hover:bg-[#262421]"
          >
            <span>
              {language === 'en'
                ? `Shop All ${browseDep === 'All' ? 'Belika' : departmentLabel(browseDep)}`
                : `ሁሉንም ${departmentLabel(browseDep)} ይመልከቱ`}
            </span>
            <span className="flex items-center gap-1 text-[11px] font-medium text-[#C5A059] tabular-nums">
              <span>{depProductCount}</span>
              <ChevronRight className="h-3.5 w-3.5 text-[#FFFFFF]" />
            </span>
          </button>

          {visibleCats.length === 0 ? (
            <div className="rounded-[2px] border border-[#E3DFD8] bg-[#F7F5F0] p-6 text-center">
              <p className="text-xs font-medium text-[#57534E]">
                {language === 'en'
                  ? `No categories match "${catQuery}".`
                  : `"${catQuery}" የሚመሳሰል ምድብ አልተገኘም።`}
              </p>
              <button
                type="button"
                onClick={() => setCatQuery('')}
                className="mt-2.5 rounded-[2px] border border-[#0B0B0A] bg-[#FFFFFF] px-3 py-1.5 text-[11px] font-semibold text-[#0B0B0A]"
              >
                {language === 'en' ? 'Reset Search' : 'ዳግም ጀምር'}
              </button>
            </div>
          ) : (
            <>
              <div className="mb-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#57534E]">
                      {language === 'en' ? 'Shop by Category' : 'በምድብ ይምረጡ'}
                    </span>
                    <span className="text-[10px] font-medium text-[#57534E] tabular-nums">
                      ({visibleCats.length})
                    </span>
                  </div>
                  <div className="flex items-center rounded-[2px] border border-[#E3DFD8] bg-[#F7F5F0] p-0.5 text-[10px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setCategoryViewMode('grid')}
                      className={`rounded-[1px] px-2.5 py-1 transition-colors ${
                        categoryViewMode === 'grid' ? 'bg-[#0B0B0A] text-[#FFFFFF]' : 'text-[#57534E] hover:text-[#0B0B0A]'
                      }`}
                    >
                      {language === 'en' ? 'Grid' : 'ግሪድ'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCategoryViewMode('expanded')}
                      className={`rounded-[1px] px-2.5 py-1 transition-colors ${
                        categoryViewMode === 'expanded' ? 'bg-[#0B0B0A] text-[#FFFFFF]' : 'text-[#57534E] hover:text-[#0B0B0A]'
                      }`}
                    >
                      {language === 'en' ? 'Expanded' : 'ሰፊ'}
                    </button>
                  </div>
                </div>

                {categoryViewMode === 'grid' ? (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-2.5">
                    {visibleCats.map((cat) => {
                      const thumb = CATEGORY_THUMBNAILS[cat.name];
                      const count = products.filter(
                        (p) =>
                          p.status !== 'draft' &&
                          (browseDep === 'All' || p.department === browseDep) &&
                          p.category.toLowerCase() === cat.name.toLowerCase(),
                      ).length;
                      const isSelected = selectedCategory === cat.name;

                      return (
                        <button
                          key={`cat-grid-${cat.id}`}
                          type="button"
                          onClick={() => {
                            onSelectCategory(
                              cat.department === 'All' ? browseDep : cat.department,
                              cat.name,
                              'All',
                            );
                            onClose();
                          }}
                          className="group flex flex-col items-center text-center"
                        >
                          <div
                            className={`relative aspect-square w-full overflow-hidden rounded-[2px] bg-[#F7F5F0] ${
                              isSelected ? 'ring-1.5 ring-[#C5A059]' : 'ring-1 ring-[#E3DFD8]'
                            }`}
                          >
                            {thumb ? (
                              <img
                                src={thumb}
                                alt={cat.name}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center">
                                <Store className="h-4 w-4 text-[#57534E]" />
                              </div>
                            )}
                            {count > 0 && (
                              <span className="absolute right-1 bottom-1 bg-[#FFFFFF]/95 px-1 py-0.5 text-[9px] font-bold text-[#0B0B0A] tabular-nums">
                                {count}
                              </span>
                            )}
                          </div>
                          <span
                            className={`mt-1.5 line-clamp-2 text-[11px] leading-tight font-semibold ${
                              isSelected ? 'text-[#9A6B2F]' : 'text-[#0B0B0A]'
                            }`}
                          >
                            {language === 'en' ? cat.name : cat.nameAm}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {visibleCats.map((cat) => {
                      const thumb = CATEGORY_THUMBNAILS[cat.name];
                      const count = products.filter(
                        (p) =>
                          p.status !== 'draft' &&
                          (browseDep === 'All' || p.department === browseDep) &&
                          p.category.toLowerCase() === cat.name.toLowerCase(),
                      ).length;
                      const isSelected = selectedCategory === cat.name;

                      return (
                        <div
                          key={`cat-expanded-${cat.id}`}
                          className="rounded-[2px] border border-[#E3DFD8] bg-[#FFFFFF] p-3 transition-colors hover:border-[#0B0B0A]"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectCategory(
                                  cat.department === 'All' ? browseDep : cat.department,
                                  cat.name,
                                  'All',
                                );
                                onClose();
                              }}
                              className="flex items-center gap-3 text-left"
                            >
                              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-[2px] bg-[#F7F5F0] ring-1 ring-[#E3DFD8]">
                                {thumb ? (
                                  <img
                                    src={thumb}
                                    alt={cat.name}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center">
                                    <Store className="h-4 w-4 text-[#57534E]" />
                                  </div>
                                )}
                              </div>
                              <div>
                                <h3 className={`text-xs font-bold ${isSelected ? 'text-[#9A6B2F]' : 'text-[#0B0B0A]'}`}>
                                  {language === 'en' ? cat.name : cat.nameAm}
                                </h3>
                                <p className="text-[10px] text-[#57534E] tabular-nums">
                                  {count} {language === 'en' ? 'styles available' : 'ቅጦች አሉ'}
                                </p>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectCategory(
                                  cat.department === 'All' ? browseDep : cat.department,
                                  cat.name,
                                  'All',
                                );
                                onClose();
                              }}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B0B0A] hover:underline"
                            >
                              <span>{language === 'en' ? 'View all' : 'ሁሉንም'}</span>
                              <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          {cat.subcategories.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[#EFECE5] pt-2">
                              <span className="mr-1 self-center text-[10px] font-semibold text-[#57534E]">
                                {language === 'en' ? 'Subcategories:' : 'ንዑስ ምድቦች:'}
                              </span>
                              {cat.subcategories.map((sub) => (
                                <button
                                  key={`expanded-sub-${cat.id}-${sub}`}
                                  type="button"
                                  onClick={() => {
                                    onSelectCategory(
                                      cat.department === 'All' ? browseDep : cat.department,
                                      cat.name,
                                      sub,
                                    );
                                    onClose();
                                  }}
                                  className="rounded-[2px] bg-[#F7F5F0] px-2.5 py-1 text-[11px] font-medium text-[#0B0B0A] transition-colors hover:bg-[#0B0B0A] hover:text-[#FFFFFF]"
                                >
                                  {sub}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Clean Hairline Subcategory Directory */}
              <div className="divide-y divide-[#E3DFD8] border-t border-[#E3DFD8]">
                {visibleCats
                  .filter((cat) => cat.subcategories.length > 0)
                  .map((cat) => {
                    const subsToShow = normalizedQuery
                      ? cat.subcategories.filter(
                          (sub) =>
                            sub.toLowerCase().includes(normalizedQuery) ||
                            cat.name.toLowerCase().includes(normalizedQuery) ||
                            cat.nameAm.toLowerCase().includes(normalizedQuery),
                        )
                      : cat.subcategories;

                    if (subsToShow.length === 0) return null;

                    return (
                      <div key={`cat-subs-${cat.id}`} className="py-3">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <h3 className="text-xs font-bold text-[#0B0B0A]">
                            {language === 'en' ? cat.name : cat.nameAm}
                          </h3>
                          <button
                            type="button"
                            onClick={() => {
                              onSelectCategory(
                                cat.department === 'All' ? browseDep : cat.department,
                                cat.name,
                                'All',
                              );
                              onClose();
                            }}
                            className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#57534E] hover:text-[#0B0B0A]"
                          >
                            <span>{language === 'en' ? 'All' : 'ሁሉም'}</span>
                            <ChevronRight className="h-3 w-3" />
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          {subsToShow.map((sub) => (
                            <button
                              key={`cat-dir-sub-${cat.id}-${sub}`}
                              type="button"
                              onClick={() => {
                                onSelectCategory(
                                  cat.department === 'All' ? browseDep : cat.department,
                                  cat.name,
                                  sub,
                                );
                                onClose();
                              }}
                              className="truncate rounded-[2px] bg-[#F7F5F0] px-2.5 py-2 text-left text-[11px] font-medium text-[#0B0B0A] transition-colors hover:bg-[#0B0B0A] hover:text-[#FFFFFF]"
                            >
                              {sub}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
