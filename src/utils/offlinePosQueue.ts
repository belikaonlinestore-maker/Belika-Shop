export interface QueuedShopSale {
  id: string;
  createdAt: string;
  departmentId?: string;
  departmentName?: string;
  items?: {
    id: string;
    name: string;
    priceEtb: number;
    qty: number;
    size?: string;
    color?: string;
  }[];
  totalEtb?: number;
  cashierName?: string;
  customerName?: string;
  paymentMethod: string;
  discountEtb?: number;
  productId?: string;
  variantId?: string;
  quantity?: number;
  note?: string;
}

const STORAGE_KEY = 'belika_offline_pos_queue_v1';

export async function getQueuedSales(): Promise<QueuedShopSale[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export async function addQueuedSale(sale: Omit<QueuedShopSale, 'id' | 'createdAt'> & { id?: string }): Promise<QueuedShopSale> {
  const current = await getQueuedSales();
  const newSale: QueuedShopSale = {
    departmentId: 'pos',
    departmentName: 'Walk-In POS',
    ...sale,
    id: sale.id || ('sale_' + Math.random().toString(36).substring(2, 9)),
    createdAt: new Date().toISOString(),
  };
  const updated = [newSale, ...current];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch (e) {
    console.error('Failed to save offline pos sale:', e);
  }
  return newSale;
}

export async function removeQueuedSale(id: string): Promise<QueuedShopSale[]> {
  const current = await getQueuedSales();
  const updated = current.filter((s) => s.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch (e) {
    console.error('Failed to update offline pos queue:', e);
  }
  return updated;
}

export async function clearQueuedSales(): Promise<void> {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (e) {
    console.error('Failed to clear queue:', e);
  }
}
