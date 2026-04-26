export type ReceiptType = "sale" | "return";
export type PaymentMethod = "cash" | "card" | "voucher";
export type ReceiptStatus = "completed" | "voided" | "pending";

export interface ReceiptItem {
  id?: string;
  productId: string;
  productName: string;
  productBarcode?: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  unitPriceWithoutVat: number;
  vatRate: number;
  discountPercent: number;
  discountAmount: number;
  subtotal: number;
  vatAmount: number;
  total: number;
}

export interface Payment {
  method: PaymentMethod;
  amount: number;
  changeGiven?: number;
  reference?: string;
}

export interface Receipt {
  id: string;
  tenantId: string;
  storeId: string;
  terminalId: string;
  shiftId?: string;
  userId: string;
  receiptNumber: string;
  fiscalNumber?: string;
  type: ReceiptType;
  originalReceiptId?: string;
  items: ReceiptItem[];
  payments: Payment[];
  subtotal: number;
  discountTotal: number;
  vatTotal: number;
  total: number;
  status: ReceiptStatus;
  printedAt?: string;
  createdAt: string;
}

export interface VatBreakdown {
  rate: number;
  base: number;
  amount: number;
}

export interface CartItem {
  product: {
    id: string;
    name: string;
    barcode?: string;
    price: number;
    priceWithoutVat: number;
    vatRate: number;
    unit: string;
    isWeighed: boolean;
  };
  quantity: number;
  discountPercent: number;
  total: number;
}
