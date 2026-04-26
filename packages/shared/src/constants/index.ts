export const VAT_RATES_RO = [
  { name: "Standard", rate: 19 },
  { name: "Redusă alimentare", rate: 9 },
  { name: "Redusă specială", rate: 5 },
  { name: "Scutit", rate: 0 },
] as const;

export const SUBSCRIPTION_PLANS = {
  starter: {
    name: "Starter",
    maxStores: 1,
    maxTerminals: 2,
    maxProducts: 1000,
    priceMonthly: 99,
  },
  professional: {
    name: "Professional",
    maxStores: 5,
    maxTerminals: 10,
    maxProducts: 10000,
    priceMonthly: 299,
  },
  enterprise: {
    name: "Enterprise",
    maxStores: -1,
    maxTerminals: -1,
    maxProducts: -1,
    priceMonthly: 799,
  },
} as const;

export const PAYMENT_METHODS = {
  cash: "Numerar",
  card: "Card",
  voucher: "Voucher",
} as const;

export const PRODUCT_UNITS = {
  buc: "Bucată",
  kg: "Kilogram",
  g: "Gram",
  l: "Litru",
  ml: "Mililitru",
  m: "Metru",
  mp: "Metru pătrat",
  mc: "Metru cub",
} as const;

export const ROMANIAN_COUNTIES = [
  "Alba", "Arad", "Argeș", "Bacău", "Bihor", "Bistrița-Năsăud",
  "Botoșani", "Brașov", "Brăila", "București", "Buzău", "Caraș-Severin",
  "Călărași", "Cluj", "Constanța", "Covasna", "Dâmbovița", "Dolj",
  "Galați", "Giurgiu", "Gorj", "Harghita", "Hunedoara", "Ialomița",
  "Iași", "Ilfov", "Maramureș", "Mehedinți", "Mureș", "Neamț",
  "Olt", "Prahova", "Satu Mare", "Sălaj", "Sibiu", "Suceava",
  "Teleorman", "Timiș", "Tulcea", "Vaslui", "Vâlcea", "Vrancea",
] as const;
