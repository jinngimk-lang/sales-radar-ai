import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'

const TradeHome = lazy(() => import('@/features/trade/TradeHome').then(m => ({ default:m.TradeHome })))

const CustomerDetailPage = lazy(() =>
  import('@/pages/CustomerDetailPage').then((module) => ({
    default: module.CustomerDetailPage,
  })),
)
const OpportunityDetailPage = lazy(() =>
  import('@/pages/OpportunityDetailPage').then((module) => ({
    default: module.OpportunityDetailPage,
  })),
)
const CompanyResearchWorkspacePage = lazy(() =>
  import('@/pages/CompanyResearchWorkspacePage').then((module) => ({
    default: module.CompanyResearchWorkspacePage,
  })),
)
function ToolEntry({tool}:{tool:string}) {
  const location=useLocation()
  const params=new URLSearchParams(location.search)
  params.set('tool',tool)
  return <Navigate to={'/app/home?'+params.toString()} replace/>
}

const GlobalDiscovery = lazy(() =>
  import('@/features/trade/GlobalDiscovery').then(m => ({ default: m.GlobalDiscovery })),
)

const TrialPage = lazy(() =>
  import('@/features/trade/TrialPage').then(m => ({ default: m.TrialPage })),
)

export default function App() {
  const { search, hash } = useLocation()
  const options = new URLSearchParams(search)
  // Preserve links to individual cards, invitations, projects and existing room tools.
  const global = !hash && !['view', 'tool', 'card', 'product'].some(k => options.has(k))
    && /^(en|pt|es|ja|fr)(-|$)/i.test(options.get('lang') || '')
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/app/home" replace />} />

      <Route path="/app/home" element={global ? <Navigate to={'/app/global' + search} replace /> : <Suspense fallback={<PageFallback />}><TradeHome /></Suspense>} />
      <Route path="/try/:language/:file" element={<Suspense fallback={<PageFallback />}><TrialPage /></Suspense>} />
      <Route path="/app/global" element={<Suspense fallback={<PageFallback />}><GlobalDiscovery /></Suspense>} />
      <Route path="/app">
        <Route index element={<Navigate to="/app/home" replace />} />
        <Route path="command" element={<ToolEntry tool="command" />} />
        <Route path="assistant" element={<ToolEntry tool="command" />} />
        <Route path="targets" element={<ToolEntry tool="targets" />} />
        <Route path="market" element={<ToolEntry tool="market" />} />
        <Route path="dashboard" element={<ToolEntry tool="market" />} />
        <Route path="communication" element={<ToolEntry tool="communication" />} />
        <Route path="intent" element={<ToolEntry tool="intent" />} />
        <Route path="discover" element={<ToolEntry tool="routes" />} />
        <Route path="account" element={<ToolEntry tool="account" />} />
        <Route path="revenue" element={<Navigate to="/app/market" replace />} />
        <Route element={<AppLayout />}>
        <Route
          path="opportunities/:id"
          element={
            <Suspense fallback={<PageFallback />}>
              <OpportunityDetailPage />
            </Suspense>
          }
        />
        <Route
          path="opportunities/:id/research"
          element={
            <Suspense fallback={<PageFallback />}>
              <CompanyResearchWorkspacePage />
            </Suspense>
          }
        />
        <Route
          path="customer/:id"
          element={
            <Suspense fallback={<PageFallback />}>
              <CustomerDetailPage />
            </Suspense>
          }
        />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/app/home" replace />} />
    </Routes>
  )
}

function PageFallback() {
  return (
    <div className="flex h-full items-center justify-center bg-ink-50">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
    </div>
  )
}
