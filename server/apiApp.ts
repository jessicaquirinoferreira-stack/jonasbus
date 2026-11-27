import 'dotenv/config';
import express from 'express';
import { GoogleGenAI, Type } from '@google/genai';

export const apiApp = express();
apiApp.use(express.json({ limit: '2mb' }));

function getGeminiApiKey(): string {
  return (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ''
  ).trim();
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY não configurada no servidor. Na Vercel, adicione GEMINI_API_KEY em Project Settings → Environment Variables e faça Redeploy.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getMapsApiKey(): string {
  return (
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    process.env.GOOGLE_MAPS_API_KEY ||
    ''
  ).trim();
}

// Health check endpoint (helps verify Vercel Serverless Functions are active)
apiApp.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    runtime: process.env.VERCEL ? 'vercel' : 'node',
    mapsConfigured: Boolean(getMapsApiKey()),
    geminiConfigured: Boolean(getGeminiApiKey()),
  });
});

// Exposes the configured Maps JS API key (public browser key) and runtime capability flags
apiApp.get('/api/config/maps', (_req, res) => {
  const apiKey = getMapsApiKey();
  res.json({
    apiKey,
    configured: Boolean(apiKey),
    geminiConfigured: Boolean(getGeminiApiKey()),
  });
});

// Server-side proxy for Places API (New) Text Search with pagination & spatial grid support
apiApp.post('/api/places/search', async (req, res) => {
  try {
    const apiKey = getMapsApiKey();
    if (!apiKey) {
      return res.status(503).json({
        error:
          'Chave da Google Maps Platform não configurada no servidor (GOOGLE_MAPS_API_KEY). Usando busca alternativa OpenStreetMap.',
        code: 'MAPS_KEY_MISSING',
      });
    }

    const {
      textQuery,
      pageToken,
      minRating,
      openNow,
      locationRestriction,
      locationBias,
      languageCode = 'pt-BR',
      regionCode = 'BR',
      pageSize = 20,
    } = req.body ?? {};

    if (!textQuery || typeof textQuery !== 'string' || !textQuery.trim()) {
      return res.status(400).json({ error: 'Informe uma busca válida.' });
    }

    const body: Record<string, unknown> = {
      textQuery: textQuery.trim(),
      languageCode,
      regionCode,
      pageSize: Math.min(20, Math.max(1, Number(pageSize) || 20)),
    };

    if (typeof minRating === 'number' && minRating > 0 && minRating <= 5) {
      body.minRating = minRating;
    }
    if (openNow === true) {
      body.openNow = true;
    }
    if (typeof pageToken === 'string' && pageToken.trim()) {
      body.pageToken = pageToken.trim();
    }

    // Optional spatial rectangle restriction for multi-quadrant city sweeping (>60 results)
    if (
      locationRestriction &&
      typeof locationRestriction === 'object' &&
      locationRestriction.rectangle?.low &&
      locationRestriction.rectangle?.high
    ) {
      const lowLat = Number(locationRestriction.rectangle.low.latitude);
      const lowLng = Number(locationRestriction.rectangle.low.longitude);
      const highLat = Number(locationRestriction.rectangle.high.latitude);
      const highLng = Number(locationRestriction.rectangle.high.longitude);
      if (
        Number.isFinite(lowLat) &&
        Number.isFinite(lowLng) &&
        Number.isFinite(highLat) &&
        Number.isFinite(highLng) &&
        lowLat < highLat &&
        lowLng < highLng
      ) {
        body.locationRestriction = {
          rectangle: {
            low: { latitude: lowLat, longitude: lowLng },
            high: { latitude: highLat, longitude: highLng },
          },
        };
      }
    } else if (
      locationBias &&
      typeof locationBias === 'object' &&
      locationBias.circle?.center
    ) {
      const cLat = Number(locationBias.circle.center.latitude);
      const cLng = Number(locationBias.circle.center.longitude);
      const radius = Math.min(50000, Math.max(500, Number(locationBias.circle.radius) || 5000));
      if (Number.isFinite(cLat) && Number.isFinite(cLng)) {
        body.locationBias = {
          circle: {
            center: { latitude: cLat, longitude: cLng },
            radius,
          },
        };
      }
    }

    const fieldMask = [
      'places.id',
      'places.displayName',
      'places.formattedAddress',
      'places.shortFormattedAddress',
      'places.location',
      'places.nationalPhoneNumber',
      'places.internationalPhoneNumber',
      'places.websiteUri',
      'places.rating',
      'places.userRatingCount',
      'places.regularOpeningHours',
      'places.primaryType',
      'places.primaryTypeDisplayName',
      'places.businessStatus',
      'places.googleMapsUri',
      'places.priceLevel',
      'places.plusCode',
      'places.photos',
      'places.editorialSummary',
      'nextPageToken',
    ].join(',');

    const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': fieldMask,
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
      },
      body: JSON.stringify(body),
    });

    const data = (await response.json()) as Record<string, unknown>;

    if (!response.ok) {
      const errObj = (data?.error ?? {}) as Record<string, unknown>;
      const status = typeof errObj.status === 'string' ? errObj.status : '';
      return res.status(response.status).json({
        error: (errObj.message as string) || 'Erro na busca do Google Places.',
        status,
        quotaExceeded:
          response.status === 429 ||
          status === 'RESOURCE_EXHAUSTED' ||
          status === 'OVER_QUERY_LIMIT',
      });
    }

    const places = Array.isArray(data.places) ? data.places : [];
    const normalized = places.map((p: Record<string, unknown>) => {
      const displayName = p.displayName as { text?: string } | undefined;
      const primaryTypeDisplayName = p.primaryTypeDisplayName as { text?: string } | undefined;
      const location = p.location as { latitude?: number; longitude?: number } | undefined;
      const regularOpeningHours = p.regularOpeningHours as
        | { weekdayDescriptions?: string[]; openNow?: boolean }
        | undefined;
      const editorialSummary = p.editorialSummary as { text?: string } | undefined;
      const plusCode = p.plusCode as { compoundCode?: string; globalCode?: string } | undefined;
      const photos = Array.isArray(p.photos)
        ? (p.photos as Array<{ name?: string }>)
            .slice(0, 3)
            .map((ph) => (ph.name ? `/api/places/photo?name=${encodeURIComponent(ph.name)}` : ''))
            .filter(Boolean)
        : [];

      const websiteUrl = typeof p.websiteUri === 'string' ? p.websiteUri : '';
      return {
        placeId: String(p.id || ''),
        source: 'google_maps',
        name: displayName?.text || 'Empresa sem nome',
        category:
          primaryTypeDisplayName?.text ||
          String(p.primaryType || 'Negócio Local').replace(/_/g, ' '),
        primaryType: String(p.primaryType || ''),
        address: String(p.formattedAddress || p.shortFormattedAddress || ''),
        shortAddress: String(p.shortFormattedAddress || ''),
        phone: String(p.nationalPhoneNumber || p.internationalPhoneNumber || ''),
        internationalPhone: String(p.internationalPhoneNumber || ''),
        websiteUrl,
        hasWebsite: Boolean(websiteUrl && websiteUrl.trim().length > 0),
        rating: typeof p.rating === 'number' ? p.rating : 0,
        reviewCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : 0,
        businessStatus: String(p.businessStatus || 'OPERATIONAL'),
        googleMapsUrl: String(p.googleMapsUri || ''),
        priceLevel: String(p.priceLevel || ''),
        plusCode: plusCode?.compoundCode || plusCode?.globalCode || '',
        lat: typeof location?.latitude === 'number' ? location.latitude : 0,
        lng: typeof location?.longitude === 'number' ? location.longitude : 0,
        openingHours: Array.isArray(regularOpeningHours?.weekdayDescriptions)
          ? regularOpeningHours.weekdayDescriptions
          : [],
        openNow: regularOpeningHours?.openNow ?? null,
        editorialSummary: editorialSummary?.text || '',
        photoUrls: photos,
      };
    });

    res.json({
      places: normalized,
      nextPageToken: typeof data.nextPageToken === 'string' ? data.nextPageToken : null,
    });
  } catch (err) {
    console.error('Error in /api/places/search:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Falha interna ao buscar empresas.',
    });
  }
});

