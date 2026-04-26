import type { PrinterConfig } from "@tamtam/shared";
import type {
  FiscalReceiptData,
  IPrinterDriver,
  PrintResult,
  PrinterStatus,
} from "../types";

/** Driver stub pentru terminale fara casa de marcat fizica (ex: online, testare). */
export class NoneDriver implements IPrinterDriver {
  type = "none" as const;

  async connect(_config: PrinterConfig): Promise<void> {}
  async disconnect(): Promise<void> {}
  async getStatus(): Promise<PrinterStatus> {
    return { connected: true };
  }

  async printFiscalReceipt(data: FiscalReceiptData): Promise<PrintResult> {
    console.log("[NoneDriver] printFiscalReceipt", data.receiptNumber);
    return { success: true, fiscalNumber: `SIM-${Date.now()}` };
  }

  async printNonFiscal(lines: string[]): Promise<PrintResult> {
    console.log("[NoneDriver] printNonFiscal", lines);
    return { success: true };
  }

  async openCashDrawer(): Promise<void> {
    console.log("[NoneDriver] openCashDrawer");
  }

  async printXReport(): Promise<PrintResult> {
    return { success: true };
  }

  async printZReport(): Promise<PrintResult> {
    return { success: true };
  }
}
