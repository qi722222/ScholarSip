import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

export default async function HomePage() {
  const t = await getTranslations('home')
  const githubUrl = process.env.NEXT_PUBLIC_GITHUB_URL ?? 'https://github.com/your-username/papertrail'

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24">
      <div className="max-w-2xl text-center">
        <h1 className="mb-4 text-4xl font-bold tracking-tight">{t('title')}</h1>
        <p className="mb-8 text-lg text-muted-foreground">{t('description')}</p>
        <div className="flex gap-4 justify-center">
          <Link
            href="/dashboard"
            className="rounded-md bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90 transition-opacity"
          >
            {t('getStarted')}
          </Link>
          <a
            href={githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-md border px-6 py-3 text-sm font-medium hover:bg-accent transition-colors"
          >
            {t('viewOnGitHub')}
          </a>
        </div>
      </div>
    </main>
  )
}
