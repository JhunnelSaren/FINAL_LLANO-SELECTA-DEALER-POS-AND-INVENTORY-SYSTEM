import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ClipboardList, Package, Truck, Plus, Download, Search, X, Loader2, Upload, Image as ImageIcon, AlertTriangle, CheckCircle2, ExternalLink, Printer } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/common/Toast';
import { apiRequest, getAuthToken } from '../utils/api';
import { formatPeso, formatDate, getStatusColor } from '../utils/formatters';
import type { Booking, Product, Customer, StockReceiving, DeliveryRun } from '../types';

const subTabs = [
  { id: 'bookings', label: 'Bookings', icon: ClipboardList },
  { id: 'receiving', label: 'Stock Receiving', icon: Package },
  { id: 'prepare', label: 'Prepare & Load', icon: Truck },
  { id: 'delivery', label: 'Delivery', icon: Truck },
] as const;
type SubTab = typeof subTabs[number]['id'];
export type OrdersDeliveryTab = SubTab;

type DeliveryFormLine = {
  deliveryItemId: string;
  acceptedQty: number | string;
};

function getDeliveryQuantityError(productName: string, loadedQty: number, line?: DeliveryFormLine): string | null {
  if (!line) return `${productName}: enter accepted quantity.`;
  const rawValue = line.acceptedQty;
  if (rawValue === '' || !Number.isSafeInteger(Number(rawValue)) || Number(rawValue) < 0) {
    return `${productName}: accepted quantity must be a whole number of units and cannot be negative.`;
  }
  const accepted = Number(rawValue);
  if (accepted > loadedQty) return `${productName}: accepted quantity ${accepted} exceeds loaded quantity ${loadedQty}.`;
  return null;
}

