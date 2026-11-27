import * as XLSX from 'xlsx';
import type { BusinessLead, GeneratedSiteRecord } from '../types';
import { THEME_PRESETS } from './nicheAssets';

function mapLeadToExportRow(lead: BusinessLead) {
  return {
    Nome: lead.name,
    Categoria: lead.category,
    Fonte: lead.source === 'openstreetmap' ? 'OpenStreetMap' : 'Google Maps',
    'Possui Site': lead.hasWebsite ? 'Sim' : 'Não (Oportunidade)',
    Website: lead.websiteUrl || '',
    Telefone: lead.phone || '',
    Endereço: lead.address || '',
    Cidade: lead.city || '',
    Avaliação: lead.rating ? Number(lead.rating.toFixed(1)) : '',
    'Total Avaliações': lead.reviewCount || 0,
    'Status Operacional': lead.businessStatus || '',
    'Status Prospecção': lead.outreachStatus || 'new',
    'Link do Mapa': lead.googleMapsUrl || '',
    'Place ID': lead.placeId || '',
    Latitude: lead.lat || '',
    Longitude: lead.lng || '',
    'Horários': (lead.openingHours || []).join(' | '),
    Notas: lead.notes || '',
  };
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportLeadsToCsv(leads: BusinessLead[], filenamePrefix = 'mapaforge_leads') {
  if (!leads.length) return;
  const rows = leads.map(mapLeadToExportRow);
  const headers = Object.keys(rows[0]);
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) =>
      headers.map((h) => escapeCsvCell((row as Record<string, unknown>)[h])).join(',')
    ),
  ];

  // UTF-8 BOM for proper accent handling in Excel
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  triggerDownload(blob, `${filenamePrefix}_${formatDateStamp()}.csv`);
}