// --- Real Geospatial City Grid & OpenStreetMap Overpass Extraction ---

interface NominatimGeoResult {
  displayName: string;
  center: { lat: number; lng: number };
  bbox: { south: number; north: number; west: number; east: number };
  areaId: number | null;
}

async function resolveCityGeo(city: string): Promise<NominatimGeoResult | null> {
  const cleanCity = city.trim();
  if (!cleanCity) return null;

  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
    cleanCity
  )}&format=jsonv2&limit=1&addressdetails=1`;

  const res = await fetch(url, {
    headers: {
      'User-Agent': 'MapaForgeLeadEngine/1.0 (https://mapaforge.app)',
      'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
    },
  });
  if (!res.ok) return null;

  const list = (await res.json()) as Array<{
    display_name?: string;
    lat?: string;
    lon?: string;
    boundingbox?: [string, string, string, string];
    osm_type?: string;
    osm_id?: number;
  }>;

  if (!Array.isArray(list) || !list.length) return null;
  const top = list[0];
  const lat = Number(top.lat);
  const lng = Number(top.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const rawBox = top.boundingbox;
  const south = rawBox ? Number(rawBox[0]) : lat - 0.08;
  const north = rawBox ? Number(rawBox[1]) : lat + 0.08;
  const west = rawBox ? Number(rawBox[2]) : lng - 0.08;
  const east = rawBox ? Number(rawBox[3]) : lng + 0.08;

  let areaId: number | null = null;
  if (top.osm_type === 'relation' && typeof top.osm_id === 'number') {
    areaId = 3600000000 + top.osm_id;
  } else if (top.osm_type === 'way' && typeof top.osm_id === 'number') {
    areaId = 2400000000 + top.osm_id;
  }

  return {
    displayName: top.display_name || cleanCity,
    center: { lat, lng },
    bbox: { south, north, west, east },
    areaId,
  };
}

function buildUrbanQuadrants(
  geo: NominatimGeoResult,
  gridSize: 2 | 3 = 3
): Array<{
  id: string;
  label: string;
  rectangle: {
    low: { latitude: number; longitude: number };
    high: { latitude: number; longitude: number };
  };
}> {
  const rawLatSpan = Math.max(0.04, geo.bbox.north - geo.bbox.south);
  const rawLngSpan = Math.max(0.04, geo.bbox.east - geo.bbox.west);
  const halfLat = Math.min(rawLatSpan / 2, 0.14);
  const halfLng = Math.min(rawLngSpan / 2, 0.14);

  const minLat = geo.center.lat - halfLat;
  const maxLat = geo.center.lat + halfLat;
  const minLng = geo.center.lng - halfLng;
  const maxLng = geo.center.lng + halfLng;

  const latStep = (maxLat - minLat) / gridSize;
  const lngStep = (maxLng - minLng) / gridSize;

  const labels3 = [
    ['Sudoeste', 'Sul', 'Sudeste'],
    ['Oeste', 'Centro', 'Leste'],
    ['Noroeste', 'Norte', 'Nordeste'],
  ];
  const labels2 = [
    ['Zona Sudoeste', 'Zona Sudeste'],
    ['Zona Noroeste', 'Zona Nordeste'],
  ];

  const cells: Array<{
    id: string;
    label: string;
    distFromCenter: number;
    rectangle: {
      low: { latitude: number; longitude: number };
      high: { latitude: number; longitude: number };
    };
  }> = [];

  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      const lowLat = minLat + r * latStep;
      const highLat = minLat + (r + 1) * latStep;
      const lowLng = minLng + c * lngStep;
      const highLng = minLng + (c + 1) * lngStep;
      const cellMidLat = (lowLat + highLat) / 2;
      const cellMidLng = (lowLng + highLng) / 2;
      const dist = Math.hypot(cellMidLat - geo.center.lat, cellMidLng - geo.center.lng);
      const label = gridSize === 3 ? labels3[r][c] : labels2[r][c];
      cells.push({
        id: `q_${r}_${c}`,
        label,
        distFromCenter: dist,
        rectangle: {
          low: { latitude: Number(lowLat.toFixed(6)), longitude: Number(lowLng.toFixed(6)) },
          high: { latitude: Number(highLat.toFixed(6)), longitude: Number(highLng.toFixed(6)) },
        },
      });
    }
  }

  return cells
    .sort((a, b) => a.distFromCenter - b.distFromCenter)
    .map(({ distFromCenter: _d, ...rest }) => rest);
}

apiApp.post('/api/geo/city-grid', async (req, res) => {
  try {
    const city = typeof req.body?.city === 'string' ? req.body.city.trim() : '';
    const gridSize: 2 | 3 = Number(req.body?.gridSize) === 2 ? 2 : 3;
    if (!city) {
      return res.status(400).json({ error: 'Informe uma cidade válida.' });
    }

    const geo = await resolveCityGeo(city);
    if (!geo) {
      return res.status(404).json({ error: 'Cidade não localizada para grade geográfica.' });
    }

    const quadrants = buildUrbanQuadrants(geo, gridSize);
    res.json({
      ...geo,
      quadrants,
    });
  } catch (err) {
    console.error('Error in /api/geo/city-grid:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Erro ao gerar grade geográfica da cidade.',
    });
  }
});

interface OsmNicheRule {
  test: RegExp;
  selectors: string[];
  defaultCategory: string;
}

const OSM_NICHE_RULES: OsmNicheRule[] = [
  {
    test: /odont|dentist|ortodont|implant/i,
    selectors: ['["amenity"="dentist"]', '["healthcare"="dentist"]'],
    defaultCategory: 'Clínica Odontológica',
  },
  {
    test: /barbear|barber/i,
    selectors: [
      '["shop"="hairdresser"]["name"~"barbear|barber",i]',
      '["shop"="hairdresser"]',
      '["name"~"barbearia|barber",i]["shop"]',
    ],
    defaultCategory: 'Barbearia',
  },
  {
    test: /sal[aã]o|cabeleir|est[eé]tica|beleza|manicur|depila|sobrancelh|spa/i,
    selectors: ['["shop"~"hairdresser|beauty|cosmetics"]', '["amenity"="spa"]'],
    defaultCategory: 'Beleza & Estética',
  },
  {
    test: /pizza|pizzar/i,
    selectors: [
      '["amenity"~"restaurant|fast_food"]["cuisine"~"pizza",i]',
      '["amenity"~"restaurant|fast_food"]["name"~"pizza",i]',
    ],
    defaultCategory: 'Pizzaria',
  },
  {
    test: /hamburg|burger|lanche|lanchonet/i,
    selectors: [
      '["amenity"~"restaurant|fast_food"]["cuisine"~"burger",i]',
      '["amenity"="fast_food"]',
      '["amenity"="restaurant"]["name"~"burger|hamburg|lanche",i]',
    ],
    defaultCategory: 'Hamburgueria / Lanchonete',
  },
  {
    test: /restaur|gastronom|churrasc|bistr|sushi|japon|italian|comida/i,
    selectors: ['["amenity"="restaurant"]', '["amenity"="fast_food"]'],
    defaultCategory: 'Restaurante',
  },
  {
    test: /caf[eé]|cafeter|padar|panific|confeit|docer/i,
    selectors: ['["amenity"="cafe"]', '["shop"~"bakery|pastry|coffee|confectionery"]'],
    defaultCategory: 'Café & Padaria',
  },
  {
    test: /academ|fitness|crossfit|pilates|muscula|yoga|esport/i,
    selectors: [
      '["leisure"~"fitness_centre|sports_centre"]',
      '["sport"~"fitness|pilates|yoga"]',
      '["name"~"academia|fitness|crossfit|pilates",i]',
    ],
    defaultCategory: 'Academia & Fitness',
  },
  {
    test: /advog|advocac|jur[ií]dic|direito/i,
    selectors: ['["office"~"lawyer|notary"]', '["name"~"advocacia|advogad",i]'],
    defaultCategory: 'Escritório de Advocacia',
  },
  {
    test: /contab|contador/i,
    selectors: ['["office"="accountant"]', '["name"~"contabil|contador",i]'],
    defaultCategory: 'Contabilidade',
  },
  {
    test: /imobil|im[oó]ve|corretor/i,
    selectors: [
      '["office"~"estate_agent|property_management"]',
      '["shop"="estate_agent"]',
      '["name"~"imobili|im[oó]ve|corretor",i]["office"]',
    ],
    defaultCategory: 'Imobiliária & Corretora',
  },
  {
    test: /oficin|mec[aâ]nic|automot|funilar|lava.?jato|est[eé]tica automot|pneu|auto.?pe/i,
    selectors: [
      '["shop"~"car_repair|car_parts|tyres|car"]',
      '["amenity"="car_wash"]',
      '["craft"="car_repair"]',
    ],
    defaultCategory: 'Serviços Automotivos',
  },
  {
    test: /vet|pet|animal|cl[ií]nica veterin/i,
    selectors: ['["amenity"="veterinary"]', '["shop"="pet"]', '["name"~"pet.?shop|veterin",i]'],
    defaultCategory: 'Pet Shop & Veterinária',
  },
  {
    test: /cl[ií]nic|m[eé]dic|fisioterap|psicolog|sa[uú]de|laborat|exame|nutric/i,
    selectors: [
      '["amenity"~"clinic|doctors"]',
      '["healthcare"~"clinic|doctor|physiotherapist|psychotherapist|laboratory|optometrist"]',
    ],
    defaultCategory: 'Clínica & Saúde',
  },
  {
    test: /farm[aá]c|drogar/i,
    selectors: ['["amenity"="pharmacy"]'],
    defaultCategory: 'Farmácia',
  },
  {
    test: /hotel|pousad|hosped|hostel/i,
    selectors: ['["tourism"~"hotel|guest_house|hostel|motel"]'],
    defaultCategory: 'Hotel & Pousada',
  },
  {
    test: /supermercad|mercad|mercear|hortifruti/i,
    selectors: ['["shop"~"supermarket|convenience|greengrocer"]'],
    defaultCategory: 'Supermercado & Mercado',
  },
  {
    test: /[oó]tic|ocul|joalher|relojoar/i,
    selectors: ['["shop"~"optician|jewelry|watches"]'],
    defaultCategory: 'Ótica & Joalheria',
  },
  {
    test: /escol|curs|idioma|ingl[eê]s|auto.?escol|faculdad/i,
    selectors: ['["amenity"~"school|language_school|driving_school|music_school|college"]'],
    defaultCategory: 'Educação & Cursos',
  },
  {
    test: /arquitet|engenh|constru|material|ferrag|tintas|m[oó]veis|marcenar/i,
    selectors: [
      '["office"~"architect|engineer|construction_company"]',
      '["shop"~"hardware|doityourself|paint|furniture|interior_decoration"]',
    ],
    defaultCategory: 'Arquitetura & Construção',
  },
  {
    test: /roupa|moda|cal[cç]ad|boutique|loja/i,
    selectors: ['["shop"~"clothes|shoes|boutique|fashion|bags"]'],
    defaultCategory: 'Moda & Varejo',
  },
  {
    test: /inform[aá]t|celul|eletr[oô]nic|computad|assist[eê]nc|tecnolog/i,
    selectors: [
      '["shop"~"electronics|mobile_phone|computer"]',
      '["craft"="electronics_repair"]',
      '["office"="it"]',
    ],
    defaultCategory: 'Tecnologia & Assistência',
  },
];

function escapeOverpassRegex(input: string): string {
  return input.replace(/[\\.*+?^${}()|[\]"]/g, '').trim();
}

function buildOverpassQuery(
  nicheQuery: string,
  geo: NominatimGeoResult,
  limit: number
): { ql: string; defaultCategory: string } {
  const matched = OSM_NICHE_RULES.find((rule) => rule.test.test(nicheQuery));
  const safeLimit = Math.min(400, Math.max(40, limit));

  const stopWords = new Set([
    'de',
    'da',
    'do',
    'das',
    'dos',
    'em',
    'na',
    'no',
    'e',
    'para',
    'com',
    'a',
    'o',
  ]);
  const tokens = nicheQuery
    .split(/\s+/)
    .map((t) => escapeOverpassRegex(t))
    .filter((t) => t.length >= 3 && !stopWords.has(t.toLowerCase()))
    .slice(0, 3);

  let selectors: string[];
  let defaultCategory = nicheQuery;

  if (matched) {
    selectors = [...matched.selectors];
    defaultCategory = matched.defaultCategory;
  } else if (tokens.length > 0) {
    const pattern = tokens.join('|');
    selectors = [
      `["name"~"${pattern}",i]["shop"]`,
      `["name"~"${pattern}",i]["amenity"]`,
      `["name"~"${pattern}",i]["office"]`,
      `["name"~"${pattern}",i]["craft"]`,
      `["name"~"${pattern}",i]["healthcare"]`,
      `["name"~"${pattern}",i]["leisure"]`,
    ];
  } else {
    selectors = ['["shop"]["name"]', '["amenity"~"restaurant|cafe|clinic|dentist"]["name"]'];
  }

  const rawLatSpan = Math.max(0.05, geo.bbox.north - geo.bbox.south);
  const rawLngSpan = Math.max(0.05, geo.bbox.east - geo.bbox.west);
  const halfLat = Math.min(rawLatSpan / 2, 0.22);
  const halfLng = Math.min(rawLngSpan / 2, 0.22);
  const s = (geo.center.lat - halfLat).toFixed(5);
  const n = (geo.center.lat + halfLat).toFixed(5);
  const w = (geo.center.lng - halfLng).toFixed(5);
  const e = (geo.center.lng + halfLng).toFixed(5);
  const bboxClause = `(${s},${w},${n},${e})`;

  const statements = selectors
    .map((sel) => `  nwr${sel}["name"]${bboxClause};`)
    .join('\n');

  const ql = `[out:json][timeout:25];
