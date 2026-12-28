export type RegionCode = "UK" | "KR";

export type CategorySlug = "food-spices" | "traditional-goods" | "mix";

export type FulfillmentMode = "pickup" | "delivery" | "both";

export type ContactApp = "WhatsApp" | "Telegram" | "KakaoTalk";

export type ArtKind =
  | "injera"
  | "berbere"
  | "shiro"
  | "coffee"
  | "kemis"
  | "jebena"
  | "mesob"
  | "netela"
  | "kolo"
  | "bundle";

export type Locale = "en" | "am";

export type SortOption = "featured" | "newest" | "price-asc" | "price-desc";

export interface RegionInfo {
  code: RegionCode;
  name: string;
  nameAm: string;
  shortName: string;
  currencyCode: "GBP" | "KRW";
  currencySymbol: "£" | "₩";
  cities: string[];
  defaultContact: ContactApp;
  deliveryNote: string;
}

export interface CategoryInfo {
  slug: CategorySlug;
  label: string;
  labelAm: string;
  description: string;
  descriptionAm: string;
  art: ArtKind;
}

export interface Seller {
  id: string;
  name: string;
  initials: string;
  region: RegionCode;
  city: string;
  verified: boolean;
  rating: number;
  reviewCount: number;
  responseTime: string;
  memberSince: string;
  contactApp: ContactApp;
  contactHandle: string;
  story: string;
  specialties: string[];
}

export interface Review {
  id: string;
  sellerId: string;
  listingId?: string;
  author: string;
  city: string;
  rating: number;
  tags: string[];
  comment: string;
  date: string;
}

export interface Listing {
  id: string;
  title: string;
  shortTitle?: string;
  description: string;
  details: string[];
  price: number;
  unit: string;
  region: RegionCode;
  city: string;
  neighborhood?: string;
  category: CategorySlug;
  fulfillment: FulfillmentMode;
  schedule: string;
  sellerId: string;
  sellerName: string;
  sellerRating: number;
  sellerVerified: boolean;
  contactApp: ContactApp;
  contactHandle: string;
  art: ArtKind;
  badge?: string;
  featured?: boolean;
  createdAt: string;
  isCustom?: boolean;
}

export interface BagItem {
  listingId: string;
  quantity: number;
  fulfillmentChoice: "pickup" | "delivery";
}

export interface SentRequest {
  id: string;
  sellerId: string;
  sellerName: string;
  region: RegionCode;
  contactApp: ContactApp;
  contactHandle: string;
  fulfillmentChoice: "pickup" | "delivery";
  items: { title: string; quantity: number; price: number; unit: string }[];
  total: number;
  note: string;
  sentAt: string;
}
