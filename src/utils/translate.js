import { translate } from '@vitalets/google-translate-api';

const CATEGORY_DICTIONARY = {
    'electronics': 'إلكترونيات',
    'cars': 'سيارات',
    'automobiles': 'سيارات',
    'vehicles': 'مركبات',
    'real estate': 'عقارات',
    'properties': 'عقارات',
    'home & living': 'أثاث وديكور',
    'home and living': 'أثاث وديكور',
    'furniture': 'أثاث',
    'fashion': 'موضة وأزياء',
    'clothing': 'ملابس',
    'gaming': 'ألعاب الفيديو',
    'video games': 'ألعاب الفيديو',
    'mobiles': 'هواتف محمولة',
    'smartphones': 'هواتف ذكية',
    'phones & tablets': 'هواتف وأجهزة لوحية',
    'laptops & computers': 'أجهزة كمبيوتر ومحمولة',
    'television & audio': 'تلفزيونات وأجهزة صوتية',
    'cameras': 'كاميرات وتصوير',
    'tools & diy': 'أدوات وتحسينات منزلية',
};

export const translateToArabic = async (text) => {
    if (!text || typeof text !== 'string') return '';
    const trimmed = text.trim();
    console.log("trimmed", trimmed);
    if (!trimmed) return '';

    const normalized = trimmed.toLowerCase();

    if (CATEGORY_DICTIONARY[normalized]) {
        return CATEGORY_DICTIONARY[normalized];
    }

    // 2. Fetch dynamically using the package
    try {
        const res = await translate(trimmed, { to: 'ar' });
        if (res && res.text) {
            return res.text.trim();
        }
    } catch (error) {
        console.warn(`[Translate] Dynamic translation failed for '${trimmed}':`, error.message);
    }

    return trimmed;
};

export default translateToArabic;