export function exportLeadsToExcel(leads: BusinessLead[], filenamePrefix = 'mapaforge_leads') {
  if (!leads.length) return;
  const rows = leads.map(mapLeadToExportRow);
  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 30 }, // Nome
    { wch: 22 }, // Categoria
    { wch: 16 }, // Fonte
    { wch: 20 }, // Possui Site
    { wch: 32 }, // Website
    { wch: 18 }, // Telefone
    { wch: 42 }, // Endereço
    { wch: 18 }, // Cidade
    { wch: 11 }, // Avaliação
    { wch: 16 }, // Total Avaliações
    { wch: 18 }, // Status Operacional
    { wch: 18 }, // Status Prospecção
    { wch: 40 }, // Link do Mapa
    { wch: 28 }, // Place ID
    { wch: 12 }, // Latitude
    { wch: 12 }, // Longitude
    { wch: 44 }, // Horários
    { wch: 30 }, // Notas
  ];

  const withoutSiteCount = leads.filter((l) => !l.hasWebsite).length;
  const googleCount = leads.filter((l) => l.source !== 'openstreetmap').length;
  const osmCount = leads.length - googleCount;
  const summarySheet = XLSX.utils.json_to_sheet([
    { Métrica: 'Total de Empresas Exportadas', Valor: leads.length },
    { Métrica: 'Empresas Sem Site (Oportunidades)', Valor: withoutSiteCount },
    { Métrica: 'Empresas Com Site', Valor: leads.length - withoutSiteCount },
    { Métrica: 'Origem: Google Maps', Valor: googleCount },
    { Métrica: 'Origem: OpenStreetMap', Valor: osmCount },
    { Métrica: 'Exportado em', Valor: new Date().toLocaleString('pt-BR') },
  ]);
  summarySheet['!cols'] = [{ wch: 34 }, { wch: 24 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Leads Extraídos');
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Resumo');

  const arrayBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, `${filenamePrefix}_${formatDateStamp()}.xlsx`);
}

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildWhatsappUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  const normalized = digits.length >= 10 && digits.length <= 11 ? `55${digits}` : digits;
  const encoded = encodeURIComponent(message);
  return normalized ? `https://wa.me/${normalized}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function downloadGeneratedSiteHtml(site: GeneratedSiteRecord) {
  const { content, businessName, themePreset } = site;
  const theme = THEME_PRESETS[themePreset] || THEME_PRESETS.atelier;
  const isDark = theme.isDark;
  const bgHex =
    themePreset === 'obsidian'
      ? '#0B0E14'
      : themePreset === 'industrial'
      ? '#101114'
      : themePreset === 'clinical'
      ? '#F8FAFC'
      : '#FAF8F4';
  const surfaceHex =
    themePreset === 'obsidian'
      ? '#121620'
      : themePreset === 'industrial'
      ? '#17191E'
      : '#FFFFFF';
  const borderHex =
    themePreset === 'obsidian'
      ? '#242B3D'
      : themePreset === 'industrial'
      ? '#2B2F39'
      : themePreset === 'clinical'
      ? '#E2E8F0'
      : '#E6E0D4';
  const textHex = isDark ? '#F8FAFC' : '#1C1917';
  const mutedHex = isDark ? '#94A3B8' : '#57534E';
  const displayFont =
    content.typographyStyle === 'editorial'
      ? "'Fraunces', Georgia, serif"
      : content.typographyStyle === 'athletic'
      ? "'Oswald', sans-serif"
      : "'Bricolage Grotesque', sans-serif";

  const waUrl = buildWhatsappUrl(content.businessPhone || '', content.whatsappGreeting || `Olá, gostaria de saber mais sobre ${businessName}.`);
  const heroUrl = content.heroImageUrl.startsWith('/')
    ? `${window.location.origin}${content.heroImageUrl}`
    : content.heroImageUrl;

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(content.seoTitle || businessName)}</title>
  <meta name="description" content="${escapeHtml(content.seoDescription || content.heroSubheadline)}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@500;600;700&family=Fraunces:wght@500;600;700&family=Oswald:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js"></script>
  <style>
    body { background: ${bgHex}; color: ${textHex}; font-family: 'Plus Jakarta Sans', sans-serif; }
    .font-site-display { font-family: ${displayFont}; }
    .surface-card { background: ${surfaceHex}; border: 1px solid ${borderHex}; }
    .muted-copy { color: ${mutedHex}; }
    .accent-btn { background: ${theme.accentHex}; color: #FFFFFF; }
    .accent-text { color: ${theme.accentHex}; }
  </style>
</head>
<body class="antialiased">
  <header class="sticky top-0 z-40 border-b backdrop-blur-md" style="background: ${bgHex}E6; border-color: ${borderHex};">
    <div class="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
      <a href="#top" class="font-site-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0">${escapeHtml(businessName)}</a>
      <nav class="hidden md:flex items-center gap-7 text-sm font-medium muted-copy">
        <a href="#sobre" class="hover:opacity-100 transition-opacity whitespace-nowrap">Sobre</a>
        <a href="#servicos" class="hover:opacity-100 transition-opacity whitespace-nowrap">Serviços</a>
        <a href="#diferenciais" class="hover:opacity-100 transition-opacity whitespace-nowrap">Diferenciais</a>
        <a href="#faq" class="hover:opacity-100 transition-opacity whitespace-nowrap">Dúvidas</a>
        <a href="#contato" class="hover:opacity-100 transition-opacity whitespace-nowrap">Contato</a>
      </nav>
      <a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="accent-btn px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity">${escapeHtml(content.ctaLabel)}</a>
    </div>
  </header>

  <main id="top">
    <section class="relative min-h-[78vh] flex items-end overflow-hidden">
      <img src="${escapeHtml(heroUrl)}" alt="${escapeHtml(businessName)}" class="hero-bg absolute inset-0 w-full h-full object-cover" />
      <div class="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/20"></div>
      <div class="relative z-10 max-w-6xl mx-auto w-full px-6 py-20 text-white">
        <p class="text-xs tracking-wide text-white/80 mb-4">${escapeHtml(content.tagline)}${content.businessRating ? ` · Nota ${content.businessRating.toFixed(1)} no Google (${content.businessReviewCount} avaliações)` : ''}</p>
        <h1 class="hero-reveal font-site-display text-4xl md:text-6xl font-bold leading-[1.06] max-w-3xl mb-6">${escapeHtml(content.heroHeadline)}</h1>
        <p class="hero-reveal text-base md:text-lg text-white/85 max-w-2xl leading-relaxed mb-8">${escapeHtml(content.heroSubheadline)}</p>
        <div class="hero-reveal flex flex-wrap items-center gap-4">
          <a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="accent-btn px-6 py-3.5 rounded-lg text-sm font-semibold hover:opacity-90 transition-opacity">${escapeHtml(content.ctaLabel)}</a>
          <a href="#servicos" class="px-6 py-3.5 rounded-lg text-sm font-semibold border border-white/30 text-white hover:bg-white/10 transition-colors">${escapeHtml(content.secondaryCtaLabel || 'Explorar Serviços')}</a>
        </div>
      </div>
    </section>

    <section id="sobre" class="max-w-6xl mx-auto px-6 py-20 grid md:grid-cols-12 gap-12 items-start">
      <div class="md:col-span-5">
        <p class="text-xs font-semibold accent-text mb-3">Sobre nós</p>
        <h2 class="font-site-display text-3xl md:text-4xl font-bold leading-tight">${escapeHtml(content.aboutTitle)}</h2>
      </div>
      <div class="md:col-span-7 space-y-5">
        ${content.aboutBody
          .split('\n')
          .filter(Boolean)
          .map((p) => `<p class="muted-copy leading-relaxed text-base">${escapeHtml(p)}</p>`)
          .join('')}
        <p class="pt-4 text-lg font-medium border-t" style="border-color: ${borderHex};">${escapeHtml(content.aboutQuote)}</p>
      </div>
    </section>

    <section id="servicos" class="max-w-6xl mx-auto px-6 py-16 border-t" style="border-color: ${borderHex};">
      <div class="max-w-2xl mb-12">
        <p class="text-xs font-semibold accent-text mb-2">Especialidades</p>
        <h2 class="font-site-display text-3xl md:text-4xl font-bold mb-3">${escapeHtml(content.servicesTitle)}</h2>
        <p class="muted-copy">${escapeHtml(content.servicesSubtitle)}</p>
      </div>
      <div class="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        ${content.services
          .map(
            (svc) => `
          <article class="reveal-card surface-card rounded-xl p-6 flex flex-col justify-between">
            <div>
              <span class="text-xs font-mono accent-text">${escapeHtml(svc.number)}</span>
              <h3 class="font-site-display text-xl font-semibold mt-2 mb-3">${escapeHtml(svc.title)}</h3>
              <p class="text-sm muted-copy leading-relaxed">${escapeHtml(svc.description)}</p>
            </div>
            <p class="text-xs muted-copy mt-6 pt-4 border-t" style="border-color: ${borderHex};">${escapeHtml(svc.detail)}</p>
          </article>`
          )
          .join('')}
      </div>
    </section>

    <section id="diferenciais" class="max-w-6xl mx-auto px-6 py-16 border-t" style="border-color: ${borderHex};">
      <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
        ${content.highlights
          .map(
            (h) => `
          <div class="reveal-card surface-card rounded-xl p-6">
            <div class="font-site-display text-2xl font-bold accent-text mb-1">${escapeHtml(h.metricValue)}</div>
            <div class="text-xs muted-copy mb-4">${escapeHtml(h.metricLabel)}</div>
            <h3 class="font-semibold text-base mb-2">${escapeHtml(h.title)}</h3>
            <p class="text-sm muted-copy leading-relaxed">${escapeHtml(h.description)}</p>
          </div>`
          )
          .join('')}
      </div>
    </section>

    <section id="faq" class="max-w-4xl mx-auto px-6 py-16 border-t" style="border-color: ${borderHex};">
      <h2 class="font-site-display text-3xl font-bold mb-8">Perguntas Frequentes</h2>
      <div class="divide-y" style="border-color: ${borderHex};">
        ${content.faq
          .map(
            (item) => `
          <details class="py-5 group">
            <summary class="cursor-pointer font-semibold text-base list-none flex items-center justify-between gap-4">
              <span>${escapeHtml(item.question)}</span>
              <span class="accent-text text-xl leading-none">+</span>
            </summary>
            <p class="mt-3 text-sm muted-copy leading-relaxed">${escapeHtml(item.answer)}</p>
          </details>`
          )
          .join('')}
      </div>
    </section>

    <section id="contato" class="max-w-6xl mx-auto px-6 py-20 border-t" style="border-color: ${borderHex};">
      <div class="grid md:grid-cols-2 gap-12">
        <div>
          <h2 class="font-site-display text-3xl md:text-4xl font-bold mb-4">${escapeHtml(content.contactHeading)}</h2>
          <p class="muted-copy mb-8">${escapeHtml(content.contactSubheading)}</p>
          <div class="space-y-4 text-sm">
            ${content.businessAddress ? `<div><strong class="block">Endereço</strong><span class="muted-copy">${escapeHtml(content.businessAddress)}</span></div>` : ''}
            ${content.businessPhone ? `<div><strong class="block">Telefone / WhatsApp</strong><span class="muted-copy">${escapeHtml(content.businessPhone)}</span></div>` : ''}
            ${
              content.businessOpeningHours?.length
                ? `<div><strong class="block mb-1">Horário de Funcionamento</strong><ul class="space-y-1 muted-copy">${content.businessOpeningHours
                    .map((h) => `<li>${escapeHtml(h)}</li>`)
                    .join('')}</ul></div>`
                : ''
            }
          </div>
          <div class="mt-8 flex flex-wrap gap-3">
            <a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="accent-btn px-5 py-3 rounded-lg text-sm font-semibold">${escapeHtml(content.ctaLabel)}</a>
            ${content.businessGoogleMapsUrl ? `<a href="${escapeHtml(content.businessGoogleMapsUrl)}" target="_blank" rel="noopener noreferrer" class="surface-card px-5 py-3 rounded-lg text-sm font-semibold">Abrir no Google Maps</a>` : ''}
          </div>
        </div>
        <div class="surface-card rounded-xl p-8">
          <h3 class="font-site-display text-xl font-semibold mb-4">Envie uma mensagem</h3>
          <form onsubmit="event.preventDefault(); document.getElementById('form-ok').classList.remove('hidden');" class="space-y-4">
            <input required type="text" placeholder="Seu nome" class="w-full px-4 py-2.5 rounded-lg bg-transparent border text-sm" style="border-color: ${borderHex};" />
            <input required type="tel" placeholder="Seu telefone ou WhatsApp" class="w-full px-4 py-2.5 rounded-lg bg-transparent border text-sm" style="border-color: ${borderHex};" />
            <textarea required rows="4" placeholder="Como podemos ajudar?" class="w-full px-4 py-2.5 rounded-lg bg-transparent border text-sm" style="border-color: ${borderHex};"></textarea>
            <button type="submit" class="accent-btn w-full py-3 rounded-lg text-sm font-semibold">Enviar solicitação</button>
            <p id="form-ok" class="hidden text-sm accent-text font-medium">Mensagem registrada! Em breve entraremos em contato.</p>
          </form>
        </div>
      </div>
    </section>
  </main>

  <footer class="border-t py-8" style="border-color: ${borderHex};">
    <div class="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs muted-copy">
      <span>© ${new Date().getFullYear()} ${escapeHtml(businessName)}. Todos os direitos reservados.</span>
      <span>${escapeHtml(content.businessCity || content.businessAddress || '')}</span>
    </div>
  </footer>

  <script>
    if (window.gsap && window.ScrollTrigger) {
      gsap.registerPlugin(ScrollTrigger);
      gsap.from('.hero-reveal', { y: 24, opacity: 0, duration: 0.7, stagger: 0.12, ease: 'power3.out' });
      gsap.to('.hero-bg', { yPercent: 12, ease: 'none', scrollTrigger: { trigger: 'section', start: 'top top', end: 'bottom top', scrub: true } });
      gsap.utils.toArray('.reveal-card').forEach((card) => {
        gsap.from(card, { y: 20, opacity: 0, duration: 0.55, ease: 'power2.out', scrollTrigger: { trigger: card, start: 'top 88%' } });
      });
    }
  </script>
</body>
</html>`;

  const slug = businessName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerDownload(blob, `site-${slug || 'negocio'}.html`);
}

function formatDateStamp(): string {
  const now = new Date();
  return `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
