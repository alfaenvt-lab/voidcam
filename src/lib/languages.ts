import { CameraMode, PortraitLightMode, StabilizerMode } from '../types/camera';

export interface LanguageOption {
  code: string;
  nativeName: string;
  englishName: string;
  flag: string;
  rtl?: boolean;
}

/**
 * 50 genuine ISO languages supported in Voidcam.
 */
export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'id', nativeName: 'Bahasa Indonesia', englishName: 'Indonesian', flag: '🇮🇩' },
  { code: 'en', nativeName: 'English', englishName: 'English', flag: '🇺🇸' },
  { code: 'ms', nativeName: 'Bahasa Melayu', englishName: 'Malay', flag: '🇲🇾' },
  { code: 'jv', nativeName: 'Basa Jawa', englishName: 'Javanese', flag: '🇮🇩' },
  { code: 'su', nativeName: 'Basa Sunda', englishName: 'Sundanese', flag: '🇮🇩' },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese', flag: '🇯🇵' },
  { code: 'ko', nativeName: '한국어', englishName: 'Korean', flag: '🇰🇷' },
  { code: 'zh', nativeName: '简体中文', englishName: 'Chinese (Simplified)', flag: '🇨🇳' },
  { code: 'zh-TW', nativeName: '繁體中文', englishName: 'Chinese (Traditional)', flag: '🇹🇼' },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', flag: '🇸🇦', rtl: true },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', flag: '🇪🇸' },
  { code: 'fr', nativeName: 'Français', englishName: 'French', flag: '🇫🇷' },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German', flag: '🇩🇪' },
  { code: 'it', nativeName: 'Italiano', englishName: 'Italian', flag: '🇮🇹' },
  { code: 'pt', nativeName: 'Português', englishName: 'Portuguese', flag: '🇧🇷' },
  { code: 'nl', nativeName: 'Nederlands', englishName: 'Dutch', flag: '🇳🇱' },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian', flag: '🇷🇺' },
  { code: 'uk', nativeName: 'Українська', englishName: 'Ukrainian', flag: '🇺🇦' },
  { code: 'tr', nativeName: 'Türkçe', englishName: 'Turkish', flag: '🇹🇷' },
  { code: 'th', nativeName: 'ไทย', englishName: 'Thai', flag: '🇹🇭' },
  { code: 'vi', nativeName: 'Tiếng Việt', englishName: 'Vietnamese', flag: '🇻🇳' },
  { code: 'tl', nativeName: 'Filipino', englishName: 'Filipino / Tagalog', flag: '🇵🇭' },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', flag: '🇮🇳' },
  { code: 'bn', nativeName: 'বাংলা', englishName: 'Bengali', flag: '🇧🇩' },
  { code: 'ur', nativeName: 'اردو', englishName: 'Urdu', flag: '🇵🇰', rtl: true },
  { code: 'fa', nativeName: 'فارسی', englishName: 'Persian', flag: '🇮🇷', rtl: true },
  { code: 'he', nativeName: 'עברית', englishName: 'Hebrew', flag: '🇮🇱', rtl: true },
  { code: 'pl', nativeName: 'Polski', englishName: 'Polish', flag: '🇵🇱' },
  { code: 'sv', nativeName: 'Svenska', englishName: 'Swedish', flag: '🇸🇪' },
  { code: 'no', nativeName: 'Norsk', englishName: 'Norwegian', flag: '🇳🇴' },
  { code: 'da', nativeName: 'Dansk', englishName: 'Danish', flag: '🇩🇰' },
  { code: 'fi', nativeName: 'Suomi', englishName: 'Finnish', flag: '🇫🇮' },
  { code: 'el', nativeName: 'Ελληνικά', englishName: 'Greek', flag: '🇬🇷' },
  { code: 'ro', nativeName: 'Română', englishName: 'Romanian', flag: '🇷🇴' },
  { code: 'hu', nativeName: 'Magyar', englishName: 'Hungarian', flag: '🇭🇺' },
  { code: 'cs', nativeName: 'Čeština', englishName: 'Czech', flag: '🇨🇿' },
  { code: 'sk', nativeName: 'Slovenčina', englishName: 'Slovak', flag: '🇸🇰' },
  { code: 'bg', nativeName: 'Български', englishName: 'Bulgarian', flag: '🇧🇬' },
  { code: 'hr', nativeName: 'Hrvatski', englishName: 'Croatian', flag: '🇭🇷' },
  { code: 'sr', nativeName: 'Српски', englishName: 'Serbian', flag: '🇷🇸' },
  { code: 'ca', nativeName: 'Català', englishName: 'Catalan', flag: '🇪🇸' },
  { code: 'sw', nativeName: 'Kiswahili', englishName: 'Swahili', flag: '🇰🇪' },
  { code: 'af', nativeName: 'Afrikaans', englishName: 'Afrikaans', flag: '🇿🇦' },
  { code: 'my', nativeName: 'မြန်မာ', englishName: 'Burmese', flag: '🇲🇲' },
  { code: 'km', nativeName: 'ខ្មែរ', englishName: 'Khmer', flag: '🇰🇭' },
  { code: 'lo', nativeName: 'ລາວ', englishName: 'Lao', flag: '🇱🇦' },
  { code: 'ta', nativeName: 'தமிழ்', englishName: 'Tamil', flag: '🇮🇳' },
  { code: 'te', nativeName: 'తెలుగు', englishName: 'Telugu', flag: '🇮🇳' },
  { code: 'et', nativeName: 'Eesti', englishName: 'Estonian', flag: '🇪🇪' },
  { code: 'lt', nativeName: 'Lietuvių', englishName: 'Lithuanian', flag: '🇱🇹' },
];

