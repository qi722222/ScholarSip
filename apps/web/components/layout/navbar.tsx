import Link from 'next/link'
import { BookOpen, Plus, Sparkles, Settings, MapPin } from 'lucide-react'
import { auth } from '@/auth'
import { UserMenu } from '@/components/auth/user-menu'
import { Button } from '@/components/ui/button'

export async function Navbar() {
  const session = await auth()

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-14 items-center gap-4">
        {/* Brand */}
        <Link href="/dashboard" className="flex items-center gap-2 font-semibold">
          <BookOpen className="h-5 w-5" />
          <span>ScholarSip</span>
        </Link>

        {/* Nav links */}
        <nav className="flex flex-1 items-center gap-1">
          <Button variant="ghost" size="sm" asChild>
            <Link href="/dashboard">我的论文</Link>
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/recommend">
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              每日推荐
            </Link>
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/learning-path">
              <MapPin className="mr-1.5 h-3.5 w-3.5" />
              <span className="hidden md:inline">学习路径</span>
            </Link>
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <Link href="/settings/topics">
              <Settings className="mr-1.5 h-3.5 w-3.5" />
              <span className="hidden md:inline">关注领域</span>
            </Link>
          </Button>
        </nav>

        {/* Right side */}
        <div className="flex items-center gap-2">
          <Button size="sm" asChild>
            <Link href="/papers/add">
              <Plus className="mr-1.5 h-4 w-4" />
              <span className="hidden sm:inline">添加论文</span>
            </Link>
          </Button>
          {session && <UserMenu session={session} />}
        </div>
      </div>
    </header>
  )
}
