export interface AddressParts {
  line1: string;
  locality: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

/**
 * Searches to try, most precise first. Nominatim often does not know building
 * names or house numbers, so each step drops the most specific part. The form
 * stops at the first search with a result, and tells the owner when the match
 * was only the area, so they drag the pin to the exact spot.
 *
 * Line 2 (flat, floor) is never sent: no map knows it, and it is the most private part.
 */
export function buildGeocodeQueries(address: AddressParts): string[] {
  const join = (...parts: string[]) => parts.map(p => p.trim()).filter(Boolean).join(', ');

  const candidates = [
    join(address.line1, address.locality, address.city, address.state, address.postalCode, address.country),
    join(address.locality, address.city, address.state, address.postalCode, address.country),
    join(address.locality, address.city, address.state, address.country),
    join(address.city, address.state, address.country)
  ];

  // Drop duplicates (for example when there is no line 1 or locality) and anything
  // too short to be a real search.
  return [...new Set(candidates)].filter(q => q.replace(/[,\s]/g, '').length >= 3);
}
