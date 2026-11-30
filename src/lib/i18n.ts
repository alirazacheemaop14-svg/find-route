export type Lang = 'ur' | 'en';

export interface Dictionary {
  brand: string;
  navTracker: string;
  navHowItWorks: string;
  langToggle: string;
  useMyGps: string;
  gpsActive: string;
  heroTitle: string;
  heroSubtitle: string;
  honestyTitle: string;
  honestyBody: string;
  phoneLabel: string;
  phonePlaceholder: string;
  personLabel: string;
  personPlaceholder: string;
  requesterLabel: string;
  requesterPlaceholder: string;
  createLinkBtn: string;
  creatingBtn: string;
  invalidPhoneErr: string;
  carrierNote: string;
  activeSessionsTitle: string;
  emptySessionsTitle: string;
  emptySessionsBody: string;
  statusWaiting: string;
  statusActive: string;
  statusStopped: string;
  sendWhatsapp: string;
  copyLink: string;
  copied: string;
  testShareTab: string;
  findRoute: string;
  findingRoute: string;
  removeSession: string;
  originTitle: string;
  originFromMyGps: string;
  originSelectCity: string;
  originClickMap: string;
  originClickHint: string;
  routeSummaryTitle: string;
  distanceLabel: string;
  durationLabel: string;
  stepsTitle: string;
  lastUpdated: string;
  accuracyLabel: string;
  coordinatesLabel: string;
  areaLabel: string;
  howTitle: string;
  howStep1Title: string;
  howStep1Body: string;
  howStep2Title: string;
  howStep2Body: string;
  howStep3Title: string;
  howStep3Body: string;
  backToTracker: string;
  shareTitle: string;
  shareRequestedBy: string;
  shareForNumber: string;
  sharePrivacyNote: string;
  shareStartBtn: string;
  shareStopBtn: string;
  shareActiveStatus: string;
  shareStoppedStatus: string;
  shareWaitingPermission: string;
  shareGeoUnsupported: string;
  shareGeoDenied: string;
  centerOnTarget: string;
  centerOnMe: string;
  fitBoth: string;
  kmUnit: string;
  minUnit: string;
  mUnit: string;
  straightLineFallback: string;
}

