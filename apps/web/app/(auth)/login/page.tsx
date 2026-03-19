import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { SignInButtons } from '@/components/auth/sign-in-buttons'

interface LoginPageProps {
  searchParams: { callbackUrl?: string; error?: string }
}

const ERROR_MESSAGES: Record<string, string> = {
  OAuthAccountNotLinked: '该邮箱已使用另一种登录方式注册，请使用原登录方式。',
  OAuthCallbackError: 'OAuth 登录失败，请重试。',
  Default: '登录时发生错误，请重试。',
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const session = await auth()
  if (session) redirect(searchParams.callbackUrl ?? '/dashboard')

  const errorMsg = searchParams.error
    ? (ERROR_MESSAGES[searchParams.error] ?? ERROR_MESSAGES.Default)
    : null

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm space-y-6">
        {/* Logo / title */}
        <div className="text-center">
          <h1 className="text-3xl font-bold tracking-tight">ScholarSip</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            登录以开始追踪论文、获取每日推荐
          </p>
        </div>

        {/* Error banner */}
        {errorMsg && (
          <div className="rounded-md border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {errorMsg}
          </div>
        )}

        {/* OAuth buttons */}
        <SignInButtons callbackUrl={searchParams.callbackUrl ?? '/dashboard'} />

        <p className="text-center text-xs text-muted-foreground">
          登录即表示你同意我们的服务条款与隐私政策。
        </p>
      </div>
    </div>
  )
}
