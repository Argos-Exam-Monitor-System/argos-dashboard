import { useEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { TopBar } from '@/components/organisms/TopBar'
import { entryCodeStore } from '@/features/auth/entryCodes'
import '@/layouts/MainLayout.css'

export function MainLayout({ subject }: { subject?: string }) {
  const { pathname } = useLocation()
  const previousPath = useRef(pathname)
  const mainRef = useRef<HTMLElement>(null)
  const [sessionCodes] = useState(() => entryCodeStore(subject))

  useEffect(() => {
    if (previousPath.current !== pathname && previousPath.current !== '/') {
      mainRef.current?.focus()
    }
    previousPath.current = pathname
  }, [pathname])

  return (
    <>
      <TopBar />
      <main ref={mainRef} tabIndex={-1}>
        <Outlet context={sessionCodes} />
      </main>
    </>
  )
}