(
${statements}
);
out center tags ${safeLimit};`;

  return { ql, defaultCategory };
}

function formatOsmCategory(tags: Record<string, string>, fallback: string): string {
  const raw =
    tags.healthcare ||
    tags.shop ||
    tags.office ||
    tags.amenity ||
    tags.leisure ||
    tags.craft ||
    tags.tourism ||
    '';
  if (!raw) return fallback;
  const map: Record<string, string> = {
    dentist: 'Clínica Odontológica',
    clinic: 'Clínica Médica',
    doctors: 'Consultório Médico',
    hairdresser: 'Barbearia / Salão',
    beauty: 'Estética & Beleza',
    restaurant: 'Restaurante',
    fast_food: 'Lanchonete / Fast Food',
    cafe: 'Cafeteria',
    bakery: 'Padaria & Confeitaria',
    fitness_centre: 'Academia & Fitness',
    sports_centre: 'Centro Esportivo',
    lawyer: 'Escritório de Advocacia',
    accountant: 'Contabilidade',
    estate_agent: 'Imobiliária & Corretora',
    property_management: 'Administradora de Imóveis',
    car_repair: 'Oficina Mecânica',
    car_wash: 'Lava Jato / Estética Auto',
    veterinary: 'Clínica Veterinária',
    pet: 'Pet Shop',
    pharmacy: 'Farmácia',
    hotel: 'Hotel',
    guest_house: 'Pousada',
    supermarket: 'Supermercado',
    optician: 'Ótica',
    clothes: 'Loja de Roupas',
  };
  return map[raw] || fallback;
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)) return `https://${trimmed}`;
  return trimmed;
}

