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

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/app/home" replace />} />

      <Route path="/app/home" element={<Suspense fallback={<PageFallback />}><TradeHome /></Suspense>} />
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
