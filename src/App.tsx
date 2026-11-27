import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { AnimatePresence, motion } from 'motion/react';
import type { User } from 'firebase/auth';
import {
  BookmarkCheck,
  BookmarkPlus,
  Building2,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  History,
  Layers,
  LayoutGrid,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  Pause,
  Phone,
  Play,
  Plus,
  Search,
  SplitSquareHorizontal,
  Square,
  Star,
  Table2,
  Trash2,
  Wand2,
} from 'lucide-react';
import type {
  BusinessLead,
  GeneratedSiteContent,
  GeneratedSiteRecord,
  OutreachStatus,
  SearchCampaign,
  SearchSourceMode,
  ThemePreset,
} from './types';
import {
  attachSiteToLead,
  createSearchCampaign,
  deleteGeneratedSite,
  deleteLeadFromCrm,
  deleteSearchCampaign,
  getPublicSiteById,
  saveGeneratedSite,
  saveLeadToCrm,
  signInWithGoogle,
  signOutUser,
  subscribeToAuth,
  subscribeToCampaigns,
  subscribeToLeads,
  subscribeToSites,
  toggleSitePublished,
  updateLeadOutreach,
  updateSearchCampaign,
} from './lib/firebase';
import {
  NICHE_HERO_IMAGES,
  OUTREACH_STATUS_META,
  QUICK_NICHE_PRESETS,
  THEME_PRESETS,
} from './lib/nicheAssets';
import {
  downloadGeneratedSiteHtml,
  exportLeadsToCsv,
  exportLeadsToExcel,
} from './lib/exportUtils';
import { MapsLeadViewport } from './components/MapsLeadViewport';
import { PlacesSearchBridge, type ClientPlacesSearchFn } from './components/PlacesSearchBridge';
import { LeadDetailDrawer } from './components/LeadDetailDrawer';
import { SiteBuilderStudioModal } from './components/SiteBuilderStudioModal';
import { GeneratedSitePreview } from './components/GeneratedSitePreview';
import { searchOpenStreetMapDirect } from './lib/osmClient';

type ActiveSection = 'prospection' | 'crm' | 'sites' | 'campaigns';
type WorkspaceViewMode = 'split' | 'table' | 'map';

export default function App() {
  // Check if URL is requesting a standalone public generated site preview (?site=siteId)
  const publicSiteId = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('site');
  }, []);

  if (publicSiteId) {
    return <PublicSiteRoute siteId={publicSiteId} />;
  }

  return <MainWorkspace />;
}

function PublicSiteRoute({ siteId }: { siteId: string }) {
  const [site, setSite] = useState<GeneratedSiteRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    getPublicSiteById(siteId)
      .then((record) => {
        if (!mounted) return;
        if (!record) {
          setError('Site não encontrado ou definido como privado.');
        } else {
          setSite(record);
          document.title = record.content.seoTitle || record.businessName;
        }
      })
      .catch(() => {
        if (!mounted) return;
        setError('Este site está privado ou indisponível no momento.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [siteId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F4] flex items-center justify-center">
        <div className="flex items-center gap-3 text-slate-600 text-sm">
          <Loader2 className="w-5 h-5 animate-spin" />
          Carregando site...
        </div>
      </div>
    );
  }

  if (error || !site) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center">
          <h1 className="font-display text-xl font-bold text-slate-900 mb-2">
            Visualização indisponível
          </h1>
          <p className="text-sm text-slate-600 mb-6">{error}</p>
          <a
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
          >
            Voltar ao MapaForge
          </a>
        </div>
      </div>
    );
  }

  return (
    <GeneratedSitePreview
      businessName={site.businessName}
      niche={site.niche}
      themePreset={site.themePreset}
      content={site.content}
      standalone={true}
    />
  );
}