const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

// Real high-volume business search via OpenStreetMap Overpass API (zero API key / zero Google quota)
apiApp.post('/api/osm/search', async (req, res) => {
  try {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const city = typeof req.body?.city === 'string' ? req.body.city.trim() : '';
    const limit = Math.min(350, Math.max(40, Number(req.body?.limit) || 220));

    if (!query || !city) {
      return res.status(400).json({ error: 'Informe nicho e cidade para buscar no OpenStreetMap.' });
    }

    const geo = await resolveCityGeo(city);
    if (!geo) {
      return res
        .status(404)
        .json({ error: `Não foi possível localizar a cidade "${city}" no OpenStreetMap.` });
    }

    const { ql, defaultCategory } = buildOverpassQuery(query, geo, limit);

    let osmPayload: { elements?: Array<Record<string, unknown>> } | null = null;
    let lastError = 'Servidores OpenStreetMap temporariamente ocupados.';

    for (const mirror of OVERPASS_MIRRORS) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 22000);
        const response = await fetch(mirror, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
            'User-Agent': 'MapaForgeLeadEngine/1.0 (https://mapaforge.app)',
          },
          body: `data=${encodeURIComponent(ql)}`,
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (response.ok) {
          const json = (await response.json()) as { elements?: Array<Record<string, unknown>> };
          if (Array.isArray(json.elements)) {
            osmPayload = json;
            break;
          }
        } else {
          lastError = `Overpass HTTP ${response.status}`;
        }
      } catch (mirrorErr) {
        lastError = mirrorErr instanceof Error ? mirrorErr.message : 'Timeout Overpass';
      }
    }

    if (!osmPayload) {
      return res.status(503).json({
        error: `Não foi possível consultar o OpenStreetMap agora (${lastError}). Tente novamente em alguns segundos.`,
      });
    }

    const elements = osmPayload.elements || [];
    const seenNames = new Set<string>();
    const normalized: Array<Record<string, unknown>> = [];

    for (const el of elements) {
      const tags = (el.tags || {}) as Record<string, string>;
      const name = (tags.name || '').trim();
      if (!name || name.length < 2) continue;

      const center = el.center as { lat?: number; lon?: number } | undefined;
      const lat =
        typeof el.lat === 'number' ? el.lat : typeof center?.lat === 'number' ? center.lat : 0;
      const lng =
        typeof el.lon === 'number' ? el.lon : typeof center?.lon === 'number' ? center.lon : 0;

      const dedupeKey = `${name.toLowerCase()}_${lat.toFixed(3)}_${lng.toFixed(3)}`;
      if (seenNames.has(dedupeKey)) continue;
      seenNames.add(dedupeKey);

      const street = tags['addr:street'] || '';
      const number = tags['addr:housenumber'] || '';
      const suburb = tags['addr:suburb'] || tags['addr:neighbourhood'] || '';
      const addrCity = tags['addr:city'] || city;
      const postcode = tags['addr:postcode'] || '';

      const addressParts = [
        street ? (number ? `${street}, ${number}` : street) : '',
        suburb,
        addrCity,
        postcode,
      ].filter(Boolean);

      const phone =
        tags['contact:phone'] ||
        tags.phone ||
        tags['contact:mobile'] ||
        tags['contact:whatsapp'] ||
        '';

      const websiteRaw =
        tags['contact:website'] ||
        tags.website ||
        tags.url ||
        tags['contact:instagram'] ||
        tags['contact:facebook'] ||
        '';

      const websiteUrl = normalizeUrl(websiteRaw);
      const openingHours = tags.opening_hours
        ? tags.opening_hours
            .split(';')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

      const elType = String(el.type || 'node');
      const elId = String(el.id || Math.random().toString(36).slice(2));

      normalized.push({
        placeId: `osm_${elType}_${elId}`,
        source: 'openstreetmap',
        name,
        category: formatOsmCategory(tags, defaultCategory),
        primaryType: tags.shop || tags.amenity || tags.office || tags.healthcare || 'local_business',
        address: addressParts.join(' - ') || city,
        shortAddress: street ? (number ? `${street}, ${number}` : street) : suburb || city,
        phone: phone.trim(),
        internationalPhone: phone.trim(),
        websiteUrl,
        hasWebsite: Boolean(websiteUrl),
        rating: 0,
        reviewCount: 0,
        businessStatus: 'OPERATIONAL',
        googleMapsUrl: `https://www.openstreetmap.org/${elType}/${elId}`,
        priceLevel: '',
        plusCode: '',
        lat,
        lng,
        openingHours,
        openNow: null,
        editorialSummary: tags.description || '',
        photoUrls: [],
      });
    }

    normalized.sort((a, b) => {
      const scoreA =
        (a.phone ? 4 : 0) +
        (String(a.shortAddress || '').includes(',') ? 2 : 0) +
        (!a.hasWebsite ? 2 : 0);
      const scoreB =
        (b.phone ? 4 : 0) +
        (String(b.shortAddress || '').includes(',') ? 2 : 0) +
        (!b.hasWebsite ? 2 : 0);
      return scoreB - scoreA;
    });

    res.json({
      places: normalized.slice(0, limit),
      totalRaw: elements.length,
      cityResolved: geo.displayName,
    });
  } catch (err) {
    console.error('Error in /api/osm/search:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Erro interno ao consultar OpenStreetMap.',
    });
  }
});

