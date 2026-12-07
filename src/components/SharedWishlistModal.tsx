import { useEffect, useState } from 'react';
import { Heart, ShoppingBag, Store, X } from 'lucide-react';
import { getProductThumbnail, Language, Product } from '../data/belikaCatalog';

type SharedProduct = {
  id: string;
  name: string;
  nameAm: string;
  department: string;
  category: string;
  price: number;
  oldPrice?: number;
  thumbnail?: string;
  inStock?: boolean;
};

interface SharedWishlistModalProps {
  token: string | null;
  language: Language;
  products: Product[];
  onClose: () => void;
  onViewProduct: (product: Product) => void;
  onAddToBag?: (product: Product) => boolean;
}

export function SharedWishlistModal({
  token,
  language,
  products,
  onClose,
  onViewProduct,
  onAddToBag,
}: SharedWishlistModalProps) {
  const isEn = language === 'en';
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [items, setItems] = useState<SharedProduct[]>([]);
  const [addedId, setAddedId] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/wishlist/shared/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Shared wishlist not found.');
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        setTitle(String(data.title || 'Belika Wishlist'));
        setItems(Array.isArray(data.products) ? data.products : []);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (!token) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#24242C]/60 p-3 backdrop-blur-xs sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Shared Wishlist' : 'የተጋራ የምኞት ዝርዝር'}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-[4px] border border-[#ECE8E2] bg-white p-4 shadow-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#ECE8E2] pb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[3px] bg-[#FAF8F5] text-[#D9741F]">
              <Heart className="h-4 w-4 fill-[#D9741F]" />
            </div>
            <div>
              <p className="text-[11px] font-semibold tracking-wider text-[#D9741F] uppercase">
                {isEn ? 'SHARED WISHLIST' : 'የተጋራ የምኞት ዝርዝር'}
              </p>
              <h2 className="font-display text-lg font-bold text-[#24242C]">
                {title || (isEn ? 'Belika Wishlist' : 'የቤሊካ ምኞት ዝርዝር')}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'ዝጋ'}
            className="flex h-9 w-9 items-center justify-center rounded-[3px] border border-[#ECE8E2] text-[#24242C] hover:border-[#D9741F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4">
          {loading ? (
            <div className="py-12 text-center text-sm text-[#52525B]">
              {isEn ? 'Loading shared wishlist…' : 'የተጋራው ዝርዝር በመጫን ላይ…'}
            </div>
          ) : error ? (
            <div className="rounded-[4px] border border-[#ECE8E2] bg-[#FAF8F5] px-4 py-10 text-center">
              <p className="text-sm font-semibold text-[#24242C]">
                {isEn ? 'Wishlist link unavailable' : 'የዝርዝር ማስፈንጠሪያው አይገኝም'}
              </p>
              <p className="mt-1 text-xs text-[#52525B]">{error}</p>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-[4px] border border-[#ECE8E2] bg-[#FAF8F5] px-4 py-10 text-center text-sm text-[#52525B]">
              {isEn ? 'This wishlist is currently empty.' : 'ይህ የምኞት ዝርዝር ባዶ ነው።'}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {items.map((item) => {
                const full = products.find((p) => p.id === item.id);
                const img = full ? getProductThumbnail(full, 0) : item.thumbnail;
                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between rounded-[4px] border border-[#ECE8E2] bg-[#FAF8F5] p-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (full) {
                          onClose();
                          onViewProduct(full);
                        }
                      }}
                      className="text-left"
                    >
                      <div className="aspect-[3/4] w-full overflow-hidden rounded-[2px] bg-white">
                        {img ? (
                          <img
                            src={img}
                            alt={isEn ? item.name : item.nameAm}
                            loading="lazy"
                            className="h-full w-full object-cover object-top"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <Store className="h-6 w-6 text-[#52525B]" />
                          </div>
                        )}
                      </div>
                      <p className="mt-2 truncate text-xs font-semibold text-[#24242C]">
                        {isEn ? item.name : item.nameAm}
                      </p>
                      <p className="text-xs font-bold text-[#24242C]">
                        ETB {item.price.toLocaleString('en-US')}
                      </p>
                    </button>
                    {full && onAddToBag && item.inStock !== false && (
                      <button
                        type="button"
                        onClick={() => {
                          if (onAddToBag(full)) {
                            setAddedId(item.id);
                            setTimeout(() => setAddedId(null), 1500);
                          }
                        }}
                        className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded-[2px] bg-[#24242C] px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-[#D9741F]"
                      >
                        <ShoppingBag className="h-3 w-3" />
                        <span>
                          {addedId === item.id
                            ? isEn
                              ? 'Added'
                              : 'ታክሏል'
                            : isEn
                              ? 'Add to bag'
                              : 'ወደ ቦርሳ'}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
