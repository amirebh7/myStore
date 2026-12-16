export const STOREFRONT_CART_STORAGE_KEY = 'fg_storefront_cart_v1';

export interface StorefrontCartItem {
  variantId: number;
  productId: number;
  slug: string;
  titleFa: string;
  variantLabel: string;
  sku: string;
  imageKey: string;
  unitPriceToman: number;
  quantity: number;
  maxSellable: number;
}

export function isStorefrontCartItem(value: unknown): value is StorefrontCartItem {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<StorefrontCartItem>;
  return (
    Number.isInteger(item.variantId) &&
    Number.isInteger(item.productId) &&
    typeof item.slug === 'string' &&
    typeof item.titleFa === 'string' &&
    typeof item.variantLabel === 'string' &&
    typeof item.sku === 'string' &&
    typeof item.imageKey === 'string' &&
    Number.isFinite(item.unitPriceToman) &&
    (item.unitPriceToman ?? -1) >= 0 &&
    Number.isInteger(item.quantity) &&
    (item.quantity ?? 0) > 0 &&
    Number.isInteger(item.maxSellable) &&
    (item.maxSellable ?? 0) > 0
  );
}
