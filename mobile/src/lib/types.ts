import type { DesignPricing, Fit, Length, Sleeve } from '../shared/pricing';

export interface Fabric {
  id: string;
  name: string;
  color_hex: string;
  image_url: string | null;
  price_per_metre_cents: number;
  in_stock: boolean;
}

export interface Design extends DesignPricing {
  id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  silhouette: 'aline' | 'sheath' | 'wrap' | 'mermaid' | 'empire';
  neckline: 'round' | 'v' | 'square' | 'boat';
  lengths: Length[];
  sleeves: Sleeve[];
  fits: Fit[];
  fabric_ids: string[];
}

export interface OrderRow {
  id: string;
  order_no: number;
  status: 'pending_payment' | 'new' | 'cutting' | 'sewing' | 'shipped' | 'cancelled';
  design_snapshot: { name: string };
  fabric_snapshot: { name: string };
  price_cents: number;
  currency: string;
  created_at: string;
}
