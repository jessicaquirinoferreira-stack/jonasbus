import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  Phone,
  Star,
} from 'lucide-react';
import type { GeneratedSiteContent, ThemePreset } from '../types';
import { getNicheImage, THEME_PRESETS } from '../lib/nicheAssets';
import { buildWhatsappUrl } from '../lib/exportUtils';

gsap.registerPlugin(ScrollTrigger);

interface GeneratedSitePreviewProps {
  businessName: string;
  niche: string;
  themePreset: ThemePreset;
  content: GeneratedSiteContent;
  standalone?: boolean;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
}

export const GeneratedSitePreview: React.FC<GeneratedSitePreviewProps> = ({
  businessName,
  niche,
  themePreset,
  content,
  standalone = false,
  scrollContainerRef,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [formState, setFormState] = useState({ name: '', phone: '', message: '' });
  const [formSubmitted, setFormSubmitted] = useState(false);

  const theme = THEME_PRESETS[themePreset] || THEME_PRESETS.atelier;
  const fallbackNicheImage = getNicheImage(content.nicheVisualKey || 'corporate');
  const activeHeroSrc = !heroImgFailed && content.heroImageUrl ? content.heroImageUrl : fallbackNicheImage;

  const displayFontClass =
    content.typographyStyle === 'editorial'
      ? 'font-editorial'
      : content.typographyStyle === 'athletic'
      ? 'font-athletic tracking-wide'
      : 'font-display tracking-tight';

  const waUrl = buildWhatsappUrl(
    content.businessPhone || '',
    content.whatsappGreeting || `Olá ${businessName}, gostaria de solicitar mais informações.`
  );

  useEffect(() => {
    setHeroImgFailed(false);
  }, [content.heroImageUrl]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const scroller = standalone ? window : scrollContainerRef?.current || undefined;

    const ctx = gsap.context(() => {
      gsap.from('.mf-hero-stagger', {
        y: 26,
        opacity: 0,
        duration: 0.75,
        stagger: 0.1,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });

      gsap.to('.mf-hero-parallax', {
        yPercent: 10,
        scale: 1.06,
        ease: 'none',
        scrollTrigger: {
          trigger: '.mf-hero-section',
          scroller,
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });

      gsap.utils.toArray<HTMLElement>('.mf-reveal-item').forEach((card) => {
        gsap.from(card, {
          y: 22,
          opacity: 0,
          duration: 0.55,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: card,
            scroller,
            start: 'top 90%',
            once: true,
          },
        });
      });
    }, el);

    return () => ctx.revert();
  }, [businessName, themePreset, standalone, scrollContainerRef]);

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.name.trim() || !formState.phone.trim()) return;
    setFormSubmitted(true);
  };

  return (
    <div
      ref={rootRef}
      className={`${theme.pageBg} ${theme.textPrimary} min-h-full transition-colors duration-300`}
    >
      {/* Top Bar — Strict 3-zone single-row contract */}
      <header
        className={`sticky top-0 z-30 border-b ${theme.borderColor} ${theme.pageBg}/90 backdrop-blur-md`}
      >
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#site-top"
            className={`${displayFontClass} text-lg font-bold whitespace-nowrap shrink-0 truncate max-w-[220px]`}
          >
            {businessName}
          </a>

          <nav className={`hidden md:flex items-center gap-7 text-sm font-medium ${theme.textMuted}`}>
            <a href="#site-sobre" className="hover:opacity-100 transition-opacity whitespace-nowrap shrink-0">
              Sobre
            </a>
            <a href="#site-servicos" className="hover:opacity-100 transition-opacity whitespace-nowrap shrink-0">
              Serviços
            </a>
            <a href="#site-processo" className="hover:opacity-100 transition-opacity whitespace-nowrap shrink-0">
              Experiência
            </a>
            <a href="#site-faq" className="hover:opacity-100 transition-opacity whitespace-nowrap shrink-0">
              Dúvidas
            </a>
            <a href="#site-contato" className="hover:opacity-100 transition-opacity whitespace-nowrap shrink-0">
              Contato
            </a>
          </nav>

          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`${theme.accentBg} text-white px-4 py-2 rounded-lg text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0`}
          >
            {content.ctaLabel || 'Falar Agora'}
          </a>
        </div>
      </header>

      {/* Hero Section — Cinematic Parallax + Measured Scrim */}
      <section
        id="site-top"
        className="mf-hero-section relative min-h-[72vh] flex items-end overflow-hidden bg-slate-900"
      >
        <img
          src={activeHeroSrc}
          alt={businessName}
          referrerPolicy="no-referrer"
          onError={() => setHeroImgFailed(true)}
          className="mf-hero-parallax absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/20" />

        <div className="relative z-10 max-w-6xl mx-auto w-full px-6 py-16 md:py-24 text-white">
          <div className="mf-hero-stagger flex flex-wrap items-center gap-2 text-xs text-white/80 mb-5">
            <span>{niche}</span>
            {content.businessCity && (
              <>
                <span aria-hidden="true">·</span>
                <span>{content.businessCity}</span>
              </>
            )}
            {content.businessRating > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 tabular-nums text-white font-medium">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  {content.businessRating.toFixed(1)} ({content.businessReviewCount} avaliações no Google)
                </span>
              </>
            )}
          </div>

          <h1
            className={`mf-hero-stagger ${displayFontClass} text-4xl sm:text-5xl md:text-6xl font-bold leading-[1.06] max-w-3xl text-balance mb-6`}
          >
            {content.heroHeadline}
          </h1>

          <p className="mf-hero-stagger text-base md:text-lg text-white/85 max-w-2xl leading-relaxed mb-9">
            {content.heroSubheadline}
          </p>

          <div className="mf-hero-stagger flex flex-wrap items-center gap-4">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`${theme.accentBg} text-white px-6 py-3.5 rounded-lg text-sm font-semibold inline-flex items-center gap-2 hover:opacity-90 transition-opacity whitespace-nowrap`}
            >
              <MessageCircle className="w-4 h-4" />
              {content.ctaLabel}
            </a>
            <a
              href="#site-servicos"
              className="px-6 py-3.5 rounded-lg text-sm font-semibold border border-white/30 text-white hover:bg-white/10 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              {content.secondaryCtaLabel || 'Conhecer Serviços'}
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

      {/* Highlights Strip — Clean 4-column editorial strip */}
      {content.highlights?.length > 0 && (
        <section className={`border-b ${theme.borderColor} ${theme.surfaceBg}`}>
          <div className="max-w-6xl mx-auto px-6 py-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {content.highlights.map((item, idx) => (
              <div key={idx} className="mf-reveal-item">
                <div className={`${displayFontClass} text-2xl font-bold ${theme.accentText} tabular-nums mb-1`}>
                  {item.metricValue}
                </div>
                <div className={`text-xs ${theme.textMuted} mb-3`}>{item.metricLabel}</div>
                <h3 className="font-semibold text-sm mb-1.5">{item.title}</h3>
                <p className={`text-sm ${theme.textMuted} leading-relaxed`}>{item.description}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Editorial About Section */}
      <section id="site-sobre" className="max-w-6xl mx-auto px-6 py-20 grid md:grid-cols-12 gap-12 items-start">
        <div className="md:col-span-5">
          <p className={`text-xs font-semibold ${theme.accentText} mb-3`}>Sobre a {businessName}</p>
          <h2 className={`${displayFontClass} text-3xl md:text-4xl font-bold leading-tight text-balance`}>
            {content.aboutTitle}
          </h2>
          {content.tagline && (
            <p className={`mt-4 text-sm ${theme.textMuted}`}>{content.tagline}</p>
          )}
        </div>
        <div className="md:col-span-7 space-y-5">
          {content.aboutBody
            .split('\n')
            .filter(Boolean)
            .map((paragraph, idx) => (
              <p key={idx} className={`text-base ${theme.textMuted} leading-relaxed`}>
                {paragraph}
              </p>
            ))}
          {content.aboutQuote && (
            <p className={`pt-6 mt-6 border-t ${theme.borderColor} text-lg font-medium leading-snug`}>
              “{content.aboutQuote}”
            </p>
          )}
        </div>
      </section>

      {/* Services / Specialties Grid */}
      <section id="site-servicos" className={`border-t ${theme.borderColor} py-20`}>
        <div className="max-w-6xl mx-auto px-6">
          <div className="max-w-2xl mb-12">
            <p className={`text-xs font-semibold ${theme.accentText} mb-2`}>Especialidades</p>
            <h2 className={`${displayFontClass} text-3xl md:text-4xl font-bold mb-3 text-balance`}>
              {content.servicesTitle}
            </h2>
            <p className={`text-base ${theme.textMuted}`}>{content.servicesSubtitle}</p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {(content.services || []).map((svc, idx) => (
              <article
                key={idx}
                className={`mf-reveal-item ${theme.surfaceBg} border ${theme.borderColor} rounded-xl p-6 flex flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5`}
              >
                <div>
                  <span className={`font-mono-tabular text-xs font-semibold ${theme.accentText}`}>
                    {svc.number || `0${idx + 1}`}
                  </span>
                  <h3 className={`${displayFontClass} text-xl font-semibold mt-2 mb-3`}>
                    {svc.title}
                  </h3>
                  <p className={`text-sm ${theme.textMuted} leading-relaxed`}>
                    {svc.description}
                  </p>
                </div>
                <div className={`mt-6 pt-4 border-t ${theme.borderColor} flex items-center justify-between text-xs ${theme.textMuted}`}>
                  <span>{svc.detail}</span>
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`font-semibold ${theme.accentText} hover:underline whitespace-nowrap`}
                  >
                    Consultar
                  </a>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Client Experience Process */}
      {content.processSteps?.length > 0 && (
        <section id="site-processo" className={`border-t ${theme.borderColor} ${theme.surfaceAltBg} py-20`}>
          <div className="max-w-6xl mx-auto px-6">
            <div className="max-w-xl mb-12">
              <p className={`text-xs font-semibold ${theme.accentText} mb-2`}>Como funciona</p>
              <h2 className={`${displayFontClass} text-3xl font-bold text-balance`}>
                Atendimento planejado do primeiro contato ao resultado
              </h2>
            </div>
            <div className="grid md:grid-cols-3 gap-8">
              {content.processSteps.map((step, idx) => (
                <div key={idx} className="mf-reveal-item">
                  <div className={`font-mono-tabular text-xs font-semibold ${theme.accentText} mb-3`}>
                    Etapa {step.step || `0${idx + 1}`}
                  </div>
                  <h3 className={`${displayFontClass} text-xl font-semibold mb-2`}>{step.title}</h3>
                  <p className={`text-sm ${theme.textMuted} leading-relaxed`}>{step.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* FAQ Accordion */}
      {content.faq?.length > 0 && (
        <section id="site-faq" className={`border-t ${theme.borderColor} py-20`}>
          <div className="max-w-4xl mx-auto px-6">
            <p className={`text-xs font-semibold ${theme.accentText} mb-2`}>Dúvidas frequentes</p>
            <h2 className={`${displayFontClass} text-3xl font-bold mb-8`}>
              Informações importantes antes da sua visita
            </h2>
            <div className={`divide-y ${theme.borderColor} border-t border-b ${theme.borderColor}`}>
              {content.faq.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={idx} className="py-5">
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      className="w-full flex items-center justify-between gap-4 text-left font-semibold text-base"
                    >
                      <span>{item.question}</span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 ${theme.accentText} transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className={`mt-3 text-sm ${theme.textMuted} leading-relaxed pr-8`}>
                        {item.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Contact, Real Address, Real Hours & Lead Capture Form */}
      <section id="site-contato" className={`border-t ${theme.borderColor} ${theme.surfaceBg} py-20`}>
        <div className="max-w-6xl mx-auto px-6 grid md:grid-cols-12 gap-12">
          <div className="md:col-span-6">
            <p className={`text-xs font-semibold ${theme.accentText} mb-2`}>Localização & Contato</p>
            <h2 className={`${displayFontClass} text-3xl md:text-4xl font-bold mb-4 text-balance`}>
              {content.contactHeading}
            </h2>
            <p className={`text-base ${theme.textMuted} mb-8`}>{content.contactSubheading}</p>

            <div className="space-y-5 text-sm">
              {content.businessAddress && (
                <div className="flex items-start gap-3">
                  <MapPin className={`w-4 h-4 mt-0.5 shrink-0 ${theme.accentText}`} />
                  <div>
                    <div className="font-semibold">Endereço</div>
                    <div className={theme.textMuted}>{content.businessAddress}</div>
                  </div>
                </div>
              )}

              {content.businessPhone && (
                <div className="flex items-start gap-3">
                  <Phone className={`w-4 h-4 mt-0.5 shrink-0 ${theme.accentText}`} />
                  <div>
                    <div className="font-semibold">Telefone / WhatsApp</div>
                    <div className={`font-mono-tabular ${theme.textMuted}`}>{content.businessPhone}</div>
                  </div>
                </div>
              )}

              {content.businessOpeningHours?.length > 0 && (
                <div className="flex items-start gap-3">
                  <Clock className={`w-4 h-4 mt-0.5 shrink-0 ${theme.accentText}`} />
                  <div>
                    <div className="font-semibold mb-1">Horário de Funcionamento</div>
                    <ul className={`space-y-1 text-xs ${theme.textMuted}`}>
                      {content.businessOpeningHours.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`${theme.accentBg} text-white px-5 py-3 rounded-lg text-sm font-semibold inline-flex items-center gap-2 hover:opacity-90 transition-opacity`}
              >
                <MessageCircle className="w-4 h-4" />
                {content.ctaLabel}
              </a>
              {content.businessGoogleMapsUrl && (
                <a
                  href={content.businessGoogleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`border ${theme.borderColor} px-5 py-3 rounded-lg text-sm font-medium inline-flex items-center gap-2 hover:opacity-80 transition-opacity`}
                >
                  Ver rotas no Google Maps
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>

          <div className="md:col-span-6">
            <div className={`${theme.pageBg} border ${theme.borderColor} rounded-xl p-8`}>
              <h3 className={`${displayFontClass} text-xl font-semibold mb-2`}>
                Solicitar atendimento
              </h3>
              <p className={`text-sm ${theme.textMuted} mb-6`}>
                Preencha seus dados para retorno rápido da equipe {businessName}.
              </p>

              {formSubmitted ? (
                <div className={`border ${theme.borderColor} rounded-lg p-6 text-center`}>
                  <div className={`w-10 h-10 rounded-full ${theme.accentBg} text-white flex items-center justify-center mx-auto mb-3`}>
                    <Check className="w-5 h-5" />
                  </div>
                  <div className="font-semibold mb-1">Solicitação enviada</div>
                  <p className={`text-sm ${theme.textMuted} mb-4`}>
                    Recebemos seu contato. Você também pode agilizar falando direto pelo WhatsApp.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setFormSubmitted(false);
                      setFormState({ name: '', phone: '', message: '' });
                    }}
                    className={`text-xs font-semibold ${theme.accentText} hover:underline`}
                  >
                    Enviar nova mensagem
                  </button>
                </div>
              ) : (
                <form onSubmit={handleContactSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium mb-1.5">Seu nome</label>
                    <input
                      required
                      type="text"
                      value={formState.name}
                      onChange={(e) => setFormState((s) => ({ ...s, name: e.target.value }))}
                      placeholder="Nome completo"
                      className={`w-full px-3.5 py-2.5 rounded-lg bg-transparent border ${theme.borderColor} text-sm focus:outline-none focus:ring-2 focus:ring-current/20`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5">Telefone ou WhatsApp</label>
                    <input
                      required
                      type="tel"
                      value={formState.phone}
                      onChange={(e) => setFormState((s) => ({ ...s, phone: e.target.value }))}
                      placeholder="(00) 90000-0000"
                      className={`w-full px-3.5 py-2.5 rounded-lg bg-transparent border ${theme.borderColor} text-sm focus:outline-none focus:ring-2 focus:ring-current/20`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5">Mensagem</label>
                    <textarea
                      required
                      rows={4}
                      value={formState.message}
                      onChange={(e) => setFormState((s) => ({ ...s, message: e.target.value }))}
                      placeholder="Conte rapidamente o que você procura..."
                      className={`w-full px-3.5 py-2.5 rounded-lg bg-transparent border ${theme.borderColor} text-sm focus:outline-none focus:ring-2 focus:ring-current/20`}
                    />
                  </div>
                  <button
                    type="submit"
                    className={`${theme.accentBg} text-white w-full py-3 rounded-lg text-sm font-semibold hover:opacity-90 transition-opacity`}
                  >
                    Enviar mensagem
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Editorial Footer */}
      <footer className={`border-t ${theme.borderColor} py-8`}>
        <div className={`max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs ${theme.textMuted}`}>
          <span>
            © {new Date().getFullYear()} {businessName}. Todos os direitos reservados.
          </span>
          <span>{content.businessCity || content.businessAddress}</span>
        </div>
      </footer>
    </div>
  );
};