// Safe photo proxy so Google Places photo references render without exposing API keys
apiApp.get('/api/places/photo', async (req, res) => {
  try {
    const apiKey = getMapsApiKey();
    const photoName = typeof req.query.name === 'string' ? req.query.name : '';
    if (
      !apiKey ||
      !photoName ||
      !/^places\/[a-zA-Z0-9_\-]+\/photos\/[a-zA-Z0-9_\-]+$/.test(photoName)
    ) {
      return res.status(400).send('Invalid photo reference');
    }

    const mediaUrl = `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=1200&key=${encodeURIComponent(
      apiKey
    )}`;
    const upstream = await fetch(mediaUrl);
    if (!upstream.ok) {
      return res.status(upstream.status).send('Photo unavailable');
    }

    const contentType = upstream.headers.get('content-type') || 'image/jpeg';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    const arrayBuffer = await upstream.arrayBuffer();
    res.send(Buffer.from(arrayBuffer));
  } catch {
    res.status(502).send('Photo fetch failed');
  }
});

// Autonomous AI Premium Website Generator powered by Gemini
apiApp.post('/api/generate-site', async (req, res) => {
  try {
    const { lead } = req.body ?? {};
    if (!lead || typeof lead.name !== 'string' || !lead.name.trim()) {
      return res.status(400).json({ error: 'Dados do negócio inválidos.' });
    }

    const ai = getGeminiClient();

    const prompt = `Você é um Diretor Criativo Sênior e Estrategista de Conversão de uma agência digital premiada no Brasil.
Crie a arquitetura completa de conteúdo de um site institucional e comercial de altíssimo padrão para o negócio local abaixo:

- Nome do Negócio: ${lead.name}
- Categoria / Nicho: ${lead.category || 'Serviços Locais'}
- Endereço: ${lead.address || 'Endereço local'}
- Cidade / Região: ${lead.city || ''}
- Telefone: ${lead.phone || 'Não informado'}
- Avaliação Google Maps: ${lead.rating ? `${lead.rating}/5 (${lead.reviewCount || 0} avaliações)` : 'Negócio local verificado'}
- Horários: ${Array.isArray(lead.openingHours) && lead.openingHours.length > 0 ? lead.openingHours.join(' | ') : 'Horário comercial'}
- Resumo Editorial (se houver): ${lead.editorialSummary || 'Nenhum'}

REGRAS ESTRITAS DE QUALIDADE EDITORIAL:
1. Escreva 100% em Português do Brasil natural, sofisticado, concreto e específico para o nicho real da empresa.
2. PROIBIDO clichês genéricos de IA ("Transforme seu futuro", "Eleve sua experiência", "Soluções inovadoras"). Use copy concreta, autêntica e orientada à conversão local.
3. NÃO invente certificações falsas (como ISO), prêmios fictícios ou depoimentos com nomes falsos. Em "highlights", destaque diferenciais concretos do atendimento, localização, reputação real no Google (se houver avaliação) e especialidades do nicho.
4. Escolha o "themePreset" mais coerente com o nicho:
   - "atelier": gastronomia, cafés, padarias, barbearias, salões de beleza, estética, moda, arquitetura autoral
   - "clinical": clínicas médicas, odontologia, fisioterapia, psicologia, laboratórios, pet/veterinária, bem-estar
   - "industrial": academias, crossfit, pilates, estética automotiva, oficinas, engenharia, construção
   - "obsidian": advocacia, contabilidade, imobiliárias de alto padrão, consultoria empresarial, tecnologia, fotografia
5. Escolha o "nicheVisualKey" exato entre: "gastronomy", "health", "beauty", "fitness", "corporate", "automotive".
6. Escolha o "typographyStyle" entre: "editorial" (luxo/gastronomia/beleza), "geometric" (clínicas/serviços/corporativo), "athletic" (fitness/automotivo/engenharia).
7. Crie exatamente 6 serviços/especialidades autênticos do nicho com detalhes realistas, 4 diferenciais concretos (highlights), 3 etapas de atendimento (processSteps) e 5 perguntas frequentes (faq).`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            themePreset: {
              type: Type.STRING,
              description: 'One of: atelier, obsidian, clinical, industrial',
            },
            nicheVisualKey: {
              type: Type.STRING,
              description: 'One of: gastronomy, health, beauty, fitness, corporate, automotive',
            },
            typographyStyle: {
              type: Type.STRING,
              description: 'One of: editorial, geometric, athletic',
            },
            tagline: { type: Type.STRING, description: 'Short refined positioning line (max 90 chars)' },
            heroHeadline: {
              type: Type.STRING,
              description: 'Editorial display headline (5-10 words, impactful, no clichés)',
            },
            heroSubheadline: {
              type: Type.STRING,
              description: 'Concrete value proposition mentioning the niche and local presence (max 240 chars)',
            },
            ctaLabel: {
              type: Type.STRING,
              description: 'Primary action button label (e.g. Agendar Horário, Solicitar Orçamento, Reservar Mesa)',
            },
            secondaryCtaLabel: {
              type: Type.STRING,
              description: 'Secondary action label (e.g. Conhecer Serviços, Ver Localização)',
            },
            aboutTitle: { type: Type.STRING, description: 'About section headline' },
            aboutBody: {
              type: Type.STRING,
              description: 'Two concise paragraphs separated by newline explaining craft, local commitment, and care',
            },
            aboutQuote: { type: Type.STRING, description: 'Short brand manifesto sentence' },
            servicesTitle: { type: Type.STRING, description: 'Services section heading' },
            servicesSubtitle: { type: Type.STRING, description: 'Short intro to the services' },
            services: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  number: { type: Type.STRING },
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  detail: { type: Type.STRING, description: 'Duration, format, or specialty note' },
                },
                required: ['number', 'title', 'description', 'detail'],
              },
            },
            highlights: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  metricLabel: { type: Type.STRING },
                  metricValue: { type: Type.STRING },
                },
                required: ['title', 'description', 'metricLabel', 'metricValue'],
              },
            },
            processSteps: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  step: { type: Type.STRING },
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                },
                required: ['step', 'title', 'description'],
              },
            },
            faq: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  answer: { type: Type.STRING },
                },
                required: ['question', 'answer'],
              },
            },
            contactHeading: { type: Type.STRING },
            contactSubheading: { type: Type.STRING },
            whatsappGreeting: {
              type: Type.STRING,
              description: 'Pre-filled WhatsApp message a customer would send to this business',
            },
            seoTitle: { type: Type.STRING },
            seoDescription: { type: Type.STRING },
          },
          required: [
            'themePreset',
            'nicheVisualKey',
            'typographyStyle',
            'tagline',
            'heroHeadline',
            'heroSubheadline',
            'ctaLabel',
            'secondaryCtaLabel',
            'aboutTitle',
            'aboutBody',
            'aboutQuote',
            'servicesTitle',
            'servicesSubtitle',
            'services',
            'highlights',
            'processSteps',
            'faq',
            'contactHeading',
            'contactSubheading',
            'whatsappGreeting',
            'seoTitle',
            'seoDescription',
          ],
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      throw new Error('A IA retornou uma resposta vazia. Tente novamente.');
    }

    const parsed = JSON.parse(rawText);
    res.json({ generated: parsed });
  } catch (err) {
    console.error('Error in /api/generate-site:', err);
    const message = err instanceof Error ? err.message : 'Erro ao gerar site com IA.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
    res.status(status).json({ error: message });
  }
});