// â”€â”€â”€ BOOKINGS TAB â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function BookingsTab() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [summaryData, setSummaryData] = useState<any>(null);
  const [fArea, setFArea] = useState('all');
  const [fStatus, setFStatus] = useState('all');
  const [fSearch, setFSearch] = useState('');
  const [formBookingDate, setFormBookingDate] = useState(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10));
  const [formCustomerId, setFormCustomerId] = useState('');
  const [formArea, setFormArea] = useState('');
  const [formBooker, setFormBooker] = useState(user?.name || '');
  const [formNotes, setFormNotes] = useState('');
  const [formItems, setFormItems] = useState<{ productId: string; quantity: number; category: string }[]>([{ productId: '', quantity: 1, category: '' }]);
  const [submitting, setSubmitting] = useState(false);
  const submissionLock = useRef(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (fArea !== 'all') params.set('area', fArea);
      if (fStatus !== 'all') params.set('status', fStatus);
      if (fSearch) params.set('search', fSearch);
      const data = await apiRequest<any>(`/bookings?${params}`);
      setBookings(Array.isArray(data) ? data : []);
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [fArea, fStatus, fSearch]);

  const refreshCatalog = useCallback(async () => {
    try {
      const r = await apiRequest<any>('/products');
      setProducts(Array.isArray(r) ? r : r.products || []);
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  }, [showToast]);

  useEffect(() => { loadData(); }, [loadData]);
  useEffect(() => {
    Promise.all([
      refreshCatalog(),
      apiRequest<any>('/customers').then(r => setCustomers(Array.isArray(r) ? r : r.customers || [])),
    ]).catch((e: any) => showToast(e.message, 'error'));
  }, [refreshCatalog, showToast]);

  useEffect(() => {
    const onCatalogUpdated = () => { void refreshCatalog(); };
    window.addEventListener('llano:catalog-updated', onCatalogUpdated);
    return () => window.removeEventListener('llano:catalog-updated', onCatalogUpdated);
  }, [refreshCatalog]);

  const handleSubmitBooking = async () => {
    if (submissionLock.current) return;
    if (!formBookingDate) { showToast('Select a booking date', 'warning'); return; }
    if (!formArea) { showToast('Select an area', 'warning'); return; }
    if (!formCustomerId) { showToast('Select a store or dealer', 'warning'); return; }
    if (!formBooker.trim()) { showToast('Enter the booker name', 'warning'); return; }
    if (formItems.length === 0 || formItems.some(item => !item.productId || !Number.isSafeInteger(item.quantity) || item.quantity <= 0)) {
      showToast('Select a product and enter a whole quantity greater than zero for every order line.', 'warning');
      return;
    }
    if (new Set(formItems.map(item => item.productId)).size !== formItems.length) {
      showToast('Each product can only appear once. Update its quantity on the existing line.', 'warning');
      return;
    }
    const bookingDate = new Date(`${formBookingDate}T12:00:00`);
    if (!Number.isFinite(bookingDate.getTime())) { showToast('Enter a valid booking date.', 'warning'); return; }

    submissionLock.current = true;
    setSubmitting(true);
    try {
      const createdBooking = await apiRequest<Booking>('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          customerId: formCustomerId,
          area: formArea,
          bookingDate: bookingDate.toISOString(),
          bookerName: formBooker.trim(),
          notes: formNotes.trim(),
          items: formItems,
        }),
      });
      showToast('Booking created successfully!');
      setShowForm(false);
      setFormItems([{ productId: '', quantity: 1, category: '' }]);
      setFormCustomerId('');
      setFormArea('');
      setFormBooker(user?.name || '');
      setFormNotes('');
      setFArea('all');
      setFStatus('all');
      setFSearch('');
      setBookings(current => [...current.filter(booking => booking.id !== createdBooking.id), createdBooking]
        .sort((a, b) => new Date(b.bookingDate).getTime() - new Date(a.bookingDate).getTime()));
    } catch (e: any) { showToast(e.message, 'error'); }
    finally {
      submissionLock.current = false;
      setSubmitting(false);
    }
  };

  const handleExport = async () => {
    try {
      const token = getAuthToken();
      const params = new URLSearchParams();
      if (fArea !== 'all') params.set('area', fArea);
      if (fStatus !== 'all') params.set('status', fStatus);
      const res = await fetch(`/api/bookings/export?${params}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = 'bookings_export.xlsx'; a.click(); URL.revokeObjectURL(url);
      showToast('Bookings exported!');
    } catch (e: any) { showToast(e.message, 'error'); }
  };

  const handleConsolidated = async () => {
    try {
      const params = new URLSearchParams();
      if (fArea !== 'all') params.set('area', fArea);
      if (fStatus !== 'all') params.set('status', fStatus);
      const data = await apiRequest<any>(`/bookings/consolidated?${params}`);
      setSummaryData(data); setShowSummary(true);
    } catch (e: any) { showToast(e.message, 'error'); }
  };

  const activeBookings = bookings.filter(b => b.status !== 'Delivered');
  const deliveredBookings = bookings.filter(b => b.status === 'Delivered');

  const renderBookingsSection = ({
    headingId,
    title,
    subtitle,
    rows,
    emptyMessage,
    totalLabel,
    isHistory = false,
  }: {
    headingId: string;
    title: string;
    subtitle: string;
    rows: Booking[];
    emptyMessage: string;
    totalLabel: string;
    isHistory?: boolean;
  }) => {
    const sectionTotal = rows.reduce((s, b) => s + Number(b.subtotal || 0), 0);
    return (
      <section className={`bg-white rounded-xl border overflow-hidden ${isHistory ? 'border-emerald-200/80 shadow-sm' : ''}`}>
        <div className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 ${isHistory ? 'bg-emerald-50/70' : 'bg-slate-50'}`}>
          <div>
            <h3 id={headingId} className="text-sm font-bold text-slate-800 flex items-center gap-2">
              {isHistory && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
              <span>{title}</span>
              <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${isHistory ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
                {rows.length}
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
          </div>
          {rows.length > 0 && (
            <span className={`text-xs font-bold ${isHistory ? 'text-emerald-700' : 'text-rose-700'}`}>
              Total: {formatPeso(sectionTotal)}
            </span>
          )}
        </div>
        <div tabIndex={0} role="region" aria-labelledby={headingId} className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b">
              <tr>
                <th className="text-left px-4 py-3 font-semibold text-slate-600">Booking #</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600">Date</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600">Area</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600">Store</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600">Booker</th>
                <th className="text-right px-4 py-3 font-semibold text-slate-600">Items</th>
                <th className="text-right px-4 py-3 font-semibold text-slate-600">Total</th>
                <th className="text-center px-4 py-3 font-semibold text-slate-600">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-400">Loading...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-400">{emptyMessage}</td></tr>
              ) : rows.map(b => (
                <tr key={b.id} className={`border-b hover:bg-slate-50 ${isHistory ? 'bg-emerald-50/10' : ''}`}>
                  <td className="px-4 py-3 font-medium text-rose-700 whitespace-nowrap">{b.bookingNumber}</td>
                  <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{formatDate(b.bookingDate)}</td>
                  <td className="px-4 py-3 text-slate-600">{b.area}</td>
                  <td className="px-4 py-3 font-medium">{b.storeName}</td>
                  <td className="px-4 py-3 text-slate-600">{b.bookerName}</td>
                  <td className="px-4 py-3 text-right">{b.items?.length || 0}</td>
                  <td className="px-4 py-3 text-right font-semibold whitespace-nowrap">{formatPeso(b.subtotal)}</td>
                  <td className="px-4 py-3 text-center whitespace-nowrap">
                    <span className={`px-2 py-1 rounded-full text-xs font-semibold border ${getStatusColor(b.status)}`}>{b.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
            {rows.length > 0 && (
              <tfoot className="bg-slate-50 border-t">
                <tr>
                  <td colSpan={6} className="px-4 py-3 text-right font-semibold text-slate-600">
                    {rows.length} {totalLabel}:
                  </td>
                  <td className={`px-4 py-3 text-right font-bold ${isHistory ? 'text-emerald-700' : 'text-rose-700'}`}>
                    {formatPeso(sectionTotal)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border p-4 flex flex-wrap gap-3 items-end">
        <div><label className="block text-xs font-semibold text-slate-600 mb-1">Area</label><select value={fArea} onChange={e => setFArea(e.target.value)} className="border rounded-lg px-3 py-2 text-sm"><option value="all">All Areas</option><option>Valencia</option><option>Cabanglasan</option><option>San Fernando</option></select></div>
        <div><label className="block text-xs font-semibold text-slate-600 mb-1">Status</label><select value={fStatus} onChange={e => setFStatus(e.target.value)} className="border rounded-lg px-3 py-2 text-sm"><option value="all">All</option><option value="Booked">Booked</option><option value="Prepared">Prepared</option><option value="In Transit">In Transit</option><option value="Delivered">Delivered</option><option value="Backload">Backload</option><option value="Cancelled">Cancelled</option></select></div>
        <div className="flex-1 min-w-[180px]"><label className="block text-xs font-semibold text-slate-600 mb-1">Search</label><div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><input type="text" value={fSearch} onChange={e => setFSearch(e.target.value)} placeholder="Booking #, store..." className="pl-9 w-full border rounded-lg px-3 py-2 text-sm" /></div></div>
        <button onClick={loadData} className="bg-rose-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-rose-700"><Search className="inline h-4 w-4 mr-1" />Filter</button>
      </div>
      <div className="flex flex-wrap gap-2">
        <button onClick={() => {
          void refreshCatalog();
          setFormBookingDate(new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10));
          setFormArea('');
          setFormCustomerId('');
          setFormBooker(user?.name || '');
          setFormItems([{ productId: '', quantity: 1, category: '' }]);
          setShowForm(true);
        }} className="bg-rose-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-rose-700 flex items-center gap-2"><Plus className="h-4 w-4" />New Booking</button>
        <button onClick={handleExport} className="bg-white border text-slate-700 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-slate-50 flex items-center gap-2"><Download className="h-4 w-4" />Export Excel</button>
        <button onClick={handleConsolidated} className="bg-white border text-slate-700 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-slate-50">Summary</button>
      </div>
      {fStatus !== 'Delivered' && renderBookingsSection({
        headingId: 'active-bookings-heading',
        title: 'Active Bookings',
        subtitle: 'Pending, prepared, in-transit, and backloaded store orders',
        rows: activeBookings,
        emptyMessage: deliveredBookings.length > 0
          ? 'No active bookings — completed deliveries appear in the Delivered Bookings History below.'
          : 'No bookings found',
        totalLabel: 'active booking(s) — Subtotal',
      })}

      {(fStatus === 'Delivered' || (fStatus === 'all' && deliveredBookings.length > 0)) && renderBookingsSection({
        headingId: 'delivered-bookings-history-heading',
        title: 'Delivered Bookings History',
        subtitle: 'Completed store deliveries recorded from delivery runs',
        rows: deliveredBookings,
        emptyMessage: 'No delivered bookings found',
        totalLabel: 'delivered booking(s) — History Total',
        isHistory: true,
      })}

      {showForm && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setShowForm(false)}>
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="px-6 py-4 border-b flex items-center justify-between"><h3 className="text-lg font-bold text-slate-800">New Booking</h3><button onClick={() => setShowForm(false)}><X className="h-5 w-5 text-slate-400" /></button></div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div><label className="block text-sm font-semibold text-slate-700 mb-1">Booking Date *</label><input type="date" value={formBookingDate} onChange={e => setFormBookingDate(e.target.value)} required className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
                <div><label className="block text-sm font-semibold text-slate-700 mb-1">Area *</label><select value={formArea} onChange={e => { setFormArea(e.target.value); setFormCustomerId(''); }} className="w-full border rounded-lg px-3 py-2 text-sm"><option value="">Select area</option><option>Valencia</option><option>Cabanglasan</option><option>San Fernando</option></select></div>
                <div><label className="block text-sm font-semibold text-slate-700 mb-1">Customer / Store *</label><select value={formCustomerId} onChange={e => setFormCustomerId(e.target.value)} disabled={!formArea} required className="w-full border rounded-lg px-3 py-2 text-sm disabled:bg-slate-100"><option value="">Select store</option>{customers.filter(c => c.area === formArea && c.status === 'Active').map(c => <option key={c.id} value={c.id}>{c.storeName} · {c.subArea || c.purok || c.area}</option>)}</select></div>
                <div><label className="block text-sm font-semibold text-slate-700 mb-1">Booker / Customer Name *</label><input type="text" value={formBooker} onChange={e => setFormBooker(e.target.value)} required maxLength={128} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
                <div><label className="block text-sm font-semibold text-slate-700 mb-1">Notes</label><input type="text" value={formNotes} onChange={e => setFormNotes(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
                <div><label className="block text-sm font-semibold text-slate-700 mb-1">Booking Status</label><input type="text" value="Booked" readOnly className="w-full border rounded-lg px-3 py-2 text-sm bg-slate-50 text-slate-600" /><p className="mt-1 text-xs text-slate-500">Status updates as the booking moves through preparation and delivery.</p></div>
              </div>
              <div><label className="block text-sm font-semibold text-slate-700 mb-2">Order Items</label>
                <table className="w-full text-sm"><thead className="bg-slate-50"><tr><th className="text-left px-3 py-2">Category</th><th className="text-left px-3 py-2">Flavor / Product</th><th className="text-left px-3 py-2 w-24">Qty</th><th className="text-right px-3 py-2 w-28">Price</th><th className="text-right px-3 py-2 w-28">Subtotal</th><th className="w-10" /></tr></thead>
                  <tbody>{formItems.map((item, idx) => {
                    const prod = products.find(p => p.id === item.productId);
                    const price = prod?.sellingPrice || 0;
                    const availableStock = prod ? Math.max(0, (prod.stock ?? 0) - (prod.reservedStock ?? 0)) : 0;
                    const isShortOnStock = Boolean(prod && (availableStock <= 0 || item.quantity > availableStock));
                    return (<tr key={idx} className="border-b">
                      <td className="px-3 py-2"><select value={item.category} onChange={e => { const ni = [...formItems]; ni[idx] = { ...ni[idx], category: e.target.value, productId: "" }; setFormItems(ni); }} className="w-full border rounded px-2 py-1 text-sm"><option value="">Select category</option>{[...new Set(products.filter(p => p.isActive !== false).map(p => p.category))].sort().map(category => <option key={category}>{category}</option>)}</select></td><td className="px-3 py-2"><select value={item.productId} onChange={e => { const ni = [...formItems]; ni[idx].productId = e.target.value; setFormItems(ni); }} className="w-full border rounded px-2 py-1 text-sm" disabled={!item.category}><option value="">Select flavor</option>{products.filter(p => p.category === item.category && p.isActive !== false).map(p => <option key={p.id} value={p.id}>{p.flavor || p.name} ({p.sku})</option>)}</select>{isShortOnStock && <p className="mt-1 text-[11px] text-amber-700">Stock available: {availableStock} — booking allowed; receive stock before dispatch.</p>}</td>
                      <td className="px-3 py-2"><input type="number" min={1} step={1} value={item.quantity} onChange={e => { const ni = [...formItems]; ni[idx].quantity = e.target.value === '' ? 0 : Number(e.target.value); setFormItems(ni); }} className="w-full border rounded px-2 py-1 text-sm text-right" /></td>
                      <td className="px-3 py-2 text-right text-slate-600">{formatPeso(price)}</td>
                      <td className="px-3 py-2 text-right font-semibold">{formatPeso(price * item.quantity)}</td>
                      <td className="px-3 py-2">{formItems.length > 1 && <button onClick={() => setFormItems(formItems.filter((_, i) => i !== idx))} className="text-rose-500"><X className="h-4 w-4" /></button>}</td>
                    </tr>);
                  })}</tbody>
                </table>
                <button onClick={() => setFormItems([...formItems, { productId: '', quantity: 1, category: '' }])} className="mt-2 text-sm text-rose-600 font-semibold hover:underline">+ Add Line</button>
              </div>
              <div className="text-right text-lg font-bold text-rose-700">Total: {formatPeso(formItems.reduce((s, item) => { const p = products.find(x => x.id === item.productId); return s + (p?.sellingPrice || 0) * item.quantity; }, 0))}</div>
            </div>
            <div className="px-6 py-4 border-t flex justify-end gap-3">
              <button onClick={() => setShowForm(false)} className="px-4 py-2 border rounded-lg text-sm font-semibold">Cancel</button>
              <button onClick={handleSubmitBooking} disabled={submitting} className="px-6 py-2 bg-rose-600 text-white rounded-lg text-sm font-semibold disabled:opacity-50">{submitting ? 'Saving...' : 'Create Booking'}</button>
            </div>
          </div>
        </div>
      )}

      {showSummary && summaryData && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setShowSummary(false)}>
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[80vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="px-6 py-4 border-b flex items-center justify-between"><h3 className="text-lg font-bold">Consolidated Summary</h3><button onClick={() => setShowSummary(false)}><X className="h-5 w-5 text-slate-400" /></button></div>
            <div className="p-6">
              <div className="flex gap-4 mb-4">
                <div className="bg-rose-50 px-4 py-3 rounded-lg border border-rose-200 text-center flex-1"><div className="text-2xl font-bold text-rose-700">{summaryData.totalBookings}</div><div className="text-xs text-rose-600">Bookings</div></div>
                <div className="bg-blue-50 px-4 py-3 rounded-lg border border-blue-200 text-center flex-1"><div className="text-2xl font-bold text-blue-700">{summaryData.grandTotalQuantity}</div><div className="text-xs text-blue-600">Units</div></div>
                <div className="bg-emerald-50 px-4 py-3 rounded-lg border border-emerald-200 text-center flex-1"><div className="text-2xl font-bold text-emerald-700">{formatPeso(summaryData.grandTotalAmount)}</div><div className="text-xs text-emerald-600">Total</div></div>
              </div>
              <table className="w-full text-sm"><thead className="bg-slate-50 border-b"><tr><th className="text-left px-4 py-2">Product</th><th className="text-right px-4 py-2">Qty</th><th className="text-right px-4 py-2">Stores</th><th className="text-right px-4 py-2">Amount</th></tr></thead>
                <tbody>{(summaryData.summary || []).map((s: any, i: number) => (<tr key={i} className="border-b"><td className="px-4 py-2 font-medium">{s.productName}</td><td className="px-4 py-2 text-right">{s.totalQuantity}</td><td className="px-4 py-2 text-right">{s.storesCount}</td><td className="px-4 py-2 text-right font-semibold">{formatPeso(s.totalAmount)}</td></tr>))}</tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function parseReceiptPhotos(record: StockReceiving): string[] {
  if (Array.isArray(record.receiptPhotoPaths) && record.receiptPhotoPaths.length > 0) {
    return record.receiptPhotoPaths;
  }
  const raw = record.receiptPhotoPath?.trim();
  if (!raw) return [];
  if (raw.startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
      }
    } catch {
      // Fallback to single path
    }
  }
  return [raw];
}

// ─── STOCK RECEIVING TAB ─────────────────────────────────────────────────────
function StockReceivingTab() {
  const { showToast } = useToast();
  const { isAdmin } = useAuth();
  const [records, setRecords] = useState<StockReceiving[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [poNumber, setPoNumber] = useState('');
  const [truckPlate, setTruckPlate] = useState('');
  const [driverInfo, setDriverInfo] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [checkerName, setCheckerName] = useState('');
  const [receivedAt, setReceivedAt] = useState(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16));
  const [receiptPhotos, setReceiptPhotos] = useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = useState<{ file: File; previewUrl: string }[]>([]);
  const [previewRecord, setPreviewRecord] = useState<StockReceiving | null>(null);
  const [notes, setNotes] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [addQty, setAddQty] = useState<number | string>(1);
  const [items, setItems] = useState<{ productId: string; expectedQty: number; receivedGoodQty: number; damagedMeltedQty: number; missingQty: number; notes: string }[]>([]);
  // Edit (admin) state — add/remove products on a completed receipt
  const [editRecord, setEditRecord] = useState<StockReceiving | null>(null);
  const [editSelectedCategory, setEditSelectedCategory] = useState('ALL');
  const [editSelectedProductId, setEditSelectedProductId] = useState('');
  const [editAddQty, setEditAddQty] = useState<number | string>(1);
  const [editGoodQty, setEditGoodQty] = useState<number | string>(1);
  const [editDamagedQty, setEditDamagedQty] = useState<number | string>(0);
  const [editMissingQty, setEditMissingQty] = useState<number | string>(0);
  const [editSubmitting, setEditSubmitting] = useState(false);

  const refreshCatalog = useCallback(async () => {
    try {
      const catalog = await apiRequest<any>('/products');
      setProducts(Array.isArray(catalog) ? catalog : catalog.products || []);
    } catch (e: any) { showToast(e.message, 'error'); }
  }, [showToast]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [receiving, catalog] = await Promise.all([apiRequest<any>('/receiving'), apiRequest<any>('/products')]);
      setRecords(Array.isArray(receiving) ? receiving : receiving.records || []);
      setProducts(Array.isArray(catalog) ? catalog : catalog.products || []);
    } catch (e: any) { showToast(e.message, 'error'); }
    finally { setLoading(false); }
  }, [showToast]);
  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    const onCatalogUpdated = () => { void refreshCatalog(); };
    window.addEventListener('llano:catalog-updated', onCatalogUpdated);
    return () => window.removeEventListener('llano:catalog-updated', onCatalogUpdated);
  }, [refreshCatalog]);

  useEffect(() => {
    const nextPreviews = receiptPhotos.map((file) => ({
      file,
      previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : '',
    }));
    setPhotoPreviews(nextPreviews);
    return () => {
      nextPreviews.forEach((entry) => {
        if (entry.previewUrl) URL.revokeObjectURL(entry.previewUrl);
      });
    };
  }, [receiptPhotos]);

  const activeProducts = products.filter(p => p.isActive !== false);
  const availableCategories = [...new Set(activeProducts.map(p => p.category).filter(Boolean))].sort();
  const selectableProducts = activeProducts.filter(
    product => !items.some(item => item.productId === product.id)
      && (selectedCategory === 'ALL' || product.category === selectedCategory),
  );

  const handleAddFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);
    setReceiptPhotos(current => {
      const seen = new Set(current.map(f => `${f.name}:${f.size}:${f.lastModified}`));
      const uniqueNew = incoming.filter(f => !seen.has(`${f.name}:${f.size}:${f.lastModified}`));
      return [...current, ...uniqueNew];
    });
  };

  const removePhotoAt = (index: number) => {
    setReceiptPhotos(current => current.filter((_, idx) => idx !== index));
  };

  const addProductWithQty = (productId: string, qtyOverride?: number) => {
    if (!productId || items.some(item => item.productId === productId)) return;
    const parsedQty = qtyOverride !== undefined ? qtyOverride : Number(addQty);
    const qty = Number.isInteger(parsedQty) && parsedQty > 0 ? parsedQty : 1;
    setItems([...items, { productId, expectedQty: 0, receivedGoodQty: qty, damagedMeltedQty: 0, missingQty: 0, notes: '' }]);
    setSelectedProductId('');
    setAddQty(1);
  };

  const totalGoodUnits = items.reduce((sum, item) => sum + (Number(item.receivedGoodQty) || 0), 0);
  const totalEstimatedValue = items.reduce((sum, item) => {
    const prod = products.find(p => p.id === item.productId);
    const unitCost = prod ? (Number(prod.dealerPrice) || Number(prod.sellingPrice) || 0) : 0;
    return sum + (Number(item.receivedGoodQty) || 0) * unitCost;
  }, 0);

  const handleSubmit = async () => {
    if (!poNumber.trim() || !truckPlate.trim() || receiptPhotos.length === 0) {
      showToast('Enter the receipt reference and van details, and attach at least one receipt photo.', 'warning');
      return;
    }
    if (!items.length || items.some(item => item.receivedGoodQty + item.damagedMeltedQty + item.missingQty <= 0)) {
      showToast('Add products and enter the quantities received.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const uploadedUrls: { url: string; fileName?: string }[] = [];
      for (const file of receiptPhotos) {
        const uploadBody = new FormData();
        uploadBody.append('file', file);
        const uploaded = await apiRequest<{ url: string; fileName?: string }>('/receiving/upload', { method: 'POST', body: uploadBody });
        uploadedUrls.push({ url: uploaded.url, fileName: uploaded.fileName || file.name });
      }

      const body = new FormData();
      body.append('poNumber', poNumber.trim());
      body.append('truckPlate', truckPlate.trim());
      body.append('driverInfo', driverInfo.trim());
      body.append('receiverName', receiverName.trim());
      body.append('checkerName', checkerName.trim());
      body.append('arrivalDate', new Date(receivedAt).toISOString());
      body.append('remarks', notes);
      body.append('items', JSON.stringify(items));
      body.append('receiptPhotoUrls', JSON.stringify(uploadedUrls));

      await apiRequest('/receiving', { method: 'POST', body });
      showToast('Stock received and added to inventory.');
      setShowForm(false);
      setPoNumber('');
      setTruckPlate('');
      setDriverInfo('');
      setReceiverName('');
      setCheckerName('');
      setNotes('');
      setItems([]);
      setReceiptPhotos([]);
      setSelectedCategory('ALL');
      setSelectedProductId('');
      setAddQty(1);
      await loadData();
    } catch (e: any) { showToast(e.message, 'error'); }
    finally { setSubmitting(false); }
  };

  return <div className="space-y-4">
    <div className="flex justify-between items-center"><h3 className="text-sm font-semibold text-slate-600">{records.length} stock receipt(s)</h3><button onClick={() => { void refreshCatalog(); setShowForm(true); }} className="bg-rose-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-rose-700 flex items-center gap-2"><Plus className="h-4 w-4" />Receive Freezer Van Stock</button></div>
    <div className="bg-white rounded-xl border overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50 border-b"><tr><th className="text-left px-4 py-3">Receipt #</th><th className="text-left px-4 py-3">Received</th><th className="text-left px-4 py-3">Van</th><th className="text-left px-4 py-3">Receiver</th><th className="text-right px-4 py-3">Items</th><th className="text-right px-4 py-3">Value</th><th className="text-center px-4 py-3">Status</th><th className="text-center px-4 py-3">Receipts</th>{isAdmin && <th className="text-center px-4 py-3">Actions</th>}</tr></thead><tbody>{loading ? <tr><td colSpan={isAdmin ? 9 : 8} className="px-4 py-8 text-center text-slate-400">Loading...</td></tr> : records.length === 0 ? <tr><td colSpan={isAdmin ? 9 : 8} className="px-4 py-8 text-center text-slate-400">No receiving history</td></tr> : records.map(record => {
      const photos = parseReceiptPhotos(record);
      const itemLines = record.items || [];
      const totalUnits = itemLines.reduce((sum, item) => sum + (Number(item.receivedGoodQty) || 0), 0);
      return (
        <tr key={record.id} className="border-b hover:bg-slate-50">
          <td className="px-4 py-3 font-medium text-rose-700">{record.poNumber}</td>
          <td className="px-4 py-3">{formatDate(record.arrivalDate)} {new Date(record.arrivalDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
          <td className="px-4 py-3">{record.truckPlate}</td>
          <td className="px-4 py-3">{record.receiverName}</td>
          <td className="px-4 py-3 text-right">{itemLines.length} ({totalUnits} pcs)</td>
          <td className="px-4 py-3 text-right font-semibold">{formatPeso(record.totalReceivedValue)}</td>
          <td className="px-4 py-3 text-center"><span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${getStatusColor(record.status || 'Verified')}`}>{record.status || 'Verified'}</span></td>
          <td className="px-4 py-3 text-center">
            {photos.length > 0 ? (
              <button type="button" onClick={() => setPreviewRecord(record)} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition">
                <ImageIcon className="h-3.5 w-3.5" />
                View ({photos.length})
              </button>
            ) : '—'}
          </td>
          {isAdmin && (
            <td className="px-4 py-3 text-center">
              <button type="button" onClick={() => { setEditRecord(record); setEditSelectedCategory('ALL'); setEditSelectedProductId(''); setEditGoodQty(1); setEditDamagedQty(0); setEditMissingQty(0); }} className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-100 transition">
                Edit
              </button>
            </td>
          )}
        </tr>
      );
    })}</tbody></table></div>

    {previewRecord && (
      <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setPreviewRecord(null)}>
        <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[85vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
          <div className="px-6 py-4 border-b flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-800">Receipt Photos — {previewRecord.poNumber}</h3>
              <p className="text-xs text-slate-500">{parseReceiptPhotos(previewRecord).length} attached file(s)</p>
            </div>
            <button type="button" onClick={() => setPreviewRecord(null)}><X className="h-5 w-5 text-slate-400" /></button>
          </div>
          <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {parseReceiptPhotos(previewRecord).map((url, idx) => {
              const isPdf = url.toLowerCase().includes('.pdf') || url.toLowerCase().startsWith('data:application/pdf');
              return (
                <div key={`${url}-${idx}`} className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
                  {isPdf ? (
                    <div className="flex flex-col items-center justify-center p-8 text-center">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">PDF Receipt #{idx + 1}</span>
                      <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700">
                        Open PDF <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  ) : (
                    <>
                      <a href={url} target="_blank" rel="noreferrer" className="block bg-slate-900/5">
                        <img src={url} alt={`Receipt ${idx + 1}`} className="w-full h-56 object-contain bg-white" />
                      </a>
                      <div className="flex items-center justify-between px-3 py-2 border-t bg-white text-xs">
                        <span className="font-semibold text-slate-600">Receipt #{idx + 1}</span>
                        <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-rose-600 hover:underline">
                          Open full <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    )}

    {/* Edit Receipt Modal (Admin only — add/remove products) */}
    {editRecord && isAdmin && (() => {
      const activeProducts = products.filter(p => p.isActive !== false);
      const editCategories = [...new Set(activeProducts.map(p => p.category).filter(Boolean))].sort();
      const editSelectable = activeProducts.filter(
        p => !(editRecord.items || []).some(it => it.productId === p.id)
          && (editSelectedCategory === 'ALL' || p.category === editSelectedCategory),
      );
      const handleAddItem = async () => {
        if (!editSelectedProductId) { showToast('Choose a product to add.', 'warning'); return; }
        const good = Number(editGoodQty) || 0;
        const damaged = Number(editDamagedQty) || 0;
        const missing = Number(editMissingQty) || 0;
        if (good + damaged + missing <= 0) { showToast('Enter a good, damaged, or missing quantity.', 'warning'); return; }
        setEditSubmitting(true);
        try {
          const updated = await apiRequest<StockReceiving>(`/receiving/${editRecord.id}/add-item`, {
            method: 'PUT',
            body: JSON.stringify({
              productId: editSelectedProductId,
              expectedQty: good + damaged + missing,
              receivedGoodQty: good,
              damagedMeltedQty: damaged,
              missingQty: missing,
              notes: '',
            }),
          });
          setEditRecord(updated);
          setRecords(prev => prev.map(r => r.id === updated.id ? updated : r));
          setEditSelectedProductId('');
          setEditGoodQty(1); setEditDamagedQty(0); setEditMissingQty(0);
          showToast('Product added to receipt and inventory updated.', 'success');
          void refreshCatalog();
        } catch (e: any) { showToast(e.message, 'error'); }
        finally { setEditSubmitting(false); }
      };
      const handleRemoveItem = async (itemId: string, productName: string) => {
        if (!window.confirm(`Remove ${productName} from this receipt? Stock will be reversed.`)) return;
        setEditSubmitting(true);
        try {
          const updated = await apiRequest<StockReceiving>(`/receiving/${editRecord.id}/items/${itemId}`, { method: 'DELETE' });
          setEditRecord(updated);
          setRecords(prev => prev.map(r => r.id === updated.id ? updated : r));
          showToast(`${productName} removed. Stock reversed.`, 'success');
          void refreshCatalog();
        } catch (e: any) { showToast(e.message, 'error'); }
        finally { setEditSubmitting(false); }
      };
      return (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setEditRecord(null)}>
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="px-6 py-4 border-b flex justify-between items-center">
              <div>
                <h3 className="text-lg font-bold">Edit Receipt — {editRecord.poNumber}</h3>
                <p className="text-xs text-slate-500">Add forgotten products or remove mistakenly added lines. Stock adjusts automatically.</p>
              </div>
              <button onClick={() => setEditRecord(null)}><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            <div className="p-6 space-y-4">
              {/* Current items */}
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b">
                    <tr>
                      <th className="text-left px-3 py-2">Product</th>
                      <th className="px-2 py-2 text-right">Good</th>
                      <th className="px-2 py-2 text-right">Damaged</th>
                      <th className="px-2 py-2 text-right">Missing</th>
                      <th className="px-2 py-2 text-right">Unit Price</th>
                      <th className="w-16" />
                    </tr>
                  </thead>
                  <tbody>
                    {(editRecord.items || []).length === 0 ? (
                      <tr><td colSpan={6} className="px-3 py-4 text-center text-slate-400 text-xs">No items on this receipt yet.</td></tr>
                    ) : (editRecord.items || []).map((item) => (
                      <tr key={item.id} className="border-b last:border-b-0">
                        <td className="px-3 py-2">
                          <span className="text-[11px] font-bold text-rose-700 uppercase">{item.category || '—'}</span>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span className="font-medium text-slate-800">{item.productName}</span>
                        </td>
                        <td className="px-2 py-2 text-right font-semibold text-emerald-700">{item.receivedGoodQty}</td>
                        <td className="px-2 py-2 text-right font-semibold text-amber-700">{item.damagedMeltedQty}</td>
                        <td className="px-2 py-2 text-right font-semibold text-rose-700">{item.missingQty}</td>
                        <td className="px-2 py-2 text-right">{formatPeso(item.unitPrice)}</td>
                        <td className="px-2 py-2 text-center">
                          <button type="button" disabled={editSubmitting} onClick={() => handleRemoveItem(item.id, item.productName)} className="text-rose-500 hover:text-rose-700 disabled:opacity-50">
                            <X className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Add product form */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <h4 className="text-sm font-semibold text-slate-700">Add a Product to This Receipt</h4>
                <div className="flex flex-col sm:flex-row gap-2.5 items-end">
                  <div className="sm:w-48">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
                    <select value={editSelectedCategory} onChange={e => { setEditSelectedCategory(e.target.value); setEditSelectedProductId(''); }} className="w-full border rounded-lg px-3 py-2 text-sm bg-white">
                      <option value="ALL">All Categories ({editCategories.length})</option>
                      {editCategories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                    </select>
                  </div>
                  <div className="flex-1">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Product</label>
                    <select value={editSelectedProductId} onChange={e => setEditSelectedProductId(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm bg-white">
                      <option value="">Choose product / flavor...</option>
                      {editSelectedCategory === 'ALL'
                        ? editCategories.map(cat => {
                            const catProducts = editSelectable.filter(p => p.category === cat);
                            if (catProducts.length === 0) return null;
                            return (
                              <optgroup key={cat} label={cat}>
                                {catProducts.map(p => <option key={p.id} value={p.id}>{p.flavor || p.name} ({p.sku})</option>)}
                              </optgroup>
                            );
                          })
                        : editSelectable.map(p => <option key={p.id} value={p.id}>{p.flavor || p.name} ({p.sku})</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-emerald-700 mb-1">Good Qty</label>
                    <input type="number" min={0} step={1} value={editGoodQty} onFocus={e => e.target.select()} onChange={e => setEditGoodQty(e.target.value === '' ? '' : Math.max(0, Number(e.target.value)))} className="w-full border rounded-lg px-3 py-2 text-sm text-right font-semibold" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-amber-700 mb-1">Damaged</label>
                    <input type="number" min={0} step={1} value={editDamagedQty} onFocus={e => e.target.select()} onChange={e => setEditDamagedQty(e.target.value === '' ? '' : Math.max(0, Number(e.target.value)))} className="w-full border rounded-lg px-3 py-2 text-sm text-right font-semibold" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-rose-700 mb-1">Missing</label>
                    <input type="number" min={0} step={1} value={editMissingQty} onFocus={e => e.target.select()} onChange={e => setEditMissingQty(e.target.value === '' ? '' : Math.max(0, Number(e.target.value)))} className="w-full border rounded-lg px-3 py-2 text-sm text-right font-semibold" />
                  </div>
                </div>
                <button type="button" disabled={!editSelectedProductId || editSubmitting} onClick={handleAddItem} className="inline-flex items-center justify-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-50 transition">
                  <Plus className="h-4 w-4" />{editSubmitting ? 'Adding...' : 'Add to Receipt'}
                </button>
              </div>
            </div>
            <div className="px-6 py-4 border-t flex justify-end gap-3">
              <button onClick={() => setEditRecord(null)} className="px-4 py-2 border rounded-lg text-sm">Close</button>
            </div>
          </div>
        </div>
      );
    })()}

    {showForm && <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setShowForm(false)}><div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
      <div className="px-6 py-4 border-b flex justify-between"><h3 className="text-lg font-bold">Receive Freezer Van Stock</h3><button onClick={() => setShowForm(false)}><X className="h-5 w-5 text-slate-400" /></button></div>
      <div className="p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div><label className="block text-sm font-semibold mb-1">Receipt / Supplier Reference *</label><input value={poNumber} onChange={e => setPoNumber(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="e.g. DR-2026-001" /></div>
          <div><label className="block text-sm font-semibold mb-1">Freezer Van / Plate *</label><input value={truckPlate} onChange={e => setTruckPlate(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="Freezer van or plate number" /></div>
          <div><label className="block text-sm font-semibold mb-1">Date and Time Received *</label><input type="datetime-local" value={receivedAt} onChange={e => setReceivedAt(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
          <div><label className="block text-sm font-semibold mb-1">Received By</label><input value={receiverName} onChange={e => setReceiverName(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
          <div><label className="block text-sm font-semibold mb-1">Checked By</label><input value={checkerName} onChange={e => setCheckerName(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
          <div>
            <label className="block text-sm font-semibold mb-1">Receipt Photos * <span className="text-xs font-normal text-slate-500">(Multiple allowed)</span></label>
            <label className="flex items-center justify-center gap-2 w-full border-2 border-dashed border-slate-300 hover:border-rose-400 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 cursor-pointer bg-slate-50/70 hover:bg-rose-50/40 transition">
              <Upload className="h-4 w-4 text-rose-600" />
              <span>{receiptPhotos.length > 0 ? `Add more receipt photos (${receiptPhotos.length} attached)` : 'Choose or capture receipt photo(s)'}</span>
              <input type="file" multiple accept="image/*,.pdf" onChange={e => { handleAddFiles(e.target.files); e.target.value = ''; }} className="sr-only" />
            </label>
          </div>
        </div>

        {photoPreviews.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-700">Attached Receipt Photos ({photoPreviews.length})</span>
              <button type="button" onClick={() => setReceiptPhotos([])} className="text-xs text-rose-600 hover:underline font-medium">Clear all</button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {photoPreviews.map((entry, idx) => (
                <div key={`${entry.file.name}-${idx}`} className="relative rounded-lg border bg-white p-1.5 shadow-sm">
                  <button type="button" onClick={() => removePhotoAt(idx)} title="Remove photo" className="absolute -right-1.5 -top-1.5 rounded-full bg-rose-600 text-white p-0.5 shadow hover:bg-rose-700">
                    <X className="h-3.5 w-3.5" />
                  </button>
                  {entry.previewUrl ? (
                    <img src={entry.previewUrl} alt={entry.file.name} className="w-full h-20 object-cover rounded" />
                  ) : (
                    <div className="w-full h-20 flex items-center justify-center bg-slate-100 rounded text-xs font-bold text-slate-500">PDF</div>
                  )}
                  <p className="mt-1 text-[11px] text-slate-600 truncate" title={entry.file.name}>{entry.file.name}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
            <div className="sm:w-48">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
              <select value={selectedCategory} onChange={e => { setSelectedCategory(e.target.value); setSelectedProductId(''); }} className="w-full border rounded-lg px-3 py-2 text-sm bg-white">
                <option value="ALL">All Categories ({availableCategories.length})</option>
                {availableCategories.map(category => <option key={category} value={category}>{category}</option>)}
              </select>
            </div>
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Select Product Received</label>
              <select value={selectedProductId} onChange={e => setSelectedProductId(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm bg-white">
                <option value="">Choose product / flavor...</option>
                {selectedCategory === 'ALL'
                  ? availableCategories.map(category => {
                      const catProducts = selectableProducts.filter(p => p.category === category);
                      if (catProducts.length === 0) return null;
                      return (
                        <optgroup key={category} label={category}>
                          {catProducts.map(product => (
                            <option key={product.id} value={product.id}>{product.flavor || product.name} ({product.sku})</option>
                          ))}
                        </optgroup>
                      );
                    })
                  : selectableProducts.map(product => (
                      <option key={product.id} value={product.id}>{product.flavor || product.name} ({product.sku})</option>
                    ))}
              </select>
            </div>
            <div className="w-28">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Qty Received</label>
              <input
                type="number"
                min={1}
                step={1}
                value={addQty}
                onChange={e => setAddQty(e.target.value === '' ? '' : Math.max(0, Number(e.target.value)))}
                onFocus={e => e.target.select()}
                className="w-full border rounded-lg px-3 py-2 text-sm text-right bg-white font-semibold"
              />
            </div>
            <button
              type="button"
              disabled={!selectedProductId}
              onClick={() => addProductWithQty(selectedProductId)}
              className="inline-flex items-center justify-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-50 transition"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </div>

          {items.length > 0 ? (
            <div className="overflow-x-auto rounded-lg border bg-white">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b">
                  <tr>
                    <th className="text-left px-3 py-2">Product</th>
                    <th className="px-2 py-2 text-right">Expected</th>
                    <th className="px-2 py-2 text-right">Good Qty</th>
                    <th className="px-2 py-2 text-right">Damaged</th>
                    <th className="px-2 py-2 text-right">Missing</th>
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, index) => {
                    const product = products.find(p => p.id === item.productId);
                    if (!product) return null;
                    return (
                      <tr key={item.productId} className="border-b last:border-b-0">
                        <td className="px-3 py-2">
                          <span className="text-[11px] font-bold text-rose-700 uppercase">{product.category}</span>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span className="font-medium text-slate-800">{product.flavor || product.name}</span>
                        </td>
                        {(['expectedQty', 'receivedGoodQty', 'damagedMeltedQty', 'missingQty'] as const).map(key => (
                          <td key={key} className="px-2 py-2 text-right">
                            <input
                              type="number"
                              min={0}
                              step={1}
                              value={item[key]}
                              onFocus={e => e.target.select()}
                              onChange={e => {
                                const updated = [...items];
                                const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                                updated[index] = { ...item, [key]: val };
                                setItems(updated);
                              }}
                              className="w-20 border rounded px-2 py-1 text-right font-semibold"
                            />
                          </td>
                        ))}
                        <td className="px-2 py-2 text-center">
                          <button type="button" onClick={() => setItems(items.filter(line => line.productId !== item.productId))} className="text-rose-500 hover:text-rose-700">
                            <X className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-2 border-t text-xs text-slate-600">
                <span><strong>{items.length}</strong> product(s) · <strong>{totalGoodUnits}</strong> good unit(s) entering inventory</span>
                <span className="font-bold text-rose-700">Estimated Value: {formatPeso(totalEstimatedValue)}</span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500 text-center py-3">Select a product and enter the quantity received above, then click Add.</p>
          )}
        </div>

        <div><label className="block text-sm font-semibold mb-1">Notes</label><textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} className="w-full border rounded-lg px-3 py-2 text-sm" /></div>
      </div>
      <div className="px-6 py-4 border-t flex justify-end gap-3"><button onClick={() => setShowForm(false)} className="px-4 py-2 border rounded-lg text-sm">Cancel</button><button onClick={handleSubmit} disabled={submitting} className="px-6 py-2 bg-rose-600 text-white rounded-lg text-sm font-semibold disabled:opacity-50">{submitting ? 'Receiving...' : 'Save Receipt and Add to Inventory'}</button></div>
    </div></div>}
  </div>;
}

function RunBoxReceiptsModal({ run, onClose }: { run: DeliveryRun; onClose: () => void }) {
  const stops = run.stops || [];
  const didAutoPrint = useRef(false);

  useEffect(() => {
    if (stops.length === 0 || didAutoPrint.current) return;
    didAutoPrint.current = true;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        window.print();
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [stops.length]);

  const renderStoreReceipt = (stop: DeliveryRun['stops'][number], index: number) => {
    const locationParts = [
      stop.customer?.area || run.area || run.route,
      stop.customer?.subArea,
      stop.customer?.purok,
      stop.customer?.address,
    ].filter(Boolean);
    const totalUnits = (stop.items || []).reduce((sum, item) => sum + (Number(item.loadedQty) || 0), 0);
    const orderSubtotal = (stop.items || []).reduce(
      (sum, item) => sum + (Number(item.loadedQty) || 0) * (Number(item.unitPrice) || 0),
      0,
    );
    const previousBalance = Number(stop.customer?.currentBalance || 0);
    const totalWithPrevBalance = orderSubtotal + previousBalance;

    return (
      <div
        key={stop.id}
        className={`border border-slate-300 rounded-xl p-5 bg-white text-slate-900 break-inside-avoid ${
          index < stops.length - 1 ? 'print-page-break' : ''
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-dashed border-slate-300 pb-3 mb-3">
          <div>
            <p className="text-base font-black tracking-tight text-slate-900">LLANO SELECTA DEALER</p>
            <p className="text-xs font-bold uppercase tracking-wider text-rose-700">
              Box Packing &amp; Store Delivery Receipt
            </p>
          </div>
          <div className="text-right text-xs font-mono">
            <p className="font-bold text-slate-800">{run.runNumber}</p>
            <p className="text-slate-600">
              Stop {index + 1} of {stops.length} · {formatDate(run.deliveryDate)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg bg-slate-50 border border-slate-200 p-3 mb-3 text-xs">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Attach To Store Boxes</p>
            <p className="text-sm font-black text-slate-900 mt-0.5">{stop.storeName}</p>
            {stop.customer?.ownerName && (
              <p className="text-slate-700">Owner/Contact: {stop.customer.ownerName}{stop.customer.contact ? ` · ${stop.customer.contact}` : ''}</p>
            )}
            {!stop.customer?.ownerName && stop.customer?.contact && (
              <p className="text-slate-700">Contact: {stop.customer.contact}</p>
            )}
            {locationParts.length > 0 && (
              <p className="text-slate-600 mt-0.5">{locationParts.join(' · ')}</p>
            )}
          </div>
          <div className="sm:text-right space-y-0.5 text-slate-600">
            <p><span className="font-semibold text-slate-800">Area / Route:</span> {run.area || run.route}</p>
            <p><span className="font-semibold text-slate-800">Driver:</span> {run.driver}</p>
            <p><span className="font-semibold text-slate-800">Vehicle:</span> {run.vehicle || 'Bongo Refrigerated Van'}</p>
            <p><span className="font-semibold text-slate-800">Loaders:</span> {[run.loader1, run.loader2].filter(Boolean).join(', ')}</p>
          </div>
        </div>

        <table className="w-full text-xs border-collapse mb-3">
          <thead>
            <tr className="border-b border-slate-300 text-slate-600">
              <th className="py-1.5 text-left font-bold">Product</th>
              <th className="py-1.5 text-left font-bold">Category</th>
              <th className="py-1.5 text-right font-bold">Qty</th>
              <th className="py-1.5 text-right font-bold">Unit Price</th>
              <th className="py-1.5 text-right font-bold">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {(stop.items || []).map(item => (
              <tr key={item.id}>
                <td className="py-1.5 pr-2 font-medium text-slate-900">{item.productName}</td>
                <td className="py-1.5 pr-2 text-slate-600">{item.category || '—'}</td>
                <td className="py-1.5 text-right font-bold text-slate-900">{item.loadedQty}</td>
                <td className="py-1.5 text-right text-slate-700">{formatPeso(Number(item.unitPrice) || 0)}</td>
                <td className="py-1.5 text-right font-semibold text-slate-900">
                  {formatPeso((Number(item.loadedQty) || 0) * (Number(item.unitPrice) || 0))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="border-t border-dashed border-slate-300 pt-2.5 space-y-1 text-xs">
          <div className="flex justify-between text-slate-600">
            <span>Total Items / Units Packed ({stop.items?.length || 0} line{stop.items?.length === 1 ? '' : 's'})</span>
            <span className="font-bold text-slate-900">{totalUnits} unit(s)</span>
          </div>
          <div className="flex justify-between text-slate-700">
            <span>Order Subtotal</span>
            <span className="font-bold text-slate-900">{formatPeso(orderSubtotal)}</span>
          </div>
          {previousBalance > 0 && (
            <>
              <div className="flex justify-between text-amber-800">
                <span>Previous Balance</span>
                <span className="font-semibold">{formatPeso(previousBalance)}</span>
              </div>
              <div className="flex justify-between text-sm font-black text-rose-700 pt-1 border-t border-slate-200">
                <span>Total Amount Due (incl. Prev. Bal.)</span>
                <span>{formatPeso(totalWithPrevBalance)}</span>
              </div>
            </>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>Checked / Packed by: ____________________</span>
          <span>Store Received by: ____________________</span>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 no-print" onClick={onClose}>
        <div
          className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
          onClick={e => e.stopPropagation()}
        >
          <div className="px-6 py-4 border-b flex flex-wrap items-center justify-between gap-3 bg-slate-50">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Store Box Receipts — {run.runNumber}
              </h3>
              <p className="text-xs text-slate-500">
                {stops.length} store receipt(s) for {run.area || run.route} · Attach each receipt to the store&apos;s boxes
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                disabled={stops.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-semibold text-white shadow-sm disabled:opacity-50"
              >
                <Printer className="h-4 w-4" />
                Print All Receipts ({stops.length})
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close print preview"
                className="rounded-lg border border-slate-300 bg-white p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="overflow-y-auto p-6 space-y-5 bg-slate-100/70">
            {stops.length === 0 ? (
              <p className="text-center py-8 text-sm text-slate-500">No stores found in this delivery run.</p>
            ) : (
              stops.map((stop, index) => renderStoreReceipt(stop, index))
            )}
          </div>
        </div>
      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <div className="print-only bg-white p-6 space-y-6">
            {stops.map((stop, index) => renderStoreReceipt(stop, index))}
            <style>{`
              @media print {
                body > *:not(.print-only) { display: none !important; }
                .print-only { display: block !important; position: static !important; width: 100% !important; }
                .print-page-break { break-after: page; page-break-after: always; }
              }
              @media screen {
                .print-only { display: none !important; }
              }
            `}</style>
          </div>,
          document.body,
        )}
    </>
  );
}

function PrepareLoadTab() {
  const { showToast } = useToast();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [runs, setRuns] = useState<DeliveryRun[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [dispatchingRunId, setDispatchingRunId] = useState<string | null>(null);
  const [printRun, setPrintRun] = useState<DeliveryRun | null>(null);
  const [selectedBookings, setSelectedBookings] = useState<string[]>([]);
  const [area, setArea] = useState('Valencia');
  const [driver, setDriver] = useState('');
  const [loader1, setLoader1] = useState('');
  const [loader2, setLoader2] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ status: 'Booked' });
      if (area) params.set('area', area);
      const [bookingsResponse, runsResponse, productsResponse] = await Promise.all([
        apiRequest<any>(`/bookings?${params}`),
        apiRequest<any>('/delivery'),
        apiRequest<any>('/products'),
      ]);
      setBookings(Array.isArray(bookingsResponse) ? bookingsResponse : []);
      setRuns(Array.isArray(runsResponse) ? runsResponse : runsResponse.runs || []);
      setProducts(Array.isArray(productsResponse) ? productsResponse : productsResponse.products || []);
    } catch (e: any) { showToast(e.message, 'error'); }
    finally { setLoading(false); }
  }, [area, showToast]);
  useEffect(() => { loadData(); }, [loadData]);

  const productMap = new Map(products.map(p => [p.id, p]));
  const getAvailable = (productId: string) => {
    const prod = productMap.get(productId);
    if (!prod) return 0;
    return Math.max(0, (prod.stock ?? 0) - (prod.reservedStock ?? 0));
  };

  const getBookingShortages = (booking: Booking) => {
    const shortages: { name: string; needed: number; available: number }[] = [];
    for (const item of booking.items || []) {
      const available = getAvailable(item.productId);
      if (item.quantity > available) {
        shortages.push({ name: item.productName, needed: item.quantity, available });
      }
    }
    return shortages;
  };

  const getRunShortages = (run: DeliveryRun) => {
    const neededMap = new Map<string, { name: string; needed: number }>();
    for (const stop of run.stops || []) {
      for (const item of stop.items || []) {
        const existing = neededMap.get(item.productId) || { name: item.productName, needed: 0 };
        existing.needed += item.loadedQty;
        neededMap.set(item.productId, existing);
      }
    }
    const shortages: { name: string; needed: number; available: number }[] = [];
    for (const [productId, reqItem] of neededMap.entries()) {
      const available = getAvailable(productId);
      if (reqItem.needed > available) {
        shortages.push({ name: reqItem.name, needed: reqItem.needed, available });
      }
    }
    return shortages;
  };

  const toggleBooking = (id: string) => setSelectedBookings(previous => previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id]);
  const handleCreateRun = async () => {
    if (!area) { showToast('Select an area first', 'warning'); return; }
    if (!selectedBookings.length) { showToast('Select at least one booking in this area', 'warning'); return; }
    if (!driver.trim() || !loader1.trim() || !loader2.trim()) { showToast('Enter the driver and both loaders', 'warning'); return; }
    setSubmitting(true);
    try {
      await apiRequest('/delivery', { method: 'POST', body: JSON.stringify({ area, route: area, deliveryDate: new Date().toISOString(), driver, loader1, loader2, collector: driver, bookingIds: selectedBookings }) });
      showToast('Delivery run created with the selected area bookings.'); setShowForm(false); setSelectedBookings([]); setDriver(''); setLoader1(''); setLoader2(''); await loadData();
    } catch (e: any) { showToast(e.message, 'error'); }
    finally { setSubmitting(false); }
  };
  const handleDispatch = async (runId: string) => {
    if (dispatchingRunId) return;
    if (!confirm('Dispatch this run? Stock will be reserved from inventory.')) return;
    setDispatchingRunId(runId);
    try { await apiRequest(`/delivery/${runId}/dispatch`, { method: 'POST', body: JSON.stringify({}) }); showToast('Run dispatched.'); await loadData(); } catch (e: any) { showToast(e.message, 'error'); }
    finally { setDispatchingRunId(null); }
  };
  const readyRuns = runs.filter(run => run.status === 'Draft' || run.status === 'Prepared');

  return <div className="space-y-4">
    <div className="bg-white rounded-xl border p-4 flex flex-wrap items-end gap-3"><div><label className="block text-xs font-semibold text-slate-600 mb-1">Delivery area</label><select value={area} onChange={e => { setArea(e.target.value); setSelectedBookings([]); }} className="border rounded-lg px-3 py-2 text-sm font-medium"><option value="Valencia">Valencia</option><option value="Cabanglasan">Cabanglasan</option><option value="San Fernando">San Fernando</option></select></div><div className="flex-1 text-sm text-slate-600">{bookings.length} unassigned booking(s) {area ? `for ${area}` : ''}</div><button disabled={!area} onClick={() => setShowForm(true)} className="bg-rose-600 text-white px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-50"><Plus className="inline h-4 w-4 mr-1" />Create Delivery Run</button></div>
    <div className="bg-white rounded-xl border overflow-x-auto"><div className="px-4 py-3 border-b bg-slate-50 font-semibold text-sm">Bookings ready for a run{area ? ` · ${area}` : ''}</div><table className="w-full text-sm"><thead className="bg-slate-50 border-b"><tr><th className="px-4 py-2 w-10"><input type="checkbox" checked={bookings.length > 0 && selectedBookings.length === bookings.length} onChange={e => setSelectedBookings(e.target.checked ? bookings.map(b => b.id) : [])} /></th><th className="text-left px-4 py-2">Booking #</th><th className="text-left px-4 py-2">Store / Customer</th><th className="text-left px-4 py-2">Area · Lugar · Purok</th><th className="text-left px-4 py-2">Stock Status</th><th className="text-right px-4 py-2">Total</th></tr></thead><tbody>{loading ? <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Loading bookings…</td></tr> : bookings.length ? bookings.map(booking => {
      const bookingShortages = getBookingShortages(booking);
      return (
        <tr key={booking.id} className="border-b hover:bg-slate-50 cursor-pointer" onClick={() => toggleBooking(booking.id)}>
          <td className="px-4 py-2"><input type="checkbox" checked={selectedBookings.includes(booking.id)} readOnly /></td>
          <td className="px-4 py-2 font-medium text-rose-700">{booking.bookingNumber}</td>
          <td className="px-4 py-2">{booking.storeName} · {booking.customer?.ownerName || ''}</td>
          <td className="px-4 py-2">{[booking.area, booking.customer?.subArea, booking.customer?.purok].filter(Boolean).join(' · ')}</td>
          <td className="px-4 py-2">
            {bookingShortages.length === 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3 w-3" /> Stock Ready
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-xs font-semibold text-amber-800" title={bookingShortages.map(s => `${s.name}: need ${s.needed}, avail ${s.available}`).join(', ')}>
                <AlertTriangle className="h-3 w-3" /> Needs Stock ({bookingShortages.length})
              </span>
            )}
          </td>
          <td className="px-4 py-2 text-right font-semibold">{formatPeso(booking.subtotal)}</td>
        </tr>
      );
    }) : <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Select an area to see its booked stores and customers.</td></tr>}</tbody></table></div>
    {readyRuns.length > 0 && <div className="bg-white rounded-xl border"><div className="px-4 py-3 border-b bg-amber-50 font-semibold text-sm text-amber-800">Runs ready to dispatch</div>{readyRuns.map(run => {
      const shortages = getRunShortages(run);
      const blocked = shortages.length > 0;
      return (
        <div key={run.id} className="px-4 py-3 border-b last:border-b-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-rose-700">{run.runNumber}</span>
              <span className="text-slate-600">{run.area || run.route} · {run.driver}</span>
              <span className="text-sm text-slate-500">({run.stops?.length || 0} stops)</span>
              {blocked ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2 py-0.5 text-xs font-semibold text-rose-700">
                  <AlertTriangle className="h-3 w-3" /> Cannot Dispatch (No Stock)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" /> Stock Ready
                </span>
              )}
            </div>
            {blocked && (
              <p className="mt-1 text-xs text-rose-700">
                Receive stock first for: {shortages.map(s => `${s.name} (need ${s.needed}, available ${s.available})`).join(' · ')}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPrintRun(run)}
              title="Print box receipts for all stores in this delivery run"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition"
            >
              <Printer className="h-4 w-4 text-rose-600" />
              Print Receipt
            </button>
            <button
              onClick={() => handleDispatch(run.id)}
              disabled={blocked || dispatchingRunId === run.id}
              title={blocked ? 'Receive missing stock before dispatching this run' : 'Dispatch this delivery run'}
              className={`px-4 py-2 rounded-lg text-sm font-semibold shrink-0 transition ${blocked || dispatchingRunId === run.id ? 'bg-slate-200 text-slate-500 cursor-not-allowed' : 'bg-emerald-600 hover:bg-emerald-700 text-white'}`}
            >
              {blocked ? 'Waiting for Stock' : dispatchingRunId === run.id ? 'Dispatching…' : 'Dispatch'}
            </button>
          </div>
        </div>
      );
    })}</div>}
    {showForm && <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setShowForm(false)}><div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full" onClick={e => e.stopPropagation()}><div className="px-6 py-4 border-b flex justify-between"><h3 className="text-lg font-bold">Create {area} Delivery Run</h3><button onClick={() => setShowForm(false)}><X className="h-5 w-5 text-slate-400" /></button></div><div className="p-6 space-y-4"><p className="text-sm text-slate-600">Selected: <strong>{selectedBookings.length}</strong> booking(s) in {area}</p><div className="grid grid-cols-1 sm:grid-cols-2 gap-4"><div><label className="block text-sm font-semibold mb-1">Driver *</label><input value={driver} onChange={e => setDriver(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div><div><label className="block text-sm font-semibold mb-1">Loader 1 *</label><input value={loader1} onChange={e => setLoader1(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div><div><label className="block text-sm font-semibold mb-1">Loader 2 *</label><input value={loader2} onChange={e => setLoader2(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" /></div></div></div><div className="px-6 py-4 border-t flex justify-end gap-3"><button onClick={() => setShowForm(false)} className="px-4 py-2 border rounded-lg text-sm">Cancel</button><button onClick={handleCreateRun} disabled={submitting} className="px-6 py-2 bg-rose-600 text-white rounded-lg text-sm font-semibold disabled:opacity-50">{submitting ? 'Creating…' : 'Create Run'}</button></div></div></div>}
    {printRun && <RunBoxReceiptsModal run={printRun} onClose={() => setPrintRun(null)} />}
  </div>;
}
function DeliveryTab({ onOpenReconciliation }: { onOpenReconciliation?: () => void }) {
  const { showToast } = useToast();
  const [runs, setRuns] = useState<DeliveryRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRun, setSelectedRun] = useState<DeliveryRun | null>(null);
  const [stopForm, setStopForm] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);
  const submissionLock = useRef(false);
  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<any>('/delivery');
      const loadedRuns: DeliveryRun[] = Array.isArray(data) ? data : data.runs || [];
      setRuns(loadedRuns);
      setSelectedRun(current => current ? loadedRuns.find(run => run.id === current.id) ?? null : null);
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);
  useEffect(() => { loadData(); }, [loadData]);

  const handleRecordStop = async (stopId: string) => {
    if (!stopForm || submissionLock.current) return;
    const stop = selectedRun?.stops?.find(item => item.id === stopId);
    if (!stop) { showToast('Refresh the delivery run and try again.', 'error'); return; }
    const quantityErrors = stop.items.map(item => getDeliveryQuantityError(
      item.productName,
      item.loadedQty,
      stopForm.items.find((line: DeliveryFormLine) => line.deliveryItemId === item.id),
    )).filter(Boolean);
    if (quantityErrors.length) { showToast(quantityErrors[0]!, 'warning'); return; }
    if (!String(stopForm.recipientName || '').trim()) { showToast('Enter who received the delivery.', 'warning'); return; }
    const rawBoAmount = stopForm.boAmount === '' ? 0 : Number(stopForm.boAmount);
    if (!Number.isFinite(rawBoAmount) || rawBoAmount < 0 || Math.abs(rawBoAmount * 100 - Math.round(rawBoAmount * 100)) > 0.000001) {
      showToast('Enter a valid non-negative BO amount with up to two decimal places.', 'warning');
      return;
    }
    const grossProductBill = stop.items.reduce((sum, item) => {
      const line = stopForm.items.find((entry: DeliveryFormLine) => entry.deliveryItemId === item.id);
      return sum + Number(line?.acceptedQty || 0) * Number(item.unitPrice || 0);
    }, 0);
    if (rawBoAmount > grossProductBill) {
      showToast('Total BO amount cannot exceed the gross product bill.', 'warning');
      return;
    }

    submissionLock.current = true;
    setSubmitting(true);
    try {
      await apiRequest(`/delivery/stops/${stopId}/record`, {
        method: 'POST',
        body: JSON.stringify({
          recipientName: stopForm.recipientName.trim(),
          boAmount: rawBoAmount,
          notes: stopForm.notes,
          items: stopForm.items.map((line: DeliveryFormLine) => ({
            id: line.deliveryItemId,
            acceptedQty: Number(line.acceptedQty),
          })),
        }),
      });
      showToast('Delivery recorded. Invoice created; payment can be marked in Sales & Reports.');
      setStopForm(null);
      await loadData();
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      submissionLock.current = false;
      setSubmitting(false);
    }
  };
  const markBackload = async (stopId: string) => {
    if (submissionLock.current) return;
    const reason = window.prompt('Why could the store not receive the delivery?', 'Store closed');
    if (!reason?.trim()) return;
    submissionLock.current = true;
    setSubmitting(true);
    try { await apiRequest(`/delivery/stops/${stopId}/fail`, { method: 'POST', body: JSON.stringify({ reason: reason.trim() }) }); showToast('Stop marked as failed; full load recorded as backload.'); await loadData(); } catch (e: any) { showToast(e.message, 'error'); }
    finally { submissionLock.current = false; setSubmitting(false); }
  };

  return (
    <div className="space-y-4">
      {onOpenReconciliation && <div className="flex justify-end"><button type="button" onClick={onOpenReconciliation} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Reconcile completed runs</button></div>}
      <div className="overflow-x-auto rounded-xl border bg-white">
        <table className="w-full text-sm">
          <thead className="border-b bg-slate-50"><tr><th className="px-4 py-3 text-left">Run #</th><th className="px-4 py-3 text-left">Area</th><th className="px-4 py-3 text-left">Driver</th><th className="px-4 py-3 text-center">Stops</th><th className="px-4 py-3 text-center">Status</th><th className="px-4 py-3 text-center">Actions</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr> : runs.length === 0 ? <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">No delivery runs</td></tr> : runs.map(run => (
              <tr key={run.id} className="border-b hover:bg-slate-50">
                <td className="px-4 py-3 font-medium text-rose-700">{run.runNumber}</td><td className="px-4 py-3">{run.area || run.route}</td><td className="px-4 py-3">{run.driver}</td><td className="px-4 py-3 text-center">{run.stops?.length || 0}</td>
                <td className="px-4 py-3 text-center"><span className={`rounded-full border px-2 py-1 text-xs font-semibold ${getStatusColor(run.status)}`}>{run.status}</span></td>
                <td className="px-4 py-3 text-center"><button type="button" onClick={() => { setStopForm(null); setSelectedRun(selectedRun?.id === run.id ? null : run); }} className="text-sm font-semibold text-rose-600 hover:underline">{selectedRun?.id === run.id ? 'Hide stops' : 'Open stops'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedRun && <div className="rounded-xl border bg-white">
        <div className="border-b bg-slate-50 px-4 py-3"><h4 className="font-semibold">{selectedRun.area || selectedRun.route} · {selectedRun.runNumber}</h4></div>
        {selectedRun.stops?.map((stop, index) => {
          const stopInvoice = (stop as any).invoice;
          const activeForm = stopForm?.stopId === stop.id;
          const orderAmount = (lines: DeliveryFormLine[]) => lines.reduce((sum: number, line: DeliveryFormLine) => {
            const item = stop.items?.find(entry => entry.id === line.deliveryItemId);
            return sum + (Number(line.acceptedQty) || 0) * Number(item?.unitPrice || 0);
          }, 0);
          const previousBalance = Number(stop.customer?.currentBalance || 0);
          const orderTotal = activeForm ? orderAmount(stopForm.items) : 0;
          const currentBoTotal = activeForm && stopForm.boAmount !== '' ? Number(stopForm.boAmount) || 0 : 0;
          const finalProductBill = Math.max(0, orderTotal - currentBoTotal);
          const totalBill = finalProductBill + previousBalance;
          const quantityErrors = activeForm ? stop.items.map(item => getDeliveryQuantityError(
            item.productName,
            item.loadedQty,
            stopForm.items.find((line: DeliveryFormLine) => line.deliveryItemId === item.id),
          )).filter((error): error is string => Boolean(error)) : [];
          const invalidQuantity = quantityErrors.length > 0;
          const invalidBoAmount = activeForm && (
            stopForm.boAmount === ''
            || !Number.isFinite(Number(stopForm.boAmount))
            || Number(stopForm.boAmount) < 0
            || currentBoTotal > orderTotal
            || Math.abs(Number(stopForm.boAmount) * 100 - Math.round(Number(stopForm.boAmount) * 100)) >= 0.000001
          );
          const canSave = activeForm
            && !submitting
            && !invalidQuantity
            && !invalidBoAmount
            && Boolean(String(stopForm.recipientName || '').trim());

          return <div key={stop.id} className="border-b px-4 py-3 last:border-b-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><span className="font-medium">#{index + 1}: {stop.storeName}</span><span className={`ml-2 rounded-full border px-2 py-0.5 text-xs font-semibold ${getStatusColor(stop.status)}`}>{stop.status}</span></div>
              {selectedRun.status === 'In Transit' && (stop.status === 'Pending' || stop.status === 'In Progress') && <div className="flex gap-2">
                <button type="button" disabled={submitting} onClick={() => setStopForm({ stopId: stop.id, recipientName: '', boAmount: 0, notes: '', items: (stop.items || []).map(item => ({ deliveryItemId: item.id, acceptedQty: item.loadedQty })) })} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60">Record Delivery</button>
                <button type="button" disabled={submitting} onClick={() => markBackload(stop.id)} className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60">Failed / Backload</button>
              </div>}
            </div>
            {stop.status === 'Failed' && <p className="mt-2 text-sm text-amber-700 font-medium">Backload recorded: {stop.notes || 'Delivery failed'}</p>}
            {!activeForm && stopInvoice && <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border bg-slate-50 p-3 text-xs sm:grid-cols-3 xl:grid-cols-6">
              <div>Gross loaded total: <strong>{formatPeso(Number(stopInvoice.grossDeliveryAmount) || 0)}</strong></div>
              <div>BO deduction: <strong className="text-rose-700">−{formatPeso(Number(stopInvoice.boDeductionAmount) || 0)}</strong></div>
              <div>Net product bill: <strong>{formatPeso(Number(stopInvoice.billableProductAmount) || 0)}</strong></div>
              <div>Previous balance: <strong className="text-amber-700">{formatPeso(Number(stopInvoice.priorBalance) || 0)}</strong></div>
              <div>Total bill due: <strong className="text-rose-700">{formatPeso(Number(stopInvoice.netAmountDue) || 0)}</strong></div>
              <div>Payment status: <span className={`ml-1 font-bold ${Number(stopInvoice.balanceRemaining) <= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{stopInvoice.paymentStatus || (Number(stopInvoice.balanceRemaining) <= 0 ? 'Paid' : 'Unpaid')}</span></div>
            </div>}

            {activeForm && <div className="mt-3 space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
              <div className="overflow-x-auto rounded-lg border bg-white">
                <table className="w-full min-w-[680px] table-fixed text-sm">
                  <colgroup><col className="w-[40%]" /><col className="w-[15%]" /><col className="w-[15%]" /><col className="w-[15%]" /><col className="w-[15%]" /></colgroup>
                  <thead className="bg-slate-50"><tr className="text-left"><th className="px-3 py-2">Product</th><th className="px-2 py-2 text-right">Loaded</th><th className="px-2 py-2 text-right">Accepted Qty</th><th className="px-2 py-2 text-right">Unit Price</th><th className="px-2 py-2 text-right">Line Total</th></tr></thead>
                  <tbody>{stop.items?.map(item => {
                    const line = stopForm.items.find((entry: DeliveryFormLine) => entry.deliveryItemId === item.id);
                    const updateLine = (value: string) => {
                      setStopForm((current: any) => ({
                        ...current,
                        items: current.items.map((entry: DeliveryFormLine) => entry.deliveryItemId === item.id
                          ? { ...entry, acceptedQty: value === '' ? '' : Number(value) }
                          : entry),
                      }));
                    };
                    const lineError = getDeliveryQuantityError(item.productName, item.loadedQty, line);
                    return <React.Fragment key={item.id}>
                      <tr className="border-t">
                        <td className="break-words px-3 py-2 font-medium">{item.productName}</td>
                        <td className="px-2 py-2 text-right text-slate-500">{item.loadedQty}</td>
                        <td className="px-2 py-2 text-right">
                          <input
                            type="number"
                            min={0}
                            step={1}
                            max={item.loadedQty}
                            value={line?.acceptedQty ?? ''}
                            onChange={event => updateLine(event.target.value)}
                            className="h-10 w-24 rounded-md border border-slate-300 px-2 text-right focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100 font-semibold"
                            aria-label={`${item.productName} accepted quantity`}
                          />
                        </td>
                        <td className="px-2 py-2 text-right text-slate-600">{formatPeso(item.unitPrice)}</td>
                        <td className="px-2 py-2 text-right font-semibold text-slate-800">{formatPeso(Math.max(0, (Number(line?.acceptedQty) || 0) * Number(item.unitPrice)))}</td>
                      </tr>
                      {lineError && <tr><td colSpan={5} className="px-3 pb-2 text-xs font-medium text-red-700">{lineError}</td></tr>}
                    </React.Fragment>;
                  })}</tbody>
                </table>
              </div>
              {invalidQuantity && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{quantityErrors[0]}</div>}

              {/* Separated Total BO Amount Section */}
              <div className="rounded-xl border border-rose-200 bg-white p-4 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <label className="block text-sm font-bold text-slate-800">
                      Total Bad Order (BO) / Melted Amount (₱)
                    </label>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Enter the total peso amount of all damaged or melted items returned by this customer. Deducted directly from bill.
                    </p>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <span className="absolute left-3 top-2.5 text-slate-400 font-bold">₱</span>
                    <input
                      type="number"
                      min={0}
                      max={orderTotal}
                      step="0.01"
                      value={stopForm.boAmount}
                      onChange={e => setStopForm({ ...stopForm, boAmount: e.target.value === '' ? '' : Number(e.target.value) })}
                      placeholder="0.00"
                      className="h-11 w-full rounded-lg border border-slate-300 pl-8 pr-3 text-right text-sm font-bold text-rose-700 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-100"
                    />
                  </div>
                </div>
              </div>

              {/* Calculations Summary Card */}
              <div className="grid grid-cols-1 gap-3 rounded-lg border bg-white p-4 text-sm sm:grid-cols-2 xl:grid-cols-5">
                <div><span className="text-slate-500 text-xs block">Gross Product Bill</span> <strong>{formatPeso(orderTotal)}</strong></div>
                <div><span className="text-slate-500 text-xs block">Total BO Deduction</span> <strong className="text-rose-700">−{formatPeso(currentBoTotal)}</strong></div>
                <div><span className="text-slate-500 text-xs block">Net Product Bill</span> <strong>{formatPeso(finalProductBill)}</strong></div>
                <div className="bg-amber-50/70 p-2 rounded-lg border border-amber-200"><span className="text-amber-800 text-xs block font-medium">Previous Balance</span> <strong className="text-amber-900 font-bold">{formatPeso(previousBalance)}</strong></div>
                <div className="bg-rose-50 p-2 rounded-lg border border-rose-200"><span className="text-rose-700 text-xs block font-medium">Total Balance to Pay</span> <strong className="text-rose-800 font-bold text-base">{formatPeso(totalBill)}</strong></div>
              </div>

              {/* Notice Banner */}
              <div className="rounded-lg bg-blue-50 border border-blue-200 p-3 text-xs text-blue-800 flex items-center justify-between">
                <span>ℹ️ <strong>Payment Recording Notice:</strong> Payment collection is recorded and marked as paid in the <strong>Sales &amp; Reports</strong> module under Official Receipts &amp; Billing.</span>
              </div>

              {/* Received By and Notes */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-semibold">Received by <span className="text-red-600">*</span></label>
                  <input
                    required
                    placeholder="Name of store owner or staff who accepted delivery"
                    value={stopForm.recipientName}
                    onChange={e => setStopForm({ ...stopForm, recipientName: e.target.value })}
                    className="h-11 w-full rounded-md border border-slate-300 px-3 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold">Delivery Notes (optional)</label>
                  <input
                    value={stopForm.notes}
                    onChange={e => setStopForm({ ...stopForm, notes: e.target.value })}
                    className="h-11 w-full rounded-md border border-slate-300 px-3 text-sm"
                    placeholder="Optional delivery notes or comments"
                  />
                </div>
              </div>

              {activeForm && !String(stopForm.recipientName || '').trim() && <p className="text-xs text-amber-800">Received by is required.</p>}
              {invalidBoAmount && <p role="alert" className="text-xs text-red-700">Enter a valid BO amount between ₱0.00 and {formatPeso(orderTotal)}.</p>}

              <div className="flex flex-col-reverse justify-end gap-2 border-t pt-3 sm:flex-row">
                <button type="button" onClick={() => setStopForm(null)} disabled={submitting} className="h-11 rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60">Cancel</button>
                <button type="button" onClick={() => handleRecordStop(stop.id)} disabled={!canSave} className="flex h-11 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-400 disabled:text-white">
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submitting ? 'Saving delivery…' : 'Save Delivery Record'}
                </button>
              </div>
            </div>}
          </div>;
        })}
      </div>}
    </div>
  );
}
// â”€â”€â”€ MAIN â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
interface OrdersDeliveryProps {
  activeSubTab?: OrdersDeliveryTab;
  setActiveSubTab?: (tab: OrdersDeliveryTab) => void;
  onOpenReconciliation?: () => void;
}

export default function OrdersDelivery({ activeSubTab: controlledTab, setActiveSubTab: controlledSetTab, onOpenReconciliation }: OrdersDeliveryProps = {}) {
  const [internalTab, setInternalTab] = useState<SubTab>('bookings');
  const activeSubTab = controlledTab ?? internalTab;
  const setActiveSubTab = controlledSetTab ?? setInternalTab;
  return (
    <div>
      <div className="flex overflow-x-auto border-b mb-6">{subTabs.map(tab => { const Icon = tab.icon; const isActive = activeSubTab === tab.id; return (<button key={tab.id} onClick={() => setActiveSubTab(tab.id)} className={`flex items-center gap-2 px-4 py-3 text-sm font-semibold whitespace-nowrap border-b-2 transition ${isActive ? 'border-rose-600 text-rose-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}><Icon className="h-4 w-4" />{tab.label}</button>); })}</div>
      {activeSubTab === 'bookings' && <BookingsTab />}
      {activeSubTab === 'receiving' && <StockReceivingTab />}
      {activeSubTab === 'prepare' && <PrepareLoadTab />}
      {activeSubTab === 'delivery' && <DeliveryTab onOpenReconciliation={onOpenReconciliation} />}
    </div>
  );
}
