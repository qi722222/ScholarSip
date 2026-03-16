import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { auth } from '@/auth'
import { AppShell } from '@/components/layout/app-shell'
import { AddPaperForm } from '@/components/papers/add-paper-form'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default async function AddPaperPage() {
  const session = await auth()
  if (!session) redirect('/login')

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl space-y-4">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/dashboard">
            <ChevronLeft className="mr-1 h-4 w-4" />
            返回文库
          </Link>
        </Button>

        <Card>
          <CardHeader>
            <CardTitle>添加论文</CardTitle>
          </CardHeader>
          <CardContent>
            <AddPaperForm />
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}