export const COPY: Record<Lang, Dictionary> = {
  ur: {
    brand: 'RastaLink PK · راستہ لنک',
    navTracker: 'لائیو ٹریکر',
    navHowItWorks: 'طریقہ کار',
    langToggle: 'English',
    useMyGps: 'میری لوکیشن لیں',
    gpsActive: 'میری GPS فعال',
    heroTitle: 'پاکستانی نمبر سے لائیو لوکیشن اور راستہ',
    heroSubtitle: 'کسی بھی پاکستانی موبائل نمبر کے لیے لائیو لوکیشن شیئر لنک بنائیں، نقشے پر لائیو پوزیشن دیکھیں اور ڈرائیونگ روٹ نکالیں۔',
    honestyTitle: 'اہم وضاحت (پرائیویسی اور حقیقت)',
    honestyBody: 'کسی بھی شخص کی اجازت کے بغیر صرف فون نمبر ڈال کر اس کی خفیہ لائیو GPS لوکیشن نکالنا تکنیکی طور پر ممکن نہیں۔ جب سامنے والا شخص واٹس ایپ لنک کھول کر GPS اجازت دے گا تو اس کی اصل لائیو لوکیشن فوراً آپ کے نقشے پر آ جائے گی۔',
    phoneLabel: 'پاکستانی موبائل نمبر',
    phonePlaceholder: '0300-1234567 یا +92 300 1234567',
    personLabel: 'نام یا حوالہ (اختیاری)',
    personPlaceholder: 'مثلاً: علی، رائیڈر، یا دوست',
    requesterLabel: 'آپ کا نام (اختیاری)',
    requesterPlaceholder: 'مثلاً: رضا',
    createLinkBtn: 'لائیو لوکیشن لنک بنائیں',
    creatingBtn: 'لنک بن رہا ہے...',
    invalidPhoneErr: 'درست پاکستانی موبائل نمبر درج کریں (مثلاً 03001234567)۔',
    carrierNote: 'ابتدائی نیٹ ورک (MNP کے باعث اصل سم مختلف ہو سکتی ہے)',
    activeSessionsTitle: 'منتخب نمبر اور لائیو اسٹیٹس',
    emptySessionsTitle: 'ابھی کوئی نمبر شامل نہیں',
    emptySessionsBody: 'اوپر پاکستانی نمبر درج کریں تاکہ واٹس ایپ لنک بنے اور لائیو لوکیشن وصول ہو۔',
    statusWaiting: 'اجازت کا انتظار ہے',
    statusActive: 'لائیو GPS موصول ہو رہا ہے',
    statusStopped: 'شیئرنگ بند کر دی گئی',
    sendWhatsapp: 'واٹس ایپ پر بھیجیں',
    copyLink: 'لنک کاپی کریں',
    copied: 'کاپی ہو گیا',
    testShareTab: 'اس ڈیوائس پر ٹیسٹ کریں',
    findRoute: 'راستہ تلاش کریں (Find Route)',
    findingRoute: 'راستہ نکالا جا رہا ہے...',
    removeSession: 'ختم کریں',
    originTitle: 'آپ کی شروعاتی جگہ (Origin)',
    originFromMyGps: 'میری لائیو GPS لوکیشن',
    originSelectCity: 'پاکستانی شہر منتخب کریں',
    originClickMap: 'نقشے پر کلک کر کے جگہ چنیں',
    originClickHint: 'اب نقشے پر کسی بھی جگہ کلک کریں تاکہ وہاں سے راستہ بنے۔',
    routeSummaryTitle: 'ڈرائیونگ روٹ کی تفصیل',
    distanceLabel: 'کل فاصلہ',
    durationLabel: 'اندازاً وقت',
    stepsTitle: 'موڑ با موڑ رہنمائی',
    lastUpdated: 'آخری اپڈیٹ',
    accuracyLabel: 'درستگی',
    coordinatesLabel: 'کوآرڈینیٹس',
    areaLabel: 'علاقہ / پتہ',
    howTitle: 'یہ ایپ کیسے کام کرتی ہے؟',
    howStep1Title: '01. پاکستانی نمبر درج کریں',
    howStep1Body: 'نمبر کی تصدیق اور نیٹ ورک چیک کے بعد ایک محفوظ ون ٹائم شیئرنگ لنک بن جاتا ہے۔',
    howStep2Title: '02. واٹس ایپ پر لنک بھیجیں',
    howStep2Body: 'جس کی لوکیشن دیکھنی ہو اسے لنک بھیجیں۔ وہ لنک کھول کر ایک بٹن سے اپنی لائیو GPS شیئر کرے گا۔',
    howStep3Title: '03. لائیو پن اور فائنڈ روٹ',
    howStep3Body: 'جیسے ہی لوکیشن آئے گی، آپ لائیو نقشے پر دیکھ سکیں گے اور اپنی جگہ سے اس تک مکمل ڈرائیونگ روٹ نکال سکیں گے۔',
    backToTracker: 'واپس ٹریکر پر جائیں',
    shareTitle: 'لائیو لوکیشن شیئرنگ کی درخواست',
    shareRequestedBy: 'درخواست کنندہ',
    shareForNumber: 'متعلقہ نمبر',
    sharePrivacyNote: 'جب آپ نیچے والا بٹن دبائیں گے اور براؤزر میں Location کی اجازت دیں گے تو آپ کی اصل GPS لوکیشن اس نقشے پر لائیو نظر آئے گی۔ آپ کسی بھی وقت شیئرنگ بند کر سکتے ہیں۔',
    shareStartBtn: 'میری لائیو لوکیشن شیئر کریں',
    shareStopBtn: 'شیئرنگ بند کریں',
    shareActiveStatus: 'آپ کی لائیو لوکیشن اس وقت شیئر ہو رہی ہے',
    shareStoppedStatus: 'آپ نے لوکیشن شیئرنگ بند کر دی ہے',
    shareWaitingPermission: 'GPS لوکیشن حاصل کی جا رہی ہے...',
    shareGeoUnsupported: 'آپ کا براؤزر GPS لوکیشن سپورٹ نہیں کرتا۔',
    shareGeoDenied: 'لوکیشن کی اجازت نہیں ملی۔ براہ کرم براؤزر سیٹنگز میں Location آن کریں۔',
    centerOnTarget: 'ٹارگٹ لوکیشن',
    centerOnMe: 'میری لوکیشن',
    fitBoth: 'دونوں دکھائیں',
    kmUnit: 'کلومیٹر',
    minUnit: 'منٹ',
    mUnit: 'میٹر',
    straightLineFallback: 'روڈ سرور دستیاب نہ ہونے کی وجہ سے سیدھا فضائی فاصلہ دکھایا جا رہا ہے۔',
  },
  en: {
    brand: 'RastaLink PK · راستہ لنک',
    navTracker: 'Live Tracker',
    navHowItWorks: 'How It Works',
    langToggle: 'اردو',
    useMyGps: 'Use My GPS',
    gpsActive: 'My GPS Active',
    heroTitle: 'Pakistani Number Live Location & Route Finder',
    heroSubtitle: 'Create a consent-based live location link for any Pakistani mobile number, watch their real GPS pin move in real time, and compute the driving route.',
    honestyTitle: 'Privacy & Reality Notice',
    honestyBody: 'No public app can secretly extract someone’s live GPS solely from a phone number without permission. When the recipient opens your link and allows GPS, their real-time position streams live onto your map.',
    phoneLabel: 'Pakistani Mobile Number',
    phonePlaceholder: '0300-1234567 or +92 300 1234567',
    personLabel: 'Label / Name (Optional)',
    personPlaceholder: 'e.g. Ali, Delivery Rider',
    requesterLabel: 'Your Name (Optional)',
    requesterPlaceholder: 'e.g. Raza',
    createLinkBtn: 'Create Live Location Link',
    creatingBtn: 'Creating Link...',
    invalidPhoneErr: 'Enter a valid Pakistani mobile number (e.g. 03001234567).',
    carrierNote: 'Original prefix carrier (actual network may differ due to MNP)',
    activeSessionsTitle: 'Tracked Number & Live Status',
    emptySessionsTitle: 'No number added yet',
    emptySessionsBody: 'Enter a Pakistani mobile number above to generate a WhatsApp live-location link.',
    statusWaiting: 'Waiting for permission',
    statusActive: 'Live GPS streaming',
    statusStopped: 'Sharing stopped',
    sendWhatsapp: 'Send via WhatsApp',
    copyLink: 'Copy Share Link',
    copied: 'Copied',
    testShareTab: 'Test on This Device',
    findRoute: 'Find Route',
    findingRoute: 'Calculating route...',
    removeSession: 'Remove',
    originTitle: 'Your Starting Point (Origin)',
    originFromMyGps: 'My Live GPS Position',
    originSelectCity: 'Select Pakistani City',
    originClickMap: 'Pick Point on Map',
    originClickHint: 'Click anywhere on the map to set your starting point.',
    routeSummaryTitle: 'Driving Route Summary',
    distanceLabel: 'Distance',
    durationLabel: 'Est. Drive Time',
    stepsTitle: 'Turn-by-Turn Directions',
    lastUpdated: 'Last updated',
    accuracyLabel: 'Accuracy',
    coordinatesLabel: 'Coordinates',
    areaLabel: 'Area / Street',
    howTitle: 'How RastaLink PK Works',
    howStep1Title: '01. Enter Pakistani Number',
    howStep1Body: 'Validates the 03XX number, identifies the PTA carrier prefix, and creates a dedicated real-time session.',
    howStep2Title: '02. Share One-Tap Link',
    howStep2Body: 'Send the link via WhatsApp or copy it. When the recipient opens it and grants GPS permission, sharing begins.',
    howStep3Title: '03. Track & Find Route',
    howStep3Body: 'Watch their live pin update via WebSocket and calculate turn-by-turn driving directions from your location.',
    backToTracker: 'Back to Tracker',
    shareTitle: 'Live Location Share Request',
    shareRequestedBy: 'Requested by',
    shareForNumber: 'Phone number',
    sharePrivacyNote: 'Tapping the button below asks your browser for GPS permission and streams your live position to the requester map. You can stop sharing anytime.',
    shareStartBtn: 'Share My Live Location',
    shareStopBtn: 'Stop Sharing',
    shareActiveStatus: 'Your live GPS location is actively sharing',
    shareStoppedStatus: 'You stopped sharing your location',
    shareWaitingPermission: 'Acquiring GPS signal...',
    shareGeoUnsupported: 'Your browser does not support GPS geolocation.',
    shareGeoDenied: 'Location permission was denied. Please enable Location in browser settings.',
    centerOnTarget: 'Target Pin',
    centerOnMe: 'My Pin',
    fitBoth: 'Fit Both',
    kmUnit: 'km',
    minUnit: 'min',
    mUnit: 'm',
    straightLineFallback: 'Road routing server unavailable; showing direct distance estimate.',
  },
};
