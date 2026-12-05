import React from 'react'
import { useAuth } from './context/AuthContext'
import { ToastProvider } from './components/common/Toast'
import Navbar from './components/layout/Navbar'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import OrdersDelivery, { type OrdersDeliveryTab } from './pages/OrdersDelivery'
import Inventory from './pages/Inventory'
import StoresFreezers from './pages/StoresFreezers'
import SalesReports, { type SalesReportsTab } from './pages/SalesReports'
import Settings from './pages/Settings'

export type ActiveTab = 'dashboard' | 'orders-delivery' | 'inventory' | 'stores-freezers' | 'sales-reports' | 'settings'

function AppContent() {
  const { user, isLoading: loading, idleWarningSeconds, resetInactivityTimer, logout, hasModuleAccess } = useAuth()
  const [activeTab, setActiveTab] = React.useState<string>('dashboard')
  const [ordersSubTab, setOrdersSubTab] = React.useState<OrdersDeliveryTab>('bookings')
  const [salesReportsSubTab, setSalesReportsSubTab] = React.useState<SalesReportsTab>('receipts')

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-blue-600 border-t-transparent mx-auto mb-4" />
          <p className="text-gray-600 font-medium">Loading Llano Selecta Dealer POS...</p>
        </div>
      </div>
    )
  }

  if (!user) return <Login />

  const isAdmin = user.role === 'Admin'
  const canDashboard = isAdmin || hasModuleAccess('dashboard')
  const canOrdersDelivery = isAdmin || hasModuleAccess('orders-delivery')
  const canInventory = isAdmin || hasModuleAccess('inventory')
  const canStoresFreezers = isAdmin || hasModuleAccess('stores-freezers')
  const canSalesReports =
    isAdmin || hasModuleAccess('sales-reports') || hasModuleAccess('sales-quota') || hasModuleAccess('sales-analytics')

  const allowedTabs = [
    ...(canDashboard ? ['dashboard'] : []),
    ...(canOrdersDelivery ? ['orders-delivery'] : []),
    ...(canInventory ? ['inventory'] : []),
    ...(canStoresFreezers ? ['stores-freezers'] : []),
    ...(canSalesReports ? ['sales-reports'] : []),
    ...(isAdmin ? ['settings'] : []),
  ]
  const displayedTab = allowedTabs.includes(activeTab) ? activeTab : (allowedTabs[0] || 'no-access')

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar activeTab={displayedTab} setActiveTab={setActiveTab} />
      {idleWarningSeconds !== null && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Session Timeout Warning</h3>
            <p className="text-sm text-slate-600">
              You have been inactive. For security, you will be automatically logged out in{' '}
              <strong className="text-rose-600">{idleWarningSeconds}s</strong>.
            </p>
            <div className="flex justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => logout()}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                Sign Out Now
              </button>
              <button
                type="button"
                onClick={resetInactivityTimer}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition"
              >
                Stay Signed In
              </button>
            </div>
          </div>
        </div>
      )}
      <main className="max-w-screen-2xl mx-auto px-4 py-6">
        {displayedTab === 'no-access' && (
          <div className="bg-white border border-rose-200 rounded-2xl p-8 text-center max-w-lg mx-auto mt-10 shadow-sm">
            <h2 className="text-lg font-bold text-slate-800">Module Access Stopped</h2>
            <p className="text-sm text-slate-600 mt-2">
              Your account currently has no enabled modules. Please contact the Dealer Admin to grant access to the modules you need.
            </p>
          </div>
        )}
        {displayedTab === 'dashboard' && canDashboard && <Dashboard setActiveTab={setActiveTab} setOrdersSubTab={setOrdersSubTab} setSalesReportsSubTab={setSalesReportsSubTab} />}
        {displayedTab === 'orders-delivery' && canOrdersDelivery && <OrdersDelivery activeSubTab={ordersSubTab} setActiveSubTab={setOrdersSubTab} onOpenReconciliation={(isAdmin || hasModuleAccess('sales-reports')) ? () => { setSalesReportsSubTab('collection'); setActiveTab('sales-reports') } : undefined} />}
        {displayedTab === 'inventory' && canInventory && <Inventory />}
        {displayedTab === 'stores-freezers' && canStoresFreezers && <StoresFreezers />}
        {displayedTab === 'sales-reports' && canSalesReports && <SalesReports activeTab={salesReportsSubTab} setActiveTab={setSalesReportsSubTab} />}
        {displayedTab === 'settings' && isAdmin && <Settings />}
      </main>
    </div>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <AppContent />
    </ToastProvider>
  )
}
