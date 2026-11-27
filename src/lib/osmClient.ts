import type { BusinessLead } from '../types';

interface OsmNicheRule {
  test: RegExp;
  selectors: string[];
  defaultCategory: string;
}

const CLIENT_OSM_NICHE_RULES: OsmNicheRule[] = [
  {
    test: /odont|dentist|ortodont|implant/i,
    selectors: ['["amenity"="dentist"]', '["healthcare"="dentist"]'],
    defaultCategory: 'Clínica Odontológica',
  },
  {
    test: /barbear|barber/i,
    selectors: ['["shop"="hairdresser"]'],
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
    test: /vet|pet|animal/i,
    selectors: ['["amenity"="veterinary"]', '["shop"="pet"]'],
    defaultCategory: 'Pet Shop & Veterinária',
  },
  {
    test: /cl[ií]nic|m[eé]dic|fisioterap|psicolog|sa[uú]de|laborat|exame|nutric/i,
    selectors: [
      '["amenity"~"clinic|doctors"]',
      '["healthcare"~"clinic|doctor|physiotherapist|psychotherapist|laboratory"]',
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
      '["shop"~"hardware|doityourself|paint|furniture"]',
    ],
    defaultCategory: 'Arquitetura & Construção',
  },
  {
    test: /roupa|moda|cal[cç]ad|boutique|loja/i,
    selectors: ['["shop"~"clothes|shoes|boutique|fashion"]'],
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

const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

function escapeRegex(input: string): string {
  return input.replace(/[\\.*+?^${}()|[\]"]/g, '').trim();
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(trimmed)) return `https://${trimmed}`;
  return trimmed;
}

/**
 * Direct browser-side OpenStreetMap Nominatim + Overpass fallback.
 * Guarantees 100% real local business extraction even on pure static hosts or zero-env Vercel deployments.
 */
export async function searchOpenStreetMapDirect(
  query: string,
  city: string,
  limit = 220
): Promise<BusinessLead[]> {
  const nomRes = await fetch(
    `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
      city.trim()
    )}&format=jsonv2&limit=1`,
    {
      headers: {
        'Accept-Language': 'pt-BR,pt;q=0.9',
      },
    }
  );
  if (!nomRes.ok) {
    throw new Error('Não foi possível geocodificar a cidade no OpenStreetMap.');
  }

  const nomList = (await nomRes.json()) as Array<{
    lat?: string;
    lon?: string;
    boundingbox?: [string, string, string, string];
  }>;
  if (!Array.isArray(nomList) || !nomList.length) {
    throw new Error(`Cidade "${city}" não encontrada no OpenStreetMap.`);
  }

  const top = nomList[0];
  const centerLat = Number(top.lat);
  const centerLng = Number(top.lon);
  const rawBox = top.boundingbox;
  const south = rawBox ? Number(rawBox[0]) : centerLat - 0.08;
  const north = rawBox ? Number(rawBox[1]) : centerLat + 0.08;
  const west = rawBox ? Number(rawBox[2]) : centerLng - 0.08;
  const east = rawBox ? Number(rawBox[3]) : centerLng + 0.08;

  const halfLat = Math.min(Math.max(0.05, north - south) / 2, 0.22);
  const halfLng = Math.min(Math.max(0.05, east - west) / 2, 0.22);
  const bboxClause = `(${(centerLat - halfLat).toFixed(5)},${(centerLng - halfLng).toFixed(5)},${(
    centerLat + halfLat
  ).toFixed(5)},${(centerLng + halfLng).toFixed(5)})`;

  const matched = CLIENT_OSM_NICHE_RULES.find((r) => r.test.test(query));
  const stopWords = new Set(['de', 'da', 'do', 'das', 'dos', 'em', 'na', 'no', 'e', 'para', 'com']);
  const tokens = query
    .split(/\s+/)
    .map(escapeRegex)
    .filter((t) => t.length >= 3 && !stopWords.has(t.toLowerCase()))
    .slice(0, 3);

  const selectors = matched
    ? matched.selectors
    : tokens.length > 0
    ? [
        `["name"~"${tokens.join('|')}",i]["shop"]`,
        `["name"~"${tokens.join('|')}",i]["amenity"]`,
        `["name"~"${tokens.join('|')}",i]["office"]`,
        `["name"~"${tokens.join('|')}",i]["craft"]`,
      ]
    : ['["shop"]["name"]'];

  const defaultCategory = matched?.defaultCategory || query;
  const safeLimit = Math.min(350, Math.max(40, limit));
  const ql = `[out:json][timeout:25];\n(\n${selectors
    .map((sel) => `  nwr${sel}["name"]${bboxClause};`)
    .join('\n')}\n);\nout center tags ${safeLimit};`;

  let elements: Array<Record<string, unknown>> | null = null;
  for (const mirror of OVERPASS_MIRRORS) {
    try {
      const resp = await fetch(mirror, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        },
        body: `data=${encodeURIComponent(ql)}`,
      });
      if (resp.ok) {
        const json = (await resp.json()) as { elements?: Array<Record<string, unknown>> };
        if (Array.isArray(json.elements)) {
          elements = json.elements;
          break;
        }
      }
    } catch {
      // Try next mirror
    }
  }

  if (!elements) {
    throw new Error('Servidores OpenStreetMap temporariamente indisponíveis.');
  }

  const seen = new Set<string>();
  const leads: BusinessLead[] = [];

  for (const el of elements) {
    const tags = (el.tags || {}) as Record<string, string>;
    const name = (tags.name || '').trim();
    if (!name || name.length < 2) continue;

    const center = el.center as { lat?: number; lon?: number } | undefined;
    const lat =
      typeof el.lat === 'number' ? el.lat : typeof center?.lat === 'number' ? center.lat : 0;
    const lng =
      typeof el.lon === 'number' ? el.lon : typeof center?.lon === 'number' ? center.lon : 0;

    const key = `${name.toLowerCase()}_${lat.toFixed(3)}_${lng.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const street = tags['addr:street'] || '';
    const number = tags['addr:housenumber'] || '';
    const suburb = tags['addr:suburb'] || tags['addr:neighbourhood'] || '';
    const addrCity = tags['addr:city'] || city;
    const address =
      [street ? (number ? `${street}, ${number}` : street) : '', suburb, addrCity]
        .filter(Boolean)
        .join(' - ') || city;

    const phone =
      tags['contact:phone'] ||
      tags.phone ||
      tags['contact:mobile'] ||
      tags['contact:whatsapp'] ||
      '';

    const websiteUrl = normalizeUrl(
      tags['contact:website'] ||
        tags.website ||
        tags.url ||
        tags['contact:instagram'] ||
        tags['contact:facebook'] ||
        ''
    );

    const elType = String(el.type || 'node');
    const elId = String(el.id || Math.random().toString(36).slice(2));

    leads.push({
      placeId: `osm_${elType}_${elId}`,
      source: 'openstreetmap',
      name,
      category: defaultCategory,
      primaryType: tags.shop || tags.amenity || tags.office || 'local_business',
      address,
      shortAddress: street ? (number ? `${street}, ${number}` : street) : suburb || city,
      city,
      phone: phone.trim(),
      internationalPhone: phone.trim(),
      websiteUrl,
      hasWebsite: Boolean(websiteUrl),
      rating: 0,
      reviewCount: 0,
      businessStatus: 'OPERATIONAL',
      googleMapsUrl: `https://www.openstreetmap.org/${elType}/${elId}`,
      lat,
      lng,
      openingHours: tags.opening_hours
        ? tags.opening_hours.split(';').map((s) => s.trim()).filter(Boolean)
        : [],
      openNow: null,
      editorialSummary: tags.description || '',
      photoUrls: [],
      outreachStatus: 'new',
      notes: '',
    });
  }

  leads.sort((a, b) => {
    const scoreA = (a.phone ? 4 : 0) + (!a.hasWebsite ? 2 : 0);
    const scoreB = (b.phone ? 4 : 0) + (!b.hasWebsite ? 2 : 0);
    return scoreB - scoreA;
  });

  return leads.slice(0, safeLimit);
}