// Personalized outreach pitch generator for agencies selling the generated website
apiApp.post('/api/outreach-pitch', async (req, res) => {
  try {
    const { businessName, category, city, rating, reviewCount, previewUrl } = req.body ?? {};
    if (!businessName) {
      return res.status(400).json({ error: 'Nome da empresa é obrigatório.' });
    }

    const ai = getGeminiClient();
    const prompt = `Escreva uma mensagem curta, educada, humana e altamente persuasiva de WhatsApp em Português do Brasil para enviar ao proprietário de "${businessName}" (${category || 'negócio local'} em ${city || 'sua região'}).
Contexto real:
- A empresa foi encontrada nos mapas locais${rating ? ` com excelente avaliação de ${rating}/5 (${reviewCount || 0} avaliações)` : ''}, mas ainda não possui um site profissional vinculado ao perfil.
- Nós já criamos uma prévia exclusiva de um site moderno e completo para eles visualizarem sem compromisso${previewUrl ? ` no link: ${previewUrl}` : ''}.
Regras:
- Máximo de 4 parágrafos curtos (ideal para leitura rápida no WhatsApp).
- Tom respeitoso, direto e sem spam exagerado ou emojis em excesso (use no máximo 1-2 discretos ou nenhum).
- Retorne apenas o texto pronto da mensagem.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
    });

    res.json({ pitch: (response.text ?? '').trim() });
  } catch (err) {
    console.error('Error in /api/outreach-pitch:', err);
    const message = err instanceof Error ? err.message : 'Erro ao gerar abordagem comercial.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
    res.status(status).json({ error: message });
  }
});
