import { useEffect, useState } from 'react'

const storageKey = 'roomwise.language'

export const messages = {
  en: {
    language: 'Language',
    frontend: 'Frontend running',
    loading: 'Checking backend…',
    connected: 'Backend connected',
    error: 'Backend unavailable',
    retry: 'Try again',
  },
  bg: {
    language: 'Език',
    frontend: 'Интерфейсът работи',
    loading: 'Проверка на връзката…',
    connected: 'Има връзка със сървъра',
    error: 'Няма връзка със сървъра',
    retry: 'Опитай отново',
  },
}

export type Language = keyof typeof messages

function readLanguage(): Language {
  try {
    return localStorage.getItem(storageKey) === 'bg' ? 'bg' : 'en'
  } catch {
    return 'en'
  }
}

export function useLanguage() {
  const [language, setLanguage] = useState(readLanguage)

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  function changeLanguage(next: Language) {
    setLanguage(next)
    try {
      localStorage.setItem(storageKey, next)
    } catch {
      // The current page still works when browser storage is disabled.
    }
  }

  return { language, changeLanguage, text: messages[language] }
}
