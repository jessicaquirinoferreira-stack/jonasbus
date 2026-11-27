import React, { useEffect, useState, useCallback } from 'react';
import {
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useMap,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { ExternalLink, Globe, Phone, Star, Wand2 } from 'lucide-react';
import type { BusinessLead } from '../types';

interface MapsLeadViewportProps {
  leads: BusinessLead[];
  selectedLead: BusinessLead | null;
  onSelectLead: (lead: BusinessLead | null) => void;
  onGenerateSite: (lead: BusinessLead) => void;
  onOpenDetail: (lead: BusinessLead) => void;
}

const DEFAULT_CENTER = { lat: -23.55052, lng: -46.633308 }; // São Paulo

function MapBoundsController({
  leads,
  selectedLead,
}: {
  leads: BusinessLead[];
  selectedLead: BusinessLead | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    const valid = leads.filter(
      (l) => Number.isFinite(l.lat) && Number.isFinite(l.lng) && (l.lat !== 0 || l.lng !== 0)
    );
    if (!valid.length) return;

    if (valid.length === 1) {
      map.panTo({ lat: valid[0].lat, lng: valid[0].lng });
      map.setZoom(15);
      return;
    }

    const bounds = new google.maps.LatLngBounds();
    valid.forEach((l) => bounds.extend({ lat: l.lat, lng: l.lng }));
    map.fitBounds(bounds, { top: 48, right: 48, bottom: 48, left: 48 });
  }, [map, leads]);

  useEffect(() => {
    if (!map || !selectedLead) return;
    if (selectedLead.lat !== 0 || selectedLead.lng !== 0) {
      map.panTo({ lat: selectedLead.lat, lng: selectedLead.lng });
      const currentZoom = map.getZoom() ?? 12;
      if (currentZoom < 15) {
        map.setZoom(15);
      }
    }
  }, [map, selectedLead]);

  return null;
}

function LeadMarkerItem({
  lead,
  isSelected,
  onSelect,
  onClose,
  onGenerateSite,
  onOpenDetail,
}: {
  lead: BusinessLead;
  isSelected: boolean;
  onSelect: () => void;
  onClose: () => void;
  onGenerateSite: (lead: BusinessLead) => void;
  onOpenDetail: (lead: BusinessLead) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  const hasBuiltSite = Boolean(lead.generatedSiteId);
  const pinColors = hasBuiltSite
    ? { bg: '#1D4ED8', border: '#1E3A8A', glyph: '#FFFFFF' }
    : !lead.hasWebsite
    ? { bg: '#D97706', border: '#92400E', glyph: '#FFFFFF' }
    : { bg: '#059669', border: '#065F46', glyph: '#FFFFFF' };

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: lead.lat, lng: lead.lng }}
        title={lead.name}
        zIndex={isSelected ? 50 : !lead.hasWebsite ? 20 : 10}
        onClick={onSelect}
      >
        <Pin
          background={pinColors.bg}
          borderColor={pinColors.border}
          glyphColor={pinColors.glyph}
          scale={isSelected ? 1.25 : 1.0}
        />
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={290} onCloseClick={onClose}>
          <div className="p-1 text-slate-900 font-sans">
            <div className="flex items-start justify-between gap-2 mb-1.5">
              <h4 className="font-display font-bold text-sm leading-snug text-slate-900">
                {lead.name}
              </h4>
            </div>
            <p className="text-xs text-slate-500 mb-2">
              {lead.category}
              {lead.rating > 0 && (
                <>
                  {' · '}
                  <span className="inline-flex items-center gap-0.5 font-medium text-slate-800 tabular-nums">
                    <Star className="w-3 h-3 fill-amber-500 text-amber-500 inline" />
                    {lead.rating.toFixed(1)} ({lead.reviewCount})
                  </span>
                </>
              )}
            </p>
            {lead.address && (
              <p className="text-xs text-slate-600 leading-relaxed mb-2">
                {lead.address}
              </p>
            )}
            {lead.phone && (
              <p className="text-xs font-mono-tabular text-slate-700 flex items-center gap-1.5 mb-3">
                <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                {lead.phone}
              </p>
            )}
            <div className="flex items-center gap-2 pt-2 border-t border-slate-200">
              {!lead.hasWebsite ? (
                <button
                  type="button"
                  onClick={() => onGenerateSite(lead)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1D4ED8] text-white text-xs font-semibold hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  Criar Site
                </button>
              ) : (
                <a
                  href={lead.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-100 text-slate-800 text-xs font-medium hover:bg-slate-200 transition-colors whitespace-nowrap"
                >
                  <Globe className="w-3.5 h-3.5" />
                  Abrir Site
                </a>
              )}
              <button
                type="button"
                onClick={() => onOpenDetail(lead)}
                className="px-2.5 py-1.5 rounded-md border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Detalhes
              </button>
              {lead.googleMapsUrl && (
                <a
                  href={lead.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Ver no Google Maps"
                  className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export const MapsLeadViewport: React.FC<
  MapsLeadViewportProps & { osmCountInTable?: number }
> = ({
  leads,
  selectedLead,
  onSelectLead,
  onGenerateSite,
  onOpenDetail,
  osmCountInTable = 0,
}) => {
  const [mapReady, setMapReady] = useState(false);

  // Strict Google Maps Platform ToS guard: render only Google Maps sourced POIs on Google Maps tiles
  const validLeads = leads.filter(
    (l) =>
      l.source !== 'openstreetmap' &&
      Number.isFinite(l.lat) &&
      Number.isFinite(l.lng) &&
      (l.lat !== 0 || l.lng !== 0)
  );

  const activeGoogleSelected =
    selectedLead && selectedLead.source !== 'openstreetmap' ? selectedLead : null;

  const handleClose = useCallback(() => onSelectLead(null), [onSelectLead]);

  return (
    <div className="relative w-full h-full min-h-[420px] bg-slate-100 rounded-xl overflow-hidden border border-slate-200">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={DEFAULT_CENTER}
        defaultZoom={12}
        gestureHandling="greedy"
        disableDefaultUI={false}
        streetViewControl={false}
        mapTypeControl={false}
        fullscreenControl={true}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
        onTilesLoaded={() => setMapReady(true)}
      >
        <MapBoundsController leads={validLeads} selectedLead={activeGoogleSelected} />
        {validLeads.map((lead) => (
          <LeadMarkerItem
            key={lead.placeId}
            lead={lead}
            isSelected={activeGoogleSelected?.placeId === lead.placeId}
            onSelect={() => onSelectLead(lead)}
            onClose={handleClose}
            onGenerateSite={onGenerateSite}
            onOpenDetail={onOpenDetail}
          />
        ))}
      </GoogleMap>

      {/* Clean legend overlay */}
      <div className="absolute bottom-3 left-3 z-10 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg px-3 py-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700 shadow-sm max-w-[92%]">
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block" />
          Sem Site
        </span>
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
          Com Site
        </span>
        <span className="flex items-center gap-1.5 whitespace-nowrap">
          <span className="w-2.5 h-2.5 rounded-full bg-[#1D4ED8] inline-block" />
          Site Criado
        </span>
        {osmCountInTable > 0 && (
          <span className="text-[11px] text-slate-500 border-l border-slate-200 pl-3 whitespace-nowrap">
            +{osmCountInTable} OpenStreetMap na tabela
          </span>
        )}
      </div>

      {!mapReady && (
        <div className="pointer-events-none absolute top-3 right-3 bg-white/90 border border-slate-200 rounded-md px-2.5 py-1 text-xs text-slate-600">
          Carregando mapa...
        </div>
      )}
    </div>
  );
};