export function isRtlLanguage(code: string): boolean {
  const found = SUPPORTED_LANGUAGES.find((l) => l.code === code);
  return Boolean(found?.rtl);
}

export function getLanguageMeta(code: string): LanguageOption {
  return (
    SUPPORTED_LANGUAGES.find((l) => l.code === code) || SUPPORTED_LANGUAGES[0]
  );
}

export const MODE_LABELS_EXTRA: Record<string, Partial<Record<CameraMode, string>>> = {
  ms: { waktu: 'Selang Masa', sinematik: 'Sinematik', foto: 'Foto', potret: 'Potret', malam: 'Malam' },
  jv: { waktu: 'Wektu', sinematik: 'Sinematik', foto: 'Foto', potret: 'Potret', malam: 'Wengi' },
  su: { waktu: 'Selang Waktos', sinematik: 'Sinematik', foto: 'Poto', potret: 'Potret', malam: 'Peuting' },
  ja: { slomo: 'スロー', waktu: 'タイムラプス', sinematik: 'シネマティック', video: 'ビデオ', foto: '写真', potret: 'ポートレート', xpan: 'XPan', malam: 'ナイト' },
  ko: { slomo: '슬로 모션', waktu: '타임랩스', sinematik: '시네마틱', video: '비디오', foto: '사진', potret: '인물', xpan: 'XPan', malam: '야간' },
  zh: { slomo: '慢动作', waktu: '延时摄影', sinematik: '电影感', video: '视频', foto: '照片', potret: '人像', xpan: 'XPan', malam: '夜景' },
  'zh-TW': { slomo: '慢動作', waktu: '縮時攝影', sinematik: '電影級', video: '錄影', foto: '照片', potret: '人像', xpan: 'XPan', malam: '夜拍' },
  ar: { slomo: 'بطيء', waktu: 'تايم لابس', sinematik: 'سينمائي', video: 'فيديو', foto: 'صورة', potret: 'بورتريه', xpan: 'XPan', malam: 'ليلي' },
  es: { slomo: 'Cámara lenta', waktu: 'Timelapse', sinematik: 'Cine', video: 'Vídeo', foto: 'Foto', potret: 'Retrato', xpan: 'XPan', malam: 'Noche' },
  fr: { slomo: 'Ralenti', waktu: 'Timelapse', sinematik: 'Cinéma', video: 'Vidéo', foto: 'Photo', potret: 'Portrait', xpan: 'XPan', malam: 'Nuit' },
  de: { slomo: 'Zeitlupe', waktu: 'Zeitraffer', sinematik: 'Kino', video: 'Video', foto: 'Foto', potret: 'Porträt', xpan: 'XPan', malam: 'Nacht' },
  it: { slomo: 'Moviola', waktu: 'Timelapse', sinematik: 'Cinema', video: 'Video', foto: 'Foto', potret: 'Ritratto', xpan: 'XPan', malam: 'Notte' },
  pt: { slomo: 'Câmera lenta', waktu: 'Timelapse', sinematik: 'Cinema', video: 'Vídeo', foto: 'Foto', potret: 'Retrato', xpan: 'XPan', malam: 'Noite' },
  nl: { slomo: 'Slowmotion', waktu: 'Timelapse', sinematik: 'Filmisch', video: 'Video', foto: 'Foto', potret: 'Portret', xpan: 'XPan', malam: 'Nacht' },
  ru: { slomo: 'Слоу-мо', waktu: 'Таймлапс', sinematik: 'Кино', video: 'Видео', foto: 'Фото', potret: 'Портрет', xpan: 'XPan', malam: 'Ночь' },
  uk: { slomo: 'Слоу-мо', waktu: 'Таймлапс', sinematik: 'Кіно', video: 'Відео', foto: 'Фото', potret: 'Портрет', xpan: 'XPan', malam: 'Ніч' },
  tr: { slomo: 'Ağır Çekim', waktu: 'Zaman Atlamalı', sinematik: 'Sinematik', video: 'Video', foto: 'Fotoğraf', potret: 'Portre', xpan: 'XPan', malam: 'Gece' },
  th: { slomo: 'สโลว์โม', waktu: 'ไทม์แลปส์', sinematik: 'ภาพยนตร์', video: 'วิดีโอ', foto: 'รูปถ่าย', potret: 'บุคคล', xpan: 'XPan', malam: 'กลางคืน' },
  vi: { slomo: 'Quay chậm', waktu: 'Tua nhanh', sinematik: 'Điện ảnh', video: 'Video', foto: 'Ảnh', potret: 'Chân dung', xpan: 'XPan', malam: 'Đêm' },
  tl: { slomo: 'Slo-Mo', waktu: 'Timelapse', sinematik: 'Sine', video: 'Video', foto: 'Larawan', potret: 'Portrait', xpan: 'XPan', malam: 'Gabi' },
  hi: { slomo: 'स्लो-मो', waktu: 'टाइमलैप्स', sinematik: 'सिनेमैटिक', video: 'वीडियो', foto: 'फ़ोटो', potret: 'पोर्ट्रेट', xpan: 'XPan', malam: 'नाइट' },
  bn: { slomo: 'স্লো-মো', waktu: 'টাইমল্যাপস', sinematik: 'সিনেম্যাটিক', video: 'ভিডিও', foto: 'ছবি', potret: 'পোর্ট্রেট', xpan: 'XPan', malam: 'রাত' },
  ur: { slomo: 'سلو مو', waktu: 'ٹائم لیپس', sinematik: 'سنیماٹک', video: 'ویڈیو', foto: 'تصویر', potret: 'پورٹ ریٹ', xpan: 'XPan', malam: 'رات' },
  fa: { slomo: 'آهسته', waktu: 'تایم‌لپس', sinematik: 'سینمایی', video: 'ویدیو', foto: 'عکس', potret: 'پرتره', xpan: 'XPan', malam: 'شب' },
  he: { slomo: 'הילוך איטי', waktu: 'טיים-לאפס', sinematik: 'קולנועי', video: 'וידאו', foto: 'תמונה', potret: 'פורטרט', xpan: 'XPan', malam: 'לילה' },
  pl: { slomo: 'Zwolnione', waktu: 'Poklatkowy', sinematik: 'Filmowy', video: 'Wideo', foto: 'Zdjęcie', potret: 'Portret', xpan: 'XPan', malam: 'Noc' },
  sv: { slomo: 'Slowmotion', waktu: 'Timelapse', sinematik: 'Bio', video: 'Video', foto: 'Foto', potret: 'Porträtt', xpan: 'XPan', malam: 'Natt' },
  no: { slomo: 'Sakte film', waktu: 'Tidsforløp', sinematik: 'Filmisk', video: 'Video', foto: 'Foto', potret: 'Portrett', xpan: 'XPan', malam: 'Natt' },
  da: { slomo: 'Slowmotion', waktu: 'Timelapse', sinematik: 'Biograf', video: 'Video', foto: 'Foto', potret: 'Portræt', xpan: 'XPan', malam: 'Nat' },
  fi: { slomo: 'Hidastus', waktu: 'Aikaviive', sinematik: 'Elokuva', video: 'Video', foto: 'Kuva', potret: 'Muotokuva', xpan: 'XPan', malam: 'Yö' },
  el: { slomo: 'Αργή κίνηση', waktu: 'Timelapse', sinematik: 'Σινεμά', video: 'Βίντεο', foto: 'Φωτό', potret: 'Πορτρέτο', xpan: 'XPan', malam: 'Νύχτα' },
  ro: { slomo: 'Lent', waktu: 'Timelapse', sinematik: 'Cinematic', video: 'Video', foto: 'Foto', potret: 'Portret', xpan: 'XPan', malam: 'Noapte' },
  hu: { slomo: 'Lassítás', waktu: 'Time-lapse', sinematik: 'Filmszerű', video: 'Videó', foto: 'Fotó', potret: 'Portré', xpan: 'XPan', malam: 'Éjszaka' },
  cs: { slomo: 'Zpomaleně', waktu: 'Časosběr', sinematik: 'Filmový', video: 'Video', foto: 'Foto', potret: 'Portrét', xpan: 'XPan', malam: 'Noc' },
  sw: { slomo: 'Polepole', waktu: 'Muda', sinematik: 'Sinema', video: 'Video', foto: 'Picha', potret: 'Wima', xpan: 'XPan', malam: 'Usiku' },
};

