import type { NicheVisualKey, ThemePreset } from '../types';

export const NICHE_HERO_IMAGES: Record<NicheVisualKey, string> = {
  gastronomy: '/src/assets/images/niche_gastronomy_hero_1795773360339.jpg',
  health: '/src/assets/images/niche_health_clinic_hero_1795773382689.jpg',
  beauty: '/src/assets/images/niche_beauty_barber_hero_1795773386055.jpg',
  fitness: '/src/assets/images/niche_fitness_studio_hero_1795773384747.jpg',
  corporate: '/src/assets/images/niche_legal_corporate_hero_1795773386324.jpg',
  automotive: '/src/assets/images/niche_auto_home_hero_1795773387262.jpg',
};

export const NICHE_LABELS: Record<NicheVisualKey, string> = {
  gastronomy: 'Gastronomia & Hospitalidade',
  health: 'Saúde & Clínicas',
  beauty: 'Beleza & Barbearia',
  fitness: 'Fitness & Performance',
  corporate: 'Corporativo & Escritórios',
  automotive: 'Automotivo & Engenharia',
};

export function inferNicheVisualKey(category = '', businessName = ''): NicheVisualKey {
  const text = `${category} ${businessName}`.toLowerCase();

  if (
    /restauran|café|cafe|padaria|pizz|hamburgu|bistr|bar\b|lanchon|sushi|churrasc|doceria|confeit|food|bakery|coffee/.test(
      text
    )
  ) {
    return 'gastronomy';
  }
  if (
    /clínica|clinica|dent|odonto|médic|medic|saúde|saude|fisioterap|psicolog|estética facial|dermat|vet|hospital|laborat|farmác|health|clinic/.test(
      text
    )
  ) {
    return 'health';
  }
  if (
    /barbear|barber|salão|salao|cabel|beauty|beleza|manicur|spa\b|sobrancelh|estetic|hair|salon/.test(
      text
    )
  ) {
    return 'beauty';
  }
  if (
    /academia|pilates|crossfit|gym|fitness|treino|personal|yoga|luta|esport|natac/.test(
      text
    )
  ) {
    return 'fitness';
  }
  if (
    /auto|oficina|mecânic|mecanic|estética automotiva|lava|pneu|carro|moto|funilar|car\b|garage|construtor|marcenar|elétric|hidráulic/.test(
      text
    )
  ) {
    return 'automotive';
  }
  return 'corporate';
}

export function getNicheImage(key: NicheVisualKey): string {
  return NICHE_HERO_IMAGES[key] || NICHE_HERO_IMAGES.corporate;
}

export interface ThemePaletteConfig {
  id: ThemePreset;
  name: string;
  description: string;
  pageBg: string;
  surfaceBg: string;
  surfaceAltBg: string;
  borderColor: string;
  textPrimary: string;
  textMuted: string;
  accentBg: string;
  accentText: string;
  accentHex: string;
  badgeText: string;
  isDark: boolean;
}

export const THEME_PRESETS: Record<ThemePreset, ThemePaletteConfig> = {
  atelier: {
    id: 'atelier',
    name: 'Atelier Editorial',
    description: 'Marfim quente, carvão profundo e acento âmbar',
    pageBg: 'bg-[#FAF8F4]',
    surfaceBg: 'bg-[#FFFFFF]',
    surfaceAltBg: 'bg-[#F2EFE8]',
    borderColor: 'border-[#E6E0D4]',
    textPrimary: 'text-[#1C1917]',
    textMuted: 'text-[#57534E]',
    accentBg: 'bg-[#9A3412]',
    accentText: 'text-[#9A3412]',
    accentHex: '#9A3412',
    badgeText: 'text-[#7C2D12]',
    isDark: false,
  },
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian Executivo',
    description: 'Ardósia noturna, contraste alto e acento latão',
    pageBg: 'bg-[#0B0E14]',
    surfaceBg: 'bg-[#121620]',
    surfaceAltBg: 'bg-[#181D29]',
    borderColor: 'border-[#242B3D]',
    textPrimary: 'text-[#F8FAFC]',
    textMuted: 'text-[#94A3B8]',
    accentBg: 'bg-[#C89D54]',
    accentText: 'text-[#E0B973]',
    accentHex: '#C89D54',
    badgeText: 'text-[#E0B973]',
    isDark: true,
  },
  clinical: {
    id: 'clinical',
    name: 'Clínico Suíço',
    description: 'Porcelana limpa, precisão tipográfica e verde-sálvia',
    pageBg: 'bg-[#F8FAFC]',
    surfaceBg: 'bg-[#FFFFFF]',
    surfaceAltBg: 'bg-[#F1F5F9]',
    borderColor: 'border-[#E2E8F0]',
    textPrimary: 'text-[#0F172A]',
    textMuted: 'text-[#475569]',
    accentBg: 'bg-[#0F766E]',
    accentText: 'text-[#0F766E]',
    accentHex: '#0F766E',
    badgeText: 'text-[#115E59]',
    isDark: false,
  },
  industrial: {
    id: 'industrial',
    name: 'Estúdio Industrial',
    description: 'Grafite arquitetônico e acento vermelhão de alta energia',
    pageBg: 'bg-[#101114]',
    surfaceBg: 'bg-[#17191E]',
    surfaceAltBg: 'bg-[#1F2229]',
    borderColor: 'border-[#2B2F39]',
    textPrimary: 'text-[#FFFFFF]',
    textMuted: 'text-[#A1A1AA]',
    accentBg: 'bg-[#DC2626]',
    accentText: 'text-[#F87171]',
    accentHex: '#DC2626',
    badgeText: 'text-[#FCA5A5]',
    isDark: true,
  },
};

export const QUICK_NICHE_PRESETS = [
  { label: 'Clínicas Odontológicas', query: 'Clínica Odontológica' },
  { label: 'Barbearias', query: 'Barbearia' },
  { label: 'Restaurantes', query: 'Restaurante' },
  { label: 'Academias & Pilates', query: 'Academia Pilates' },
  { label: 'Escritórios de Advocacia', query: 'Escritório de Advocacia' },
  { label: 'Estética Automotiva', query: 'Estética Automotiva' },
  { label: 'Salões de Beleza', query: 'Salão de Beleza' },
  { label: 'Clínicas Veterinárias', query: 'Clínica Veterinária' },
];

export const OUTREACH_STATUS_META: Record<
  string,
  { label: string; colorClass: string }
> = {
  new: { label: 'Novo', colorClass: 'text-slate-600' },
  contacted: { label: 'Contatado', colorClass: 'text-blue-700' },
  proposal_sent: { label: 'Proposta Enviada', colorClass: 'text-amber-700' },
  site_built: { label: 'Site Criado', colorClass: 'text-emerald-700' },
  closed: { label: 'Fechado', colorClass: 'text-slate-900 font-semibold' },
};
