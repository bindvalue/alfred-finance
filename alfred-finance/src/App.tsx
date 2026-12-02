import { useState } from 'react'
import { FinanceProvider } from '@/context/FinanceContext'
import { AuthGate } from '@/context/AuthContext'
import { Container, MobileNav, Sidebar, SyncBanner, type ModuleId } from '@/components/layout/Layout'
import { PageTransition } from '@/components/layout/PageTransition'
import { Overview } from '@/modules/overview/Overview'
import { Transactions } from '@/modules/transactions/Transactions'
import { Reserves } from '@/modules/reserves/Reserves'
import { Investments } from '@/modules/investments/Investments'
import { ProfileModule } from '@/modules/profile/ProfileModule'
import { Advisor } from '@/modules/advisor/Advisor'
import { WishSimulator } from '@/modules/wish-simulator/WishSimulator'
import { OpenFinance } from '@/modules/open-finance/OpenFinance'

export default function App() {
  return <AuthGate>{(repo) => <FinanceProvider repo={repo}><Shell /></FinanceProvider>}</AuthGate>
}

function Shell() {
  const [active, setActive] = useState<ModuleId>('overview')
  return (
    <>
      <SyncBanner />
      <div className="flex min-h-screen">
        <Sidebar active={active} onNavigate={setActive} />
        <Container>
          <PageTransition pageKey={active} render={(k) => (
            <>
              {k === 'overview' && <Overview onNavigate={setActive} />}
              {k === 'transactions' && <Transactions />}
              {k === 'reserves' && <Reserves />}
              {k === 'investments' && <Investments />}
              {k === 'profile' && <ProfileModule />}
              {k === 'advisor' && <Advisor />}
              {k === 'wish' && <WishSimulator />}
              {k === 'open-finance' && <OpenFinance />}
            </>
          )} />
        </Container>
        <MobileNav active={active} onNavigate={setActive} />
      </div>
    </>
  )
}
