import AsyncStorage from '@react-native-async-storage/async-storage';

export interface OrderItem {
  id: string;
  product_id: string;
  product_name: string;
  brand_id: string;
  brand_name: string;
  quantity: number;
  price_inr: number;
  image_url?: string;
  dosage_guide?: string;
  reorder_url?: string;
}

export interface Order {
  id: string;
  order_number: string;
  created_at: string;
  total_inr: number;
  delivery_status: 'delivered' | 'in_transit' | 'confirmed';
  delivery_address: string;
  payment_method: 'UPI' | 'Credit / Debit Card' | 'NetBanking' | 'Cash on Delivery';
  items: OrderItem[];
}

const ORDERS_STORAGE_KEY = '@mosaic_orders_history_v1';

export const INITIAL_MOCK_ORDERS: Order[] = [
  {
    id: 'ord-1001',
    order_number: 'MOSAIC-849201',
    created_at: '2026-11-20T10:30:00Z',
    total_inr: 1298,
    delivery_status: 'delivered',
    delivery_address: 'Flat 402, Green Glen Heights, Bengaluru 560103',
    payment_method: 'UPI',
    items: [
      {
        id: 'item-1',
        product_id: 'a1b2c3d4-0001-4000-8000-000000000001',
        product_name: 'Advanced Hair Tonic with 3% Redensyl & Procapil',
        brand_id: 'man_matters',
        brand_name: 'Man Matters',
        quantity: 1,
        price_inr: 799,
        dosage_guide: '1 ml once daily before bedtime.',
        reorder_url: 'https://manmatters.com/products/redensyl-hair-tonic',
      },
      {
        id: 'item-2',
        product_id: 'a1b2c3d4-0001-4000-8000-000000000002',
        product_name: 'Vitality Multivitamin with Ashwagandha & Zinc',
        brand_id: 'man_matters',
        brand_name: 'Man Matters',
        quantity: 1,
        price_inr: 499,
        dosage_guide: '1 tablet daily after food.',
        reorder_url: 'https://manmatters.com/products/multivitamin-tablets',
      },
    ],
  },
  {
    id: 'ord-1002',
    order_number: 'MOSAIC-739102',
    created_at: '2026-11-05T15:45:00Z',
    total_inr: 599,
    delivery_status: 'delivered',
    delivery_address: 'Flat 402, Green Glen Heights, Bengaluru 560103',
    payment_method: 'Credit / Debit Card',
    items: [
      {
        id: 'item-3',
        product_id: 'a1b2c3d4-0002-4000-8000-000000000001',
        product_name: 'Clarifying 10% Niacinamide & 1% Zinc Serum',
        brand_id: 'be_bodywise',
        brand_name: 'Be Bodywise',
        quantity: 1,
        price_inr: 599,
        dosage_guide: '2-3 drops twice daily.',
        reorder_url: 'https://bebodywise.com/products/niacinamide-serum',
      },
    ],
  },
  {
    id: 'ord-1003',
    order_number: 'MOSAIC-629013',
    created_at: '2026-10-18T18:15:00Z',
    total_inr: 749,
    delivery_status: 'delivered',
    delivery_address: 'Flat 402, Green Glen Heights, Bengaluru 560103',
    payment_method: 'UPI',
    items: [
      {
        id: 'item-4',
        product_id: 'a1b2c3d4-0003-4000-8000-000000000001',
        product_name: 'Kids Nutri-Mix with Millets & DHA',
        brand_id: 'little_joys',
        brand_name: 'Little Joys',
        quantity: 1,
        price_inr: 749,
        dosage_guide: '15 g (1 scoop) daily.',
        reorder_url: 'https://littlejoys.com/products/nutri-mix-powder',
      },
    ],
  },
];

export async function getStoredOrders(): Promise<Order[]> {
  try {
    const raw = await AsyncStorage.getItem(ORDERS_STORAGE_KEY);
    if (!raw) {
      await AsyncStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(INITIAL_MOCK_ORDERS));
      return INITIAL_MOCK_ORDERS;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_MOCK_ORDERS;
  } catch {
    return INITIAL_MOCK_ORDERS;
  }
}

export async function createNewOrder(order: Omit<Order, 'id' | 'order_number' | 'created_at'>): Promise<Order> {
  const current = await getStoredOrders();
  const randNum = Math.floor(100000 + Math.random() * 900000);
  const newOrder: Order = {
    ...order,
    id: `ord-${Date.now()}`,
    order_number: `MOSAIC-${randNum}`,
    created_at: new Date().toISOString(),
  };

  const updated = [newOrder, ...current];
  try {
    await AsyncStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
  return newOrder;
}

export async function resetOrdersToDefault(): Promise<void> {
  try {
    await AsyncStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(INITIAL_MOCK_ORDERS));
  } catch {
    // Ignore
  }
}
