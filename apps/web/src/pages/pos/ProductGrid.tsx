import { formatCurrency } from "@/lib/utils";
import type { ProductWithStock } from "@tamtam/shared";

interface Props {
  products: ProductWithStock[];
  onSelect: (product: ProductWithStock) => void;
}

export default function ProductGrid({ products, onSelect }: Props) {
  if (products.length === 0) {
    return (
      <div className="text-center text-slate-600 py-12">
        <p className="text-sm">Niciun produs găsit</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2">
      {products.map((product) => {
        const lowStock = (product.stock ?? 0) <= product.minStock;
        return (
          <button
            key={product.id}
            onClick={() => onSelect(product)}
            className="relative bg-slate-800 hover:bg-slate-700 active:bg-slate-600 border border-slate-700
                       hover:border-slate-600 rounded-xl p-3 text-left transition-all duration-100
                       flex flex-col gap-1.5 group"
          >
            {/* Badge stoc scazut */}
            {lowStock && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500" />
            )}

            {/* Categorie (culoare) */}
            <div
              className="w-8 h-1 rounded-full mb-0.5"
              style={{ backgroundColor: (product as any).categoryColor ?? "#475569" }}
            />

            <p className="text-sm font-medium text-slate-100 leading-tight line-clamp-2 group-hover:text-white">
              {product.name}
            </p>

            {product.barcode && (
              <p className="text-xs text-slate-600 font-mono">{product.barcode}</p>
            )}

            <div className="mt-auto flex items-end justify-between">
              <p className="text-base font-bold text-blue-400 font-mono">
                {formatCurrency(product.price)}
              </p>
              <p className="text-xs text-slate-500">{product.unit}</p>
            </div>
          </button>
        );
      })}
    </div>
  );
}
