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

void i18n.use(initReactI18next).init({
  resources: {
    sq: { translation: sq, bookings: bookingsSq, listings: listingsSq, profile: profileSq },
    en: { translation: en, bookings: bookingsEn, listings: listingsEn, profile: profileEn },
  },
  lng: 'sq',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

export default i18n