export const STABILIZER_LABELS_EXTRA: Record<string, Partial<Record<StabilizerMode, string>>> = {
  ja: { off: 'オフ', horizon_lock: '水平固定', lock_360: '360°ロック' },
  ko: { off: '끄기', horizon_lock: '수평 고정', lock_360: '360° 잠금' },
  zh: { off: '关闭', horizon_lock: '地平线锁定', lock_360: '360°锁定' },
  'zh-TW': { off: '關閉', horizon_lock: '水平鎖定', lock_360: '360°鎖定' },
  ar: { off: 'إيقاف', horizon_lock: 'قفل الأفق', lock_360: 'قفل 360°' },
  es: { off: 'Off', horizon_lock: 'Horizonte', lock_360: '360°' },
  fr: { off: 'Off', horizon_lock: 'Horizon', lock_360: '360°' },
  de: { off: 'Aus', horizon_lock: 'Horizont', lock_360: '360°' },
  ru: { off: 'Выкл', horizon_lock: 'Горизонт', lock_360: '360°' },
  tr: { off: 'Kapalı', horizon_lock: 'Ufuk', lock_360: '360°' },
  th: { off: 'ปิด', horizon_lock: 'ล็อคแนวนอน', lock_360: 'ล็อค 360°' },
  vi: { off: 'Tắt', horizon_lock: 'Khóa ngang', lock_360: 'Khóa 360°' },
};

