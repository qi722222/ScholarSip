import Link from 'next/link'

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24">
      <div className="max-w-2xl text-center">
        <h1 className="mb-4 text-4xl font-bold tracking-tight">PaperTrail</h1>
        <p className="mb-8 text-lg text-muted-foreground">
          个人论文管理工具，支持论文记录、分类、笔记，以及每日推荐
        </p>
        <div className="flex gap-4 justify-center">
          <Link
            href="/dashboard"
            className="rounded-md bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90 transition-opacity"
          >
            开始使用
          </Link>
          <a
            href="https://github.com"
            className="rounded-md border px-6 py-3 text-sm font-medium hover:bg-accent transition-colors"
          >
            GitHub
          </a>
        </div>
      </div>
    </main>
  )
}
