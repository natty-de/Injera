export type RegionCode = "UK" | "KR";

export type CategorySlug = "food-spices" | "traditional-goods" | "mix";

export interface RegionInfo {
  code: RegionCode;
  name: string;
  shortName: string;
  currencyCode: "GBP" | "KRW";
  currencySymbol: "£" | "₩";
  hubs: string;
}

export interface CategoryInfo {
  slug: CategorySlug;
  label: string;
  description: string;
  accentBg: string;
  accentText: string;
}

export interface Listing {
  id: string;
  title: string;
  description: string;
  price: number;
  unit: string;
  region: RegionCode;
  city: string;
  category: CategorySlug;
  sellerName: string;
  badge?: string;
}

export const REGIONS: Record<RegionCode, RegionInfo> = {
  UK: {
    code: "UK",
    name: "United Kingdom",
    shortName: "UK",
    currencyCode: "GBP",
    currencySymbol: "£",
    hubs: "London, Manchester, Birmingham & Leeds",
  },
  KR: {
    code: "KR",
    name: "South Korea",
    shortName: "South Korea",
    currencyCode: "KRW",
    currencySymbol: "₩",
    hubs: "Seoul, Itaewon, Suwon & Ansan",
  },
};

export const REGION_LIST: RegionInfo[] = [REGIONS.UK, REGIONS.KR];

export const CATEGORIES: CategoryInfo[] = [
  {
    slug: "food-spices",
    label: "Food & Spices",
    description: "Injera, berbere, shiro, coffee & pantry staples",
    accentBg: "bg-[#f6e7dd]",
    accentText: "text-[#9c3f1d]",
  },
  {
    slug: "traditional-goods",
    label: "Traditional Goods",
    description: "Clothing, jebena pots, baskets & cultural crafts",
    accentBg: "bg-[#ebe8dc]",
    accentText: "text-[#584e2d]",
  },
  {
    slug: "mix",
    label: "Mix",
    description: "Bundles, gift boxes & community finds",
    accentBg: "bg-[#e3ece8]",
    accentText: "text-[#2c5c4b]",
  },
];

export const CATEGORY_MAP: Record<CategorySlug, CategoryInfo> = {
  "food-spices": CATEGORIES[0],
  "traditional-goods": CATEGORIES[1],
  mix: CATEGORIES[2],
};

export function formatPrice(amount: number, region: RegionCode): string {
  const { currencyCode } = REGIONS[region];
  const locale = region === "UK" ? "en-GB" : "ko-KR";

  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currencyCode,
    maximumFractionDigits: region === "KR" ? 0 : 2,
    minimumFractionDigits: region === "UK" && !Number.isInteger(amount) ? 2 : 0,
  }).format(amount);
}

export const SAMPLE_LISTINGS: Listing[] = [
  {
    id: "uk-teff-injera-10",
    title: "Fresh 100% Teff Injera",
    description:
      "Soft, tangy rolls fermented for three days and baked fresh every Friday morning for weekend pickup.",
    price: 12,
    unit: "pack of 10",
    region: "UK",
    city: "London · Peckham",
    category: "food-spices",
    sellerName: "Selam Kitchen",
    badge: "Fresh batch",
  },
  {
    id: "uk-berbere-mitmita",
    title: "Homemade Berbere & Mitmita Duo",
    description:
      "Sun-dried chili blends ground with korarima, fenugreek, and roasted spices in sealed jars.",
    price: 14.5,
    unit: "2 × 200g jars",
    region: "UK",
    city: "Birmingham",
    category: "food-spices",
    sellerName: "Tadesse Spices",
  },
  {
    id: "uk-habesha-kemis",
    title: "Handwoven Cotton Habesha Kemis",
    description:
      "Classic white sheer cotton dress with subtle gold and burgundy tibeb trim. Ready to ship in the UK.",
    price: 135,
    unit: "each",
    region: "UK",
    city: "London · Finchley",
    category: "traditional-goods",
    sellerName: "Mekdes Atelier",
    badge: "Handmade",
  },
  {
    id: "uk-jebena-pot",
    title: "Traditional Clay Jebena Coffee Pot",
    description:
      "Seasoned black clay pouring pot paired with a woven base ring for home buna ceremonies.",
    price: 38,
    unit: "set of 2",
    region: "UK",
    city: "Manchester",
    category: "traditional-goods",
    sellerName: "Abyssinia Home",
  },
  {
    id: "uk-coffee-ceremony-box",
    title: "Coffee Ceremony Starter Box",
    description:
      "Green Yirgacheffe beans, frankincense resin, charcoal discs, and roasted barley kolo in one box.",
    price: 29,
    unit: "bundle",
    region: "UK",
    city: "Leeds",
    category: "mix",
    sellerName: "Buna Collective",
    badge: "Popular",
  },
  {
    id: "kr-teff-injera-6",
    title: "Weekend Teff Injera Pack",
    description:
      "Small-batch injera made in Seoul with imported teff flour. Pickup near Itaewon station or courier.",
    price: 18000,
    unit: "pack of 6",
    region: "KR",
    city: "Seoul · Itaewon",
    category: "food-spices",
    sellerName: "Habesha Table Seoul",
    badge: "Fresh batch",
  },
  {
    id: "kr-shiro-kibbeh",
    title: "Shiro Powder & Spiced Butter Bundle",
    description:
      "Roasted chickpea shiro paired with fragrant homemade niter kibbeh for a quick comforting wat.",
    price: 22000,
    unit: "bundle",
    region: "KR",
    city: "Suwon",
    category: "food-spices",
    sellerName: "Hana Pantry",
  },
  {
    id: "kr-mesob-basket",
    title: "Woven Mesob Serving Basket",
    description:
      "Brightly patterned handwoven basket with fitted lid, sized for family meals or living room display.",
    price: 65000,
    unit: "each",
    region: "KR",
    city: "Ansan",
    category: "traditional-goods",
    sellerName: "Addis Crafts KR",
    badge: "Handmade",
  },
  {
    id: "kr-habesha-care-package",
    title: "Habesha Care Package",
    description:
      "A cozy mix of roasted Sidamo coffee, spicy kolo snack packs, and a lightweight woven netela scarf.",
    price: 48000,
    unit: "gift box",
    region: "KR",
    city: "Seoul · Mapo",
    category: "mix",
    sellerName: "Zema Finds",
  },
];
