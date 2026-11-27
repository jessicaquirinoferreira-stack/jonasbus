export type OutreachStatus =
  | 'new'
  | 'contacted'
  | 'proposal_sent'
  | 'site_built'
  | 'closed';

export type ThemePreset = 'atelier' | 'obsidian' | 'clinical' | 'industrial';

export type NicheVisualKey =
  | 'gastronomy'
  | 'health'
  | 'beauty'
  | 'fitness'
  | 'corporate'
  | 'automotive';

export type TypographyStyle = 'editorial' | 'geometric' | 'athletic';

export type LeadSource = 'google_maps' | 'openstreetmap';

export type SearchSourceMode = 'hybrid' | 'google_deep' | 'openstreetmap';

export interface BusinessLead {
  id?: string; // Firestore doc ID when saved
  placeId: string;
  source?: LeadSource;
  campaignId?: string;
  name: string;
  category: string;
  primaryType?: string;
  address: string;
  shortAddress?: string;
  city: string;
  phone: string;
  internationalPhone?: string;
  websiteUrl: string;
  hasWebsite: boolean;
  rating: number;
  reviewCount: number;
  businessStatus: string;
  googleMapsUrl: string;
  priceLevel?: string;
  plusCode?: string;
  lat: number;
  lng: number;
  openingHours: string[];
  openNow?: boolean | null;
  editorialSummary?: string;
  photoUrls?: string[];
  outreachStatus: OutreachStatus;
  notes: string;
  generatedSiteId?: string;
  savedInCrm?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SearchCampaign {
  id: string;
  userId: string;
  query: string;
  city: string;
  niche: string;
  status: 'running' | 'paused' | 'completed';
  resultsCount: number;
  noWebsiteCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SiteServiceItem {
  number: string;
  title: string;
  description: string;
  detail: string;
}

export interface SiteHighlightItem {
  title: string;
  description: string;
  metricLabel: string;
  metricValue: string;
}

export interface SiteProcessStep {
  step: string;
  title: string;
  description: string;
}

export interface SiteFaqItem {
  question: string;
  answer: string;
}

export interface GeneratedSiteContent {
  nicheVisualKey: NicheVisualKey;
  typographyStyle: TypographyStyle;
  tagline: string;
  heroHeadline: string;
  heroSubheadline: string;
  ctaLabel: string;
  secondaryCtaLabel: string;
  aboutTitle: string;
  aboutBody: string;
  aboutQuote: string;
  servicesTitle: string;
  servicesSubtitle: string;
  services: SiteServiceItem[];
  highlights: SiteHighlightItem[];
  processSteps: SiteProcessStep[];
  faq: SiteFaqItem[];
  contactHeading: string;
  contactSubheading: string;
  whatsappGreeting: string;
  seoTitle: string;
  seoDescription: string;
  // Embedded public business snapshot so standalone public preview works without reading private leads
  businessAddress: string;
  businessCity: string;
  businessPhone: string;
  businessRating: number;
  businessReviewCount: number;
  businessGoogleMapsUrl: string;
  businessOpeningHours: string[];
  heroImageUrl: string;
  galleryImageUrl?: string;
}

export interface GeneratedSiteRecord {
  id: string;
  userId: string;
  leadId?: string;
  placeId?: string;
  businessName: string;
  niche: string;
  themePreset: ThemePreset;
  published: boolean;
  content: GeneratedSiteContent;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlaceSearchFilters {
  query: string;
  city: string;
  minRating: number;
  openNow: boolean;
  onlyWithoutWebsite: boolean;
}
