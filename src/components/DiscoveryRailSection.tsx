import { useEffect, useState } from 'react';
import { Flame, Sparkles, Star, Store, TrendingUp } from 'lucide-react';
import { Department, getProductThumbnail, Language, Product } from '../data/belikaCatalog';

type DiscoveryCard = {
  id: string;
  name: string;
  nameAm: string;
  department: string;
  category: string;
  price: number;
  oldPrice?: number;
  rating?: number;
  thumbnail?: string;
  soldCount?: number;
  inStock?: boolean;
};

interface DiscoveryRailSectionProps {
  language: Language;
  department: Department;
  authToken?: string | null;
  recentlyViewedIds: string[];
  products: Product[];
  onSelectProduct: (product: Product) => void;
}

export function DiscoveryRailSection({
  language,
  department,
  authToken,
  recentlyViewedIds,
  products,
  onSelectProduct,
}: DiscoveryRailSectionProps) {
  const isEn = language === 'en';
  const [activeMode, setActiveMode] = useState<'trending' | 'recommended' | 'bestsellers'>('trending');
  const [loading, setLoading] = useState(true);
  const [personalized, setPersonalized] = useState(false);
  const [trending, setTrending] = useState<DiscoveryCard[]>([]);
  const [recommended, setRecommended] = useState<DiscoveryCard[]>([]);
  const [bestSellers, setBestSellers] = useState<DiscoveryCard[]>([]);

  const recentKey = recentlyViewedIds.slice(0, 8).join(',');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams();
    params.set('department', department);
    params.set('limit', '8');
    if (recentKey) params.set('recent', recentKey);

    const headers: Record<string, string> = {};
    if (authToken) headers.Authorization = `Bearer ${authToken}`;

    fetch(`/api/discovery/feed?${params.toString()}`, { headers, credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setPersonalized(Boolean(data.personalized));
        setTrending(Array.isArray(data.trending) ? data.trending : []);
        setRecommended(Array.isArray(data.recommended) ? data.recommended : []);
        setBestSellers(Array.isArray(data.bestSellers) ? data.bestSellers : []);
      })
      .catch(() => {
        // Fallback silently to local catalog if offline
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [department, authToken, recentKey]);

  const visibleIds = new Set(products.map((p) => p.id));
  const visibleTrending = trending.filter((c) => visibleIds.has(c.id));
  const visibleRecommended = recommended.filter((c) => visibleIds.has(c.id));
  const visibleBestSellers = bestSellers.filter((c) => visibleIds.has(c.id));

  const items =
    activeMode === 'trending'
      ? visibleTrending
      : activeMode === 'recommended'
        ? visibleRecommended
        : visibleBestSellers;

  if (
    !loading &&
    visibleTrending.length === 0 &&
    visibleRecommended.length === 0 &&
    visibleBestSellers.length === 0
  ) {
    return null;
  }

  return (
    <section
      aria-label={isEn ? 'Smart Product Discovery' : 'የምርት ግኝት'}
      className="mx-auto max-w-[1440px] border-t border-[#ECE8E2] bg-[#FAF8F5] px-3 py-6 sm:px-6 lg:px-10"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-[#D9741F] uppercase">
            {isEn ? 'CURATED FOR YOU' : 'ለእርስዎ የተመረጡ'}
          </p>
          <h2 className="font-display text-lg font-bold tracking-tight text-[#24242C] sm:text-xl">
            {activeMode === 'trending'
              ? isEn
                ? 'Trending Now'
                : 'በአሁኑ ጊዜ ተፈላጊ'
              : activeMode === 'recommended'
                ? personalized
                  ? isEn
                    ? 'Recommended For You'
                    : 'ለእርስዎ የሚስማሙ'
                  : isEn
                    ? 'Picked by Belika'
                    : 'በቤሊካ የተመረጡ'
                : isEn
                  ? 'Best Sellers'
                  : 'በብዛት የተሸጡ'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'trending', labelEn: 'Trending', labelAm: 'ተፈላጊ', icon: Flame },
              {
                id: 'recommended',
                labelEn: personalized ? 'For You' : 'Curated',
                labelAm: 'ለእርስዎ',
                icon: Sparkles,
              },
              { id: 'bestsellers', labelEn: 'Best Sellers', labelAm: 'ተሸላሚ', icon: TrendingUp },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveMode(tab.id)}
                className={`inline-flex items-center gap-1 rounded-[3px] border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#24242C] bg-[#24242C] text-white'
                    : 'border-[#ECE8E2] bg-white text-[#24242C] hover:border-[#D9741F] hover:text-[#D9741F]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{isEn ? tab.labelEn : tab.labelAm}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="w-[155px] shrink-0 animate-pulse rounded-[4px] border border-[#ECE8E2] bg-white p-2 sm:w-[205px]"
            >
              <div className="aspect-[3/4] w-full rounded-[2px] bg-[#ECE8E2]" />
              <div className="mt-2 h-3.5 w-3/4 rounded bg-[#ECE8E2]" />
              <div className="mt-1.5 h-3 w-1/2 rounded bg-[#ECE8E2]" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-[4px] border border-[#ECE8E2] bg-white px-4 py-8 text-center text-xs text-[#52525B]">
          {isEn
            ? 'Browse a few items to unlock personalized picks here.'
            : 'ለእርስዎ የተመረጡ ምርቶችን ለማየት ጥቂት ምርቶችን ይመልከቱ።'}
        </div>
      ) : (
        <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2">
          {items.map((card) => {
            const fullProd = products.find((p) => p.id === card.id);
            const imgSrc = fullProd ? getProductThumbnail(fullProd, 0) : card.thumbnail;
            const discountPct =
              card.oldPrice && card.oldPrice > card.price
                ? Math.round(((card.oldPrice - card.price) / card.oldPrice) * 100)
                : 0;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => {
                  if (fullProd) onSelectProduct(fullProd);
                }}
                disabled={!fullProd}
                className="group w-[156px] shrink-0 snap-start rounded-[4px] border border-[#ECE8E2] bg-white p-2 text-left transition-colors hover:border-[#D9741F] sm:w-[205px]"
              >
                <div className="relative aspect-[3/4] w-full overflow-hidden rounded-[2px] bg-[#F4F1EC]">
                  {imgSrc ? (
                    <img
                      src={imgSrc}
                      alt={isEn ? card.name : card.nameAm}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <Store className="h-6 w-6 text-[#52525B]" />
                    </div>
                  )}
                  {discountPct > 0 && (
                    <span className="absolute top-1.5 left-1.5 rounded-[2px] bg-[#D9741F] px-1.5 py-0.5 text-[10px] font-bold text-white">
                      -{discountPct}%
                    </span>
                  )}
                  {card.soldCount && card.soldCount > 0 ? (
                    <span className="absolute right-1.5 bottom-1.5 rounded-[2px] bg-[#24242C]/85 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {card.soldCount} {isEn ? 'sold' : 'ተሸጧል'}
                    </span>
                  ) : null}
                </div>
                <p className="mt-2 line-clamp-2 min-h-[2.35em] text-xs leading-snug font-semibold text-[#24242C]">
                  {isEn ? card.name : card.nameAm}
                </p>
                <div className="mt-1 flex items-center justify-between gap-1">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-xs font-bold text-[#24242C]">
                      ETB {card.price.toLocaleString('en-US')}
                    </span>
                    {card.oldPrice && card.oldPrice > card.price && (
                      <span className="text-[10px] text-[#71717A] line-through">
                        {card.oldPrice.toLocaleString('en-US')}
                      </span>
                    )}
                  </div>
                  {card.rating ? (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#24242C]">
                      <Star className="h-2.5 w-2.5 fill-[#D9741F] text-[#D9741F]" />
                      {card.rating.toFixed(1)}
                    </span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
