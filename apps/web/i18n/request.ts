import { getRequestConfig } from 'next-intl/server'
import { cookies } from 'next/headers'

export const locales = ['zh', 'en'] as const
export type Locale = (typeof locales)[number]

// Explicit map so webpack can statically analyze all import paths at build time
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const messageLoaders: Record<Locale, () => Promise<{ default: any }>> = {
  zh: () => import('../messages/zh.json'),
  en: () => import('../messages/en.json'),
}

export default getRequestConfig(async () => {
  const cookieStore = await cookies()
  const raw = cookieStore.get('locale')?.value ?? 'zh'
  const locale: Locale = (locales as readonly string[]).includes(raw) ? (raw as Locale) : 'zh'

  return {
    locale,
    messages: (await messageLoaders[locale]()).default,
  }
})
