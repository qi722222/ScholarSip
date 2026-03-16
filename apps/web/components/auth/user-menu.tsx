'use client'

import { signOut } from 'next-auth/react'
import type { Session } from 'next-auth'
import { LogOut, User } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface UserMenuProps {
  session: Session
}

export function UserMenu({ session }: UserMenuProps) {
  const { user } = session

  return (
    <div className="flex items-center gap-3">
      {user.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={user.image}
          alt={user.name ?? 'User avatar'}
          className="h-8 w-8 rounded-full object-cover"
        />
      ) : (
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted">
          <User className="h-4 w-4" />
        </div>
      )}
      <span className="hidden text-sm font-medium sm:block">{user.name ?? user.email}</span>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => signOut({ callbackUrl: '/login' })}
        title="退出登录"
      >
        <LogOut className="h-4 w-4" />
      </Button>
    </div>
  )
}
