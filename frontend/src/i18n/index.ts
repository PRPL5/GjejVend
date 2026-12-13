import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'
import sq from './locales/sq.json'
import bookingsEn from './locales/bookings/en.json'
import bookingsSq from './locales/bookings/sq.json'
import listingsEn from './locales/listings/en.json'
import listingsSq from './locales/listings/sq.json'
import profileEn from './locales/profile/en.json'
import profileSq from './locales/profile/sq.json'

export const LANGUAGE_KEY = 'gjejvend.lang'

function savedLanguage(): string {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY)
    return saved === 'en' || saved === 'sq' ? saved : 'sq'
  } catch {
    return 'sq'
  }
}

i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng
  try {
    localStorage.setItem(LANGUAGE_KEY, lng)
  } catch {
    return
  }
})

void i18n.use(initReactI18next).init({
  resources: {
    sq: { translation: sq, bookings: bookingsSq, listings: listingsSq, profile: profileSq },
    en: { translation: en, bookings: bookingsEn, listings: listingsEn, profile: profileEn },
  },
  lng: savedLanguage(),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

export default i18n