function MainWorkspace() {
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  // Maps API key + Quota defense banner state
  const [mapsApiKey, setMapsApiKey] = useState<string>(
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''
  );
  const [mapsConfigStatus, setMapsConfigStatus] = useState<'loading' | 'ready' | 'unconfigured'>(
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY ? 'ready' : 'loading'
  );
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const clientPlacesSearchRef = useRef<ClientPlacesSearchFn | null>(null);

  // Navigation & view state
  const [activeSection, setActiveSection] = useState<ActiveSection>('prospection');
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>('split');

  // Extraction search form & filters
  const [queryInput, setQueryInput] = useState('Clínica Odontológica');
  const [cityInput, setCityInput] = useState('São Paulo, SP');
  const [searchSourceMode, setSearchSourceMode] = useState<SearchSourceMode>('hybrid');
  const [extractionTarget, setExtractionTarget] = useState<number>(120);
  const [minRating, setMinRating] = useState<number>(0);
  const [openNow, setOpenNow] = useState<boolean>(false);
  const [onlyWithoutWebsite, setOnlyWithoutWebsite] = useState<boolean>(false);
  const [treatSocialAsNoWebsite, setTreatSocialAsNoWebsite] = useState<boolean>(true);
  const [tableSearch, setTableSearch] = useState('');

  // Extraction results & resumable multi-quadrant checkpoint state
  const [extractedLeads, setExtractedLeads] = useState<BusinessLead[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [activeCampaignId, setActiveCampaignId] = useState<string | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [extractProgress, setExtractProgress] = useState(0);
  const [extractStatusText, setExtractStatusText] = useState<string>('');
  const [remainingQuadrants, setRemainingQuadrants] = useState<
    Array<{
      id: string;
      label: string;
      rectangle: {
        low: { latitude: number; longitude: number };
        high: { latitude: number; longitude: number };
      };
    }>
  >([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const stopRequestedRef = useRef(false);

  // Firestore synced collections
  const [crmLeads, setCrmLeads] = useState<BusinessLead[]>([]);
  const [savedSites, setSavedSites] = useState<GeneratedSiteRecord[]>([]);
  const [campaigns, setCampaigns] = useState<SearchCampaign[]>([]);

  // CRM filter
  const [crmStatusFilter, setCrmStatusFilter] = useState<'all' | OutreachStatus | 'no_website'>('all');

  // Selection, Detail Drawer & AI Site Builder Studio Modal
  const [selectedMapLead, setSelectedMapLead] = useState<BusinessLead | null>(null);
  const [drawerLead, setDrawerLead] = useState<BusinessLead | null>(null);
  const [studioLead, setStudioLead] = useState<BusinessLead | null>(null);
  const [studioExistingSite, setStudioExistingSite] = useState<GeneratedSiteRecord | null>(null);
  const [copiedSiteId, setCopiedSiteId] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3400);
  }, []);

  // Listen for global Google Maps quota exceeded event (Section 8 Case A)
  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Fetch provisioned Maps API key from backend if not injected via VITE_
  useEffect(() => {
    if (mapsApiKey) {
      setMapsConfigStatus('ready');
      return;
    }
    fetch('/api/config/maps')
      .then(async (r) => {
        const isJson = r.headers.get('content-type')?.includes('application/json');
        if (!r.ok || !isJson) return null;
        return r.json();
      })
      .then((d) => {
        if (d?.apiKey) {
          setMapsApiKey(d.apiKey);
          setMapsConfigStatus('ready');
        } else {
          setMapsConfigStatus('unconfigured');
        }
      })
      .catch(() => {
        setMapsConfigStatus('unconfigured');
      });
  }, [mapsApiKey]);

  // Subscribe to Firebase Auth
  useEffect(() => {
    return subscribeToAuth((u) => {
      setUser(u);
      setAuthReady(true);
    });
  }, []);

  // Subscribe to user's Firestore collections once authenticated
  useEffect(() => {
    if (!authReady || !user) {
      setCrmLeads([]);
      setSavedSites([]);
      setCampaigns([]);
      return;
    }

    const unsubLeads = subscribeToLeads(user.uid, setCrmLeads, (err) =>
      console.error('Leads listener error:', err)
    );
    const unsubSites = subscribeToSites(user.uid, setSavedSites, (err) =>
      console.error('Sites listener error:', err)
    );
    const unsubCampaigns = subscribeToCampaigns(user.uid, setCampaigns, (err) =>
      console.error('Campaigns listener error:', err)
    );

    return () => {
      unsubLeads();
      unsubSites();
      unsubCampaigns();
    };
  }, [authReady, user]);

  const handlePlacesBridgeReady = useCallback((fn: ClientPlacesSearchFn | null) => {
    clientPlacesSearchRef.current = fn;
  }, []);

  const handleSignIn = async () => {
    setAuthBusy(true);
    try {
      await signInWithGoogle();
      showToast('Conectado ao Firebase com sua conta Google.');
    } catch (err) {
      console.error(err);
      showToast('Não foi possível concluir o login Google.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    showToast('Sessão encerrada.');
  };

  // Lookup helpers to merge CRM/generated-site status into live extracted results
  const crmByPlaceId = useMemo(() => {
    const rec: Record<string, BusinessLead> = {};
    crmLeads.forEach((l) => {
      rec[l.placeId] = l;
    });
    return rec;
  }, [crmLeads]);

  const siteByPlaceId = useMemo(() => {
    const rec: Record<string, GeneratedSiteRecord> = {};
    savedSites.forEach((s) => {
      if (s.placeId) rec[s.placeId] = s;
    });
    return rec;
  }, [savedSites]);

  const isSocialOnlyUrl = useCallback((url: string): boolean => {
    if (!url) return false;
    return /(instagram\.com|facebook\.com|fb\.com|wa\.me|api\.whatsapp\.com|linktr\.ee|bio\.link|beacons\.ai|tiktok\.com)/i.test(
      url
    );
  }, []);

  const enrichedExtractedLeads = useMemo(() => {
    return extractedLeads.map((item) => {
      const saved = crmByPlaceId[item.placeId];
      const builtSite = siteByPlaceId[item.placeId];
      const rawHasWeb = Boolean(item.websiteUrl && item.websiteUrl.trim().length > 0);
      const socialOnly = rawHasWeb && isSocialOnlyUrl(item.websiteUrl);
      const effectiveHasWebsite = treatSocialAsNoWebsite ? rawHasWeb && !socialOnly : rawHasWeb;

      return {
        ...item,
        hasWebsite: effectiveHasWebsite,
        id: saved?.id || item.id,
        savedInCrm: Boolean(saved),
        outreachStatus: saved?.outreachStatus || item.outreachStatus || 'new',
        notes: saved?.notes || item.notes || '',
        generatedSiteId: builtSite?.id || saved?.generatedSiteId || item.generatedSiteId,
      };
    });
  }, [extractedLeads, crmByPlaceId, siteByPlaceId, treatSocialAsNoWebsite, isSocialOnlyUrl]);

  const visibleExtractedLeads = useMemo(() => {
    return enrichedExtractedLeads.filter((lead) => {
      if (onlyWithoutWebsite && lead.hasWebsite) return false;
      if (minRating > 0 && lead.rating < minRating) return false;
      if (tableSearch.trim()) {
        const q = tableSearch.toLowerCase();
        const match =
          lead.name.toLowerCase().includes(q) ||
          lead.category.toLowerCase().includes(q) ||
          lead.address.toLowerCase().includes(q) ||
          lead.phone.toLowerCase().includes(q) ||
          (lead.source === 'openstreetmap' ? 'openstreetmap' : 'google maps').includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [enrichedExtractedLeads, onlyWithoutWebsite, minRating, tableSearch]);

  const visibleOsmCount = useMemo(
    () => visibleExtractedLeads.filter((l) => l.source === 'openstreetmap').length,
    [visibleExtractedLeads]
  );

  const normalizeNameKey = (name: string) =>
    name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');

  const mergeUniqueLeads = (existing: BusinessLead[], incoming: BusinessLead[]): BusinessLead[] => {
    const byPlaceId = new Set<string>();
    const byNameGeo = new Set<string>();
    const combined: BusinessLead[] = [];

    const addLead = (lead: BusinessLead) => {
      if (byPlaceId.has(lead.placeId)) return;
      const nKey = normalizeNameKey(lead.name);
      const geoBucket =
        lead.lat && lead.lng ? `${lead.lat.toFixed(2)}_${lead.lng.toFixed(2)}` : 'nogeo';
      const fuzzyKey = `${nKey}_${geoBucket}`;
      if (nKey.length >= 4 && byNameGeo.has(fuzzyKey)) return;

      byPlaceId.add(lead.placeId);
      if (nKey.length >= 4) byNameGeo.add(fuzzyKey);
      combined.push(lead);
    };

    existing.forEach(addLead);
    incoming.forEach(addLead);
    return combined;
  };

  const mapServerPlaceToLead = (
    p: Record<string, unknown>,
    fallbackCategory: string,
    cityFallback: string
  ): BusinessLead => ({
    placeId: String(p.placeId || ''),
    source: p.source === 'openstreetmap' ? 'openstreetmap' : 'google_maps',
    name: String(p.name || 'Negócio Local'),
    category: String(p.category || fallbackCategory),
    primaryType: String(p.primaryType || ''),
    address: String(p.address || ''),
    shortAddress: String(p.shortAddress || ''),
    city: cityFallback,
    phone: String(p.phone || ''),
    internationalPhone: String(p.internationalPhone || ''),
    websiteUrl: String(p.websiteUrl || ''),
    hasWebsite: Boolean(p.hasWebsite),
    rating: Number(p.rating || 0),
    reviewCount: Number(p.reviewCount || 0),
    businessStatus: String(p.businessStatus || 'OPERATIONAL'),
    googleMapsUrl: String(p.googleMapsUrl || ''),
    priceLevel: String(p.priceLevel || ''),
    plusCode: String(p.plusCode || ''),
    lat: Number(p.lat || 0),
    lng: Number(p.lng || 0),
    openingHours: Array.isArray(p.openingHours) ? (p.openingHours as string[]) : [],
    openNow: typeof p.openNow === 'boolean' ? p.openNow : null,
    editorialSummary: String(p.editorialSummary || ''),
    photoUrls: Array.isArray(p.photoUrls) ? (p.photoUrls as string[]) : [],
    outreachStatus: 'new',
    notes: '',
  });

  const sleep = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

  // Execute high-volume real multi-page, multi-quadrant & multi-source extraction (>60 to 300+ businesses)
  const executeSearch = async (options?: {
    overrideQuery?: string;
    overrideCity?: string;
    overrideSource?: SearchSourceMode;
    overrideTarget?: number;
    appendMode?: 'next_page' | 'more_quadrants';
  }) => {
    const qVal = (options?.overrideQuery ?? queryInput).trim();
    const cVal = (options?.overrideCity ?? cityInput).trim();
    const mode = options?.overrideSource ?? searchSourceMode;
    const targetCount = options?.overrideTarget ?? extractionTarget;
    const appendMode = options?.appendMode;

    if (!qVal) {
      setSearchError('Digite um segmento ou tipo de negócio para iniciar a extração.');
      return;
    }

    stopRequestedRef.current = false;
    setSearchError(null);
    setIsExtracting(true);
    setIsPaused(false);
    setExtractProgress(8);

    const combinedQuery = cVal ? `${qVal} em ${cVal}` : qVal;
    let workingLeads: BusinessLead[] = appendMode ? [...extractedLeads] : [];
    if (!appendMode) {
      setExtractedLeads([]);
      setNextPageToken(null);
      setRemainingQuadrants([]);
    }

    let quotaHitDuringRun = false;
    let lastPageToken: string | null = appendMode === 'next_page' ? nextPageToken : null;
    let pendingQuadrants = appendMode === 'more_quadrants' ? [...remainingQuadrants] : [];

    const fetchGooglePage = async (params: {
      textQuery: string;
      pageToken?: string;
      locationRestriction?: {
        rectangle: {
          low: { latitude: number; longitude: number };
          high: { latitude: number; longitude: number };
        };
      };
    }): Promise<{ places: BusinessLead[]; nextPageToken: string | null; quotaExceeded?: boolean }> => {
      const res = await fetch('/api/places/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          textQuery: params.textQuery,
          minRating: minRating > 0 ? minRating : undefined,
          openNow: openNow || undefined,
          pageToken: params.pageToken,
          locationRestriction: params.locationRestriction,
          pageSize: 20,
        }),
      });

      const isJson = res.headers.get('content-type')?.includes('application/json');
      const payload = isJson ? await res.json() : null;
      if (res.status === 429 || payload?.quotaExceeded) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        return { places: [], nextPageToken: null, quotaExceeded: true };
      }
      if (!res.ok || !payload || !Array.isArray(payload.places)) {
        throw new Error(payload?.error || 'Google Places indisponível neste ambiente.');
      }

      return {
        places: payload.places.map((p: Record<string, unknown>) =>
          mapServerPlaceToLead(p, qVal, cVal)
        ),
        nextPageToken: payload.nextPageToken || null,
      };
    };

    try {
      // === MODE A: Append next page token only ===
      if (appendMode === 'next_page' && lastPageToken) {
        setExtractStatusText('Carregando próxima página do Google Maps...');
        const pageRes = await fetchGooglePage({
          textQuery: combinedQuery,
          pageToken: lastPageToken,
        });
        if (pageRes.quotaExceeded) {
          quotaHitDuringRun = true;
        } else {
          workingLeads = mergeUniqueLeads(workingLeads, pageRes.places);
          lastPageToken = pageRes.nextPageToken;
          setExtractedLeads(workingLeads);
          setNextPageToken(lastPageToken);
        }
      }

      // === MODE B: Sweep extra urban quadrants on demand ===
      else if (appendMode === 'more_quadrants') {
        const batch = pendingQuadrants.slice(0, 3);
        const rest = pendingQuadrants.slice(3);
        for (let i = 0; i < batch.length; i++) {
          if (stopRequestedRef.current) break;
          const quad = batch[i];
          setExtractStatusText(
            `Varrendo Google Maps · ${quad.label} (${i + 1}/${batch.length}) · ${workingLeads.length} empresas...`
          );
          setExtractProgress(Math.round(((i + 1) / batch.length) * 90));

          const qRes = await fetchGooglePage({
            textQuery: qVal,
            locationRestriction: { rectangle: quad.rectangle },
          });
          if (qRes.quotaExceeded) {
            quotaHitDuringRun = true;
            break;
          }
          workingLeads = mergeUniqueLeads(workingLeads, qRes.places);
          setExtractedLeads(workingLeads);

          // Pull page 2 inside dense quadrants for extra yield
          if (qRes.nextPageToken && !stopRequestedRef.current) {
            await sleep(450);
            const qRes2 = await fetchGooglePage({
              textQuery: qVal,
              pageToken: qRes.nextPageToken,
              locationRestriction: { rectangle: quad.rectangle },
            });
            if (qRes2.quotaExceeded) {
              quotaHitDuringRun = true;
              break;
            }
            workingLeads = mergeUniqueLeads(workingLeads, qRes2.places);
            setExtractedLeads(workingLeads);
          }
        }
        setRemainingQuadrants(rest);
      }

      // === MODE C: Fresh Deep Multi-Page + Multi-Quadrant + Multi-Source Extraction ===
      else {
        const runGoogle = mode === 'google_deep' || mode === 'hybrid';
        const runOsm = mode === 'openstreetmap' || mode === 'hybrid';

        if (runGoogle) {
          // Step 1: Multi-page Google Places Text Search (up to 3 pages = 60 results!)
          const maxBasePages = 3;
          let pageToken: string | undefined = undefined;
          let serverWorked = false;

          for (let page = 1; page <= maxBasePages; page++) {
            if (stopRequestedRef.current || workingLeads.length >= targetCount) break;

            setExtractStatusText(
              `Google Maps · Página ${page}/${maxBasePages} · ${workingLeads.length} empresas encontradas...`
            );
            setExtractProgress(Math.min(45, Math.round((page / maxBasePages) * 40)));

            try {
              const res = await fetchGooglePage({
                textQuery: combinedQuery,
                pageToken,
              });
              if (res.quotaExceeded) {
                quotaHitDuringRun = true;
                break;
              }
              serverWorked = true;
              workingLeads = mergeUniqueLeads(workingLeads, res.places);
              setExtractedLeads(workingLeads);
              lastPageToken = res.nextPageToken;
              setNextPageToken(lastPageToken);

              if (!res.nextPageToken || res.places.length === 0) break;
              pageToken = res.nextPageToken;
              await sleep(450);
            } catch {
              if (page === 1 && !serverWorked && clientPlacesSearchRef.current) {
                setExtractStatusText('Consultando Google Maps via SDK do navegador...');
                const sdkPlaces = await clientPlacesSearchRef.current({
                  textQuery: combinedQuery,
                  city: cVal,
                  minRating: minRating > 0 ? minRating : undefined,
                  openNow,
                });
                workingLeads = mergeUniqueLeads(workingLeads, sdkPlaces);
                setExtractedLeads(workingLeads);
              }
              break;
            }
          }

          // Step 2: Spatial City Quadrants Sweep (>60 Google Maps businesses!)
          const googleQuadrantBudget =
            mode === 'google_deep'
              ? targetCount >= 200
                ? 8
                : targetCount >= 120
                ? 5
                : 2
              : targetCount >= 200
              ? 3
              : targetCount >= 120
              ? 2
              : 0;

          if (
            serverWorked &&
            !quotaHitDuringRun &&
            !stopRequestedRef.current &&
            cVal &&
            (workingLeads.length < targetCount || mode === 'google_deep')
          ) {
            setExtractStatusText(`Mapeando quadrantes urbanos de ${cVal}...`);
            try {
              const gridRes = await fetch('/api/geo/city-grid', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ city: cVal, gridSize: 3 }),
              });
              if (gridRes.ok) {
                const gridData = await gridRes.json();
                const allQuadrants = Array.isArray(gridData.quadrants) ? gridData.quadrants : [];
                const toSweep = allQuadrants.slice(0, googleQuadrantBudget);
                const leftover = allQuadrants.slice(googleQuadrantBudget);
                setRemainingQuadrants(leftover);

                for (let qi = 0; qi < toSweep.length; qi++) {
                  if (stopRequestedRef.current || workingLeads.length >= targetCount) {
                    setRemainingQuadrants([...toSweep.slice(qi), ...leftover]);
                    break;
                  }
                  const quad = toSweep[qi];
                  setExtractStatusText(
                    `Google Maps · Varrendo ${quad.label} (${qi + 1}/${toSweep.length}) · ${workingLeads.length} empresas...`
                  );
                  setExtractProgress(
                    Math.min(72, 42 + Math.round(((qi + 1) / Math.max(1, toSweep.length)) * 30))
                  );

                  try {
                    const qPage1 = await fetchGooglePage({
                      textQuery: qVal,
                      locationRestriction: { rectangle: quad.rectangle },
                    });
                    if (qPage1.quotaExceeded) {
                      quotaHitDuringRun = true;
                      setRemainingQuadrants([...toSweep.slice(qi), ...leftover]);
                      break;
                    }
                    workingLeads = mergeUniqueLeads(workingLeads, qPage1.places);
                    setExtractedLeads(workingLeads);

                    if (
                      mode === 'google_deep' &&
                      qPage1.nextPageToken &&
                      workingLeads.length < targetCount &&
                      !stopRequestedRef.current
                    ) {
                      await sleep(450);
                      const qPage2 = await fetchGooglePage({
                        textQuery: qVal,
                        pageToken: qPage1.nextPageToken,
                        locationRestriction: { rectangle: quad.rectangle },
                      });
                      if (qPage2.quotaExceeded) {
                        quotaHitDuringRun = true;
                        break;
                      }
                      workingLeads = mergeUniqueLeads(workingLeads, qPage2.places);
                      setExtractedLeads(workingLeads);
                    }
                  } catch {
                    // Continue sweeping next quadrant if one cell fails
                  }
                }
              }
            } catch {
              // City grid unavailable; proceed gracefully
            }
          }
        }

        // Step 3: Real High-Volume OpenStreetMap Overpass Extraction (0 Google quota, up to 350 real leads!)
        if (runOsm && !stopRequestedRef.current) {
          if (!cVal) {
            if (mode === 'openstreetmap') {
              throw new Error('Informe uma cidade para buscar empresas no OpenStreetMap.');
            }
          } else {
            const osmLimit = Math.min(350, Math.max(120, targetCount + 60));
            setExtractStatusText(
              `Consultando base aberta OpenStreetMap em ${cVal} (meta ${targetCount}+ empresas)...`
            );
            setExtractProgress(mode === 'openstreetmap' ? 48 : 82);

            let osmLoaded = false;
            try {
              const osmRes = await fetch('/api/osm/search', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  query: qVal,
                  city: cVal,
                  limit: osmLimit,
                }),
              });
              const isJson = osmRes.headers.get('content-type')?.includes('application/json');
              const osmPayload = isJson ? await osmRes.json() : null;
              if (osmRes.ok && osmPayload && Array.isArray(osmPayload.places)) {
                const osmLeads = osmPayload.places.map((p: Record<string, unknown>) =>
                  mapServerPlaceToLead(p, qVal, cVal)
                );
                workingLeads = mergeUniqueLeads(workingLeads, osmLeads);
                setExtractedLeads(workingLeads);
                osmLoaded = true;
              }
            } catch {
              // Fall through to direct browser OpenStreetMap Overpass query
            }

            // Direct browser-side OpenStreetMap fallback (works on Vercel/static hosts even with zero server config)
            if (!osmLoaded && !stopRequestedRef.current) {
              try {
                setExtractStatusText(
                  `Conectando diretamente à base OpenStreetMap para ${cVal}...`
                );
                const directLeads = await searchOpenStreetMapDirect(qVal, cVal, osmLimit);
                workingLeads = mergeUniqueLeads(workingLeads, directLeads);
                setExtractedLeads(workingLeads);
              } catch (directErr) {
                if (mode === 'openstreetmap') {
                  throw directErr;
                }
              }
            }
          }
        }
      }

      setExtractProgress(100);
      setExtractStatusText('');

      if (!workingLeads.length) {
        setSearchError(
          quotaHitDuringRun
            ? 'Cota do Google Maps atingida. Troque a fonte para "OpenStreetMap (Ilimitado)" para extrair centenas de empresas reais gratuitamente.'
            : 'Nenhuma empresa encontrada com estes filtros. Tente ampliar o termo ou cidade.'
        );
      } else {
        const noSiteCount = workingLeads.filter((l) => {
          const raw = Boolean(l.websiteUrl && l.websiteUrl.trim().length > 0);
          return treatSocialAsNoWebsite ? !raw || isSocialOnlyUrl(l.websiteUrl) : !raw;
        }).length;
        const googleTotal = workingLeads.filter((l) => l.source !== 'openstreetmap').length;
        const osmTotal = workingLeads.length - googleTotal;

        showToast(
          `${workingLeads.length} empresas reais extraídas (${googleTotal} Google Maps · ${osmTotal} OpenStreetMap) · ${noSiteCount} sem site.`
        );

        // Save or update checkpoint campaign in Firebase if signed in
        if (user) {
          try {
            if (appendMode && activeCampaignId) {
              await updateSearchCampaign(activeCampaignId, {
                status: stopRequestedRef.current ? 'paused' : 'completed',
                resultsCount: workingLeads.length,
                noWebsiteCount: noSiteCount,
              });
            } else {
              const newCampId = await createSearchCampaign(user.uid, {
                query: qVal,
                city: cVal || 'Brasil',
                niche: qVal,
                status: stopRequestedRef.current ? 'paused' : 'completed',
                resultsCount: workingLeads.length,
                noWebsiteCount: noSiteCount,
              });
              setActiveCampaignId(newCampId);
            }
          } catch (campErr) {
            console.error('Failed to checkpoint campaign:', campErr);
          }
        }
      }
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : 'Erro ao consultar empresas nas bases de busca.'
      );
    } finally {
      setIsExtracting(false);
      setExtractStatusText('');
    }
  };

  const handleStopExtraction = () => {
    stopRequestedRef.current = true;
    setIsPaused(true);
    showToast('Parando extração e mantendo todas as empresas já coletadas...');
  };

  const handleTogglePauseCampaign = async () => {
    if (isExtracting) {
      handleStopExtraction();
      return;
    }
    const nextPaused = !isPaused;
    setIsPaused(nextPaused);
    if (user && activeCampaignId) {
      await updateSearchCampaign(activeCampaignId, {
        status: nextPaused ? 'paused' : 'running',
        resultsCount: extractedLeads.length,
        noWebsiteCount: enrichedExtractedLeads.filter((l) => !l.hasWebsite).length,
      });
    }
    showToast(nextPaused ? 'Checkpoint da campanha pausado no Firebase.' : 'Campanha pronta para continuar.');
  };

  // CRM actions
  const handleSaveLead = async (lead: BusinessLead) => {
    if (!user) {
      await handleSignIn();
      return;
    }
    const leadId = await saveLeadToCrm(user.uid, {
      ...lead,
      campaignId: activeCampaignId || lead.campaignId || '',
    });
    if (drawerLead?.placeId === lead.placeId) {
      setDrawerLead({ ...lead, id: leadId, savedInCrm: true });
    }
    showToast(`${lead.name} salvo no seu CRM Firebase.`);
  };

  const handleBatchSaveNoWebsite = async () => {
    if (!user) {
      await handleSignIn();
      return;
    }
    const targets = visibleExtractedLeads.filter((l) => !l.hasWebsite && !l.savedInCrm);
    if (!targets.length) {
      showToast('Todos os leads sem site visíveis já estão salvos no CRM.');
      return;
    }
    for (const lead of targets.slice(0, 20)) {
      await saveLeadToCrm(user.uid, {
        ...lead,
        campaignId: activeCampaignId || '',
      });
    }
    showToast(`${Math.min(targets.length, 20)} oportunidades sem site salvas no CRM.`);
  };

  const handleUpdateLeadOutreach = async (
    leadId: string,
    status: OutreachStatus,
    notes: string
  ) => {
    await updateLeadOutreach(leadId, status, notes);
    if (drawerLead?.id === leadId) {
      setDrawerLead({ ...drawerLead, outreachStatus: status, notes });
    }
  };

  const handleDeleteLead = async (leadId: string) => {
    await deleteLeadFromCrm(leadId);
    showToast('Lead removido do CRM.');
  };

  // Open AI Site Builder Studio
  const handleOpenSiteGenerator = (lead: BusinessLead) => {
    const existing =
      (lead.generatedSiteId && savedSites.find((s) => s.id === lead.generatedSiteId)) ||
      siteByPlaceId[lead.placeId] ||
      null;
    setDrawerLead(null);
    setStudioLead(lead);
    setStudioExistingSite(existing);
  };

  const handleOpenSavedSiteInStudio = (site: GeneratedSiteRecord) => {
    setStudioLead(null);
    setStudioExistingSite(site);
  };

  const handleSaveSiteRecord = async (payload: {
    id?: string;
    leadId?: string;
    placeId?: string;
    businessName: string;
    niche: string;
    themePreset: ThemePreset;
    published: boolean;
    content: GeneratedSiteContent;
  }): Promise<string> => {
    if (!user) throw new Error('Faça login com Google para salvar o site no Firebase.');

    let linkedLeadId = payload.leadId;

    // Automatically ensure the lead is saved in CRM and marked as site_built
    if (!linkedLeadId && studioLead) {
      const existingLead = crmByPlaceId[studioLead.placeId];
      if (existingLead?.id) {
        linkedLeadId = existingLead.id;
      } else {
        linkedLeadId = await saveLeadToCrm(user.uid, {
          ...studioLead,
          campaignId: activeCampaignId || '',
          outreachStatus: 'site_built',
        });
      }
    }

    const savedId = await saveGeneratedSite(user.uid, {
      ...payload,
      leadId: linkedLeadId,
    });

    if (linkedLeadId) {
      try {
        await attachSiteToLead(linkedLeadId, savedId);
      } catch (err) {
        console.error('Could not attach site ID to lead:', err);
      }
    }

    showToast('Site salvo no Firebase com sucesso!');
    return savedId;
  };

  const handleCopyPublicSiteUrl = async (siteId: string) => {
    const url = `${window.location.origin}/?site=${siteId}`;
    await navigator.clipboard.writeText(url);
    setCopiedSiteId(siteId);
    showToast('Link público do site copiado.');
    setTimeout(() => setCopiedSiteId(null), 2000);
  };

  // KPI metrics (reflecting active social-as-no-website rule)
  const kpis = useMemo(() => {
    const total = enrichedExtractedLeads.length;
    const withoutSite = enrichedExtractedLeads.filter((l) => !l.hasWebsite).length;
    const withSite = total - withoutSite;
    const googleCount = enrichedExtractedLeads.filter((l) => l.source !== 'openstreetmap').length;
    const osmCount = total - googleCount;
    return {
      total,
      withoutSite,
      withSite,
      googleCount,
      osmCount,
      sitesBuilt: savedSites.length,
    };
  }, [enrichedExtractedLeads, savedSites]);

  // Filtered CRM leads
  const filteredCrmLeads = useMemo(() => {
    return crmLeads.filter((l) => {
      if (crmStatusFilter === 'no_website') return !l.hasWebsite;
      if (crmStatusFilter !== 'all') return l.outreachStatus === crmStatusFilter;
      return true;
    });
  }, [crmLeads, crmStatusFilter]);

  const workspaceBody = (
    <div className="min-h-screen flex flex-col bg-[#F7F8FA] text-[#0F172A]">
      {/* Required Google Maps Platform Demo Quota Banner (Section 8 Case A) */}
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Top Navigation Bar — Strict 3-zone single-row contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveSection('prospection')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            MapaForge
          </button>

          {/* Zone 2: 4 clean single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveSection('prospection')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeSection === 'prospection'
                  ? 'border-[#1D4ED8] text-slate-900 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Prospecção
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('crm')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeSection === 'crm'
                  ? 'border-[#1D4ED8] text-slate-900 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Meus Leads{crmLeads.length > 0 ? ` (${crmLeads.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('sites')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeSection === 'sites'
                  ? 'border-[#1D4ED8] text-slate-900 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Sites Criados{savedSites.length > 0 ? ` (${savedSites.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('campaigns')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeSection === 'campaigns'
                  ? 'border-[#1D4ED8] text-slate-900 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              Campanhas
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                title={`Conectado como ${user.email || user.displayName}. Clique para sair.`}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Usuário'}
                    referrerPolicy="no-referrer"
                    className="w-5 h-5 rounded-full object-cover"
                  />
                ) : (
                  <span className="w-5 h-5 rounded-full bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center">
                    {(user.displayName || user.email || 'U')[0].toUpperCase()}
                  </span>
                )}
                <span className="max-w-[120px] truncate hidden sm:inline">
                  {user.displayName?.split(' ')[0] || 'Conta'}
                </span>
                <LogOut className="w-3.5 h-3.5 text-slate-400" />
              </button>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleSignIn()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                {authBusy ? 'Conectando...' : 'Entrar com Google'}
              </button>
            )}
          </div>
        </div>

        {/* Mobile navigation row */}
        <div className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-2 overflow-x-auto">
          {(
            [
              ['prospection', 'Prospecção'],
              ['crm', `Leads (${crmLeads.length})`],
              ['sites', `Sites (${savedSites.length})`],
              ['campaigns', 'Campanhas'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSection(id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 ${
                activeSection === id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {activeSection === 'prospection' && (
          <div className="space-y-5">
            {/* Compact Editorial Search & Deep Multi-Source Extraction Console */}
            <section className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-5">
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
                    Extração Profunda de Leads & Gerador de Sites com IA
                  </h1>
                  <p className="text-sm text-slate-500 mt-1">
                    Extraia dezenas ou centenas de empresas reais por paginação automática,
                    quadrantes urbanos e OpenStreetMap — e crie sites completos em um clique.
                  </p>
                </div>

                {/* Export Controls */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!visibleExtractedLeads.length}
                    onClick={() =>
                      exportLeadsToCsv(
                        visibleExtractedLeads,
                        `leads_${queryInput.toLowerCase().replace(/\s+/g, '_')}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Exportar CSV
                  </button>
                  <button
                    type="button"
                    disabled={!visibleExtractedLeads.length}
                    onClick={() =>
                      exportLeadsToExcel(
                        visibleExtractedLeads,
                        `leads_${queryInput.toLowerCase().replace(/\s+/g, '_')}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                    Exportar Excel
                  </button>
                </div>
              </div>

              {/* Source Mode & Target Volume Row */}
              <div className="mb-4 flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto w-fit max-w-full">
                  {(
                    [
                      ['hybrid', 'Máximo (Google + OpenStreetMap)'],
                      ['google_deep', 'Google Maps Profundo'],
                      ['openstreetmap', 'OpenStreetMap (Ilimitado Grátis)'],
                    ] as const
                  ).map(([modeId, label]) => (
                    <button
                      key={modeId}
                      type="button"
                      onClick={() => setSearchSourceMode(modeId)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        searchSourceMode === modeId
                          ? 'bg-white text-slate-900 shadow-sm font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-slate-500 whitespace-nowrap">Meta de extração:</span>
                  <select
                    value={extractionTarget}
                    onChange={(e) => setExtractionTarget(Number(e.target.value))}
                    aria-label="Meta de empresas por extração"
                    className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#1D4ED8]"
                  >
                    <option value={60}>Até 60 empresas</option>
                    <option value={120}>Até 120 empresas</option>
                    <option value={250}>Máximo · 250+ empresas</option>
                  </select>
                </div>
              </div>

              {/* Search Inputs Row */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void executeSearch();
                }}
                className="grid grid-cols-1 md:grid-cols-12 gap-3"
              >
                <div className="md:col-span-5">
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Nicho ou tipo de empresa
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={queryInput}
                      onChange={(e) => setQueryInput(e.target.value)}
                      placeholder="Ex.: Clínica Odontológica, Barbearia, Restaurante..."
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/10"
                    />
                  </div>
                </div>

                <div className="md:col-span-4">
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Cidade, bairro ou região
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={cityInput}
                      onChange={(e) => setCityInput(e.target.value)}
                      placeholder="Ex.: São Paulo, SP ou Curitiba, PR"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/10"
                    />
                  </div>
                </div>

                <div className="md:col-span-3 flex items-end gap-2">
                  <button
                    type="submit"
                    disabled={isExtracting}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-60 transition-colors whitespace-nowrap"
                  >
                    {isExtracting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Search className="w-4 h-4" />
                    )}
                    {isExtracting ? 'Extraindo...' : 'Extrair Leads'}
                  </button>

                  {isExtracting ? (
                    <button
                      type="button"
                      onClick={handleStopExtraction}
                      title="Parar extração mantendo os leads já coletados"
                      className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition-colors whitespace-nowrap"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      Parar
                    </button>
                  ) : (
                    extractedLeads.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleTogglePauseCampaign()}
                        title={isPaused ? 'Retomar checkpoint' : 'Pausar checkpoint'}
                        className="p-2.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
                      >
                        {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                      </button>
                    )
                  )}
                </div>
              </form>

              {/* Quick Niche Presets & Precision Filters */}
              <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 xl:pb-0">
                  <span className="text-xs text-slate-400 mr-1 whitespace-nowrap">Atalhos:</span>
                  {QUICK_NICHE_PRESETS.map((preset) => (
                    <button
                      key={preset.query}
                      type="button"
                      onClick={() => {
                        setQueryInput(preset.query);
                        void executeSearch({ overrideQuery: preset.query });
                      }}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        queryInput === preset.query
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={onlyWithoutWebsite}
                      onChange={(e) => setOnlyWithoutWebsite(e.target.checked)}
                      className="w-3.5 h-3.5 accent-amber-600"
                    />
                    Somente sem site
                  </label>

                  <label
                    title="Considera empresas que colocaram apenas Instagram, Facebook ou WhatsApp como sem site próprio"
                    className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none"
                  >
                    <input
                      type="checkbox"
                      checked={treatSocialAsNoWebsite}
                      onChange={(e) => setTreatSocialAsNoWebsite(e.target.checked)}
                      className="w-3.5 h-3.5 accent-[#1D4ED8]"
                    />
                    Redes sociais = Sem site
                  </label>

                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={openNow}
                      onChange={(e) => setOpenNow(e.target.checked)}
                      className="w-3.5 h-3.5 accent-[#1D4ED8]"
                    />
                    Abertos agora
                  </label>

                  <select
                    value={minRating}
                    onChange={(e) => setMinRating(Number(e.target.value))}
                    aria-label="Avaliação mínima"
                    className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white text-xs text-slate-700 focus:outline-none focus:border-[#1D4ED8]"
                  >
                    <option value={0}>Qualquer nota</option>
                    <option value={3.5}>Nota 3.5+</option>
                    <option value={4}>Nota 4.0+</option>
                    <option value={4.5}>Nota 4.5+</option>
                  </select>
                </div>
              </div>

              {/* Extraction live progress bar & status */}
              {isExtracting && (
                <div className="mt-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="truncate">{extractStatusText || 'Extraindo empresas reais...'}</span>
                    <span className="font-mono-tabular font-semibold text-slate-900 shrink-0 ml-3">
                      {extractedLeads.length} coletadas · {extractProgress}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#1D4ED8] transition-all duration-300"
                      style={{ width: `${extractProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {searchError && (
                <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {searchError}
                </div>
              )}
            </section>

            {/* Full-Width 4-Column KPI Strip */}
            <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
              <div className="p-4 sm:px-6">
                <div className="text-xs text-slate-500 mb-1">Empresas Extraídas</div>
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono-tabular text-2xl font-bold text-slate-900">
                    {kpis.total}
                  </span>
                  {kpis.total > 0 && (
                    <span className="text-[11px] text-slate-400 font-mono-tabular">
                      {kpis.googleCount} Maps · {kpis.osmCount} OSM
                    </span>
                  )}
                </div>
              </div>
              <div className="p-4 sm:px-6">
                <div className="text-xs text-amber-700 font-medium mb-1">
                  Sem Site · Oportunidades
                </div>
                <div className="font-mono-tabular text-2xl font-bold text-amber-700">
                  {kpis.withoutSite}
                </div>
              </div>
              <div className="p-4 sm:px-6">
                <div className="text-xs text-slate-500 mb-1">Com Site Próprio</div>
                <div className="font-mono-tabular text-2xl font-bold text-emerald-700">
                  {kpis.withSite}
                </div>
              </div>
              <div className="p-4 sm:px-6">
                <div className="text-xs text-slate-500 mb-1">Sites Gerados (Firebase)</div>
                <div className="font-mono-tabular text-2xl font-bold text-[#1D4ED8]">
                  {kpis.sitesBuilt}
                </div>
              </div>
            </section>

            {/* Workspace Toolbar (Filter Search + Batch Actions + Layout Switcher) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-1 max-w-md">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    placeholder="Filtrar por nome, telefone, rua ou fonte (Maps / OSM)..."
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {kpis.withoutSite > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleBatchSaveNoWebsite()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    Salvar Sem Site no CRM
                  </button>
                )}

                {remainingQuadrants.length > 0 && (
                  <button
                    type="button"
                    disabled={isExtracting}
                    onClick={() => void executeSearch({ appendMode: 'more_quadrants' })}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    Explorar +Quadrantes ({remainingQuadrants.length})
                  </button>
                )}

                {nextPageToken && remainingQuadrants.length === 0 && (
                  <button
                    type="button"
                    disabled={isExtracting}
                    onClick={() => void executeSearch({ appendMode: 'next_page' })}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Carregar +20 Leads
                  </button>
                )}

                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setViewMode('split')}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      viewMode === 'split'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <SplitSquareHorizontal className="w-3.5 h-3.5" />
                    Dividido
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      viewMode === 'table'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Table2 className="w-3.5 h-3.5" />
                    Tabela
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('map')}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      viewMode === 'map'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Mapa
                  </button>
                </div>
              </div>
            </div>

            {/* Split Workspace: High-Density Table + Live Google Map */}
            <div
              className={`grid gap-5 ${
                viewMode === 'split' ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1'
              }`}
            >
              {viewMode !== 'map' && (
                <div
                  className={`${
                    viewMode === 'split' ? 'lg:col-span-7' : 'col-span-1'
                  } bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col`}
                >
                  {isExtracting && extractedLeads.length === 0 ? (
                    <div className="p-6 space-y-3">
                      {Array.from({ length: 7 }).map((_, i) => (
                        <div
                          key={i}
                          className="h-12 rounded-lg bg-slate-100 animate-pulse"
                        />
                      ))}
                    </div>
                  ) : visibleExtractedLeads.length === 0 ? (
                    <div className="flex-1 min-h-[460px] flex flex-col items-center justify-center p-10 text-center bg-arch-grid">
                      <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-700 mb-4">
                        <Building2 className="w-6 h-6" />
                      </div>
                      <h3 className="font-display text-lg font-bold text-slate-900 mb-1.5">
                        Pronto para extrair 60 a 250+ empresas reais
                      </h3>
                      <p className="text-sm text-slate-500 max-w-md mb-6">
                        Combine paginação profunda por quadrantes do Google Maps com a base aberta
                        OpenStreetMap para prospectar em escala. Negócios sem site recebem o botão{' '}
                        <strong className="text-slate-800">Criar Site</strong>.
                      </p>
                      <button
                        type="button"
                        onClick={() => void executeSearch()}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] transition-colors"
                      >
                        <Search className="w-4 h-4" />
                        Extrair {queryInput} em {cityInput}
                      </button>
                    </div>
                  ) : (
                    <div className="overflow-x-auto max-h-[640px] overflow-y-auto">
                      <table className="w-full text-left border-collapse">
                        <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                          <tr>
                            <th className="py-3 px-4">Empresa ({visibleExtractedLeads.length})</th>
                            <th className="py-3 px-3">Contato</th>
                            <th className="py-3 px-3 text-right">Nota</th>
                            <th className="py-3 px-3">Presença Web</th>
                            <th className="py-3 px-4 text-right">Ação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-sm">
                          {visibleExtractedLeads.map((lead) => {
                            const isSelected = selectedMapLead?.placeId === lead.placeId;
                            const isSocialLink =
                              Boolean(lead.websiteUrl) && isSocialOnlyUrl(lead.websiteUrl);
                            return (
                              <tr
                                key={lead.placeId}
                                onClick={() => setSelectedMapLead(lead)}
                                className={`cursor-pointer transition-colors ${
                                  isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50'
                                }`}
                              >
                                <td className="py-3 px-4 max-w-[250px]">
                                  <div className="font-semibold text-slate-900 truncate">
                                    {lead.name}
                                  </div>
                                  <div className="text-xs text-slate-500 truncate mt-0.5">
                                    {lead.category}
                                    {' · '}
                                    <span className="text-slate-400">
                                      {lead.source === 'openstreetmap' ? 'OpenStreetMap' : 'Google Maps'}
                                    </span>
                                    {lead.address ? ` · ${lead.address}` : ''}
                                  </div>
                                </td>

                                <td className="py-3 px-3 whitespace-nowrap">
                                  {lead.phone ? (
                                    <span className="font-mono-tabular text-xs text-slate-700 inline-flex items-center gap-1">
                                      <Phone className="w-3 h-3 text-slate-400" />
                                      {lead.phone}
                                    </span>
                                  ) : (
                                    <span className="text-xs text-slate-400">Sem telefone</span>
                                  )}
                                </td>

                                <td className="py-3 px-3 text-right whitespace-nowrap">
                                  {lead.rating > 0 ? (
                                    <div className="inline-flex items-center gap-1 font-mono-tabular text-xs font-semibold text-slate-900">
                                      <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                                      {lead.rating.toFixed(1)}
                                      <span className="text-slate-400 font-normal">
                                        ({lead.reviewCount})
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="text-xs text-slate-400">—</span>
                                  )}
                                </td>

                                <td className="py-3 px-3 whitespace-nowrap">
                                  {lead.generatedSiteId ? (
                                    <span className="text-xs font-semibold text-[#1D4ED8]">
                                      Site IA pronto
                                    </span>
                                  ) : !lead.hasWebsite ? (
                                    <span className="text-xs font-semibold text-amber-700">
                                      {isSocialLink ? 'Só rede social' : 'Sem site'}
                                    </span>
                                  ) : (
                                    <a
                                      href={lead.websiteUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline max-w-[140px] truncate"
                                    >
                                      <Globe className="w-3 h-3 shrink-0" />
                                      <span className="truncate">
                                        {lead.websiteUrl.replace(/^https?:\/\/(www\.)?/, '')}
                                      </span>
                                    </a>
                                  )}
                                </td>

                                <td
                                  className="py-3 px-4 text-right whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="inline-flex items-center gap-1.5">
                                    {!lead.hasWebsite ? (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenSiteGenerator(lead)}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
                                      >
                                        <Wand2 className="w-3.5 h-3.5" />
                                        {lead.generatedSiteId ? 'Ver Site' : 'Criar Site'}
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenSiteGenerator(lead)}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-100 transition-colors whitespace-nowrap"
                                      >
                                        <Wand2 className="w-3 h-3" />
                                        Redesign
                                      </button>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() =>
                                        lead.savedInCrm
                                          ? setDrawerLead(lead)
                                          : void handleSaveLead(lead)
                                      }
                                      title={
                                        lead.savedInCrm
                                          ? 'Salvo no CRM · Abrir ficha'
                                          : 'Salvar no CRM Firebase'
                                      }
                                      className={`p-1.5 rounded-lg border transition-colors ${
                                        lead.savedInCrm
                                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                          : 'border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50'
                                      }`}
                                    >
                                      {lead.savedInCrm ? (
                                        <BookmarkCheck className="w-3.5 h-3.5" />
                                      ) : (
                                        <BookmarkPlus className="w-3.5 h-3.5" />
                                      )}
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => setDrawerLead(lead)}
                                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                                    >
                                      Ficha
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {viewMode !== 'table' && (
                <div
                  className={`${
                    viewMode === 'split' ? 'lg:col-span-5 h-[640px]' : 'col-span-1 h-[680px]'
                  }`}
                >
                  {mapsApiKey ? (
                    <MapsLeadViewport
                      leads={visibleExtractedLeads}
                      selectedLead={selectedMapLead}
                      onSelectLead={setSelectedMapLead}
                      onGenerateSite={handleOpenSiteGenerator}
                      onOpenDetail={setDrawerLead}
                      osmCountInTable={visibleOsmCount}
                    />
                  ) : mapsConfigStatus === 'loading' ? (
                    <div className="w-full h-full rounded-xl border border-slate-200 bg-white flex flex-col items-center justify-center p-8 text-center">
                      <Loader2 className="w-7 h-7 text-slate-400 animate-spin mb-3" />
                      <p className="text-sm font-semibold text-slate-800 mb-1">
                        Inicializando mapa interativo...
                      </p>
                      <p className="text-xs text-slate-500 max-w-xs">
                        Verificando configuração do ambiente de hospedagem.
                      </p>
                    </div>
                  ) : (
                    <OpenStreetMapEmbedFallback
                      selectedLead={selectedMapLead}
                      leads={visibleExtractedLeads}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Section 2: CRM Leads (Synced with Firestore) */}
        {activeSection === 'crm' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  Meus Leads Salvos (CRM Firebase)
                </h1>
                <p className="text-sm text-slate-500 mt-0.5">
                  Acompanhe contatos, anotações comerciais e gere sites para empresas sem presença
                  digital.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!filteredCrmLeads.length}
                  onClick={() => exportLeadsToCsv(filteredCrmLeads, 'crm_mapaforge')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
                <button
                  type="button"
                  disabled={!filteredCrmLeads.length}
                  onClick={() => exportLeadsToExcel(filteredCrmLeads, 'crm_mapaforge')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                  Excel
                </button>
              </div>
            </div>

            {!user ? (
              <AuthGateCard
                title="Conecte sua conta Google para sincronizar o CRM"
                description="Todos os leads, notas de abordagem e sites gerados ficam salvos com segurança no seu banco Firebase Firestore."
                onSignIn={handleSignIn}
              />
            ) : (
              <>
                <div className="flex items-center gap-1.5 p-1 bg-slate-200/70 rounded-lg w-fit overflow-x-auto max-w-full">
                  {(
                    [
                      ['all', 'Todos'],
                      ['no_website', 'Sem Site'],
                      ['new', 'Novos'],
                      ['contacted', 'Contatados'],
                      ['site_built', 'Site Criado'],
                      ['closed', 'Fechados'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCrmStatusFilter(key)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                        crmStatusFilter === key
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {filteredCrmLeads.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
                    <p className="font-display font-bold text-slate-900 mb-1">
                      Nenhum lead neste filtro
                    </p>
                    <p className="text-sm text-slate-500 mb-5">
                      Extraia empresas na aba Prospecção e salve suas melhores oportunidades aqui.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveSection('prospection')}
                      className="px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF]"
                    >
                      Ir para Prospecção
                    </button>
                  </div>
                ) : (
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                          <tr>
                            <th className="py-3 px-4">Empresa</th>
                            <th className="py-3 px-3">Telefone</th>
                            <th className="py-3 px-3">Estágio</th>
                            <th className="py-3 px-3">Website</th>
                            <th className="py-3 px-4 text-right">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-sm">
                          {filteredCrmLeads.map((lead) => (
                            <tr key={lead.id} className="hover:bg-slate-50">
                              <td className="py-3 px-4">
                                <div className="font-semibold text-slate-900">{lead.name}</div>
                                <div className="text-xs text-slate-500">
                                  {lead.category} · {lead.city || lead.address}
                                </div>
                              </td>
                              <td className="py-3 px-3 font-mono-tabular text-xs text-slate-700 whitespace-nowrap">
                                {lead.phone || '—'}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span
                                  className={`text-xs font-medium ${
                                    OUTREACH_STATUS_META[lead.outreachStatus]?.colorClass ||
                                    'text-slate-600'
                                  }`}
                                >
                                  {OUTREACH_STATUS_META[lead.outreachStatus]?.label ||
                                    lead.outreachStatus}
                                </span>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap text-xs">
                                {!lead.hasWebsite ? (
                                  <span className="font-semibold text-amber-700">Sem site</span>
                                ) : (
                                  <a
                                    href={lead.websiteUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-emerald-700 hover:underline"
                                  >
                                    Site atual
                                  </a>
                                )}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenSiteGenerator(lead)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF]"
                                  >
                                    <Wand2 className="w-3.5 h-3.5" />
                                    {lead.generatedSiteId ? 'Editar Site' : 'Criar Site'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDrawerLead(lead)}
                                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                  >
                                    Detalhes
                                  </button>
                                  {lead.id && (
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteLead(lead.id!)}
                                      aria-label="Excluir lead"
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Section 3: Generated Sites Portfolio */}
        {activeSection === 'sites' && (
          <div className="space-y-5">
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                Sites Criados com IA
              </h1>
              <p className="text-sm text-slate-500 mt-0.5">
                Gerencie, publique, compartilhe o link de apresentação ou exporte o HTML pronto de
                cada negócio.
              </p>
            </div>

            {!user ? (
              <AuthGateCard
                title="Entre para gerenciar seus sites gerados"
                description="Seus sites criados com IA ficam armazenados no Firebase com link público compartilhável para enviar aos clientes."
                onSignIn={handleSignIn}
              />
            ) : savedSites.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
                <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto mb-3">
                  <LayoutGrid className="w-6 h-6" />
                </div>
                <p className="font-display font-bold text-slate-900 mb-1">
                  Nenhum site gerado ainda
                </p>
                <p className="text-sm text-slate-500 mb-5">
                  Na aba Prospecção, clique em <strong>Criar Site</strong> em qualquer empresa sem
                  website para construir uma página completa automaticamente.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveSection('prospection')}
                  className="px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF]"
                >
                  Prospectar empresas sem site
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {savedSites.map((site) => {
                  const heroImg =
                    site.content.heroImageUrl ||
                    NICHE_HERO_IMAGES[site.content.nicheVisualKey || 'corporate'];
                  const themeName = THEME_PRESETS[site.themePreset]?.name || site.themePreset;
                  const publicLink = `${window.location.origin}/?site=${site.id}`;

                  return (
                    <article
                      key={site.id}
                      className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
                    >
                      <div className="relative h-44 bg-slate-900 overflow-hidden">
                        <img
                          src={heroImg}
                          alt={site.businessName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                        <div className="absolute bottom-3 left-4 right-4 text-white">
                          <div className="text-[11px] text-white/80 mb-0.5">
                            {site.niche} · {themeName}
                          </div>
                          <h3 className="font-display text-lg font-bold truncate">
                            {site.businessName}
                          </h3>
                        </div>
                      </div>

                      <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                        <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                          {site.content.heroHeadline}
                        </p>

                        <div className="space-y-3">
                          <div className="flex items-center justify-between text-xs pt-3 border-t border-slate-100">
                            <span className={site.published ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                              {site.published ? 'Link público ativo' : 'Privado'}
                            </span>
                            <button
                              type="button"
                              onClick={() => void toggleSitePublished(site.id, !site.published)}
                              className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
                            >
                              {site.published ? 'Tornar privado' : 'Publicar link'}
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenSavedSiteInStudio(site)}
                              className="flex-1 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap"
                            >
                              Abrir Estúdio
                            </button>

                            {site.published && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyPublicSiteUrl(site.id)}
                                  title="Copiar link público"
                                  className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                                >
                                  {copiedSiteId === site.id ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <a
                                  href={publicLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="Abrir página ao vivo"
                                  className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              </>
                            )}

                            <button
                              type="button"
                              onClick={() => downloadGeneratedSiteHtml(site)}
                              title="Baixar HTML completo"
                              className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                void deleteGeneratedSite(site.id);
                                showToast('Site removido.');
                              }}
                              title="Excluir site"
                              className="p-2 rounded-lg border border-slate-200 text-slate-400 hover:text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Section 4: Resumable Campaigns History */}
        {activeSection === 'campaigns' && (
          <div className="space-y-5">
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                Histórico de Campanhas & Checkpoints
              </h1>
              <p className="text-sm text-slate-500 mt-0.5">
                Retome extrações anteriores do Google Maps sem perder o rastreamento das regiões
                já prospectadas.
              </p>
            </div>

            {!user ? (
              <AuthGateCard
                title="Entre para salvar o histórico de campanhas"
                description="Cada extração é registrada com contagem de empresas sem site para você retomar ou auditar sua prospecção."
                onSignIn={handleSignIn}
              />
            ) : campaigns.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
                <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto mb-3">
                  <History className="w-6 h-6" />
                </div>
                <p className="font-display font-bold text-slate-900 mb-1">
                  Nenhuma campanha registrada ainda
                </p>
                <p className="text-sm text-slate-500 mb-5">
                  Execute uma busca na aba Prospecção para criar seu primeiro checkpoint automático.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveSection('prospection')}
                  className="px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF]"
                >
                  Iniciar primeira extração
                </button>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                {campaigns.map((camp) => (
                  <div
                    key={camp.id}
                    className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 text-sm">
                        {camp.query} — {camp.city}
                      </div>
                      <div className="text-xs text-slate-500 mt-1 font-mono-tabular">
                        {camp.resultsCount} empresas · {camp.noWebsiteCount} sem site · Status:{' '}
                        {camp.status === 'completed'
                          ? 'Concluída'
                          : camp.status === 'paused'
                          ? 'Checkpoint pausado'
                          : 'Em execução'}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setQueryInput(camp.query);
                          setCityInput(camp.city);
                          setActiveCampaignId(camp.id);
                          setActiveSection('prospection');
                          void executeSearch({
                            overrideQuery: camp.query,
                            overrideCity: camp.city,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Reexecutar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void deleteSearchCampaign(camp.id);
                          showToast('Campanha excluída.');
                        }}
                        aria-label="Excluir campanha"
                        className="p-2 rounded-lg border border-slate-200 text-slate-400 hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-[1440px] mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>MapaForge · Prospecção Geoespacial & Estúdio Autônomo de Sites</span>
          <span>Dados locais via Google Maps Platform & OpenStreetMap · Persistência Firebase Firestore</span>
        </div>
      </footer>

      {/* Lead Detail Slide-Over Drawer */}
      <LeadDetailDrawer
        lead={drawerLead}
        isAuthenticated={Boolean(user)}
        onClose={() => setDrawerLead(null)}
        onSaveToCrm={handleSaveLead}
        onUpdateOutreach={handleUpdateLeadOutreach}
        onDeleteFromCrm={handleDeleteLead}
        onGenerateSite={handleOpenSiteGenerator}
        onOpenExistingSite={(siteId) => {
          const found = savedSites.find((s) => s.id === siteId);
          if (found) {
            setDrawerLead(null);
            handleOpenSavedSiteInStudio(found);
          }
        }}
      />

      {/* Autonomous AI Website Builder Studio Modal */}
      <AnimatePresence>
        {(studioLead || studioExistingSite) && (
          <SiteBuilderStudioModal
            lead={studioLead}
            existingSite={studioExistingSite}
            isAuthenticated={Boolean(user)}
            onClose={() => {
              setStudioLead(null);
              setStudioExistingSite(null);
            }}
            onSaveSite={handleSaveSiteRecord}
            onRequestSignIn={() => void handleSignIn()}
          />
        )}
      </AnimatePresence>

      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-lg text-xs font-medium shadow-lg"
          >
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  if (mapsApiKey) {
    return (
      <APIProvider
        apiKey={mapsApiKey}
        language="pt-BR"
        region="BR"
        libraries={['places', 'marker']}
      >
        <PlacesSearchBridge onReady={handlePlacesBridgeReady} />
        {workspaceBody}
      </APIProvider>
    );
  }

  return workspaceBody;
}

function OpenStreetMapEmbedFallback({
  selectedLead,
  leads,
}: {
  selectedLead: BusinessLead | null;
  leads: BusinessLead[];
}) {
  const focus =
    (selectedLead && (selectedLead.lat !== 0 || selectedLead.lng !== 0) ? selectedLead : null) ||
    leads.find((l) => Number.isFinite(l.lat) && Number.isFinite(l.lng) && (l.lat !== 0 || l.lng !== 0)) ||
    null;

  const lat = focus?.lat ?? -23.55052;
  const lng = focus?.lng ?? -46.633308;
  const delta = focus ? 0.012 : 0.08;
  const bbox = `${(lng - delta).toFixed(5)},${(lat - delta).toFixed(5)},${(lng + delta).toFixed(
    5
  )},${(lat + delta).toFixed(5)}`;
  const markerParam = focus ? `&marker=${lat.toFixed(6)},${lng.toFixed(6)}` : '';
  const embedSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(
    bbox
  )}&layer=mapnik${markerParam}`;

  return (
    <div className="relative w-full h-full min-h-[420px] rounded-xl overflow-hidden border border-slate-200 bg-white flex flex-col">
      <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-slate-700 truncate">
          {focus ? `Localização: ${focus.name}` : 'Mapa Interativo OpenStreetMap'}
        </span>
        {focus?.googleMapsUrl && (
          <a
            href={focus.googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[#1D4ED8] font-medium hover:underline whitespace-nowrap shrink-0"
          >
            Abrir ficha
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
      <iframe
        title="Mapa OpenStreetMap"
        src={embedSrc}
        className="w-full flex-1 border-0"
        loading="lazy"
      />
      <div className="px-3.5 py-2 border-t border-slate-200 bg-white text-[11px] text-slate-500 flex items-center justify-between gap-2">
        <span>Modo OpenStreetMap ativo automaticamente (sem chave necessária).</span>
        <span className="hidden sm:inline text-slate-400">
          Opcional: adicione GOOGLE_MAPS_API_KEY na Vercel
        </span>
      </div>
    </div>
  );
}

function AuthGateCard({
  title,
  description,
  onSignIn,
}: {
  title: string;
  description: string;
  onSignIn: () => Promise<void>;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-lg mx-auto my-8">
      <h3 className="font-display text-lg font-bold text-slate-900 mb-2">{title}</h3>
      <p className="text-sm text-slate-500 mb-6 leading-relaxed">{description}</p>
      <button
        type="button"
        onClick={() => void onSignIn()}
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
      >
        <LogIn className="w-4 h-4" />
        Entrar com Google
      </button>
    </div>
  );
}
