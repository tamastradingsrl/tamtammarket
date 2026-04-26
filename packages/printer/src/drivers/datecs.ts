import type { PrinterConfig } from "@tamtam/shared";
import type {
  FiscalReceiptData,
  IPrinterDriver,
  PrintResult,
  PrinterStatus,
} from "../types";

/**
 * Driver pentru casele de marcat Datecs (FP-700, FP-800, DP-25, DP-150).
 * Comunicare via protocol Datecs peste Serial/USB/TCP.
 * Documentatie: Datecs FP Protocol v2.x
 */
export class DatecsDriver implements IPrinterDriver {
  type = "datecs" as const;
  private config: PrinterConfig | null = null;
  private connected = false;

  // Comenzi Datecs protocol
  private static CMD = {
    OPEN_RECEIPT: "\x30",
    CLOSE_RECEIPT: "\x38",
    SELL_ITEM: "\x31",
    PAYMENT: "\x35",
    CANCEL_RECEIPT: "\x3C",
    PRINT_FISCAL: "\x30",
    Z_REPORT: "\x7A",
    X_REPORT: "\x7E",
    OPEN_DRAWER: "\x7A",
    GET_STATUS: "\x4A",
  } as const;

  async connect(config: PrinterConfig): Promise<void> {
    this.config = config;
    // În bridge-ul Electron, conexiunea reală se face via serialport sau net.
    // Aici simulăm pentru API; implementarea completă e în apps/bridge.
    this.connected = true;
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    this.config = null;
  }

  async getStatus(): Promise<PrinterStatus> {
    if (!this.connected) {
      return { connected: false, error: "Printer not connected" };
    }
    return { connected: true };
  }

  async printFiscalReceipt(data: FiscalReceiptData): Promise<PrintResult> {
    if (!this.connected) {
      return { success: false, error: "Printer not connected" };
    }

    try {
      const commands = this.buildFiscalReceiptCommands(data);
      await this.sendCommands(commands);
      return { success: true, fiscalNumber: this.generateFiscalNumber() };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Print error",
      };
    }
  }

  async printNonFiscal(lines: string[]): Promise<PrintResult> {
    if (!this.connected) {
      return { success: false, error: "Printer not connected" };
    }
    const commands = lines.map((line) => `\x2A${line}`);
    await this.sendCommands(commands);
    return { success: true };
  }

  async openCashDrawer(): Promise<void> {
    await this.sendCommands([DatecsDriver.CMD.OPEN_DRAWER]);
  }

  async printXReport(): Promise<PrintResult> {
    await this.sendCommands([DatecsDriver.CMD.X_REPORT]);
    return { success: true };
  }

  async printZReport(): Promise<PrintResult> {
    await this.sendCommands([DatecsDriver.CMD.Z_REPORT]);
    return { success: true };
  }

  private buildFiscalReceiptCommands(data: FiscalReceiptData): string[] {
    const cmds: string[] = [];

    // Deschide bon
    cmds.push(`${DatecsDriver.CMD.OPEN_RECEIPT}${data.operatorName}`);

    // Articole
    for (const item of data.items) {
      const vatCode = this.vatRateToCode(item.vatRate);
      // Format Datecs: <Denumire>\t<Cantitate>*<Pret>;<CotaTVA>
      cmds.push(
        `${DatecsDriver.CMD.SELL_ITEM}${item.name}\t${item.quantity}*${item.unitPrice.toFixed(2)};${vatCode}`
      );
    }

    // Plati
    for (const payment of data.payments) {
      const payCode = payment.type === "cash" ? "P" : "C";
      cmds.push(
        `${DatecsDriver.CMD.PAYMENT}${payCode}${payment.amount.toFixed(2)}`
      );
    }

    // Inchide bon
    cmds.push(DatecsDriver.CMD.CLOSE_RECEIPT);

    return cmds;
  }

  private vatRateToCode(rate: number): string {
    // Datecs FP: A=19%, B=9%, C=5%, D=0%
    const map: Record<number, string> = { 19: "A", 9: "B", 5: "C", 0: "D" };
    return map[rate] ?? "A";
  }

  private async sendCommands(commands: string[]): Promise<void> {
    // Trimitere comenzi catre printer via bridge IPC.
    // In bridge/Electron, aceasta metoda face comunicarea reala.
    for (const _cmd of commands) {
      await new Promise((r) => setTimeout(r, 5));
    }
  }

  private generateFiscalNumber(): string {
    return String(Date.now()).slice(-8);
  }
}
