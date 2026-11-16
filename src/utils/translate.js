/**
 * Arabic Translation Utility for SAWI Marketplace
 * Automatically translates English category names and descriptions to Arabic.
 * Combines an instant offline dictionary of common marketplace categories
 * with free Google Translate fallback.
 */

// Offline dictionary for fast, accurate marketplace-standard translations
const CATEGORY_DICTIONARY = {
  // Main Categories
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
  'watches': 'ساعات',
  'luxury watches': 'ساعات فاخرة',
  'jewelry': 'مجوهرات',
  'perfumes': 'عطور',
  'fragrances': 'عطور وبخور',
  'sports & fitness': 'رياضة ولياقة',
  'sports': 'رياضة',
  'beauty': 'جمال وعناية',
  'health & beauty': 'صحة وجمال',
  'toys & games': 'ألعاب وأطفال',
  'kids & babies': 'أطفال ورضع',
  'books': 'كتب',
  'services': 'خدمات',
  'jobs': 'وظائف',
  'pets & animals': 'حيوانات أليفة',
  'pets': 'حيوانات أليفة',
  'food & beverages': 'طعام ومشروبات',
  'groceries': 'بقالة ومواد غذائية',
  'tools & home improvement': 'أدوات وتحسين المنزل',
  'appliances': 'أجهزة منزلية',
  'motorcycles': 'دراجات نارية',
  'auto parts': 'قطع غيار سيارات',
  'shoes & bags': 'أحذية وحقائب',
  'music instruments': 'آلات موسيقية',
};

/**
 * Translates English text to Arabic.
 * 1. Checks fast offline dictionary.
 * 2. If not matched, fetches from Google Translate free endpoint.
 * 3. If network fails, safely returns the input text.
 *
 * @param {string} text - English text to translate
 * @returns {Promise<string>} Arabic translation
 */
export const translateToArabic = async (text) => {
  if (!text || typeof text !== 'string') return '';
  const trimmed = text.trim();
  if (!trimmed) return '';

  const normalized = trimmed.toLowerCase();

  // 1. Check instant offline dictionary
  if (CATEGORY_DICTIONARY[normalized]) {
    return CATEGORY_DICTIONARY[normalized];
  }

  // 2. Fetch from Google Translate free endpoint
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ar&dt=t&q=${encodeURIComponent(trimmed)}`;
    const response = await fetch(url, {
      signal: AbortSignal.timeout(4000), // 4 second safety timeout
    });

    if (response.ok) {
      const data = await response.json();
      // data format: [[["ترجمة","Translation",null,null,10]]]
      if (Array.isArray(data) && Array.isArray(data[0])) {
        const fullTranslation = data[0].map((item) => item[0]).filter(Boolean).join('');
        if (fullTranslation && fullTranslation.trim()) {
          return fullTranslation.trim();
        }
      }
    }
  } catch (error) {
    console.warn(`[Translate] Auto-translation to Arabic failed for '${trimmed}', using fallback:`, error.message);
  }

  // 3. Fallback: if translation unavailable, return original text safely
  return trimmed;
};

export default translateToArabic;
