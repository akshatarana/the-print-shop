export interface Product {
  _id: string;
  name: string;
  slug: string;
  category: string;
  shortDescription?: string;
  description?: string;
  features: string[];
  startingPrice?: number;
  priceUnit?: string;
  leadTime?: string;
  featured?: boolean;
  active?: boolean;
  sortOrder?: number;
  imageUrl: string | null;
}
export interface CatalogueMeta { categories: string[]; businessName: string; currency: string }
