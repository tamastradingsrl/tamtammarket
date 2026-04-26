export type StockMovementType =
  | "reception"
  | "sale"
  | "return"
  | "adjustment"
  | "transfer_in"
  | "transfer_out"
  | "inventory";

export interface Stock {
  productId: string;
  storeId: string;
  quantity: number;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  productId: string;
  storeId: string;
  userId: string;
  type: StockMovementType;
  quantity: number;
  referenceId?: string;
  note?: string;
  createdAt: string;
}

export interface Supplier {
  id: string;
  tenantId: string;
  name: string;
  cui?: string;
  address?: string;
  phone?: string;
  email?: string;
  isActive: boolean;
  createdAt: string;
}

export interface Reception {
  id: string;
  tenantId: string;
  storeId: string;
  supplierId: string;
  userId: string;
  documentNumber: string;
  documentDate: string;
  items: ReceptionItem[];
  total: number;
  status: "draft" | "confirmed";
  createdAt: string;
}

export interface ReceptionItem {
  productId: string;
  productName: string;
  quantity: number;
  purchasePrice: number;
  sellingPrice: number;
  vatRate: number;
  total: number;
}

export interface Shift {
  id: string;
  terminalId: string;
  userId: string;
  storeId: string;
  startedAt: string;
  endedAt?: string;
  openingCash: number;
  closingCash?: number;
  status: "open" | "closed";
  summary?: ShiftSummary;
}

export interface ShiftSummary {
  totalReceipts: number;
  totalSales: number;
  totalReturns: number;
  cashSales: number;
  cardSales: number;
  voucherSales: number;
}
