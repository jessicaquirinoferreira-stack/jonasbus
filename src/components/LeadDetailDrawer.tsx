import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  BookmarkCheck,
  BookmarkPlus,
  Clock,
  ExternalLink,
  Globe,
  MapPin,
  MessageCircle,
  Phone,
  Save,
  Star,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type { BusinessLead, OutreachStatus } from '../types';
import { OUTREACH_STATUS_META } from '../lib/nicheAssets';
import { buildWhatsappUrl } from '../lib/exportUtils';

interface LeadDetailDrawerProps {
  lead: BusinessLead | null;
  isAuthenticated: boolean;
  onClose: () => void;
  onSaveToCrm: (lead: BusinessLead) => Promise<void>;
  onUpdateOutreach: (leadId: string, status: OutreachStatus, notes: string) => Promise<void>;
  onDeleteFromCrm: (leadId: string) => Promise<void>;
  onGenerateSite: (lead: BusinessLead) => void;
  onOpenExistingSite?: (siteId: string) => void;
}

const STATUS_OPTIONS: OutreachStatus[] = [
  'new',
  'contacted',
  'proposal_sent',
  'site_built',
  'closed',
];

export const LeadDetailDrawer: React.FC<LeadDetailDrawerProps> = ({
  lead,
  isAuthenticated,
  onClose,
  onSaveToCrm,
  onUpdateOutreach,
  onDeleteFromCrm,
  onGenerateSite,
  onOpenExistingSite,
}) => {
  const [status, setStatus] = useState<OutreachStatus>('new');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (lead) {
      setStatus(lead.outreachStatus || 'new');
      setNotes(lead.notes || '');
      setFeedback(null);
    }
  }, [lead]);

  const handleSaveNotes = async () => {
    if (!lead) return;
    setSaving(true);
    setFeedback(null);
    try {
      if (lead.id && lead.savedInCrm) {
        await onUpdateOutreach(lead.id, status, notes);
      } else {
        await onSaveToCrm({ ...lead, outreachStatus: status, notes });
      }
      setFeedback('Alterações salvas no Firebase.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erro ao salvar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {lead && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/35 backdrop-blur-[2px] z-40"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="fixed right-0 top-0 bottom-0 w-full max-w-lg bg-white border-l border-slate-200 z-50 flex flex-col shadow-xl"
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-slate-500 mb-1">
                  {lead.category}
                  {lead.city ? ` · ${lead.city}` : ''}
                </p>
                <h2 className="font-display text-xl font-bold text-slate-900 leading-tight truncate">
                  {lead.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar detalhes"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
              {/* Primary CTA Banner for businesses without website */}
              {!lead.hasWebsite ? (
                <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 flex flex-col gap-3">
                  <div>
                    <div className="text-xs font-semibold text-amber-800 mb-0.5">
                      Oportunidade identificada · Sem site oficial
                    </div>
                    <p className="text-xs text-amber-900/80 leading-relaxed">
                      Esta empresa ainda não possui site cadastrado no Google Maps. Gere um site
                      completo com IA em segundos para apresentar ao proprietário.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onGenerateSite(lead)}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
                    >
                      <Wand2 className="w-4 h-4" />
                      {lead.generatedSiteId ? 'Gerar Nova Versão do Site' : 'Criar Site Premium com IA'}
                    </button>
                    {lead.generatedSiteId && onOpenExistingSite && (
                      <button
                        type="button"
                        onClick={() => onOpenExistingSite(lead.generatedSiteId!)}
                        className="px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
                      >
                        Abrir Site Salvo
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-emerald-700 mb-0.5">
                      Website ativo
                    </div>
                    <a
                      href={lead.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-slate-700 hover:text-[#1D4ED8] underline truncate block"
                    >
                      {lead.websiteUrl}
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={() => onGenerateSite(lead)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 text-xs font-medium hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    Criar Redesign
                  </button>
                </div>
              )}

              {/* Places Photos if available */}
              {lead.photoUrls && lead.photoUrls.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {lead.photoUrls.slice(0, 3).map((url, idx) => (
                    <div
                      key={idx}
                      className="aspect-[4/3] rounded-lg overflow-hidden bg-slate-100 border border-slate-200"
                    >
                      <img
                        src={url}
                        alt={`${lead.name} foto ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Metrics row */}
              <div className="grid grid-cols-3 gap-4 py-4 border-y border-slate-200">
                <div>
                  <div className="text-xs text-slate-500 mb-1">Avaliação</div>
                  <div className="font-mono-tabular text-sm font-semibold text-slate-900 flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                    {lead.rating > 0 ? lead.rating.toFixed(1) : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 mb-1">Avaliações</div>
                  <div className="font-mono-tabular text-sm font-semibold text-slate-900">
                    {lead.reviewCount || 0}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500 mb-1">Operação</div>
                  <div className="text-xs font-medium text-slate-800">
                    {lead.businessStatus === 'OPERATIONAL' ? 'Ativo' : lead.businessStatus || '—'}
                  </div>
                </div>
              </div>

              {/* Contact & Location details */}
              <div className="space-y-3.5 text-sm">
                {lead.address && (
                  <div className="flex items-start gap-3">
                    <MapPin className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs text-slate-500">Endereço</div>
                      <div className="text-slate-800">{lead.address}</div>
                    </div>
                  </div>
                )}

                {lead.phone && (
                  <div className="flex items-start gap-3">
                    <Phone className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                    <div className="flex-1">
                      <div className="text-xs text-slate-500">Telefone</div>
                      <div className="font-mono-tabular text-slate-800">{lead.phone}</div>
                    </div>
                    <a
                      href={buildWhatsappUrl(
                        lead.phone,
                        `Olá, encontrei a ${lead.name} no Google Maps e gostaria de conversar.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                  </div>
                )}

                {lead.googleMapsUrl && (
                  <div className="flex items-start gap-3">
                    <Globe className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs text-slate-500">
                        {lead.source === 'openstreetmap'
                          ? 'Registro OpenStreetMap'
                          : 'Perfil Google Maps'}
                      </div>
                      <a
                        href={lead.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline"
                      >
                        Abrir ficha oficial
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                )}

                {lead.openingHours && lead.openingHours.length > 0 && (
                  <div className="flex items-start gap-3">
                    <Clock className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs text-slate-500 mb-1">Horários de funcionamento</div>
                      <ul className="space-y-0.5 text-xs text-slate-600">
                        {lead.openingHours.map((h, i) => (
                          <li key={i}>{h}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                <div className="pt-2 text-xs font-mono-tabular text-slate-400">
                  Coords: {lead.lat.toFixed(5)}, {lead.lng.toFixed(5)} · ID: {lead.placeId.slice(0, 22)}
                </div>
              </div>

              {/* CRM Pipeline Section (Persisted in Firebase) */}
              <div className="pt-5 border-t border-slate-200 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Pipeline CRM (Firebase)
                  </h3>
                  {lead.savedInCrm ? (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-medium">
                      <BookmarkCheck className="w-3.5 h-3.5" />
                      Salvo no CRM
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      Ainda não salvo
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Estágio da prospecção
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {STATUS_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setStatus(opt)}
                        className={`px-2.5 py-2 rounded-lg text-xs font-medium border text-left transition-colors whitespace-nowrap truncate ${
                          status === opt
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {OUTREACH_STATUS_META[opt]?.label || opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Anotações comerciais
                  </label>
                  <textarea
                    rows={4}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    maxLength={2000}
                    placeholder="Ex.: Falei com o gerente, interessado em ver a prévia do site na sexta-feira..."
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                {feedback && (
                  <p className="text-xs font-medium text-emerald-700">{feedback}</p>
                )}

                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={saving || !isAuthenticated}
                    onClick={handleSaveNotes}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {!isAuthenticated
                      ? 'Entre com Google para salvar'
                      : saving
                      ? 'Salvando...'
                      : lead.savedInCrm
                      ? 'Atualizar no CRM'
                      : 'Salvar Lead no CRM'}
                  </button>

                  {lead.savedInCrm && lead.id && (
                    <button
                      type="button"
                      onClick={() => {
                        void onDeleteFromCrm(lead.id!);
                        onClose();
                      }}
                      title="Remover do CRM"
                      className="p-2.5 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
