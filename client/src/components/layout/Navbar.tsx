import React, { useState, useEffect, useRef } from 'react';
import {
  LayoutDashboard,
  Truck,
  Package,
  Store,
  FileText,
  Settings as SettingsIcon,
  LogOut,
  User as UserIcon,
  Shield,
  ChevronDown,
  MapPin,
  Clock,
  CheckCircle2,
  Bell,
  Check,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../utils/api';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ activeTab, setActiveTab }) => {
  const { user, logout, isAdmin, hasModuleAccess } = useAuth();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [currentTime, setCurrentTime] = useState<string>('');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [notificationCount, setNotificationCount] = useState(0);
  const [notificationActionBusy, setNotificationActionBusy] = useState(false);
  const [notificationError, setNotificationError] = useState('');
  const [headerSubtitle, setHeaderSubtitle] = useState('Sayre Hwy, Valencia City • San Fernando • Cabanglasan');
  const menuRef = useRef<HTMLDivElement>(null);

  const applyNotificationResponse = (response: { notifications?: any[]; unreadCount?: number }) => {
    setNotifications(response.notifications || []);
    setNotificationCount(response.unreadCount || 0);
  };

  const markAllNotificationsRead = async () => {
    setNotificationActionBusy(true);
    setNotificationError('');
    try {
      applyNotificationResponse(await apiRequest('/notifications/read-all', { method: 'POST', body: JSON.stringify({}) }));
    } catch (error: any) {
      setNotificationError(error.message || 'Could not mark notifications as read.');
    } finally {
      setNotificationActionBusy(false);
    }
  };

  const deleteNotification = async (notificationId: string) => {
    setNotificationActionBusy(true);
    setNotificationError('');
    try {
      applyNotificationResponse(await apiRequest(`/notifications/${encodeURIComponent(notificationId)}`, { method: 'DELETE' }));
    } catch (error: any) {
      setNotificationError(error.message || 'Could not delete this notification.');
    } finally {
      setNotificationActionBusy(false);
    }
  };

  const clearNotifications = async () => {
    if (!notifications.length || !window.confirm('Delete all notifications from your list?')) return;
    setNotificationActionBusy(true);
    setNotificationError('');
    try {
      applyNotificationResponse(await apiRequest('/notifications', { method: 'DELETE' }));
    } catch (error: any) {
      setNotificationError(error.message || 'Could not delete notifications.');
    } finally {
      setNotificationActionBusy(false);
    }
  };

  const hasSalesReportsModule =
    hasModuleAccess('sales-reports') || hasModuleAccess('sales-quota') || hasModuleAccess('sales-analytics');

  const canOpenModule = (moduleId: string) => {
    if (isAdmin) return true;
    if (moduleId === 'sales-reports') return hasSalesReportsModule;
    if (moduleId === 'dashboard' || moduleId === 'orders-delivery' || moduleId === 'inventory' || moduleId === 'stores-freezers') {
      return hasModuleAccess(moduleId);
    }
    return false;
  };

  const openNotification = async (item: any) => {
    const targetModule = item.module || 'dashboard';
    if (canOpenModule(targetModule)) {
      setActiveTab(targetModule);
    }
    setNotificationsOpen(false);
    if (!item.isRead) {
      try {
        applyNotificationResponse(await apiRequest(`/notifications/${encodeURIComponent(item.id)}/read`, { method: 'PATCH', body: JSON.stringify({}) }));
      } catch { /* Opening the linked module should still work if read state cannot be saved. */ }
    }
  };

  // Live Asia/Manila clock
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(
        new Intl.DateTimeFormat('en-PH', {
          timeZone: 'Asia/Manila',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        }).format(now)
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const refreshNotifications = async () => {
      try {
        const response = await apiRequest<{ notifications: any[]; unreadCount: number }>('/notifications');
        if (active) { setNotifications(response.notifications || []); setNotificationCount(response.unreadCount || 0); }
      } catch { /* Notification loading should not interrupt staff work. */ }
    };
    refreshNotifications();
    const interval = window.setInterval(refreshNotifications, 60000);
    return () => { active = false; window.clearInterval(interval); };
  }, [user]);

  // Load and subscribe to updated header subtitle/location
  useEffect(() => {
    let active = true;
    const loadHeader = async () => {
      try {
        const res = await apiRequest<{ headerSubtitle?: string }>('/settings/header');
        if (active && res && res.headerSubtitle) {
          setHeaderSubtitle(res.headerSubtitle);
        }
      } catch {
        // Fallback default retained
      }
    };
    loadHeader();

    const handleHeaderUpdate = () => {
      loadHeader();
    };
    window.addEventListener('dealership-settings-updated', handleHeaderUpdate);
    return () => {
      active = false;
      window.removeEventListener('dealership-settings-updated', handleHeaderUpdate);
    };
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowUserMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Primary navigation
  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'orders-delivery', label: 'Orders & Delivery', icon: Truck },
    { id: 'inventory', label: 'Inventory', icon: Package },
    { id: 'stores-freezers', label: 'Stores & Freezers', icon: Store },
    { id: 'sales-reports', label: 'Sales & Reports', icon: FileText },
  ];
  const visibleNavItems = isAdmin
    ? navItems
    : navItems.filter((item) => {
        if (item.id === 'sales-reports') {
          return hasModuleAccess('sales-reports') || hasModuleAccess('sales-quota') || hasModuleAccess('sales-analytics');
        }
        return hasModuleAccess(item.id as 'dashboard' | 'orders-delivery' | 'inventory' | 'stores-freezers');
      });

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-sm no-print">
      {/* ─── Ultra-Clean Top Status Bar ────────────────────────────────────────── */}
      <div className="bg-slate-900 text-slate-300 px-3 sm:px-6 lg:px-8 py-1.5 text-xs">
        <div className="max-w-screen-2xl mx-auto flex flex-col md:flex-row justify-between items-start md:items-center gap-1.5 md:gap-4">
          {/* Left: Location & Route Coverage (Editable by Admin) */}
          <div className="flex items-center gap-2 min-w-0 w-full md:w-auto">
            <span className="flex items-center gap-1.5 text-rose-400 font-bold tracking-wide uppercase text-[11px] shrink-0">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              Llano Selecta Dealer POS
            </span>
            <span className="text-slate-600 shrink-0">•</span>
            <span className="flex items-center gap-1 text-slate-300 text-[11px] min-w-0 truncate" title={headerSubtitle}>
              <MapPin className="w-3 h-3 text-rose-400 shrink-0" />
              <span className="truncate font-medium">{headerSubtitle}</span>
            </span>
          </div>

          {/* Right: Operational Status, Timezone & Live Manila Clock */}
          <div className="flex items-center justify-between md:justify-end w-full md:w-auto gap-3 text-[11px] pt-1 md:pt-0 border-t border-slate-800/80 md:border-t-0">
            <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Operational</span>
            </span>
            <span className="text-slate-600 hidden sm:inline">•</span>
            <span className="flex items-center gap-1.5 text-slate-400 font-mono">
              <Clock className="w-3 h-3 text-slate-500 shrink-0" />
              {currentTime ? `${currentTime} (PHT)` : 'Asia/Manila'}
            </span>
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase ${
              isAdmin
                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
            }`}>
              {isAdmin ? '🛡️ Admin' : '👤 Staff'}
            </span>
          </div>
        </div>
      </div>

      {/* ─── Main Navigation Bar ──────────────────────────────────────────────── */}
      <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2 h-16">
          {/* Brand Identity */}
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            aria-label="Go to Dashboard"
            className="flex shrink-0 items-center gap-2.5 cursor-pointer select-none group text-left"
          >
            <div className="relative flex h-12 w-14 items-center justify-center overflow-hidden rounded-xl bg-white group-hover:scale-105 transition-transform">
              <img src="/llano-selecta-logo.png" alt="Llano Selecta logo" className="h-full w-full object-contain" />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-slate-900 text-base tracking-tight leading-none group-hover:text-rose-700 transition-colors">
                  LLANO SELECTA
                </span>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold tracking-wider bg-rose-50 text-rose-700 border border-rose-200/80">
                  POS
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-slate-500 font-medium tracking-normal mt-0.5">
                Authorized Cold-Chain Dealership
              </p>
            </div>
          </button>

          {/* Primary Navigation Tabs */}
          <nav aria-label="Main modules" className="hidden xl:flex flex-1 max-w-4xl mx-6 items-center justify-evenly bg-slate-100/80 p-1 rounded-xl border border-slate-200/60 shadow-inner">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex shrink-0 items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all duration-150 ${
                    isActive
                      ? 'bg-white text-rose-700 shadow-sm border border-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 transition-colors ${isActive ? 'text-rose-600' : 'text-slate-400'}`} />
                  <span className="whitespace-nowrap">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Header Actions: Settings & Staff Menu */}
        <div className="flex shrink-0 items-center gap-1.5">
            <div className="relative">
              <button onClick={() => setNotificationsOpen(value => !value)} title="Notifications" className="relative rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 hover:bg-slate-50">
                <Bell className="h-4 w-4" />
                {notificationCount > 0 && <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-rose-600 px-1 text-center text-[10px] font-bold text-white">{notificationCount > 9 ? '9+' : notificationCount}</span>}
              </button>
              {notificationsOpen && <div className="absolute right-0 mt-2 w-[min(90vw,27rem)] max-h-[70vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl z-50">
                <div className="space-y-3 border-b px-4 py-3">
                  <div className="flex items-start justify-between gap-3"><div><h3 className="text-sm font-bold text-slate-800">Staff Notifications</h3><p className="text-xs text-slate-500">Incoming bookings, stock, deliveries, and collections</p></div><button onClick={() => setNotificationsOpen(false)} className="text-sm text-slate-500 hover:text-slate-800">Close</button></div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => void markAllNotificationsRead()} disabled={notificationActionBusy || notificationCount === 0} className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"><Check className="h-3.5 w-3.5" />Mark all read</button>
                    <button type="button" onClick={() => void clearNotifications()} disabled={notificationActionBusy || notifications.length === 0} className="flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"><Trash2 className="h-3.5 w-3.5" />Clear all</button>
                    <span className="ml-auto text-[11px] text-slate-500">{notificationCount} unread</span>
                  </div>
                  {notificationError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{notificationError}</p>}
                </div>
                {notifications.length ? notifications.map(item => <div key={item.id} className={`flex items-start gap-1 border-b px-2 py-2 last:border-0 ${item.isRead ? 'bg-white' : 'bg-blue-50/60'}`}>
                  <button type="button" onClick={() => void openNotification(item)} className="min-w-0 flex-1 rounded-lg px-2 py-1 text-left hover:bg-slate-50">
                    <div className="flex items-center gap-2"><span className={`h-2 w-2 shrink-0 rounded-full ${item.isRead ? 'bg-slate-300' : item.level === 'urgent' ? 'bg-rose-600' : item.level === 'warning' ? 'bg-amber-500' : 'bg-blue-500'}`} /><span className={`text-sm text-slate-800 ${item.isRead ? 'font-medium' : 'font-bold'}`}>{item.title}</span></div>
                    <p className="mt-1 pl-4 text-xs text-slate-600">{item.message}</p>
                    <p className="mt-1 pl-4 text-[10px] text-slate-400">{new Date(item.createdAt).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}</p>
                  </button>
                  <button type="button" onClick={() => void deleteNotification(item.id)} disabled={notificationActionBusy} title="Delete notification" aria-label={`Delete ${item.title} notification`} className="mt-1 rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"><Trash2 className="h-4 w-4" /></button>
                </div>) : <p className="px-4 py-8 text-center text-sm text-slate-400">No notifications right now.</p>}
              </div>}
            </div>
            {/* Settings Gear Button */}
            {isAdmin && <button
              onClick={() => setActiveTab('settings')}
              title="Dealership & System Settings"
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold border transition-all shadow-sm ${
                activeTab === 'settings'
                  ? 'bg-rose-50 text-rose-700 border-rose-300 shadow-rose-100'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <SettingsIcon className={`w-4 h-4 transition-transform duration-300 ${activeTab === 'settings' ? 'rotate-90 text-rose-600' : 'text-slate-500'}`} />
              <span className="hidden sm:inline text-xs">Settings</span>
            </button>}

            {/* User Profile Dropdown */}
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setShowUserMenu(!showUserMenu)}
                className={`flex items-center gap-2.5 p-1.5 pr-2.5 rounded-xl transition border ${
                  showUserMenu
                    ? 'bg-slate-100 border-slate-300'
                    : 'bg-white border-slate-200/80 hover:bg-slate-50'
                }`}
              >
                <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-slate-800 to-slate-700 text-white font-bold flex items-center justify-center text-xs shadow-sm">
                  {user?.name ? user.name.slice(0, 2).toUpperCase() : 'U'}
                </div>
                <div className="hidden sm:block text-left">
                  <div className="font-semibold text-slate-800 text-xs leading-tight truncate max-w-[120px]">
                    {user?.name || 'User'}
                  </div>
                  <div className="text-[10px] text-slate-500 capitalize">{user?.role || 'Staff'}</div>
                </div>
                <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${showUserMenu ? 'rotate-180' : ''}`} />
              </button>

              {/* Dropdown Menu Modal */}
              {showUserMenu && (
                <div className="absolute right-0 mt-2 w-60 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-4 py-2.5 border-b border-slate-100">
                    <p className="text-xs font-bold text-slate-800">{user?.name}</p>
                    <p className="text-[11px] text-slate-500 truncate">{user?.email}</p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        isAdmin ? 'bg-purple-50 text-purple-700 border border-purple-200' : 'bg-blue-50 text-blue-700 border border-blue-200'
                      }`}>
                        {user?.role} Access
                      </span>
                    </div>
                  </div>

                  {isAdmin && <div className="py-1">
                    <button
                      onClick={() => {
                        setShowUserMenu(false);
                        setActiveTab('settings');
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 text-left transition-colors"
                    >
                      <SettingsIcon className="w-4 h-4 text-slate-400" />
                      Dealership & Staff Settings
                    </button>
                  </div>}

                  <div className="border-t border-slate-100 pt-1">
                    <button
                      onClick={() => {
                        setShowUserMenu(false);
                        logout();
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 text-left transition-colors"
                    >
                      <LogOut className="w-4 h-4 text-rose-500" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ─── Mobile Secondary Nav Strip (Touch & Android Optimized) ──────────── */}
        <nav aria-label="Main modules" className="flex xl:hidden overflow-x-auto no-scrollbar py-2 gap-1.5 border-t border-slate-100 touch-pan-x -mx-2 px-2">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex shrink-0 min-w-[max-content] items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold active:scale-95 transition-all ${
                  isActive
                    ? 'bg-rose-600 text-white shadow-sm shadow-rose-200'
                    : 'text-slate-600 bg-slate-50 hover:bg-slate-100 border border-slate-200/60'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
};

export default Navbar;
