declare namespace google.maps {
  class LatLngBounds {
    extend(point: { lat: number; lng: number }): void;
  }

  namespace places {
    interface SearchByTextRequest {
      textQuery: string;
      fields: string[];
      language?: string;
      maxResultCount?: number;
      minRating?: number;
      isOpenNow?: boolean;
    }

    interface PlacePhoto {
      getURI(options?: { maxWidth?: number; maxHeight?: number }): string;
    }

    interface PlaceResultLike {
      id?: string;
      displayName?: string;
      formattedAddress?: string;
      location?: { lat: () => number; lng: () => number };
      nationalPhoneNumber?: string;
      internationalPhoneNumber?: string;
      websiteURI?: string;
      rating?: number;
      userRatingCount?: number;
      regularOpeningHours?: { weekdayDescriptions?: string[] };
      primaryTypeDisplayName?: string;
      businessStatus?: string;
      googleMapsURI?: string;
      plusCode?: { compoundCode?: string; globalCode?: string };
      photos?: PlacePhoto[];
      editorialSummary?: string;
    }
  }
}
