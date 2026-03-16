import { redirect } from 'next/navigation'

// /papers is not a distinct page — redirect to the dashboard
export default function PapersPage() {
  redirect('/dashboard')
}
