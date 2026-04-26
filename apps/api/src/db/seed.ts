import bcrypt from "bcryptjs";
import { sql } from "./client";

async function seed() {
  console.log("Seeding demo data...");

  // Tenant demo
  const [tenant] = await sql`
    INSERT INTO tenants (name, cui, email, subscription_plan, subscription_status)
    VALUES ('Demo SRL', 'RO12345678', 'admin@demo.tamtammarket.ro', 'professional', 'active')
    ON CONFLICT (cui) DO UPDATE SET name = EXCLUDED.name
    RETURNING id
  `;

  // Magazin demo
  const [store] = await sql`
    INSERT INTO stores (tenant_id, name, address, county)
    VALUES (${tenant.id}, 'Supermarket Central', 'Str. Unirii 1', 'București')
    ON CONFLICT DO NOTHING
    RETURNING id
  `;

  if (!store) {
    console.log("Seed already applied.");
    await sql.end();
    return;
  }

  // Terminal demo
  const [terminal] = await sql`
    INSERT INTO terminals (store_id, tenant_id, name, printer_type)
    VALUES (${store.id}, ${tenant.id}, 'Casa 1', 'datecs')
    RETURNING id
  `;

  // Admin user
  const hash = await bcrypt.hash("admin123", 12);
  const [user] = await sql`
    INSERT INTO users (tenant_id, email, password_hash, first_name, last_name, role)
    VALUES (${tenant.id}, 'admin@demo.tamtammarket.ro', ${hash}, 'Admin', 'Demo', 'admin')
    ON CONFLICT (email) DO NOTHING
    RETURNING id
  `;

  if (user) {
    await sql`
      INSERT INTO user_stores (user_id, store_id) VALUES (${user.id}, ${store.id})
      ON CONFLICT DO NOTHING
    `;
  }

  // Rate TVA Romania
  await sql`
    INSERT INTO vat_rates (tenant_id, name, rate, is_default) VALUES
    (${tenant.id}, 'Standard 19%', 19, true),
    (${tenant.id}, 'Redusă 9%', 9, false),
    (${tenant.id}, 'Redusă 5%', 5, false),
    (${tenant.id}, 'Scutit 0%', 0, false)
    ON CONFLICT DO NOTHING
  `;

  // Categorii produse
  const categories = await sql`
    INSERT INTO product_categories (tenant_id, name, color, icon, display_order) VALUES
    (${tenant.id}, 'Alimentare', '#22c55e', 'shopping-basket', 1),
    (${tenant.id}, 'Băuturi', '#3b82f6', 'cup-soda', 2),
    (${tenant.id}, 'Lactate', '#eab308', 'milk', 3),
    (${tenant.id}, 'Carne & Mezeluri', '#ef4444', 'beef', 4),
    (${tenant.id}, 'Panificație', '#f97316', 'bread-slice', 5),
    (${tenant.id}, 'Produse curatenie', '#a855f7', 'sparkles', 6),
    (${tenant.id}, 'Cosmetice', '#ec4899', 'heart', 7)
    RETURNING id, name
  `;

  const catMap = Object.fromEntries(categories.map((c) => [c.name, c.id]));

  const [vatDefault] = await sql`
    SELECT id FROM vat_rates WHERE tenant_id = ${tenant.id} AND is_default = true LIMIT 1
  `;
  const [vat9] = await sql`
    SELECT id FROM vat_rates WHERE tenant_id = ${tenant.id} AND rate = 9 LIMIT 1
  `;

  // Produse demo
  const products = [
    { name: "Pâine albă 500g", barcode: "5941234567890", price: 2.5, sku: "PAIN-001", cat: "Panificație", vatId: vat9.id },
    { name: "Lapte Zuzu 1L", barcode: "5941234567891", price: 7.99, sku: "LACT-001", cat: "Lactate", vatId: vat9.id },
    { name: "Apă plată 2L", barcode: "5941234567892", price: 3.5, sku: "BAUT-001", cat: "Băuturi", vatId: vat9.id },
    { name: "Salam Sibiu 100g", barcode: "5941234567893", price: 8.5, sku: "CARN-001", cat: "Carne & Mezeluri", vatId: vat9.id },
    { name: "Detergent OMO 1.5kg", barcode: "5941234567894", price: 28.99, sku: "CURA-001", cat: "Produse curatenie", vatId: vatDefault.id },
    { name: "Brânză telemea 200g", barcode: "5941234567895", price: 12.5, sku: "LACT-002", cat: "Lactate", vatId: vat9.id },
    { name: "Ulei floarea soarelui 1L", barcode: "5941234567896", price: 9.99, sku: "ALIM-001", cat: "Alimentare", vatId: vat9.id },
    { name: "Zahăr 1kg", barcode: "5941234567897", price: 6.5, sku: "ALIM-002", cat: "Alimentare", vatId: vat9.id },
  ];

  for (const p of products) {
    const vatRate = p.vatId === vat9.id ? 9 : 19;
    const priceWithoutVat = parseFloat((p.price / (1 + vatRate / 100)).toFixed(2));

    const [product] = await sql`
      INSERT INTO products (tenant_id, category_id, vat_rate_id, name, barcode, sku, price, price_without_vat, purchase_price, min_stock)
      VALUES (
        ${tenant.id}, ${catMap[p.cat]}, ${p.vatId},
        ${p.name}, ${p.barcode}, ${p.sku},
        ${p.price}, ${priceWithoutVat}, ${parseFloat((p.price * 0.7).toFixed(2))}, 10
      )
      ON CONFLICT DO NOTHING
      RETURNING id
    `;

    if (product) {
      await sql`
        INSERT INTO stock (product_id, store_id, quantity)
        VALUES (${product.id}, ${store.id}, 100)
        ON CONFLICT DO NOTHING
      `;
    }
  }

  console.log(`  ✓ Tenant: ${tenant.id}`);
  console.log(`  ✓ Store: ${store.id}`);
  console.log(`  ✓ Terminal: ${terminal.id}`);
  console.log(`  ✓ ${products.length} produse adaugate`);
  console.log("\nSeed complete! Login: admin@demo.tamtammarket.ro / admin123");

  await sql.end();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
