import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  Monitor,
  RefreshCw,
  Save,
  Smartphone,
  Sparkles,
  Tablet,
  X,
} from 'lucide-react';
import type {
  BusinessLead,
  GeneratedSiteContent,
  GeneratedSiteRecord,
  NicheVisualKey,
  ThemePreset,
} from '../types';
import {
  NICHE_HERO_IMAGES,
  NICHE_LABELS,
  THEME_PRESETS,
  inferNicheVisualKey,
} from '../lib/nicheAssets';
import { buildWhatsappUrl, downloadGeneratedSiteHtml } from '../lib/exportUtils';
import { GeneratedSitePreview } from './GeneratedSitePreview';

interface SiteBuilderStudioModalProps {
  lead: BusinessLead | null;
  existingSite: GeneratedSiteRecord | null;
  isAuthenticated: boolean;
  onClose: () => void;
  onSaveSite: (payload: {
    id?: string;
    leadId?: string;
    placeId?: string;
    businessName: string;
    niche: string;
    themePreset: ThemePreset;
    published: boolean;
    content: GeneratedSiteContent;
  }) => Promise<string>;
  onRequestSignIn: () => void;
}

const GENERATION_STAGES = [
  'Coletando informações reais da ficha do Google Maps...',
  'Definindo direção de arte, paleta cromática e tipografia do nicho...',
  'Estruturando copy comercial, serviços e perguntas frequentes com Gemini...',
  'Aplicando fotografia de estúdio e coreografia de movimento GSAP...',
];

