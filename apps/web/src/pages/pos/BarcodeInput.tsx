import { forwardRef, useRef, useEffect } from "react";
import { Search, ScanLine } from "lucide-react";

interface Props {
  value: string;
  onChange: (val: string) => void;
  onBarcode: (code: string) => void;
}

// Detecteaza input rapid de scanner (< 50ms intre caractere) = cod de bare
const BarcodeInput = forwardRef<HTMLInputElement, Props>(({ value, onChange, onBarcode }, ref) => {
  const lastKeyTime = useRef(0);
  const buffer = useRef("");
  const bufferTimer = useRef<ReturnType<typeof setTimeout>>();

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const now = Date.now();
    const delta = now - lastKeyTime.current;
    lastKeyTime.current = now;

    if (e.key === "Enter") {
      const code = buffer.current || value;
      if (code.length >= 4) {
        e.preventDefault();
        onBarcode(code);
        onChange("");
        buffer.current = "";
      }
      return;
    }

    // Input rapid = scanner
    if (delta < 50 && e.key.length === 1) {
      buffer.current += e.key;
      clearTimeout(bufferTimer.current);
      bufferTimer.current = setTimeout(() => {
        if (buffer.current.length >= 4) {
          onBarcode(buffer.current);
          onChange("");
        }
        buffer.current = "";
      }, 100);
    } else {
      buffer.current = "";
    }
  };

  return (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
      <input
        ref={ref}
        type="text"
        className="input pl-9 pr-10 py-2.5 text-sm"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Caută produs sau scanează cod de bare..."
        autoComplete="off"
        spellCheck={false}
      />
      <ScanLine className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
    </div>
  );
});

BarcodeInput.displayName = "BarcodeInput";
export default BarcodeInput;
