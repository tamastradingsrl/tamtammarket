export * from "./types";
export { DatecsDriver } from "./drivers/datecs";
export { NoneDriver } from "./drivers/none";

import type { PrinterType } from "@tamtam/shared";
import type { IPrinterDriver } from "./types";
import { DatecsDriver } from "./drivers/datecs";
import { NoneDriver } from "./drivers/none";

export function createPrinterDriver(type: PrinterType): IPrinterDriver {
  switch (type) {
    case "datecs":
      return new DatecsDriver();
    case "none":
    default:
      return new NoneDriver();
  }
}
