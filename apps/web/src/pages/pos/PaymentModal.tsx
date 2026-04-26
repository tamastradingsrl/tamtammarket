import { useState } from "react";
import { X, Banknote, CreditCard, Loader2, CheckCircle } from "lucide-react";
import { formatCurrency } from "@/lib/utils";

interface Props {
  total: number;
  vatBreakdown: Array<{ rate: number; base: number; amount: number }>;
  onConfirm: (payments: Array<{ method: string; amount: number; changeGiven?: number }>) => void;
  onClose: () => void;
  isLoading: boolean;
}

type Method = "cash" | "card" | "mixed";

const QUICK_AMOUNTS = [5, 10, 20, 50, 100, 200];

export default function PaymentModal({ total, vatBreakdown, onConfirm, onClose, isLoading }: Props) {
  const [method, setMethod] = useState<Method>("cash");
  const [cashInput, setCashInput] = useState("");
  const [cardAmount, setCardAmount] = useState(String(total.toFixed(2)));

  const cashAmount = parseFloat(cashInput || "0");
  const change = cashAmount - total;

  function handleNumpad(val: string) {
    setCashInput((prev) => {
      if (val === "C") return "";
      if (val === "⌫") return prev.slice(0, -1);
      if (val === "." && prev.includes(".")) return prev;
      if (prev === "0" && val !== ".") return val;
      return prev + val;
    });
  }

  function handleQuickAmount(amount: number) {
    setCashInput(amount.toFixed(2));
  }

  function handleConfirm() {
    if (method === "cash") {
      if (cashAmount < total) {
        return;
      }
      onConfirm([{ method: "cash", amount: total, changeGiven: Math.max(0, change) }]);
    } else if (method === "card") {
      onConfirm([{ method: "card", amount: total }]);
    } else {
      const card = parseFloat(cardAmount || "0");
      const cash = total - card;
      if (cash < 0 || card > total) return;
      onConfirm([
        { method: "card", amount: card },
        { method: "cash", amount: cash },
      ]);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-800">
          <h2 className="text-lg font-bold text-white">Plată</h2>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-300">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Total */}
        <div className="px-5 py-4 bg-slate-800/50">
          <div className="flex justify-between items-center mb-2">
            <span className="text-slate-400">De plată</span>
            <span className="text-3xl font-bold text-white font-mono">{formatCurrency(total)}</span>
          </div>
          {/* TVA breakdown */}
          <div className="flex gap-4 text-xs text-slate-500">
            {vatBreakdown.map((v) => (
              <span key={v.rate}>
                TVA {v.rate}%: {formatCurrency(v.amount)} (baza: {formatCurrency(v.base)})
              </span>
            ))}
          </div>
        </div>

        {/* Metoda plata */}
        <div className="px-5 pt-4">
          <div className="flex gap-2 mb-4">
            {(["cash", "card", "mixed"] as Method[]).map((m) => (
              <button
                key={m}
                onClick={() => setMethod(m)}
                className={`flex-1 py-2.5 rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-1.5 ${
                  method === m
                    ? "bg-blue-600 text-white"
                    : "bg-slate-800 text-slate-400 hover:bg-slate-700"
                }`}
              >
                {m === "cash" && <><Banknote className="w-4 h-4" /> Numerar</>}
                {m === "card" && <><CreditCard className="w-4 h-4" /> Card</>}
                {m === "mixed" && <><Banknote className="w-3 h-3" /><CreditCard className="w-3 h-3" /> Mixt</>}
              </button>
            ))}
          </div>

          {/* Numerar */}
          {(method === "cash" || method === "mixed") && (
            <div className="space-y-3">
              {method === "mixed" && (
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Suma card (RON)</label>
                  <input
                    className="input text-right font-mono text-lg"
                    value={cardAmount}
                    onChange={(e) => setCardAmount(e.target.value)}
                    type="number"
                    min="0"
                    max={total}
                    step="0.01"
                  />
                  <p className="text-xs text-slate-500 mt-1">
                    Rest numerar: {formatCurrency(Math.max(0, total - parseFloat(cardAmount || "0")))}
                  </p>
                </div>
              )}

              {method === "cash" && (
                <>
                  {/* Sume rapide */}
                  <div className="grid grid-cols-6 gap-1.5">
                    {QUICK_AMOUNTS.map((amt) => (
                      <button
                        key={amt}
                        onClick={() => handleQuickAmount(amt)}
                        className="pos-key py-2 text-sm"
                      >
                        {amt}
                      </button>
                    ))}
                  </div>

                  {/* Display suma */}
                  <div className="bg-slate-950 rounded-xl p-3 text-right">
                    <p className="text-xs text-slate-500 mb-0.5">Suma primită</p>
                    <p className="text-2xl font-mono font-bold text-white">
                      {formatCurrency(cashAmount)}
                    </p>
                    {cashAmount >= total && (
                      <p className="text-green-400 text-sm mt-1">
                        Rest: {formatCurrency(change)}
                      </p>
                    )}
                    {cashAmount > 0 && cashAmount < total && (
                      <p className="text-red-400 text-sm mt-1">
                        Insuficient: lipsesc {formatCurrency(total - cashAmount)}
                      </p>
                    )}
                  </div>

                  {/* Numpad */}
                  <div className="grid grid-cols-4 gap-2">
                    {["7","8","9","⌫","4","5","6","C","1","2","3","","0",".",    "",""].map((key, i) => {
                      if (key === "") return <div key={i} />;
                      return (
                        <button
                          key={i}
                          onClick={() => handleNumpad(key)}
                          className={`pos-key h-12 ${key === "⌫" ? "text-amber-400" : ""} ${key === "C" ? "text-red-400" : ""}`}
                        >
                          {key}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {method === "card" && (
            <div className="py-6 text-center">
              <CreditCard className="w-12 h-12 text-blue-400 mx-auto mb-2" />
              <p className="text-slate-300 text-sm">Prezentați cardul la terminal</p>
              <p className="text-2xl font-bold text-white font-mono mt-2">{formatCurrency(total)}</p>
            </div>
          )}
        </div>

        {/* Confirmare */}
        <div className="p-5 pt-3">
          <button
            onClick={handleConfirm}
            disabled={
              isLoading ||
              (method === "cash" && cashAmount < total) ||
              (method === "mixed" && parseFloat(cardAmount || "0") > total)
            }
            className="w-full pos-key-success py-4 text-base gap-2 rounded-xl font-bold"
          >
            {isLoading ? (
              <><Loader2 className="w-5 h-5 animate-spin" /> Se procesează...</>
            ) : (
              <><CheckCircle className="w-5 h-5" /> Finalizează &amp; Emite bon</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
