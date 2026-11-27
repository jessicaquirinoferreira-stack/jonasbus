import { useEffect } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import type { BusinessLead } from '../types';

export type ClientPlacesSearchFn = (params: {
  textQuery: string;
  city: string;
  minRating?: number;
  openNow?: boolean;
}) => Promise<BusinessLead[]>;

interface PlacesSearchBridgeProps {
  onReady: (searchFn: ClientPlacesSearchFn | null) => void;
}

/**
 * Headless bridge inside <APIProvider> that binds the modern Places API (New)
 * JavaScript SDK (`placesLib.Place.searchByText`) so browser searches work
 * natively without CORS issues and respect browser-restricted Maps keys.
 */
export const PlacesSearchBridge: React.FC<PlacesSearchBridgeProps> = ({ onReady }) => {
  const placesLib = useMapsLibrary('places');

  useEffect(() => {
    if (!placesLib || !placesLib.Place) {
      onReady(null);
      return;
    }

    const searchFn: ClientPlacesSearchFn = async ({
      textQuery,
      city,
      minRating,
      openNow,
    }) => {
      const request: google.maps.places.SearchByTextRequest = {
        textQuery,
        fields: [
          'id',
          'displayName',
          'formattedAddress',
          'location',
          'nationalPhoneNumber',
          'internationalPhoneNumber',
          'websiteURI',
          'rating',
          'userRatingCount',
          'regularOpeningHours',
          'primaryTypeDisplayName',
          'businessStatus',
          'googleMapsURI',
          'priceLevel',
          'plusCode',
          'photos',
          'editorialSummary',
        ],
        language: 'pt-BR',
        maxResultCount: 20,
        ...(minRating && minRating > 0 ? { minRating } : {}),
        ...(openNow ? { isOpenNow: true } : {}),
      };

      const { places } = (await placesLib.Place.searchByText(request)) as {
        places?: google.maps.places.PlaceResultLike[];
      };
      if (!places || !places.length) return [];

      return places.map((p: google.maps.places.PlaceResultLike) => {
        const websiteUrl = p.websiteURI || '';
        const loc = p.location;
        const lat = typeof loc?.lat === 'function' ? loc.lat() : 0;
        const lng = typeof loc?.lng === 'function' ? loc.lng() : 0;
        const photoUrls = (p.photos || [])
          .slice(0, 3)
          .map((ph: google.maps.places.PlacePhoto) => {
            try {
              return ph.getURI({ maxWidth: 1000 });
            } catch {
              return '';
            }
          })
          .filter(Boolean);

        return {
          placeId: p.id || `pl_${Math.random().toString(36).slice(2, 10)}`,
          name: p.displayName || 'Negócio Local',
          category: p.primaryTypeDisplayName || 'Negócio Local',
          address: p.formattedAddress || '',
          city: city || '',
          phone: p.nationalPhoneNumber || p.internationalPhoneNumber || '',
          internationalPhone: p.internationalPhoneNumber || '',
          websiteUrl,
          hasWebsite: Boolean(websiteUrl && websiteUrl.trim().length > 0),
          rating: typeof p.rating === 'number' ? p.rating : 0,
          reviewCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : 0,
          businessStatus: String(p.businessStatus || 'OPERATIONAL'),
          googleMapsUrl: p.googleMapsURI || '',
          plusCode: p.plusCode?.compoundCode || p.plusCode?.globalCode || '',
          lat,
          lng,
          openingHours: p.regularOpeningHours?.weekdayDescriptions || [],
          editorialSummary: p.editorialSummary || '',
          photoUrls,
          outreachStatus: 'new',
          notes: '',
        };
      });
    };

    onReady(searchFn);
    return () => onReady(null);
  }, [placesLib, onReady]);

  return null;
};
