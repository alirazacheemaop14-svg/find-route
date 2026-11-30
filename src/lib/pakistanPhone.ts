export interface ParsedPakistanPhone {
  valid: boolean;
  e164: string;
  whatsappDigits: string;
  localFormatted: string;
  prefix: string;
  carrier: string;
}

export interface PakistanCityPreset {
  id: string;
  nameEn: string;
  nameUr: string;
  lat: number;
  lng: number;
}

export const PAKISTAN_CITIES: PakistanCityPreset[] = [
  { id: 'lahore', nameEn: 'Lahore', nameUr: 'لاہور', lat: 31.5204, lng: 74.3587 },
  { id: 'karachi', nameEn: 'Karachi', nameUr: 'کراچی', lat: 24.8607, lng: 67.0011 },
  { id: 'islamabad', nameEn: 'Islamabad', nameUr: 'اسلام آباد', lat: 33.6844, lng: 73.0479 },
  { id: 'rawalpindi', nameEn: 'Rawalpindi', nameUr: 'راولپنڈی', lat: 33.5651, lng: 73.0169 },
  { id: 'faisalabad', nameEn: 'Faisalabad', nameUr: 'فیصل آباد', lat: 31.4504, lng: 73.135 },
  { id: 'multan', nameEn: 'Multan', nameUr: 'ملتان', lat: 30.1575, lng: 71.5249 },
  { id: 'peshawar', nameEn: 'Peshawar', nameUr: 'پشاور', lat: 34.0151, lng: 71.5249 },
  { id: 'quetta', nameEn: 'Quetta', nameUr: 'کوئٹہ', lat: 30.1798, lng: 66.975 },
  { id: 'gujranwala', nameEn: 'Gujranwala', nameUr: 'گوجرانوالہ', lat: 32.1877, lng: 74.1945 },
  { id: 'sialkot', nameEn: 'Sialkot', nameUr: 'سیالکوٹ', lat: 32.4945, lng: 74.5229 },
];

export function parsePakistaniMobileClient(rawInput: string): ParsedPakistanPhone {
  const digitsOnly = rawInput.replace(/[^\d]/g, '');
  let subscriber = '';

  if (digitsOnly.startsWith('0092') && digitsOnly.length === 14) {
    subscriber = digitsOnly.slice(4);
  } else if (digitsOnly.startsWith('92') && digitsOnly.length === 12) {
    subscriber = digitsOnly.slice(2);
  } else if (digitsOnly.startsWith('03') && digitsOnly.length === 11) {
    subscriber = digitsOnly.slice(1);
  } else if (digitsOnly.startsWith('3') && digitsOnly.length === 10) {
    subscriber = digitsOnly;
  }

  if (!/^3\d{9}$/.test(subscriber)) {
    return {
      valid: false,
      e164: '',
      whatsappDigits: '',
      localFormatted: '',
      prefix: '',
      carrier: '',
    };
  }

  const prefix = `0${subscriber.slice(0, 3)}`;
  const prefixNum = Number(subscriber.slice(0, 3));
  let carrier = 'Pakistan Mobile';

  if (prefixNum >= 300 && prefixNum <= 309) {
    carrier = 'Jazz';
  } else if (prefixNum >= 310 && prefixNum <= 319) {
    carrier = 'Zong 4G';
  } else if (prefixNum >= 320 && prefixNum <= 329) {
    carrier = 'Jazz / Warid';
  } else if (prefixNum >= 330 && prefixNum <= 339) {
    carrier = 'Ufone 4G';
  } else if (prefixNum >= 340 && prefixNum <= 349) {
    carrier = 'Telenor';
  } else if (prefixNum === 355) {
    carrier = 'SCOM (AJK & GB)';
  } else if (prefixNum === 364) {
    carrier = 'Onic / Special';
  }

  return {
    valid: true,
    e164: `+92${subscriber}`,
    whatsappDigits: `92${subscriber}`,
    localFormatted: `0${subscriber.slice(0, 3)}-${subscriber.slice(3)}`,
    prefix,
    carrier,
  };
}

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
