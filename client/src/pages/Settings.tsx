import React, { useState, useEffect, useCallback } from 'react';
import {
  Store,
  Users,
  Shield,
  History,
  Save,
  Plus,
  Key,
  CheckCircle,
  AlertCircle,
  Package,
  Image as ImageIcon,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/common/Toast';
import { apiRequest } from '../utils/api';
import { formatDateTime } from '../utils/formatters';
import {
  DEFAULT_STAFF_MODULES,
  MODULE_DEFINITIONS,
  type ModuleKey,
  resolveUserModules,
} from '../utils/permissions';

type SettingsSection = 'profile' | 'login' | 'products' | 'staff' | 'audit';

type LoginPageSlide = { imageUrl: string; headline: string; description: string };
type LoginPageConfig = {
  brandName: string;
  welcomeTitle: string;
  welcomeSubtitle: string;
  logoUrl: string;
  logoIcon: string;
  emailLabel: string;
  emailPlaceholder: string;
  passwordLabel: string;
  passwordPlaceholder: string;
  loginButtonText: string;
  rememberMeText: string;
  forgotPasswordText: string;
  badgeHeadline: string;
  badgeDescription: string;
  themeStyle: string;
  showSocialButtons: boolean;
  socialGoogleText: string;
  socialAppleText: string;
  footerText: string;
  copyrightText?: string;
  footerAddress?: string;
  footerSubtext?: string;
  registerText: string;
  registerUrl: string;
  slides: LoginPageSlide[];
};

const defaultLoginPage: LoginPageConfig = {
  brandName: 'Llano Selecta',
  welcomeTitle: 'Welcome Back to Llano Selecta',
  welcomeSubtitle: 'Sign in to continue to your dealer dashboard',
  logoUrl: '',
  logoIcon: 'home',
  emailLabel: 'Username or Email',
  emailPlaceholder: 'Enter your username or email',
  passwordLabel: 'Password',
  passwordPlaceholder: 'Enter your password here',
  loginButtonText: 'Login',
  rememberMeText: 'Remember me',
  forgotPasswordText: 'Forgot Password?',
  badgeHeadline: 'Cold Chain. Reliable Delivery.',
  badgeDescription: 'Manage inventory, orders, routes, and freezer assets in one place.',
  themeStyle: 'modern-glass',
  showSocialButtons: false,
  socialGoogleText: 'Continue with Google',
  socialAppleText: 'Continue with Apple',
  footerText: "Don't have an account?",
  copyrightText: '© 2026 Llano Selecta',
  footerAddress: 'Sayre Hwy, Valencia City, Bukidnon',
  footerSubtext: '',
  registerText: 'Register',
  registerUrl: '#register',
  slides: [
    {
      imageUrl: '',
      headline: 'Cold Chain. Reliable Delivery.',
      description: 'Manage inventory, orders, routes, and freezer assets in one place.',
    },
    {
      imageUrl: '',
      headline: 'Llano Selecta Dealer & Cold Chain',
      description: 'Reliable cold-chain ice cream distribution across Valencia, Cabanglasan, and San Fernando.',
    },
    {
      imageUrl: '',
      headline: 'Flawless Real-Time Inventory & Freezers',
      description: 'Track stock, route deliveries, invoices, and freezer assets from one dashboard.',
    },
  ],
};

function resolveLoginAssetPreview(url?: string): string {
  if (!url) return '';
  if (url.startsWith('/') || /^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
  return `/uploads/${url}`;
}

export default function Settings() {
  const { user, isAdmin } = useAuth();
  const { showToast } = useToast();
  const [activeSection, setActiveSection] = useState<SettingsSection>('profile');

  // Dealership Settings State
  const [settings, setSettings] = useState<{ [key: string]: any }>({
    dealerName: 'Llano Selecta Dealer',
    headerSubtitle: 'Sayre Hwy, Valencia City • San Fernando • Cabanglasan',
    address: 'Sayre Highway, Poblacion, Valencia City, Bukidnon',
    contactNumber: '0917-555-4321 / (088) 828-5555',
    receiptHeader: 'LLANO ICE CREAM DEALERSHIP - VALENCIA CITY',
    defaultQuotaTarget: 1000000,
    freezerTotalFee: 10000,
    freezerProductAllocation: 9000,
    freezerProcessingFee: 1000,
    allowNegativeStock: false,
  });
  const [loadingSettings, setLoadingSettings] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [loginPage, setLoginPage] = useState<LoginPageConfig>(defaultLoginPage);
  const [savingLoginPage, setSavingLoginPage] = useState(false);
  const [uploadingLoginAsset, setUploadingLoginAsset] = useState<string | null>(null);

  // Products State
  const [products, setProducts] = useState<any[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState('ALL');
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [flavors, setFlavors] = useState<{ id: string; name: string; category: string }[]>([]);
  const [loadingFlavors, setLoadingFlavors] = useState(false);
  const [showFlavorModal, setShowFlavorModal] = useState(false);
  const [flavorForm, setFlavorForm] = useState({ name: '', category: '' });
  const [savingFlavor, setSavingFlavor] = useState(false);
  const [productForm, setProductForm] = useState({
    name: '',
    sku: '',
    category: 'CORNETTO',
    newCategory: '',
    flavor: '',
    newFlavor: '',
    dealerPrice: 0,
    sellingPrice: 0,
    srp: 0,
    unit: 'Pieces',
  });

  // Staff State
  const [staffList, setStaffList] = useState<any[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [showStaffModal, setShowStaffModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState<any | null>(null);
  const [editingStaff, setEditingStaff] = useState<any | null>(null);
  const [staffForm, setStaffForm] = useState({
    username: '',
    name: '',
    email: '',
    role: 'Staff',
    password: '',
    status: 'Active',
    permissions: [...DEFAULT_STAFF_MODULES] as ModuleKey[],
  });
  const [permissionsModalUser, setPermissionsModalUser] = useState<any | null>(null);
  const [permissionsDraft, setPermissionsDraft] = useState<ModuleKey[]>([]);
  const [savingPermissions, setSavingPermissions] = useState(false);
  const [newPassword, setNewPassword] = useState('');

  // Audit Log State
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(false);

  // Load Settings
  const loadSettings = useCallback(async () => {
    setLoadingSettings(true);
    try {
      const data = await apiRequest<any>('/settings');
      if (data && typeof data === 'object') {
        setSettings((prev) => ({ ...prev, ...data }));
      }
    } catch {
      // Default to seeded values if error
    } finally {
      setLoadingSettings(false);
    }
  }, []);

  const loadLoginPage = useCallback(async () => {
    try {
      const data = await apiRequest<Partial<LoginPageConfig>>('/settings/login-page');
      setLoginPage({
        ...defaultLoginPage,
        ...data,
        logoUrl: data.logoUrl ?? '',
        slides: defaultLoginPage.slides.map((slide, index) => ({
          ...slide,
          ...(data.slides?.[index] || {}),
          imageUrl: data.slides?.[index]?.imageUrl ?? '',
        })),
      });
    } catch (err: any) {
      showToast(err.message || 'Could not load login page content', 'error');
    }
  }, [showToast]);

  // Load Products & Categories
  const loadProducts = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const [data, cats] = await Promise.all([
        apiRequest<any>('/products'),
        apiRequest<string[]>('/products/categories').catch(() => [] as string[]),
      ]);
      setProducts(Array.isArray(data) ? data : data.products || []);
      if (Array.isArray(cats) && cats.length > 0) {
        setCustomCategories(prev => [...new Set([...prev, ...cats])]);
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to load products', 'error');
    } finally {
      setLoadingProducts(false);
    }
  }, [showToast]);

  // Load Flavors
  const loadFlavors = useCallback(async () => {
    setLoadingFlavors(true);
    try {
      const data = await apiRequest<{ id: string; name: string; category: string }[]>('/products/flavors');
      setFlavors(Array.isArray(data) ? data : []);
    } catch {
      // Non-critical — flavors are optional enhancement
    } finally {
      setLoadingFlavors(false);
    }
  }, []);

  // Load Staff
  const loadStaff = useCallback(async () => {
    setLoadingStaff(true);
    try {
      const data = await apiRequest<any>('/users');
      setStaffList(Array.isArray(data) ? data : data.users || []);
    } catch (err: any) {
      showToast(err.message || 'Failed to load staff list', 'error');
    } finally {
      setLoadingStaff(false);
    }
  }, [showToast]);

  // Load Audit Logs
  const loadAuditLogs = useCallback(async () => {
    setLoadingAudit(true);
    try {
      const data = await apiRequest<any>('/settings/audit-logs');
      setAuditLogs(Array.isArray(data) ? data : data.entries || []);
    } catch {
      // ignore
    } finally {
      setLoadingAudit(false);
    }
  }, []);

  useEffect(() => {
    if (activeSection === 'profile') {
      loadSettings();
    } else if (activeSection === 'login') {
      loadLoginPage();
    } else if (activeSection === 'products') {
      loadProducts();
      loadFlavors();
    } else if (activeSection === 'staff') {
      loadStaff();
    } else if (activeSection === 'audit') {
      loadAuditLogs();
    }
  }, [activeSection, loadSettings, loadLoginPage, loadProducts, loadFlavors, loadStaff, loadAuditLogs]);

  // Save Settings handler
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      showToast('Admin privilege required to update settings', 'warning');
      return;
    }
    setSavingSettings(true);
    try {
      await apiRequest('/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      window.dispatchEvent(new Event('dealership-settings-updated'));
      showToast('Settings saved successfully!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to save settings', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveLoginPage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSavingLoginPage(true);
    try {
      const saved = await apiRequest<LoginPageConfig>('/settings/login-page', {
        method: 'PUT',
        body: JSON.stringify(loginPage),
      });
      setLoginPage(saved);
      showToast('Login page updated', 'success');
    } catch (err: any) {
      showToast(err.message || 'Could not save login page', 'error');
    } finally {
      setSavingLoginPage(false);
    }
  };

  const uploadLoginAsset = async (file: File, target: 'logo' | number) => {
    setUploadingLoginAsset(String(target));
    try {
      const body = new FormData();
      body.append('file', file);
      const result = await apiRequest<{ imageUrl: string }>('/settings/login-page/upload', { method: 'POST', body });
      const updatedLoginPage = target === 'logo'
        ? { ...loginPage, logoUrl: result.imageUrl }
        : { ...loginPage, slides: loginPage.slides.map((slide, index) => index === target ? { ...slide, imageUrl: result.imageUrl } : slide) };
      setLoginPage(updatedLoginPage);
      const saved = await apiRequest<LoginPageConfig>('/settings/login-page', {
        method: 'PUT',
        body: JSON.stringify(updatedLoginPage),
      });
      setLoginPage(saved);
      showToast(target === 'logo' ? 'Logo uploaded and published.' : 'Login photo replaced and published.', 'success');
    } catch (err: any) {
      showToast(err.message || 'Image upload failed', 'error');
    } finally {
      setUploadingLoginAsset(null);
    }
  };

  const removeLoginAsset = async (target: 'logo' | number) => {
    setUploadingLoginAsset(String(target));
    try {
      const updatedLoginPage = target === 'logo'
        ? { ...loginPage, logoUrl: '' }
        : { ...loginPage, slides: loginPage.slides.map((slide, index) => index === target ? { ...slide, imageUrl: '' } : slide) };
      setLoginPage(updatedLoginPage);
      const saved = await apiRequest<LoginPageConfig>('/settings/login-page', {
        method: 'PUT',
        body: JSON.stringify(updatedLoginPage),
      });
      setLoginPage(saved);
      showToast(target === 'logo' ? 'Logo removed.' : 'Login photo removed.', 'success');
    } catch (err: any) {
      showToast(err.message || 'Could not remove image', 'error');
    } finally {
      setUploadingLoginAsset(null);
    }
  };

  // Save Product handler
  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      showToast('Admin privilege required', 'warning');
      return;
    }
    try {
      const { newFlavor, newCategory, ...catalogFields } = productForm;
      const resolvedCategory = productForm.category === '__new__'
        ? newCategory.trim().toUpperCase()
        : productForm.category.trim();
      if (!resolvedCategory) {
        showToast('Please enter a category name', 'error');
        return;
      }
      const resolvedFlavor = productForm.flavor === '__new__'
        ? newFlavor.trim()
        : productForm.flavor.trim();
      if (productForm.flavor === '__new__' && !resolvedFlavor) {
        showToast('Enter the new product flavor or variant', 'error');
        return;
      }
      const productData = {
        ...catalogFields,
        category: resolvedCategory,
        flavor: resolvedFlavor,
      };
      if (editingProduct) {
        await apiRequest(`/products/${editingProduct.id}`, {
          method: 'PUT',
          body: JSON.stringify(productData),
        });
        showToast('Product updated successfully', 'success');
      } else {
        await apiRequest('/products', {
          method: 'POST',
          body: JSON.stringify(productData),
        });
        showToast('Product added to catalog choices successfully', 'success');
      }
      setCustomCategories(prev => [...new Set([...prev, resolvedCategory])]);
      setShowProductModal(false);
      setEditingProduct(null);
      await loadProducts();
      await loadFlavors();
      window.dispatchEvent(new Event('llano:catalog-updated'));
    } catch (err: any) {
      showToast(err.message || 'Failed to save product', 'error');
    }
  };

  const allProductCategories = [...new Set([
    ...products.map(p => p.category).filter(Boolean),
    ...customCategories,
  ])].sort();

  const filteredCatalogProducts = products.filter(prod => {
    if (productCategoryFilter !== 'ALL' && prod.category !== productCategoryFilter) return false;
    if (productSearch.trim()) {
      const q = productSearch.toLowerCase();
      return (
        String(prod.name || '').toLowerCase().includes(q)
        || String(prod.sku || prod.id || '').toLowerCase().includes(q)
        || String(prod.category || '').toLowerCase().includes(q)
        || String(prod.flavor || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Save Staff handler
  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      showToast('Admin privilege required', 'warning');
      return;
    }
    try {
      await apiRequest(editingStaff ? `/users/${editingStaff.id}` : '/users', {
        method: editingStaff ? 'PUT' : 'POST',
        body: JSON.stringify({
          ...staffForm,
          password: staffForm.password.trim() || undefined,
          permissions: staffForm.role === 'Staff' ? staffForm.permissions : undefined,
        }),
      });
      showToast(editingStaff ? 'User account updated' : 'User account added', 'success');
      setShowStaffModal(false);
      setEditingStaff(null);
      setStaffForm({
        username: '',
        name: '',
        email: '',
        role: 'Staff',
        password: '',
        status: 'Active',
        permissions: [...DEFAULT_STAFF_MODULES],
      });
      loadStaff();
    } catch (err: any) {
      showToast(err.message || 'Failed to add staff', 'error');
    }
  };

  const openModuleAccessModal = (member: any) => {
    setPermissionsModalUser(member);
    setPermissionsDraft(resolveUserModules(member));
  };

  const toggleDraftModule = (key: ModuleKey) => {
    setPermissionsDraft((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  };

  const handleSaveModuleAccess = async () => {
    if (!permissionsModalUser || !isAdmin) return;
    setSavingPermissions(true);
    try {
      await apiRequest(`/users/${permissionsModalUser.id}`, {
        method: 'PUT',
        body: JSON.stringify({ permissions: permissionsDraft }),
      });
      showToast(`Module access updated for ${permissionsModalUser.name}`, 'success');
      setPermissionsModalUser(null);
      loadStaff();
    } catch (err: any) {
      showToast(err.message || 'Unable to update module access', 'error');
    } finally {
      setSavingPermissions(false);
    }
  };

  // Change Password handler
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaff || !newPassword.trim()) return;
    try {
      await apiRequest(`/users/${selectedStaff.id}`, {
        method: 'PUT',
        body: JSON.stringify({ password: newPassword.trim() }),
      });
      showToast(`Password updated for ${selectedStaff.name}`, 'success');
      setShowPasswordModal(false);
      setNewPassword('');
      setSelectedStaff(null);
    } catch (err: any) {
      showToast(err.message || 'Failed to change password', 'error');
    }
  };

  const setStaffAccess = async (member: any) => {
    try {
      const status = member.status === 'Active' ? 'Inactive' : 'Active';
      await apiRequest(`/users/${member.id}`, { method: 'PUT', body: JSON.stringify({ status }) });
      showToast(status === 'Active' ? 'Account access allowed' : 'Account access stopped', 'success');
      loadStaff();
    } catch (err: any) {
      showToast(err.message || 'Unable to change account access', 'error');
    }
  };

  const deleteStaff = async (member: any) => {
    if (!window.confirm(`Delete the account for ${member.name}?`)) return;
    try {
      await apiRequest(`/users/${member.id}`, { method: 'DELETE' });
      showToast('User account deleted', 'success');
      loadStaff();
    } catch (err: any) {
      showToast(err.message || 'Unable to delete account', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 tracking-tight">System & Dealership Settings</h1>
          <p className="text-sm text-slate-500 mt-1">
            Configure dealership profile, staff accounts, and product catalog
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`px-3 py-1 rounded-full text-xs font-semibold ${isAdmin ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700'}`}>
            Role: {user?.role || 'Staff'}
          </span>
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Sidebar Nav (Responsive & Touch-Friendly on Android) */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-2 sm:p-3 flex lg:flex-col overflow-x-auto no-scrollbar gap-1.5 h-fit touch-pan-x">
          <button
            onClick={() => setActiveSection('profile')}
            className={`shrink-0 min-w-[max-content] lg:w-full flex items-center gap-2.5 px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-xl text-xs sm:text-sm font-semibold transition ${
              activeSection === 'profile'
                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Store className="w-4 h-4 text-rose-600" />
            Dealership Profile
          </button>

          {isAdmin && (
            <button
              onClick={() => setActiveSection('login')}
              className={`shrink-0 min-w-[max-content] lg:w-full flex items-center gap-2.5 px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-xl text-xs sm:text-sm font-semibold transition ${
                activeSection === 'login'
                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <ImageIcon className="w-4 h-4 text-rose-600" />
              Login Page
            </button>
          )}

          <button
            onClick={() => setActiveSection('products')}
            className={`shrink-0 min-w-[max-content] lg:w-full flex items-center gap-2.5 px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-xl text-xs sm:text-sm font-semibold transition ${
              activeSection === 'products'
                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Package className="w-4 h-4 text-amber-600" />
            Product Catalog
          </button>

          <button
            onClick={() => setActiveSection('staff')}
            className={`shrink-0 min-w-[max-content] lg:w-full flex items-center gap-2.5 px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-xl text-xs sm:text-sm font-semibold transition ${
              activeSection === 'staff'
                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Users className="w-4 h-4 text-emerald-600" />
            Staff Accounts
          </button>

          {isAdmin && (
            <button
              onClick={() => setActiveSection('audit')}
              className={`shrink-0 min-w-[max-content] lg:w-full flex items-center gap-2.5 px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-xl text-xs sm:text-sm font-semibold transition ${
                activeSection === 'audit'
                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <History className="w-4 h-4 text-purple-600" />
              Audit Logs
            </button>
          )}
        </div>

        {/* Section Content */}
        <div className="lg:col-span-3">
          {/* PROFILE SECTION */}
          {activeSection === 'profile' && (
            <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
              <div className="flex items-center justify-between border-b pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-800">Dealership Information</h2>
                  <p className="text-xs text-slate-500">Official business profile appearing on invoices, receipts, and order sheets</p>
                </div>
                {isAdmin && (
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="flex items-center gap-2 px-4 py-2 bg-rose-600 text-white rounded-xl text-sm font-semibold hover:bg-rose-700 transition disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    {savingSettings ? 'Saving...' : 'Save Changes'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Dealership Name</label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={settings.dealerName || ''}
                    onChange={(e) => setSettings({ ...settings, dealerName: e.target.value })}
                    className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Contact Numbers</label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={settings.contactNumber || ''}
                    onChange={(e) => setSettings({ ...settings, contactNumber: e.target.value })}
                    className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Official Address / Sayre Highway Location</label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={settings.address || ''}
                    onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                    className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Receipt Printed Header Banner</label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={settings.receiptHeader || ''}
                    onChange={(e) => setSettings({ ...settings, receiptHeader: e.target.value })}
                    className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Header Subtitle / Branches Location
                  </label>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={settings.headerSubtitle || ''}
                    onChange={(e) => setSettings({ ...settings, headerSubtitle: e.target.value })}
                    placeholder="Sayre Hwy, Valencia City • San Fernando • Cabanglasan"
                    className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Updates the prominent branch coverage text displayed on the top navigation header bar.
                  </p>
                </div>
              </div>

              <div className="border-t pt-4">
                <h3 className="text-sm font-bold text-slate-800 mb-3">Freezer Deployment Program Settings</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Total Package Fee (₱)</label>
                    <input
                      type="number"
                      disabled={!isAdmin}
                      value={settings.freezerTotalFee || 10000}
                      onChange={(e) => setSettings({ ...settings, freezerTotalFee: parseFloat(e.target.value) || 0 })}
                      className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Product Allocation (₱)</label>
                    <input
                      type="number"
                      disabled={!isAdmin}
                      value={settings.freezerProductAllocation || 9000}
                      onChange={(e) => setSettings({ ...settings, freezerProductAllocation: parseFloat(e.target.value) || 0 })}
                      className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Processing Fee (₱)</label>
                    <input
                      type="number"
                      disabled={!isAdmin}
                      value={settings.freezerProcessingFee || 1000}
                      onChange={(e) => setSettings({ ...settings, freezerProcessingFee: parseFloat(e.target.value) || 0 })}
                      className="w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                  </div>
                </div>
              </div>
            </form>
          )}

          {activeSection === 'login' && isAdmin && (
            <form onSubmit={handleSaveLoginPage} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-800">Sign-in page branding</h2>
                  <p className="text-xs text-slate-500 mt-1">Change the logo, welcome text, and up to three rotating background photos.</p>
                </div>
                <button
                  type="submit"
                  disabled={savingLoginPage || uploadingLoginAsset !== null}
                  className="flex shrink-0 items-center justify-center gap-2 px-4 py-2 bg-rose-600 text-white rounded-xl text-sm font-semibold hover:bg-rose-700 transition disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {savingLoginPage ? 'Saving...' : 'Save Login Page'}
                </button>
              </div>

              {/* BRANDING & LOGO */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2 flex flex-col sm:flex-row sm:items-center gap-4 rounded-xl border border-slate-200 p-4 bg-slate-50/50">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-950 text-white shadow-md">
                    {loginPage.logoUrl ? (
                      <img src={resolveLoginAssetPreview(loginPage.logoUrl)} alt="Logo preview" className="h-full w-full object-contain p-1" />
                    ) : (
                      <span className="font-serif italic text-lg font-bold">
                        {loginPage.brandName.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-800">Brand Logo / Pill Icon</p>
                    <p className="text-xs text-slate-500 mt-0.5">Upload a transparent PNG, JPEG, or WebP logo (up to 8 MB) for the login card pill.</p>
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-sm">
                        <Upload className="h-3.5 w-3.5" />
                        {uploadingLoginAsset === 'logo' ? 'Uploading...' : loginPage.logoUrl ? 'Replace logo' : 'Upload logo'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="sr-only"
                          disabled={uploadingLoginAsset !== null}
                          onChange={(event) => {
                            const file = event.currentTarget.files?.[0];
                            if (file) void uploadLoginAsset(file, 'logo');
                            event.currentTarget.value = '';
                          }}
                        />
                      </label>
                      {loginPage.logoUrl && (
                        <button
                          type="button"
                          disabled={uploadingLoginAsset !== null}
                          onClick={() => void removeLoginAsset('logo')}
                          className="text-xs font-medium text-rose-700 hover:underline disabled:opacity-50"
                        >
                          Remove logo
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Brand Name</label>
                  <input
                    maxLength={80}
                    value={loginPage.brandName}
                    onChange={(event) => setLoginPage({ ...loginPage, brandName: event.target.value })}
                    className="w-full border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                    placeholder="e.g. Serenique or Llano Selecta Dealer"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Welcome Heading (Large Serif)</label>
                  <input
                    maxLength={100}
                    value={loginPage.welcomeTitle}
                    onChange={(event) => setLoginPage({ ...loginPage, welcomeTitle: event.target.value })}
                    className="w-full border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 font-serif"
                    placeholder="e.g. Welcome Back to Serenique"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Welcome Subheading</label>
                  <input
                    maxLength={180}
                    value={loginPage.welcomeSubtitle}
                    onChange={(event) => setLoginPage({ ...loginPage, welcomeSubtitle: event.target.value })}
                    className="w-full border rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                    placeholder="e.g. Sign in your account"
                  />
                </div>
              </div>

              {/* FOOTER BRANDING */}
              <div className="border-t pt-5 space-y-4">
                <div className="pt-2">
                  <h3 className="text-sm font-bold text-slate-800 mb-1">Login Homepage Footer Details</h3>
                  <p className="text-xs text-slate-500 mb-3">
                    Customize the copyright and address shown at the bottom of the sign-in homepage.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Footer Copyright Text
                      </label>
                      <input
                        value={loginPage.copyrightText ?? '© 2026 Llano Selecta'}
                        onChange={(e) => setLoginPage({ ...loginPage, copyrightText: e.target.value })}
                        className="w-full border rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-rose-500"
                        placeholder="e.g. © 2026 Llano Selecta"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Footer Address / Location
                      </label>
                      <input
                        value={loginPage.footerAddress ?? 'Sayre Hwy, Valencia City, Bukidnon'}
                        onChange={(e) => setLoginPage({ ...loginPage, footerAddress: e.target.value })}
                        className="w-full border rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-rose-500"
                        placeholder="e.g. Sayre Hwy, Valencia City, Bukidnon"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Additional Subtext (Below Address)
                      </label>
                      <input
                        value={loginPage.footerSubtext ?? ''}
                        onChange={(e) => setLoginPage({ ...loginPage, footerSubtext: e.target.value })}
                        className="w-full border rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-rose-500"
                        placeholder="Optional footnote or dealership permit info"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* FLOATING BADGE & SLIDES */}
              <div className="border-t pt-5 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Fullscreen Rotating Photos &amp; Glass Badge</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Upload your high-definition architecture, dealership, freezer, or fleet photos. The glass card on the bottom-left will display the corresponding headline and description.
                  </p>
                </div>

                {loginPage.slides.map((slide, index) => (
                  <div key={index} className="grid grid-cols-1 lg:grid-cols-[200px_1fr] gap-4 rounded-xl border border-slate-200 p-4 bg-white shadow-sm">
                    <div className="relative flex min-h-36 flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl bg-slate-900 border border-slate-200 pb-10">
                      {slide.imageUrl ? (
                        <img
                          src={resolveLoginAssetPreview(slide.imageUrl)}
                          alt={`Slide ${index + 1} preview`}
                          className="absolute inset-0 h-full w-full object-cover"
                        />
                      ) : (
                        <>
                          <ImageIcon className="relative h-8 w-8 text-white/50" />
                          <span className="relative text-[11px] text-white/60">No photo added</span>
                        </>
                      )}
                      <label className="absolute bottom-2 left-2 right-2 inline-flex cursor-pointer items-center justify-center gap-1 rounded-md bg-white/95 px-2 py-1.5 text-[11px] font-bold text-slate-700 shadow hover:bg-white transition">
                        <Upload className="h-3.5 w-3.5" />
                        {uploadingLoginAsset === String(index) ? 'Uploading...' : slide.imageUrl ? 'Replace Photo' : 'Add Photo'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="sr-only"
                          disabled={uploadingLoginAsset !== null}
                          onChange={(event) => {
                            const file = event.currentTarget.files?.[0];
                            if (file) void uploadLoginAsset(file, index);
                            event.currentTarget.value = '';
                          }}
                        />
                      </label>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Slide {index + 1} Badge Headline
                        </label>
                        <input
                          maxLength={120}
                          value={slide.headline}
                          onChange={(event) =>
                            setLoginPage((current) => ({
                              ...current,
                              slides: current.slides.map((item, i) =>
                                i === index ? { ...item, headline: event.target.value } : item
                              ),
                            }))
                          }
                          className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Slide {index + 1} Badge Description
                        </label>
                        <textarea
                          rows={2}
                          maxLength={180}
                          value={slide.description}
                          onChange={(event) =>
                            setLoginPage((current) => ({
                              ...current,
                              slides: current.slides.map((item, i) =>
                                i === index ? { ...item, description: event.target.value } : item
                              ),
                            }))
                          }
                          className="w-full resize-y border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                      </div>
                      {slide.imageUrl && (
                        <button
                          type="button"
                          disabled={uploadingLoginAsset !== null}
                          onClick={() => void removeLoginAsset(index)}
                          className="text-xs font-medium text-rose-700 hover:underline disabled:opacity-50"
                        >
                          Remove photo
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </form>
          )}

          {/* PRODUCTS SECTION */}
          {activeSection === 'products' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-800">Selecta Product Catalog ({products.length})</h2>
                  <p className="text-xs text-slate-500">Manage product choices and categories displayed in Bookings and Stock Receiving</p>
                </div>
                {isAdmin && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFlavorForm({ name: '', category: allProductCategories[0] || '' });
                        setShowFlavorModal(true);
                      }}
                      className="flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 bg-white text-slate-700 rounded-xl text-sm font-semibold hover:bg-slate-50 transition"
                    >
                      <Package className="w-4 h-4 text-purple-600" />
                      Manage Flavors
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNewCategoryName('');
                        setShowCategoryModal(true);
                      }}
                      className="flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 bg-white text-slate-700 rounded-xl text-sm font-semibold hover:bg-slate-50 transition"
                    >
                      <Plus className="w-4 h-4 text-rose-600" />
                      Add Category
                    </button>
                    <button
                      onClick={() => {
                        setEditingProduct(null);
                        setProductForm({
                          name: '',
                          sku: '',
                          category: allProductCategories[0] || 'CORNETTO',
                          newCategory: '',
                          flavor: '',
                          newFlavor: '',
                          dealerPrice: 0,
                          sellingPrice: 0,
                          srp: 0,
                          unit: 'Pieces',
                        });
                        setShowProductModal(true);
                      }}
                      className="flex items-center gap-2 px-4 py-2 bg-rose-600 text-white rounded-xl text-sm font-semibold hover:bg-rose-700 transition"
                    >
                      <Plus className="w-4 h-4" />
                      Add Product
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search SKU, product name, flavor, or category..."
                  className="flex-1 border rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
                <select
                  value={productCategoryFilter}
                  onChange={(e) => setProductCategoryFilter(e.target.value)}
                  className="sm:w-56 border rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                >
                  <option value="ALL">All Categories ({allProductCategories.length})</option>
                  {allProductCategories.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold text-slate-600">SKU / Code</th>
                      <th className="text-left px-4 py-3 font-semibold text-slate-600">Product Name</th>
                      <th className="text-left px-4 py-3 font-semibold text-slate-600">Category</th>
                      <th className="text-left px-4 py-3 font-semibold text-slate-600">Flavor / Variant</th>
                      <th className="text-right px-4 py-3 font-semibold text-slate-600">Price (₱)</th>
                      {isAdmin && <th className="text-center px-4 py-3 font-semibold text-slate-600">Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {loadingProducts ? (
                      <tr>
                        <td colSpan={6} className="text-center py-8 text-slate-400">Loading products...</td>
                      </tr>
                    ) : filteredCatalogProducts.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-center py-8 text-slate-400">No products match your filter.</td>
                      </tr>
                    ) : filteredCatalogProducts.map((prod) => (
                      <tr key={prod.id} className="border-b hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-rose-700">{prod.sku || prod.id}</td>
                        <td className="px-4 py-3 font-medium text-slate-800">{prod.name}</td>
                        <td className="px-4 py-3 text-slate-600 font-medium">{prod.category}</td>
                        <td className="px-4 py-3 text-slate-500">{prod.flavor || '—'}</td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-700">₱{(prod.sellingPrice || prod.unitPrice || 0).toFixed(2)}</td>
                        {isAdmin && (
                          <td className="px-4 py-3 text-center">
                            <button
                              onClick={() => {
                                setEditingProduct(prod);
                                setProductForm({
                                  name: prod.name,
                                  sku: prod.sku || prod.id,
                                  category: prod.category || 'CORNETTO',
                                  newCategory: '',
                                  flavor: prod.flavor || prod.name || '',
                                  newFlavor: '',
                                  dealerPrice: prod.dealerPrice || prod.sellingPrice || 0,
                                  sellingPrice: prod.sellingPrice || prod.unitPrice || 0,
                                  srp: prod.srp || prod.sellingPrice || 0,
                                  unit: prod.unit || 'Pieces',
                                });
                                setShowProductModal(true);
                              }}
                              className="text-xs text-rose-600 hover:text-rose-800 font-semibold"
                            >
                              Edit
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* STAFF SECTION */}
          {activeSection === 'staff' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
              <div className="flex items-center justify-between border-b pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-800">Staff Accounts & Permissions</h2>
                  <p className="text-xs text-slate-500">Bookers, checkers, drivers, and dealer administrative accounts</p>
                </div>
                {isAdmin && (
                  <button
                    onClick={() => {
                      setEditingStaff(null);
                      setStaffForm({
                        username: '',
                        name: '',
                        email: '',
                        role: 'Staff',
                        password: '',
                        status: 'Active',
                        permissions: [...DEFAULT_STAFF_MODULES],
                      });
                      setShowStaffModal(true);
                    }}
                    className="flex items-center gap-2 px-4 py-2 bg-rose-600 text-white rounded-xl text-sm font-semibold hover:bg-rose-700 transition"
                  >
                    <Plus className="w-4 h-4" />
                    Add Staff
                  </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold text-slate-600">Name</th>
                      <th className="text-left px-4 py-3 font-semibold text-slate-600">Username</th>
                      <th className="text-left px-4 py-3 font-semibold text-slate-600">Role</th>
                      <th className="text-left px-4 py-3 font-semibold text-slate-600">Status</th>
                      <th className="text-left px-4 py-3 font-semibold text-slate-600">Module Access</th>
                      <th className="text-center px-4 py-3 font-semibold text-slate-600">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingStaff ? (
                      <tr>
                        <td colSpan={6} className="text-center py-8 text-slate-400">Loading staff...</td>
                      </tr>
                    ) : staffList.map((member) => {
                      const memberModules = resolveUserModules(member);
                      return (
                      <tr key={member.id} className="border-b hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium text-slate-800">{member.name}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">{member.username}</td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${member.role === 'Admin' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>
                            {member.role}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`flex items-center gap-1 text-xs font-medium ${member.status === 'Active' ? 'text-emerald-600' : 'text-slate-400'}`}>
                            <CheckCircle className="w-3 h-3" /> {member.status || 'Active'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {member.role === 'Admin' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                              All Modules (Admin)
                            </span>
                          ) : memberModules.length === 0 ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                              All Modules Stopped
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1 max-w-xs">
                              {MODULE_DEFINITIONS.filter((mod) => memberModules.includes(mod.key)).map((mod) => (
                                <span
                                  key={mod.key}
                                  className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200"
                                >
                                  {mod.shortLabel}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {isAdmin && (
                            <div className="flex flex-wrap justify-center gap-1.5">
                              {member.role !== 'Admin' && (
                                <button
                                  type="button"
                                  onClick={() => openModuleAccessModal(member)}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1 rounded-lg transition"
                                >
                                  <Shield className="w-3 h-3" />
                                  Modules
                                </button>
                              )}
                              <button onClick={() => {
                                setEditingStaff(member);
                                setStaffForm({
                                  username: member.username || '',
                                  name: member.name || '',
                                  email: member.email || '',
                                  role: member.role || 'Staff',
                                  password: '',
                                  status: member.status || 'Active',
                                  permissions: resolveUserModules(member),
                                });
                                setShowStaffModal(true);
                              }} className="text-xs text-blue-700 border px-2 py-1 rounded-lg">Edit</button>
                              <button onClick={() => setStaffAccess(member)} className="text-xs text-slate-700 border px-2 py-1 rounded-lg">{member.status === 'Active' ? 'Stop access' : 'Allow access'}</button>
                              <button onClick={() => {
                                setSelectedStaff(member);
                                setNewPassword('');
                                setShowPasswordModal(true);
                              }} className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 border px-2 py-1 rounded-lg">
                                <Key className="w-3 h-3 text-amber-500" /> Password
                              </button>
                              {member.id !== user?.id && <button onClick={() => deleteStaff(member)} className="text-xs text-rose-700 border border-rose-200 px-2 py-1 rounded-lg">Delete</button>}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* AUDIT LOGS SECTION */}
          {activeSection === 'audit' && isAdmin && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-800">System Audit Trail</h2>
                  <p className="text-xs text-slate-500">Security and operational activity log tracking all system events, approvals, and records</p>
                </div>
                <div className="text-xs text-slate-400 font-medium">
                  {auditLogs.length} total event(s) recorded
                </div>
              </div>

              <div className="overflow-x-auto touch-pan-x -mx-4 px-4 sm:mx-0 sm:px-0">
                <table className="w-full text-sm min-w-[700px]">
                  <thead className="bg-slate-50 border-b text-xs">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold text-slate-600 whitespace-nowrap">Timestamp</th>
                      <th className="text-left px-4 py-3 font-semibold text-slate-600 whitespace-nowrap">User / Staff</th>
                      <th className="text-left px-4 py-3 font-semibold text-slate-600 whitespace-nowrap">Action</th>
                      <th className="text-left px-4 py-3 font-semibold text-slate-600 whitespace-nowrap">Module</th>
                      <th className="text-left px-4 py-3 font-semibold text-slate-600 min-w-[320px]">Event Details (Summary Description)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingAudit ? (
                      <tr>
                        <td colSpan={5} className="text-center py-8 text-slate-400">Loading audit records...</td>
                      </tr>
                    ) : auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center py-8 text-slate-400">No audit records logged yet</td>
                      </tr>
                    ) : auditLogs.map((log, idx) => {
                      const formatDetailsText = (details: any) => {
                        if (!details && details !== 0) return 'Action successfully completed in the system.';
                        if (typeof details === 'string') {
                          const trimmed = details.trim();
                          if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
                            try {
                              const parsed = JSON.parse(trimmed);
                              const entries = Object.entries(parsed).filter(([k]) => !['id', '_id'].includes(k));
                              if (entries.length === 0) return trimmed;
                              return entries.map(([k, v]) => `${k.replace(/([A-Z])/g, ' $1').toLowerCase()}: "${v}"`).join(', ') + '.';
                            } catch {
                              return trimmed;
                            }
                          }
                          return trimmed;
                        }
                        if (typeof details === 'object') {
                          try {
                            const entries = Object.entries(details).filter(([k]) => !['id', '_id'].includes(k));
                            if (entries.length === 0) return JSON.stringify(details);
                            return entries.map(([k, v]) => `${k.replace(/([A-Z])/g, ' $1').toLowerCase()}: "${v}"`).join(', ') + '.';
                          } catch {
                            return JSON.stringify(details);
                          }
                        }
                        return String(details);
                      };

                      return (
                        <tr key={idx} className="border-b hover:bg-slate-50/70 text-xs transition-colors">
                          <td className="px-4 py-3 text-slate-500 whitespace-nowrap align-top font-mono text-[11px]">
                            {formatDateTime(log.createdAt || log.timestamp)}
                          </td>
                          <td className="px-4 py-3 align-top whitespace-nowrap font-medium text-slate-800">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px]">
                              {log.userName || log.staffName || log.user?.name || log.user || 'System'}
                            </span>
                          </td>
                          <td className="px-4 py-3 align-top whitespace-nowrap">
                            <span className="inline-block px-2 py-1 rounded bg-rose-50 border border-rose-100/80 font-bold text-rose-700 text-[11px]">
                              {log.action}
                            </span>
                          </td>
                          <td className="px-4 py-3 align-top text-slate-600 whitespace-nowrap font-medium text-[11px]">
                            {log.module || log.entityType || 'General'}
                          </td>
                          <td className="px-4 py-3 align-top text-slate-700 min-w-[320px] max-w-xl">
                            <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-200/80 text-slate-800 text-xs sm:text-[13px] leading-relaxed break-words font-normal shadow-sm">
                              {formatDetailsText(log.details)}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add Category Modal */}
      {showCategoryModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-800">Add Product Category</h3>
            <p className="text-xs text-slate-500">
              Save a new category to the catalog database for Booking and Stock Receiving choices.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const cleaned = newCategoryName.trim().toUpperCase();
                if (!cleaned) {
                  showToast('Enter a category name', 'error');
                  return;
                }
                try {
                  const res = await apiRequest<{ category: string; categories: string[] }>('/products/categories', {
                    method: 'POST',
                    body: JSON.stringify({ name: cleaned }),
                  });
                  const savedCat = res.category || cleaned;
                  setCustomCategories((prev) => [...new Set([...prev, ...(res.categories || []), savedCat])]);
                  setShowCategoryModal(false);
                  setProductCategoryFilter(savedCat);
                  setEditingProduct(null);
                  setProductForm({
                    name: '',
                    sku: '',
                    category: savedCat,
                    newCategory: '',
                    flavor: '__new__',
                    newFlavor: '',
                    dealerPrice: 0,
                    sellingPrice: 0,
                    srp: 0,
                    unit: 'Pieces',
                  });
                  setShowProductModal(true);
                  window.dispatchEvent(new Event('llano:catalog-updated'));
                  showToast(`Category "${savedCat}" saved — add a product below.`, 'success');
                } catch (err: any) {
                  showToast(err.message || 'Failed to save category', 'error');
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Category Name *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="e.g. SUPREME 1.3L, SUNDAE, PINTS"
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCategoryModal(false)}
                  className="px-4 py-2 border rounded-xl text-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const cleaned = newCategoryName.trim().toUpperCase();
                    if (!cleaned) {
                      showToast('Enter a category name', 'error');
                      return;
                    }
                    try {
                      const res = await apiRequest<{ category: string; categories: string[] }>('/products/categories', {
                        method: 'POST',
                        body: JSON.stringify({ name: cleaned }),
                      });
                      const savedCat = res.category || cleaned;
                      setCustomCategories((prev) => [...new Set([...prev, ...(res.categories || []), savedCat])]);
                      setShowCategoryModal(false);
                      setProductCategoryFilter(savedCat);
                      window.dispatchEvent(new Event('llano:catalog-updated'));
                      showToast(`Category "${savedCat}" saved to catalog.`, 'success');
                    } catch (err: any) {
                      showToast(err.message || 'Failed to save category', 'error');
                    }
                  }}
                  className="px-4 py-2 border border-rose-200 bg-rose-50 text-rose-700 rounded-xl text-sm font-semibold hover:bg-rose-100"
                >
                  Save Category Only
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-rose-600 text-white rounded-xl text-sm font-semibold hover:bg-rose-700"
                >
                  Save &amp; Add Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Product Modal */}
      {showProductModal && (() => {
        const categoryFlavors = [...new Set(
          products
            .filter(p => p.category === productForm.category)
            .map(p => p.flavor?.trim() || p.name)
            .filter(Boolean)
            .concat(flavors.filter(f => f.category === productForm.category).map(f => f.name))
            .concat(editingProduct?.flavor && !products.some(p => p.category === productForm.category && p.flavor === editingProduct.flavor) ? [editingProduct.flavor] : []),
        )];
        const showFlavorDropdown = productForm.category !== '__new__' && categoryFlavors.length > 0;
        return (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-800">
              {editingProduct ? 'Edit Selecta SKU' : 'Add New Selecta SKU'}
            </h3>
            <form onSubmit={handleSaveProduct} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Product Name *</label>
                <input
                  type="text"
                  required
                  value={productForm.name}
                  onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                  placeholder="e.g. Selecta Cornetto Choco Mint"
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">SKU / Code</label>
                  <input
                    type="text"
                    value={productForm.sku}
                    onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
                    placeholder="Auto-generated if blank"
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Category *</label>
                  <select
                    value={productForm.category}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      const hasFlavors = nextCat !== '__new__' && products.some(p => p.category === nextCat);
                      setProductForm({
                        ...productForm,
                        category: nextCat,
                        newCategory: '',
                        flavor: hasFlavors ? '' : '__new__',
                        newFlavor: '',
                      });
                    }}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  >
                    {allProductCategories.map(category => (
                      <option key={category} value={category}>{category}</option>
                    ))}
                    <option value="__new__">+ Add a new category…</option>
                  </select>
                </div>
              </div>
              {productForm.category === '__new__' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">New Category Name *</label>
                  <input
                    type="text"
                    required
                    value={productForm.newCategory}
                    onChange={(e) => setProductForm({ ...productForm, newCategory: e.target.value })}
                    placeholder="e.g. SUNDAE, MAGNUM MINI, TUBS"
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Flavor / Variant</label>
                {showFlavorDropdown ? (
                  <>
                    <select
                      value={productForm.flavor}
                      onChange={(e) => setProductForm({ ...productForm, flavor: e.target.value, newFlavor: '' })}
                      className="w-full border rounded-lg px-3 py-2 text-sm"
                    >
                      <option value="">Select flavor / variant</option>
                      {categoryFlavors.map(flavor => (
                        <option key={flavor} value={flavor}>{flavor}</option>
                      ))}
                      <option value="__new__">+ Add a new flavor / variant…</option>
                    </select>
                    {productForm.flavor === '__new__' && (
                      <input
                        type="text"
                        value={productForm.newFlavor}
                        onChange={(e) => setProductForm({ ...productForm, newFlavor: e.target.value })}
                        placeholder="Enter the new flavor / variant"
                        className="mt-2 w-full border rounded-lg px-3 py-2 text-sm"
                      />
                    )}
                  </>
                ) : (
                  <input
                    type="text"
                    value={productForm.flavor === '__new__' ? productForm.newFlavor : productForm.flavor}
                    onChange={(e) => setProductForm({ ...productForm, flavor: '__new__', newFlavor: e.target.value })}
                    placeholder="Enter flavor / variant (e.g. Choco Mint)"
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Dealer Price (₱)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={productForm.dealerPrice}
                    onChange={(e) => setProductForm({ ...productForm, dealerPrice: parseFloat(e.target.value) || 0 })}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Selling Price (₱)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={productForm.sellingPrice}
                    onChange={(e) => setProductForm({ ...productForm, sellingPrice: parseFloat(e.target.value) || 0 })}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowProductModal(false)}
                  className="px-4 py-2 border rounded-xl text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-rose-600 text-white rounded-xl text-sm font-semibold hover:bg-rose-700"
                >
                  Save Product
                </button>
              </div>
            </form>
          </div>
        </div>
        );
      })()}

      {/* Flavor Management Modal */}
      {showFlavorModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-800">Manage Flavors / Variants</h3>
              <button type="button" onClick={() => setShowFlavorModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Add reusable flavors per category. These appear in the flavor dropdown when adding products, receiving stock, or booking.
            </p>

            {/* Add new flavor form */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!flavorForm.name.trim() || !flavorForm.category.trim()) {
                  showToast('Enter a flavor name and select a category', 'error');
                  return;
                }
                setSavingFlavor(true);
                try {
                  await apiRequest('/products/flavors', {
                    method: 'POST',
                    body: JSON.stringify({ name: flavorForm.name.trim(), category: flavorForm.category.trim() }),
                  });
                  showToast(`Flavor "${flavorForm.name.trim()}" added`, 'success');
                  setFlavorForm({ name: '', category: flavorForm.category });
                  await loadFlavors();
                  window.dispatchEvent(new Event('llano:catalog-updated'));
                } catch (err: any) {
                  showToast(err.message || 'Failed to add flavor', 'error');
                } finally {
                  setSavingFlavor(false);
                }
              }}
              className="flex flex-col sm:flex-row gap-2 items-end"
            >
              <div className="flex-1">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Flavor Name *</label>
                <input
                  type="text"
                  required
                  value={flavorForm.name}
                  onChange={(e) => setFlavorForm({ ...flavorForm, name: e.target.value })}
                  placeholder="e.g. Choco Mint"
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:w-48">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Category *</label>
                <select
                  value={flavorForm.category}
                  onChange={(e) => setFlavorForm({ ...flavorForm, category: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                >
                  <option value="">Select category</option>
                  {allProductCategories.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={savingFlavor}
                className="px-4 py-2 bg-rose-600 text-white rounded-xl text-sm font-semibold hover:bg-rose-700 disabled:opacity-50 whitespace-nowrap"
              >
                {savingFlavor ? 'Adding...' : '+ Add Flavor'}
              </button>
            </form>

            {/* Flavors list */}
            <div className="border-t pt-3">
              <h4 className="text-sm font-semibold text-slate-700 mb-2">
                Existing Flavors ({flavors.length})
              </h4>
              {loadingFlavors ? (
                <p className="text-xs text-slate-400 py-4 text-center">Loading flavors...</p>
              ) : flavors.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">No standalone flavors yet. Add one above.</p>
              ) : (
                <div className="max-h-64 overflow-y-auto space-y-1">
                  {flavors.map(flavor => (
                    <div
                      key={flavor.id}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 border border-slate-100"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-800">{flavor.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 font-medium">
                          {flavor.category}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await apiRequest(`/products/flavors/${flavor.id}`, { method: 'DELETE' });
                            showToast(`Flavor "${flavor.name}" removed`, 'success');
                            await loadFlavors();
                            window.dispatchEvent(new Event('llano:catalog-updated'));
                          } catch (err: any) {
                            showToast(err.message || 'Failed to remove flavor', 'error');
                          }
                        }}
                        className="text-rose-500 hover:text-rose-700 text-xs"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Staff Modal */}
      {showStaffModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-800">{editingStaff ? 'Edit User Account' : 'Add User Account'}</h3>
            <form onSubmit={handleSaveStaff} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={staffForm.name}
                  onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Username *</label>
                  <input
                    type="text"
                    required
                    value={staffForm.username}
                    onChange={(e) => setStaffForm({ ...staffForm, username: e.target.value })}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Role</label>
                  <select
                    value={staffForm.role}
                    onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="Staff">Staff / Booker / Driver</option>
                    <option value="Admin">Dealer Admin</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={staffForm.email}
                  onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{editingStaff ? 'New Password (leave blank to keep current)' : 'Initial Password *'}</label>
                <input
                  type="password"
                  required={!editingStaff}
                  value={staffForm.password}
                  onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              {editingStaff && <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Account Access</label>
                <select value={staffForm.status} onChange={(e) => setStaffForm({ ...staffForm, status: e.target.value })} className="w-full border rounded-lg px-3 py-2 text-sm">
                  <option value="Active">Allowed</option><option value="Inactive">Stopped</option>
                </select>
              </div>}
              {staffForm.role === 'Staff' && (
                <div className="border-t pt-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-700">Granted Modules</label>
                    <div className="flex gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setStaffForm({ ...staffForm, permissions: MODULE_DEFINITIONS.map((m) => m.key) })}
                        className="text-emerald-700 font-semibold hover:underline"
                      >
                        Grant all
                      </button>
                      <button
                        type="button"
                        onClick={() => setStaffForm({ ...staffForm, permissions: [] })}
                        className="text-rose-700 font-semibold hover:underline"
                      >
                        Stop all
                      </button>
                    </div>
                  </div>
                  <div className="max-h-40 overflow-y-auto space-y-1.5 rounded-lg border border-slate-200 p-2 bg-slate-50">
                    {MODULE_DEFINITIONS.map((mod) => {
                      const checked = staffForm.permissions.includes(mod.key);
                      return (
                        <label key={mod.key} className="flex items-start gap-2 text-xs cursor-pointer rounded-md p-1.5 hover:bg-white">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setStaffForm((current) => ({
                                ...current,
                                permissions: checked
                                  ? current.permissions.filter((item) => item !== mod.key)
                                  : [...current.permissions, mod.key],
                              }))
                            }
                            className="mt-0.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                          />
                          <span className="font-medium text-slate-800">{mod.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="flex justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowStaffModal(false)}
                  className="px-4 py-2 border rounded-xl text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-rose-600 text-white rounded-xl text-sm font-semibold hover:bg-rose-700"
                >
                  {editingStaff ? 'Save Changes' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Staff Module Access Modal */}
      {permissionsModalUser && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setPermissionsModalUser(null)}>
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 border-b pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                  <Shield className="w-5 h-5 text-emerald-600" />
                  Module Access — {permissionsModalUser.name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Grant or stop module access for <span className="font-mono">{permissionsModalUser.username}</span>. Changes apply immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPermissionsModalUser(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPermissionsDraft(MODULE_DEFINITIONS.map((m) => m.key))}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition"
              >
                Grant All Modules
              </button>
              <button
                type="button"
                onClick={() => setPermissionsDraft([...DEFAULT_STAFF_MODULES])}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 transition"
              >
                Standard Staff Access
              </button>
              <button
                type="button"
                onClick={() => setPermissionsDraft([])}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition"
              >
                Stop All Modules
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
              {MODULE_DEFINITIONS.map((mod) => {
                const granted = permissionsDraft.includes(mod.key);
                return (
                  <label
                    key={mod.key}
                    className={`flex items-start justify-between gap-3 rounded-xl border p-3 cursor-pointer transition ${
                      granted
                        ? 'border-emerald-300 bg-emerald-50/50'
                        : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={granted}
                        onChange={() => toggleDraftModule(mod.key)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <div>
                        <p className="text-sm font-semibold text-slate-800">{mod.label}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{mod.description}</p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        granted
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {granted ? 'Granted' : 'Stopped'}
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t">
              <button
                type="button"
                onClick={() => setPermissionsModalUser(null)}
                className="px-4 py-2 border rounded-xl text-sm text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingPermissions}
                onClick={() => void handleSaveModuleAccess()}
                className="px-4 py-2 bg-rose-600 text-white rounded-xl text-sm font-semibold hover:bg-rose-700 disabled:opacity-50"
              >
                {savingPermissions ? 'Saving...' : 'Save Module Access'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Password Reset Modal */}
      {showPasswordModal && selectedStaff && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-800">
              Reset Password for {selectedStaff.name}
            </h3>
            <form onSubmit={handleChangePassword} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">New Password *</label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  className="px-3 py-1.5 border rounded-lg text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-rose-600 text-white rounded-lg text-xs font-semibold hover:bg-rose-700"
                >
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
