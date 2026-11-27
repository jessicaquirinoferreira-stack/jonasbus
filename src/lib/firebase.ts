import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocFromServer,
  collection,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  BusinessLead,
  GeneratedSiteContent,
  GeneratedSiteRecord,
  OutreachStatus,
  SearchCampaign,
  ThemePreset,
} from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export function signOutUser() {
  return signOut(auth);
}

export function subscribeToAuth(callback: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, callback);
}

function clampString(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

export function makeSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

// --- Campaigns (searches collection) ---

export async function createSearchCampaign(
  userId: string,
  params: {
    query: string;
    city: string;
    niche: string;
    status: 'running' | 'paused' | 'completed';
    resultsCount: number;
    noWebsiteCount: number;
  }
): Promise<string> {
  const searchId = makeSafeId('cmp');
  const path = `searches/${searchId}`;
  try {
    await setDoc(doc(db, 'searches', searchId), {
      userId,
      query: clampString(params.query, 160) || 'Empresas',
      city: clampString(params.city, 120) || 'Brasil',
      niche: clampString(params.niche, 80),
      status: params.status,
      resultsCount: Math.max(0, Math.min(10000, Math.floor(params.resultsCount))),
      noWebsiteCount: Math.max(0, Math.min(10000, Math.floor(params.noWebsiteCount))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return searchId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSearchCampaign(
  searchId: string,
  params: {
    status: 'running' | 'paused' | 'completed';
    resultsCount: number;
    noWebsiteCount: number;
  }
): Promise<void> {
  const path = `searches/${searchId}`;
  try {
    await updateDoc(doc(db, 'searches', searchId), {
      status: params.status,
      resultsCount: Math.max(0, Math.min(10000, Math.floor(params.resultsCount))),
      noWebsiteCount: Math.max(0, Math.min(10000, Math.floor(params.noWebsiteCount))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSearchCampaign(searchId: string): Promise<void> {
  const path = `searches/${searchId}`;
  try {
    await deleteDoc(doc(db, 'searches', searchId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts && typeof (ts as { seconds: number }).seconds === 'number') {
    return (ts as { seconds: number }).seconds * 1000;
  }
  return 0;
}

export function subscribeToCampaigns(
  userId: string,
  onData: (campaigns: SearchCampaign[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'searches';
  const q = query(collection(db, path), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: SearchCampaign[] = snapshot.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SearchCampaign, 'id'>),
        }))
        .sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

// --- Leads (leads collection) ---

export async function saveLeadToCrm(
  userId: string,
  lead: BusinessLead
): Promise<string> {
  const leadId = lead.id && /^[a-zA-Z0-9_-]{1,128}$/.test(lead.id)
    ? lead.id
    : makeSafeId('lead');
  const path = `leads/${leadId}`;
  const cleanHours = (lead.openingHours || [])
    .slice(0, 14)
    .map((h) => clampString(h, 120));

  try {
    await setDoc(doc(db, 'leads', leadId), {
      userId,
      campaignId: clampString(lead.campaignId || '', 128),
      placeId: clampString(lead.placeId || leadId, 200),
      name: clampString(lead.name, 180) || 'Negócio Local',
      category: clampString(lead.category, 120),
      address: clampString(lead.address, 320),
      city: clampString(lead.city, 120),
      phone: clampString(lead.phone, 60),
      websiteUrl: clampString(lead.websiteUrl, 500),
      hasWebsite: Boolean(lead.hasWebsite),
      rating: Number.isFinite(lead.rating) ? Math.max(0, Math.min(5, lead.rating)) : 0,
      reviewCount: Number.isFinite(lead.reviewCount)
        ? Math.max(0, Math.min(1000000, Math.floor(lead.reviewCount)))
        : 0,
      businessStatus: clampString(lead.businessStatus || 'OPERATIONAL', 60),
      googleMapsUrl: clampString(lead.googleMapsUrl, 600),
      lat: Number.isFinite(lead.lat) ? Math.max(-90, Math.min(90, lead.lat)) : 0,
      lng: Number.isFinite(lead.lng) ? Math.max(-180, Math.min(180, lead.lng)) : 0,
      openingHours: cleanHours,
      outreachStatus: lead.outreachStatus || 'new',
      notes: clampString(lead.notes || '', 2000),
      generatedSiteId: clampString(lead.generatedSiteId || '', 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return leadId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateLeadOutreach(
  leadId: string,
  outreachStatus: OutreachStatus,
  notes: string
): Promise<void> {
  const path = `leads/${leadId}`;
  try {
    await updateDoc(doc(db, 'leads', leadId), {
      outreachStatus,
      notes: clampString(notes, 2000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function attachSiteToLead(
  leadId: string,
  siteId: string
): Promise<void> {
  const path = `leads/${leadId}`;
  try {
    await updateDoc(doc(db, 'leads', leadId), {
      outreachStatus: 'site_built',
      generatedSiteId: clampString(siteId, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteLeadFromCrm(leadId: string): Promise<void> {
  const path = `leads/${leadId}`;
  try {
    await deleteDoc(doc(db, 'leads', leadId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToLeads(
  userId: string,
  onData: (leads: BusinessLead[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'leads';
  const q = query(collection(db, path), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: BusinessLead[] = snapshot.docs
        .map((d) => ({
          id: d.id,
          savedInCrm: true,
          ...(d.data() as Omit<BusinessLead, 'id'>),
        }))
        .sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

// --- Generated Sites (sites collection) ---

function sanitizeSiteContent(content: GeneratedSiteContent): GeneratedSiteContent {
  return {
    ...content,
    tagline: clampString(content.tagline, 160),
    heroHeadline: clampString(content.heroHeadline, 240),
    heroSubheadline: clampString(content.heroSubheadline, 600),
    aboutTitle: clampString(content.aboutTitle, 200),
    aboutBody: clampString(content.aboutBody, 2500),
    aboutQuote: clampString(content.aboutQuote, 300),
    ctaLabel: clampString(content.ctaLabel, 100) || 'Entrar em Contato',
    secondaryCtaLabel: clampString(content.secondaryCtaLabel, 100) || 'Conhecer Serviços',
    servicesTitle: clampString(content.servicesTitle, 160),
    servicesSubtitle: clampString(content.servicesSubtitle, 320),
    services: (content.services || []).slice(0, 12).map((s, idx) => ({
      number: clampString(s.number || `0${idx + 1}`, 10),
      title: clampString(s.title, 120),
      description: clampString(s.description, 400),
      detail: clampString(s.detail, 120),
    })),
    highlights: (content.highlights || []).slice(0, 8).map((h) => ({
      title: clampString(h.title, 120),
      description: clampString(h.description, 320),
      metricLabel: clampString(h.metricLabel, 80),
      metricValue: clampString(h.metricValue, 40),
    })),
    processSteps: (content.processSteps || []).slice(0, 6).map((p, idx) => ({
      step: clampString(p.step || `0${idx + 1}`, 10),
      title: clampString(p.title, 120),
      description: clampString(p.description, 320),
    })),
    faq: (content.faq || []).slice(0, 10).map((f) => ({
      question: clampString(f.question, 200),
      answer: clampString(f.answer, 600),
    })),
    contactHeading: clampString(content.contactHeading, 160),
    contactSubheading: clampString(content.contactSubheading, 320),
    whatsappGreeting: clampString(content.whatsappGreeting, 320),
    seoTitle: clampString(content.seoTitle, 160),
    seoDescription: clampString(content.seoDescription, 300),
    businessAddress: clampString(content.businessAddress, 320),
    businessCity: clampString(content.businessCity, 120),
    businessPhone: clampString(content.businessPhone, 60),
    businessRating: Number.isFinite(content.businessRating) ? content.businessRating : 0,
    businessReviewCount: Number.isFinite(content.businessReviewCount)
      ? Math.floor(content.businessReviewCount)
      : 0,
    businessGoogleMapsUrl: clampString(content.businessGoogleMapsUrl, 600),
    businessOpeningHours: (content.businessOpeningHours || [])
      .slice(0, 14)
      .map((h) => clampString(h, 120)),
    heroImageUrl: clampString(content.heroImageUrl, 500),
    galleryImageUrl: clampString(content.galleryImageUrl || '', 500),
  };
}

export async function saveGeneratedSite(
  userId: string,
  site: {
    id?: string;
    leadId?: string;
    placeId?: string;
    businessName: string;
    niche: string;
    themePreset: ThemePreset;
    published: boolean;
    content: GeneratedSiteContent;
  }
): Promise<string> {
  const isUpdate = Boolean(site.id && /^[a-zA-Z0-9_-]{1,128}$/.test(site.id));
  const siteId = isUpdate ? site.id! : makeSafeId('site');
  const path = `sites/${siteId}`;
  const cleanContent = sanitizeSiteContent(site.content);

  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'sites', siteId), {
        businessName: clampString(site.businessName, 180) || 'Negócio Local',
        niche: clampString(site.niche, 80) || 'Serviços',
        themePreset: site.themePreset,
        published: Boolean(site.published),
        content: cleanContent,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'sites', siteId), {
        userId,
        leadId: clampString(site.leadId || '', 128),
        placeId: clampString(site.placeId || '', 200),
        businessName: clampString(site.businessName, 180) || 'Negócio Local',
        niche: clampString(site.niche, 80) || 'Serviços',
        themePreset: site.themePreset,
        published: Boolean(site.published),
        content: cleanContent,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return siteId;
  } catch (error) {
    handleFirestoreError(
      error,
      isUpdate ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function toggleSitePublished(
  siteId: string,
  published: boolean
): Promise<void> {
  const path = `sites/${siteId}`;
  try {
    await updateDoc(doc(db, 'sites', siteId), {
      published: Boolean(published),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGeneratedSite(siteId: string): Promise<void> {
  const path = `sites/${siteId}`;
  try {
    await deleteDoc(doc(db, 'sites', siteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getPublicSiteById(
  siteId: string
): Promise<GeneratedSiteRecord | null> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(siteId)) return null;
  const path = `sites/${siteId}`;
  try {
    const snap = await getDoc(doc(db, 'sites', siteId));
    if (!snap.exists()) return null;
    return {
      id: snap.id,
      ...(snap.data() as Omit<GeneratedSiteRecord, 'id'>),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeToSites(
  userId: string,
  onData: (sites: GeneratedSiteRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'sites';
  const q = query(collection(db, path), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: GeneratedSiteRecord[] = snapshot.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<GeneratedSiteRecord, 'id'>),
        }))
        .sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}
