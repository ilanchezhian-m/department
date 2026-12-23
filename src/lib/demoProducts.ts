export interface DemoProductSeed {
  name: string;
  barcode: string | null;
  unit: string;
  pricePaise: number;
}

export const ALLOWED_UNITS = ["pcs", "kg", "g", "l", "ml", "pack"] as const;
export type ProductUnit = (typeof ALLOWED_UNITS)[number];

export const DEMO_PRODUCTS: DemoProductSeed[] = [
  { name: "Toor Dal (Loose)", barcode: null, unit: "kg", pricePaise: 16500 },
  { name: "Sugar (Loose)", barcode: null, unit: "kg", pricePaise: 4600 },
  { name: "Sona Masoori Rice", barcode: null, unit: "kg", pricePaise: 6200 },
  { name: "Basmati Rice", barcode: null, unit: "kg", pricePaise: 11800 },
  { name: "Moong Dal (Loose)", barcode: null, unit: "kg", pricePaise: 13200 },
  { name: "Chakki Fresh Atta 1kg", barcode: "890100000101", unit: "pack", pricePaise: 5400 },
  { name: "Sunflower Cooking Oil 1L", barcode: "890100000102", unit: "pcs", pricePaise: 14500 },
  { name: "Mustard Oil 1L", barcode: "890100000103", unit: "pcs", pricePaise: 16800 },
  { name: "Tea Powder 250g", barcode: "890100000104", unit: "pack", pricePaise: 11000 },
  { name: "Instant Coffee 50g", barcode: "890100000105", unit: "pcs", pricePaise: 13500 },
  { name: "Iodized Salt 1kg", barcode: "890100000106", unit: "pack", pricePaise: 2800 },
  { name: "Turmeric Powder 100g", barcode: "890100000107", unit: "pack", pricePaise: 3600 },
  { name: "Red Chilli Powder 100g", barcode: "890100000108", unit: "pack", pricePaise: 4800 },
  { name: "Parle-G Biscuit", barcode: "890100000109", unit: "pcs", pricePaise: 1000 },
  { name: "Toned Milk 500ml", barcode: "890100000110", unit: "pack", pricePaise: 2800 },
  { name: "Bath Soap 100g", barcode: "890100000111", unit: "pcs", pricePaise: 3800 },
  { name: "Toothpaste 100g", barcode: "890100000112", unit: "pcs", pricePaise: 6500 },
  { name: "Detergent Powder 500g", barcode: "890100000113", unit: "pack", pricePaise: 5800 },
  { name: "Masala Potato Chips", barcode: "890100000114", unit: "pcs", pricePaise: 2000 },
  { name: "Safety Matchbox", barcode: "890100000115", unit: "pcs", pricePaise: 200 },
];