export const PORTRAIT_LABELS_EXTRA: Record<string, Partial<Record<PortraitLightMode, string>>> = {
  ja: { natural: '自然光', studio: 'スタジオ', contour: '輪郭', stage: 'ステージ', mono: 'モノ' },
  ko: { natural: '자연광', studio: '스튜디오', contour: '윤곽', stage: '무대', mono: '모노' },
  zh: { natural: '自然光', studio: '摄影棚', contour: '轮廓光', stage: '舞台光', mono: '黑白' },
  ar: { natural: 'طبيعي', studio: 'استوديو', contour: 'كنتور', stage: 'مسرح', mono: 'أحادي' },
  es: { natural: 'Natural', studio: 'Estudio', contour: 'Contorno', stage: 'Escenario', mono: 'Mono' },
  fr: { natural: 'Naturel', studio: 'Studio', contour: 'Contour', stage: 'Scène', mono: 'Mono' },
  de: { natural: 'Natürlich', studio: 'Studio', contour: 'Kontur', stage: 'Bühne', mono: 'Mono' },
  ru: { natural: 'Естеств.', studio: 'Студия', contour: 'Контур', stage: 'Сцена', mono: 'Моно' },
};

export interface PartialTabOverride {
  tabs?: Partial<{ camera: string; lut: string; zoom: string; display: string }>;
  understand?: string;
  searchLanguage?: string;
}

