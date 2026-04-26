export type ProductUnit = "buc" | "kg" | "g" | "l" | "ml" | "m" | "mp" | "mc";

export interface VatRate {
  id: string;
  tenantId: string;
  name: string;
  rate: number;
  isDefault: boolean;
}

export interface ProductCategory {
  id: string;
  tenantId: string;
  name: string;
  parentId?: string;
  color?: string;
  icon?: string;
  displayOrder: number;
  children?: ProductCategory[];
}

export interface Product {
  id: string;
  tenantId: string;
  categoryId?: string;
  vatRateId: string;
  name: string;
  barcode?: string;
  sku?: string;
  unit: ProductUnit;
  price: number;
  priceWithoutVat: number;
  purchasePrice?: number;
  vatRate?: VatRate;
  category?: ProductCategory;
  minStock: number;
  isWeighed: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductWithStock extends Product {
  stock: number;
  storeId: string;
}
