import { AddressParts, buildGeocodeQueries } from './geocode-queries';

const full: AddressParts = {
  line1: '12 Lake View Road',
  locality: 'Anna Nagar',
  city: 'Chennai',
  state: 'Tamil Nadu',
  postalCode: '600040',
  country: 'India'
};

describe('buildGeocodeQueries', () => {
  it('starts with the full address and gets less specific', () => {
    expect(buildGeocodeQueries(full)).toEqual([
      '12 Lake View Road, Anna Nagar, Chennai, Tamil Nadu, 600040, India',
      'Anna Nagar, Chennai, Tamil Nadu, 600040, India',
      'Anna Nagar, Chennai, Tamil Nadu, India',
      'Chennai, Tamil Nadu, India'
    ]);
  });

  it('skips empty parts and does not repeat the same search', () => {
    const queries = buildGeocodeQueries({ ...full, line1: ' ', locality: '', postalCode: '' });

    expect(queries).toEqual(['Chennai, Tamil Nadu, India']);
  });

  it('returns nothing when there is too little to search for', () => {
    expect(buildGeocodeQueries({ line1: '', locality: '', city: '', state: '', postalCode: '', country: '' }))
      .toEqual([]);
  });
});