export const SiteBuilderStudioModal: React.FC<SiteBuilderStudioModalProps> = ({
  lead,
  existingSite,
  isAuthenticated,
  onClose,
  onSaveSite,
  onRequestSignIn,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [generating, setGenerating] = useState(false);
  const [stageIndex, setStageIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const [siteId, setSiteId] = useState<string | undefined>(existingSite?.id);
  const [businessName, setBusinessName] = useState(
    existingSite?.businessName || lead?.name || ''
  );
  const [niche, setNiche] = useState(existingSite?.niche || lead?.category || '');
  const [themePreset, setThemePreset] = useState<ThemePreset>(
    existingSite?.themePreset || 'atelier'
  );
  const [published, setPublished] = useState<boolean>(existingSite?.published ?? true);
  const [content, setContent] = useState<GeneratedSiteContent | null>(
    existingSite?.content || null
  );

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Outreach pitch state
  const [pitchLoading, setPitchLoading] = useState(false);
  const [pitchText, setPitchText] = useState('');
  const [copiedPitch, setCopiedPitch] = useState(false);
  const [activeStudioTab, setActiveStudioTab] = useState<'design' | 'copy' | 'pitch'>('design');

  const runAiGeneration = async (targetLead: BusinessLead) => {
    setGenerating(true);
    setError(null);
    setStageIndex(0);

    const stageTimer = window.setInterval(() => {
      setStageIndex((prev) => (prev < GENERATION_STAGES.length - 1 ? prev + 1 : prev));
    }, 1800);

    try {
      const response = await fetch('/api/generate-site', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lead: targetLead }),
      });

      const isJson = response.headers.get('content-type')?.includes('application/json');
      const data = isJson ? await response.json() : null;
      if (!response.ok || !data?.generated) {
        throw new Error(
          data?.error ||
            'A rota /api/generate-site não respondeu corretamente. Verifique se GEMINI_API_KEY está configurada nas Environment Variables da Vercel.'
        );
      }

      const gen = data.generated;
      const validTheme: ThemePreset =
        gen.themePreset && THEME_PRESETS[gen.themePreset as ThemePreset]
          ? (gen.themePreset as ThemePreset)
          : 'atelier';
      const validVisual: NicheVisualKey =
        gen.nicheVisualKey && NICHE_HERO_IMAGES[gen.nicheVisualKey as NicheVisualKey]
          ? (gen.nicheVisualKey as NicheVisualKey)
          : inferNicheVisualKey(targetLead.category, targetLead.name);

      // Always default hero to our 8K curated niche studio photo (guaranteed crisp & never low-res),
      // while also letting the user switch to the real Google Places photo if one exists!
      const builtContent: GeneratedSiteContent = {
        nicheVisualKey: validVisual,
        typographyStyle:
          gen.typographyStyle === 'editorial' ||
          gen.typographyStyle === 'athletic' ||
          gen.typographyStyle === 'geometric'
            ? gen.typographyStyle
            : 'geometric',
        tagline: gen.tagline || targetLead.category,
        heroHeadline: gen.heroHeadline || targetLead.name,
        heroSubheadline: gen.heroSubheadline || '',
        ctaLabel: gen.ctaLabel || 'Agendar Atendimento',
        secondaryCtaLabel: gen.secondaryCtaLabel || 'Conhecer Serviços',
        aboutTitle: gen.aboutTitle || `Sobre ${targetLead.name}`,
        aboutBody: gen.aboutBody || '',
        aboutQuote: gen.aboutQuote || '',
        servicesTitle: gen.servicesTitle || 'Nossas Especialidades',
        servicesSubtitle: gen.servicesSubtitle || '',
        services: Array.isArray(gen.services) ? gen.services : [],
        highlights: Array.isArray(gen.highlights) ? gen.highlights : [],
        processSteps: Array.isArray(gen.processSteps) ? gen.processSteps : [],
        faq: Array.isArray(gen.faq) ? gen.faq : [],
        contactHeading: gen.contactHeading || 'Fale com nossa equipe',
        contactSubheading: gen.contactSubheading || '',
        whatsappGreeting:
          gen.whatsappGreeting ||
          `Olá ${targetLead.name}, vim pelo site e gostaria de mais informações.`,
        seoTitle: gen.seoTitle || `${targetLead.name} — ${targetLead.category}`,
        seoDescription: gen.seoDescription || gen.heroSubheadline || '',
        businessAddress: targetLead.address || '',
        businessCity: targetLead.city || '',
        businessPhone: targetLead.phone || '',
        businessRating: targetLead.rating || 0,
        businessReviewCount: targetLead.reviewCount || 0,
        businessGoogleMapsUrl: targetLead.googleMapsUrl || '',
        businessOpeningHours: targetLead.openingHours || [],
        heroImageUrl: NICHE_HERO_IMAGES[validVisual],
        galleryImageUrl: targetLead.photoUrls?.[0] || '',
      };

      setBusinessName(targetLead.name);
      setNiche(targetLead.category || 'Negócio Local');
      setThemePreset(validTheme);
      setContent(builtContent);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar site.');
    } finally {
      window.clearInterval(stageTimer);
      setGenerating(false);
    }
  };

  useEffect(() => {
    if (existingSite) {
      setSiteId(existingSite.id);
      setBusinessName(existingSite.businessName);
      setNiche(existingSite.niche);
      setThemePreset(existingSite.themePreset);
      setPublished(existingSite.published);
      setContent(existingSite.content);
      return;
    }
    if (lead && !content) {
      void runAiGeneration(lead);
    }
  }, [lead, existingSite]);

  const handleSave = async () => {
    if (!content) return;
    if (!isAuthenticated) {
      onRequestSignIn();
      return;
    }
    setSaving(true);
    setSavedNotice(null);
    try {
      const savedId = await onSaveSite({
        id: siteId,
        leadId: lead?.id || existingSite?.leadId,
        placeId: lead?.placeId || existingSite?.placeId,
        businessName,
        niche,
        themePreset,
        published,
        content,
      });
      setSiteId(savedId);
      setSavedNotice('Site salvo no Firebase e pronto para compartilhamento.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar site no Firebase.');
    } finally {
      setSaving(false);
    }
  };

  const publicUrl = siteId ? `${window.location.origin}/?site=${siteId}` : '';

  const handleCopyLink = async () => {
    if (!publicUrl) return;
    await navigator.clipboard.writeText(publicUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleGeneratePitch = async () => {
    if (!content) return;
    setPitchLoading(true);
    try {
      const res = await fetch('/api/outreach-pitch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName,
          category: niche,
          city: content.businessCity,
          rating: content.businessRating,
          reviewCount: content.businessReviewCount,
          previewUrl: publicUrl || undefined,
        }),
      });
      const isJson = res.headers.get('content-type')?.includes('application/json');
      const data = isJson ? await res.json() : null;
      if (!res.ok || !data) {
        throw new Error(
          data?.error ||
            'Não foi possível gerar a abordagem. Verifique se GEMINI_API_KEY está configurada na Vercel.'
        );
      }
      setPitchText(data.pitch || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao gerar pitch.');
    } finally {
      setPitchLoading(false);
    }
  };

  const handleDownloadHtml = () => {
    if (!content) return;
    downloadGeneratedSiteHtml({
      id: siteId || 'preview',
      userId: '',
      businessName,
      niche,
      themePreset,
      published,
      content,
    });
  };

  const viewportWidthClass =
    viewport === 'mobile'
      ? 'max-w-[390px]'
      : viewport === 'tablet'
      ? 'max-w-[768px]'
      : 'max-w-full';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex flex-col"
    >
      {/* Top Studio Toolbar */}
      <div className="bg-white border-b border-slate-200 px-5 py-3 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Voltar ao painel"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <div className="font-display font-bold text-sm text-slate-900 truncate">
              Estúdio de Site · {businessName || 'Novo Site'}
            </div>
            <div className="text-xs text-slate-500 truncate">
              {niche} · Estruturado automaticamente com IA Generativa
            </div>
          </div>
        </div>

        {/* Viewport Switcher */}
        <div className="hidden md:flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setViewport('desktop')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              viewport === 'desktop'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            Desktop
          </button>
          <button
            type="button"
            onClick={() => setViewport('tablet')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              viewport === 'tablet'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Tablet className="w-3.5 h-3.5" />
            Tablet
          </button>
          <button
            type="button"
            onClick={() => setViewport('mobile')}
            className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              viewport === 'mobile'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            Mobile
          </button>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 shrink-0">
          {lead && (
            <button
              type="button"
              disabled={generating}
              onClick={() => void runAiGeneration(lead)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
              Regenerar
            </button>
          )}
          <button
            type="button"
            disabled={!content}
            onClick={handleDownloadHtml}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Baixar HTML
          </button>
          <button
            type="button"
            disabled={!content || saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            {!isAuthenticated ? 'Entrar e Salvar' : siteId ? 'Atualizar Site' : 'Salvar no Firebase'}
          </button>
        </div>
      </div>

      {/* Main Split Studio */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Control Rail */}
        <aside className="w-full max-w-[340px] bg-white border-r border-slate-200 hidden lg:flex flex-col overflow-hidden">
          <div className="p-3 border-b border-slate-200">
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setActiveStudioTab('design')}
                className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                  activeStudioTab === 'design'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Direção de Arte
              </button>
              <button
                type="button"
                onClick={() => setActiveStudioTab('copy')}
                className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                  activeStudioTab === 'copy'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Textos
              </button>
              <button
                type="button"
                onClick={() => setActiveStudioTab('pitch')}
                className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                  activeStudioTab === 'pitch'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Venda
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-6">
            {savedNotice && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 space-y-2">
                <div className="font-semibold">{savedNotice}</div>
                {publicUrl && published && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleCopyLink()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white border border-emerald-300 text-emerald-900 font-medium hover:bg-emerald-50"
                    >
                      {copiedLink ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedLink ? 'Link copiado' : 'Copiar link público'}
                    </button>
                    <a
                      href={publicUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-emerald-800 hover:underline font-medium"
                    >
                      Abrir <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>
            )}

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}

            {content && activeStudioTab === 'design' && (
              <>
                <div>
                  <h4 className="text-xs font-semibold text-slate-900 mb-2.5">
                    Tema & Direção Visual
                  </h4>
                  <div className="space-y-2">
                    {(Object.keys(THEME_PRESETS) as ThemePreset[]).map((key) => {
                      const preset = THEME_PRESETS[key];
                      const active = themePreset === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setThemePreset(key)}
                          className={`w-full p-3 rounded-lg border text-left transition-colors ${
                            active
                              ? 'border-[#1D4ED8] bg-blue-50/40'
                              : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-0.5">
                            <span className="text-xs font-semibold text-slate-900">
                              {preset.name}
                            </span>
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-black/10"
                              style={{ backgroundColor: preset.accentHex }}
                            />
                          </div>
                          <p className="text-xs text-slate-500">{preset.description}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-slate-900 mb-2.5 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-slate-500" />
                    Fotografia Profissional do Nicho
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    {(Object.keys(NICHE_HERO_IMAGES) as NicheVisualKey[]).map((key) => {
                      const url = NICHE_HERO_IMAGES[key];
                      const selected = content.heroImageUrl === url;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() =>
                            setContent((prev) =>
                              prev ? { ...prev, nicheVisualKey: key, heroImageUrl: url } : prev
                            )
                          }
                          className={`rounded-lg overflow-hidden border text-left transition-all ${
                            selected
                              ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/20'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <img
                            src={url}
                            alt={NICHE_LABELS[key]}
                            className="w-full h-16 object-cover"
                          />
                          <div className="px-2 py-1 text-[11px] font-medium text-slate-700 truncate bg-white">
                            {NICHE_LABELS[key].split('&')[0].trim()}
                          </div>
                        </button>
                      );
                    })}

                    {content.galleryImageUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setContent((prev) =>
                            prev ? { ...prev, heroImageUrl: prev.galleryImageUrl || prev.heroImageUrl } : prev
                          )
                        }
                        className={`rounded-lg overflow-hidden border text-left transition-all col-span-2 ${
                          content.heroImageUrl === content.galleryImageUrl
                            ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/20'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <img
                          src={content.galleryImageUrl}
                          alt="Foto oficial do Google Maps"
                          referrerPolicy="no-referrer"
                          className="w-full h-20 object-cover"
                        />
                        <div className="px-2 py-1 text-[11px] font-medium text-slate-700 bg-white">
                          Usar foto real do Google Maps
                        </div>
                      </button>
                    )}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        Link público de apresentação
                      </div>
                      <div className="text-xs text-slate-500">
                        Permite enviar o site pronto ao cliente
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={published}
                      onChange={(e) => setPublished(e.target.checked)}
                      className="w-4 h-4 accent-[#1D4ED8]"
                    />
                  </label>
                </div>
              </>
            )}

            {content && activeStudioTab === 'copy' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nome do Negócio
                  </label>
                  <input
                    type="text"
                    value={businessName}
                    maxLength={180}
                    onChange={(e) => setBusinessName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Título Principal (Hero)
                  </label>
                  <textarea
                    rows={3}
                    value={content.heroHeadline}
                    maxLength={240}
                    onChange={(e) =>
                      setContent((c) => (c ? { ...c, heroHeadline: e.target.value } : c))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Subtítulo / Proposta de Valor
                  </label>
                  <textarea
                    rows={4}
                    value={content.heroSubheadline}
                    maxLength={600}
                    onChange={(e) =>
                      setContent((c) => (c ? { ...c, heroSubheadline: e.target.value } : c))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Botão Principal (CTA)
                  </label>
                  <input
                    type="text"
                    value={content.ctaLabel}
                    maxLength={100}
                    onChange={(e) =>
                      setContent((c) => (c ? { ...c, ctaLabel: e.target.value } : c))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    WhatsApp / Telefone
                  </label>
                  <input
                    type="text"
                    value={content.businessPhone}
                    maxLength={60}
                    onChange={(e) =>
                      setContent((c) => (c ? { ...c, businessPhone: e.target.value } : c))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-mono-tabular text-slate-900"
                  />
                </div>
              </div>
            )}

            {content && activeStudioTab === 'pitch' && (
              <div className="space-y-4">
                <div>
                  <h4 className="text-xs font-semibold text-slate-900 mb-1">
                    Abordagem Comercial para Fechar Venda
                  </h4>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Gere uma mensagem personalizada para enviar a prévia deste site pronto ao
                    proprietário da empresa via WhatsApp.
                  </p>
                </div>

                {!siteId && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    Dica: salve o site no Firebase primeiro para incluir o link público clicável na
                    mensagem.
                  </p>
                )}

                <button
                  type="button"
                  disabled={pitchLoading}
                  onClick={() => void handleGeneratePitch()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors"
                >
                  {pitchLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {pitchLoading ? 'Gerando abordagem...' : 'Gerar Mensagem com IA'}
                </button>

                {pitchText && (
                  <div className="space-y-3">
                    <textarea
                      rows={8}
                      value={pitchText}
                      onChange={(e) => setPitchText(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-xs text-slate-800 leading-relaxed"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(pitchText);
                          setCopiedPitch(true);
                          setTimeout(() => setCopiedPitch(false), 2000);
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {copiedPitch ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedPitch ? 'Copiado' : 'Copiar'}
                      </button>
                      <a
                        href={buildWhatsappUrl(content.businessPhone || '', pitchText)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Enviar WhatsApp
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>

        {/* Right Live Preview Canvas */}
        <div className="flex-1 bg-slate-200/80 p-3 md:p-6 overflow-hidden flex flex-col items-center">
          {generating ? (
            <div className="w-full h-full bg-white rounded-xl border border-slate-200 flex items-center justify-center p-8">
              <div className="max-w-md w-full text-center space-y-5">
                <div className="w-12 h-12 rounded-xl bg-[#1D4ED8]/10 text-[#1D4ED8] flex items-center justify-center mx-auto">
                  <Loader2 className="w-6 h-6 animate-spin" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold text-slate-900 mb-2">
                    Construindo site premium para {businessName}
                  </h3>
                  <p className="text-sm text-slate-600">{GENERATION_STAGES[stageIndex]}</p>
                </div>
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#1D4ED8] transition-all duration-500 rounded-full"
                    style={{ width: `${((stageIndex + 1) / GENERATION_STAGES.length) * 100}%` }}
                  />
                </div>
              </div>
            </div>
          ) : content ? (
            <div
              className={`w-full ${viewportWidthClass} h-full bg-white rounded-xl border border-slate-300 shadow-lg overflow-hidden flex flex-col transition-all duration-300`}
            >
              {/* Browser Frame Top Bar */}
              <div className="px-4 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-300" />
                </div>
                <div className="flex-1 max-w-md bg-white border border-slate-200 rounded-md px-3 py-1 text-[11px] font-mono text-slate-500 truncate flex items-center gap-1.5">
                  <Globe className="w-3 h-3 text-slate-400 shrink-0" />
                  <span className="truncate">
                    {publicUrl || `https://${businessName.toLowerCase().replace(/[^a-z0-9]/g, '')}.com.br`}
                  </span>
                </div>
                <div className="w-10" />
              </div>

              <div ref={scrollContainerRef} className="flex-1 overflow-y-auto">
                <GeneratedSitePreview
                  businessName={businessName}
                  niche={niche}
                  themePreset={themePreset}
                  content={content}
                  scrollContainerRef={scrollContainerRef}
                />
              </div>
            </div>
          ) : (
            <div className="w-full h-full bg-white rounded-xl border border-slate-200 flex items-center justify-center p-8 text-center">
              <div className="max-w-sm space-y-3">
                <p className="text-sm font-semibold text-slate-900">
                  {error || 'Não foi possível carregar a prévia.'}
                </p>
                {lead && (
                  <button
                    type="button"
                    onClick={() => void runAiGeneration(lead)}
                    className="px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF]"
                  >
                    Tentar gerar novamente
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
};