export const KEY_UI_OVERRIDES: Record<string, PartialTabOverride> = {
  ms: { tabs: { camera: 'Kamera', lut: 'LUT', zoom: 'Zum', display: 'Paparan' }, understand: 'Faham', searchLanguage: 'Cari bahasa...' },
  jv: { tabs: { camera: 'Kamera', lut: 'LUT', zoom: 'Zoom', display: 'Tampilan' }, understand: 'Ngerti', searchLanguage: 'Golek basa...' },
  su: { tabs: { camera: 'Kamera', lut: 'LUT', zoom: 'Zoom', display: 'Tampilan' }, understand: 'Ngartos', searchLanguage: 'Pilari basa...' },
  ja: { tabs: { camera: 'カメラ', lut: 'LUT', zoom: 'ズーム', display: '表示' }, understand: '了解', searchLanguage: '言語を検索...' },
  ko: { tabs: { camera: '카메라', lut: 'LUT', zoom: '줌', display: '화면' }, understand: '확인', searchLanguage: '언어 검색...' },
  zh: { tabs: { camera: '相机', lut: 'LUT', zoom: '变焦', display: '外观' }, understand: '知道了', searchLanguage: '搜索语言...' },
  'zh-TW': { tabs: { camera: '相機', lut: 'LUT', zoom: '變焦', display: '外觀' }, understand: '了解', searchLanguage: '搜尋語言...' },
  ar: { tabs: { camera: 'كاميرا', lut: 'LUT', zoom: 'تكبير', display: 'المظهر' }, understand: 'حسناً', searchLanguage: 'ابحث عن لغة...' },
  es: { tabs: { camera: 'Cámara', lut: 'LUT', zoom: 'Zoom', display: 'Apariencia' }, understand: 'Entendido', searchLanguage: 'Buscar idioma...' },
  fr: { tabs: { camera: 'Caméra', lut: 'LUT', zoom: 'Zoom', display: 'Apparence' }, understand: 'Compris', searchLanguage: 'Rechercher une langue...' },
  de: { tabs: { camera: 'Kamera', lut: 'LUT', zoom: 'Zoom', display: 'Optik' }, understand: 'Verstanden', searchLanguage: 'Sprache suchen...' },
  it: { tabs: { camera: 'Fotocamera', lut: 'LUT', zoom: 'Zoom', display: 'Aspetto' }, understand: 'Ho capito', searchLanguage: 'Cerca lingua...' },
  pt: { tabs: { camera: 'Câmera', lut: 'LUT', zoom: 'Zoom', display: 'Aparência' }, understand: 'Entendi', searchLanguage: 'Buscar idioma...' },
  nl: { tabs: { camera: 'Camera', lut: 'LUT', zoom: 'Zoom', display: 'Weergave' }, understand: 'Begrepen', searchLanguage: 'Zoek taal...' },
  ru: { tabs: { camera: 'Камера', lut: 'LUT', zoom: 'Зум', display: 'Вид' }, understand: 'Понятно', searchLanguage: 'Поиск языка...' },
  uk: { tabs: { camera: 'Камера', lut: 'LUT', zoom: 'Зум', display: 'Вигляд' }, understand: 'Зрозуміло', searchLanguage: 'Пошук мови...' },
  tr: { tabs: { camera: 'Kamera', lut: 'LUT', zoom: 'Zoom', display: 'Görünüm' }, understand: 'Anladım', searchLanguage: 'Dil ara...' },
  th: { tabs: { camera: 'กล้อง', lut: 'LUT', zoom: 'ซูม', display: 'การแสดงผล' }, understand: 'เข้าใจแล้ว', searchLanguage: 'ค้นหาภาษา...' },
  vi: { tabs: { camera: 'Máy ảnh', lut: 'LUT', zoom: 'Thu phóng', display: 'Giao diện' }, understand: 'Đã hiểu', searchLanguage: 'Tìm ngôn ngữ...' },
  tl: { tabs: { camera: 'Kamera', lut: 'LUT', zoom: 'Zoom', display: 'Hitsura' }, understand: 'Naintindihan', searchLanguage: 'Maghanap ng wika...' },
  hi: { tabs: { camera: 'कैमरा', lut: 'LUT', zoom: 'ज़ूम', display: 'दिखावट' }, understand: 'समझ गया', searchLanguage: 'भाषा खोजें...' },
  bn: { tabs: { camera: 'ক্যামেরা', lut: 'LUT', zoom: 'জুম', display: 'প্রদর্শন' }, understand: 'বুঝেছি', searchLanguage: 'ভাষা খুঁজুন...' },
  ur: { tabs: { camera: 'کیمرہ', lut: 'LUT', zoom: 'زوم', display: 'ظاہری شکل' }, understand: 'سمجھ گیا', searchLanguage: 'زبان تلاش کریں...' },
  fa: { tabs: { camera: 'دوربین', lut: 'LUT', zoom: 'زوم', display: 'ظاهر' }, understand: 'متوجه شدم', searchLanguage: 'جستجوی زبان...' },
  he: { tabs: { camera: 'מצלמה', lut: 'LUT', zoom: 'זום', display: 'תצוגה' }, understand: 'הבנתי', searchLanguage: 'חפש שפה...' },
  pl: { tabs: { camera: 'Aparat', lut: 'LUT', zoom: 'Zoom', display: 'Wygląd' }, understand: 'Rozumiem', searchLanguage: 'Szukaj języka...' },
  sv: { tabs: { camera: 'Kamera', lut: 'LUT', zoom: 'Zoom', display: 'Utseende' }, understand: 'Förstått', searchLanguage: 'Sök språk...' },
  no: { tabs: { camera: 'Kamera', lut: 'LUT', zoom: 'Zoom', display: 'Utseende' }, understand: 'Forstått', searchLanguage: 'Søk språk...' },
  da: { tabs: { camera: 'Kamera', lut: 'LUT', zoom: 'Zoom', display: 'Udseende' }, understand: 'Forstået', searchLanguage: 'Søg sprog...' },
  fi: { tabs: { camera: 'Kamera', lut: 'LUT', zoom: 'Zoom', display: 'Ulkoasu' }, understand: 'Selvä', searchLanguage: 'Etsi kieltä...' },
  el: { tabs: { camera: 'Κάμερα', lut: 'LUT', zoom: 'Ζουμ', display: 'Εμφάνιση' }, understand: 'Κατάλαβα', searchLanguage: 'Αναζήτηση γλώσσας...' },
  ro: { tabs: { camera: 'Cameră', lut: 'LUT', zoom: 'Zoom', display: 'Aspect' }, understand: 'Am înțeles', searchLanguage: 'Caută limba...' },
  hu: { tabs: { camera: 'Kamera', lut: 'LUT', zoom: 'Zoom', display: 'Megjelenés' }, understand: 'Értettem', searchLanguage: 'Nyelv keresése...' },
  cs: { tabs: { camera: 'Fotoaparát', lut: 'LUT', zoom: 'Zoom', display: 'Vzhled' }, understand: 'Rozumím', searchLanguage: 'Hledat jazyk...' },
  sk: { tabs: { camera: 'Fotoaparát', lut: 'LUT', zoom: 'Zoom', display: 'Vzhľad' }, understand: 'Rozumiem', searchLanguage: 'Hľadať jazyk...' },
  bg: { tabs: { camera: 'Камера', lut: 'LUT', zoom: 'Зум', display: 'Вид' }, understand: 'Разбрах', searchLanguage: 'Търси език...' },
  hr: { tabs: { camera: 'Kamera', lut: 'LUT', zoom: 'Zoom', display: 'Izgled' }, understand: 'Razumijem', searchLanguage: 'Traži jezik...' },
  sr: { tabs: { camera: 'Камера', lut: 'LUT', zoom: 'Зум', display: 'Изглед' }, understand: 'Разумем', searchLanguage: 'Тражи језик...' },
  ca: { tabs: { camera: 'Càmera', lut: 'LUT', zoom: 'Zoom', display: 'Aspecte' }, understand: 'Entès', searchLanguage: 'Cerca idioma...' },
  sw: { tabs: { camera: 'Kamera', lut: 'LUT', zoom: 'Zoom', display: 'Mwonekano' }, understand: 'Nimeelewa', searchLanguage: 'Tafuta lugha...' },
  af: { tabs: { camera: 'Kamera', lut: 'LUT', zoom: 'Zoem', display: 'Voorkoms' }, understand: 'Verstaan', searchLanguage: 'Soek taal...' },
  my: { tabs: { camera: 'ကင်မရာ', lut: 'LUT', zoom: 'ချဲ့', display: 'အပြင်အဆင်' }, understand: 'နားလည်ပါပြီ', searchLanguage: 'ဘာသာစကား ရှာရန်...' },
  km: { tabs: { camera: 'កាមេរ៉ា', lut: 'LUT', zoom: 'ពង្រីក', display: 'រូបរាង' }, understand: 'យល់ហើយ', searchLanguage: 'ស្វែងរកភាសា...' },
  lo: { tabs: { camera: 'ກ້ອງ', lut: 'LUT', zoom: 'ຊູມ', display: 'ຮູບແບບ' }, understand: 'ເຂົ້າໃຈແລ້ວ', searchLanguage: 'ຄົ້ນຫາພາສາ...' },
  ta: { tabs: { camera: 'கேமரா', lut: 'LUT', zoom: 'ஜூம்', display: 'தோற்றம்' }, understand: 'புரிந்தது', searchLanguage: 'மொழியைத் தேடு...' },
  te: { tabs: { camera: 'కెమెరా', lut: 'LUT', zoom: 'జూమ్', display: 'రూపం' }, understand: 'అర్థమైంది', searchLanguage: 'భాషను వెతకండి...' },
  et: { tabs: { camera: 'Kaamera', lut: 'LUT', zoom: 'Suum', display: 'Välimus' }, understand: 'Selge', searchLanguage: 'Otsi keelt...' },
  lt: { tabs: { camera: 'Kamera', lut: 'LUT', zoom: 'Priartinimas', display: 'Išvaizda' }, understand: 'Supratau', searchLanguage: 'Ieškoti kalbos...' },
};
