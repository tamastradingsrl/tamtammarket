import type { PrinterConfig, PrinterType } from "@tamtam/shared";

export interface FiscalReceiptData {
  receiptNumber: string;
  operatorName: string;
  items: FiscalItem[];
  payments: FiscalPayment[];
  total: number;
  vatBreakdown: FiscalVat[];
  isReturn?: boolean;
  originalReceiptNumber?: string;
}

export interface FiscalItem {
  name: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  total: number;
  vatRate: number;
  discountAmount?: number;
}

export interface FiscalPayment {
  type: "cash" | "card" | "voucher";
  amount: number;
}

export interface FiscalVat {
  rate: number;
  base: number;
  amount: number;
}

export interface PrinterStatus {
  connected: boolean;
  paperLow?: boolean;
  coverOpen?: boolean;
  error?: string;
}

export interface PrintResult {
  success: boolean;
  fiscalNumber?: string;
  error?: string;
}

export interface IPrinterDriver {
  type: PrinterType;
  connect(config: PrinterConfig): Promise<void>;
  disconnect(): Promise<void>;
  getStatus(): Promise<PrinterStatus>;
  printFiscalReceipt(data: FiscalReceiptData): Promise<PrintResult>;
  printNonFiscal(lines: string[]): Promise<PrintResult>;
  openCashDrawer(): Promise<void>;
  printXReport(): Promise<PrintResult>;
  printZReport(): Promise<PrintResult>;
}
