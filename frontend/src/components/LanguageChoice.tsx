import { useTranslation } from 'react-i18next'

export const UI_LANGUAGES = ['sq', 'en'] as const

export function LanguageChoice() {
  const { t, i18n } = useTranslation()
  return (
    <div
      role="group"
      aria-label={t('auth.language')}
      className="flex items-center justify-center gap-1"
    >
      {UI_LANGUAGES.map((lng) => (
        <button
          key={lng}
          type="button"
          lang={lng}
          aria-pressed={i18n.language === lng}
          onClick={() => void i18n.changeLanguage(lng)}
          className={`min-h-11 rounded-full px-4 text-sm font-bold transition-colors ${
            i18n.language === lng ? 'bg-surface text-ink shadow-sh-1' : 'text-ink-3 hover:text-ink'
          }`}
        >
          {t(`auth.languages.${lng}`)}
        </button>
      ))}
    </div>
  )
}
