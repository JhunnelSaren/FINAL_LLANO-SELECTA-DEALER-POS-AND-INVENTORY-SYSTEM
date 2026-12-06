import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/common/Toast';
import { getAuthToken } from '../utils/api';
import { formatPeso, formatDate, formatDateTime } from '../utils/formatters';

// â”€â”€â”€ TypeScript Interfaces â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

interface Payment {
  id: string;
  amount: number;
  method: 'Cash' | 'GCash' | 'Check' | 'Bank Transfer';
  reference?: string;
  createdAt: string;
  notes?: string;
}

interface Invoice {
  id: string;
  invoiceNumber: string;
  customer: { id: string; name: string };
  deliveryRun?: { runNumber: string };
  totalAmount: number;
  grossDeliveryAmount: number;
  billableProducts: number;
  boDeductionAmount: number;
  shortDeductionAmount: number;
  intactReturnDeductionAmount: number;
  priorBalance: number;
  paidAmount: number;
  amountCollected: number;
  balance: number;
  status: 'UNPAID' | 'PARTIAL' | 'PAID' | 'OVERDUE';
  createdAt: string;
  payments: Payment[];
}

interface ReconciliationRecord {
  id: string;
  deliveryRunId?: string;
  deliveryRun: { runNumber: string; route: string; runDate: string };
  expectedCash: number;
  actualCash: number;
  variance: number;
  status: string;
  notes?: string;
  approvedBy?: { name: string };
  createdAt: string;
}

interface QuotaEntry {
  id: string;
  amount: number;
  entryDate: string;
  selectaPosRef: string;
  remarks?: string;
  enteredBy: string;
}

interface Quota {
  id?: string;
  monthYear: string;
  target: number;
  achieved: number;
  deliveredSales?: number;
  deliveredOrdersCount?: number;
  manualSales?: number;
  percentage: number;
  remaining: number;
  entries: QuotaEntry[];
}

function manilaMonthValue() {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit' }).formatToParts(new Date());
  const year = parts.find(part => part.type === 'year')?.value ?? '2026';
  const month = parts.find(part => part.type === 'month')?.value ?? '01';
  return `${year}-${month}`;
}

interface SalesByProduct { name: string; sku: string; qty: number; revenue: number; }
interface SalesByCustomer { name: string; orders: number; revenue: number; }
interface SalesByRoute { route: string; orders: number; revenue: number; }
interface SalesReport {
  totalSales: number;
  totalOrders: number;
  byProduct: SalesByProduct[];
  byCustomer: SalesByCustomer[];
  byRoute: SalesByRoute[];
}

interface FulfillmentProduct { name: string; ordered: number; delivered: number; shortage: number; rate: number; }
interface FulfillmentReport {
  totalOrdered: number;
  totalDelivered: number;
  totalShortages: number;
  byProduct: FulfillmentProduct[];
}

interface ReceivableCustomer { name: string; balance: number; oldestInvoice: string; invoiceCount: number; }
interface ReceivablesReport {
  totalOutstanding: number;
  customers: ReceivableCustomer[];
}

interface CashDiscrepancyRecord { runNumber: string; route: string; date: string; expected: number; actual: number; variance: number; }
interface CashDiscrepanciesReport {
  records: CashDiscrepancyRecord[];
  totalVariance: number;
}

interface FreezerCustomer { name: string; freezerCount: number; lastVerified: string; status: string; }
interface FreezerComplianceReport {
  totalFreezers: number;
  compliantCount: number;
  dueSoonCount: number;
  overdueCount: number;
  complianceRate: number;
  freezers: Array<{ serialNumber: string; barcode: string; model: string; assignedStoreName: string; area: string; lastVerifiedAt: string | null; status: string }>;
}

interface StaffMember { name: string; role: string; bookings: number; deliveries: number; tripsLoaded?: number; collections: number; totalCollected?: number; }
interface StaffReport {
  staff: StaffMember[];
}

type TabId = 'receipts' | 'collection' | 'quota' | 'reports';
export type SalesReportsTab = TabId;

// â”€â”€â”€ Helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function getToken(): string {
  return getAuthToken() || '';
}

function authHeaders(): HeadersInit {
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` };
}

function Spinner() {
  return (
    <div className="flex justify-center items-center py-12">
      <div className="animate-spin rounded-full h-10 w-10 border-4 border-rose-600 border-t-transparent" />
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const key = status.trim().toUpperCase();
  const map: Record<string, string> = {
    PAID: 'bg-green-100 text-green-800',
    PARTIAL: 'bg-yellow-100 text-yellow-800',
    UNPAID: 'bg-red-100 text-red-800',
    OVERDUE: 'bg-red-200 text-red-900 font-semibold',
    DUE: 'bg-red-100 text-red-800',
    'DUE SOON': 'bg-amber-100 text-amber-800',
    COMPLIANT: 'bg-green-100 text-green-800',
    DRAFT: 'bg-gray-100 text-gray-700',
    SUBMITTED: 'bg-blue-100 text-blue-800',
    'PENDING APPROVAL': 'bg-amber-100 text-amber-800',
    APPROVED: 'bg-green-100 text-green-800',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${map[key] ?? 'bg-gray-100 text-gray-600'}`}>
      {status}
    </span>
  );
}

// â”€â”€â”€ Print Receipt â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function PrintReceipt({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const handlePrint = () => window.print();

  return (
    <>
      {/* Screen overlay */}
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 no-print">
        <div className="bg-white rounded-lg shadow-2xl p-6 w-full max-w-md">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-bold text-gray-800">Print Receipt</h2>
            <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl font-bold">×</button>
          </div>
          <div id="receipt-content" className="border rounded p-4 text-sm font-mono text-gray-800">
            <div className="text-center mb-3">
              <p className="font-bold text-base">LLANO SELECTA DEALER</p>
              <p className="text-xs text-gray-500">Official Receipt</p>
              <hr className="my-2" />
            </div>
            <div className="space-y-1 mb-3">
              <p><span className="font-semibold">Invoice #:</span> {invoice.invoiceNumber}</p>
              <p><span className="font-semibold">Date:</span> {formatDate(invoice.createdAt)}</p>
              <p><span className="font-semibold">Customer:</span> {invoice.customer.name}</p>
              {invoice.deliveryRun && (
                <p><span className="font-semibold">Delivery Run:</span> {invoice.deliveryRun.runNumber}</p>
              )}
            </div>
            <hr className="my-2" />
            <div className="space-y-1 mb-3">
              <div className="flex justify-between"><span>Loaded product total</span><span>{formatPeso(invoice.grossDeliveryAmount)}</span></div>
              {invoice.shortDeductionAmount > 0 && <div className="flex justify-between text-amber-700"><span>Short / missing items</span><span>−{formatPeso(invoice.shortDeductionAmount)}</span></div>}
              {invoice.boDeductionAmount > 0 && <div className="flex justify-between text-rose-700"><span>BO returned / credited</span><span>−{formatPeso(invoice.boDeductionAmount)}</span></div>}
              {invoice.intactReturnDeductionAmount > 0 && <div className="flex justify-between"><span>Intact items returned</span><span>−{formatPeso(invoice.intactReturnDeductionAmount)}</span></div>}
              <div className="flex justify-between"><span>Net product bill</span><span>{formatPeso(invoice.billableProducts)}</span></div>
              {invoice.priorBalance > 0 && <div className="flex justify-between"><span>Previous balance</span><span>{formatPeso(invoice.priorBalance)}</span></div>}
              <div className="flex justify-between font-semibold">
                <span>Total Bill</span><span>{formatPeso(invoice.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-green-700">
                <span>Amount Collected</span><span>{formatPeso(invoice.amountCollected)}</span>
              </div>
              <div className="flex justify-between text-slate-600"><span>Applied to balance</span><span>{formatPeso(invoice.paidAmount)}</span></div>
              <div className={`flex justify-between font-bold ${invoice.balance > 0 ? 'text-red-600' : 'text-green-700'}`}>
                <span>Balance Due</span><span>{formatPeso(invoice.balance)}</span>
              </div>
            </div>
            {invoice.payments.length > 0 && (
              <>
                <hr className="my-2" />
                <p className="font-semibold mb-1">Payment History</p>
                {invoice.payments.map(p => (
                  <div key={p.id} className="flex justify-between text-xs">
                    <span>{formatDate(p.createdAt)} — {p.method}</span>
                    <span>{formatPeso(p.amount)}</span>
                  </div>
                ))}
              </>
            )}
            <hr className="my-3" />
            <p className="text-center text-xs text-gray-500">Thank you for your business!</p>
          </div>
          <div className="flex gap-2 mt-4">
            <button onClick={handlePrint} className="flex-1 bg-rose-600 hover:bg-rose-700 text-white rounded px-4 py-2 text-sm font-semibold">
              Print
            </button>
            <button onClick={onClose} className="flex-1 border border-gray-300 text-gray-700 rounded px-4 py-2 text-sm hover:bg-gray-50">
              Close
            </button>
          </div>
        </div>
      </div>

      {/* Printable area */}
      <div className="print-only fixed inset-0 bg-white z-[9999] p-8 text-sm font-mono text-gray-900">
        <div className="max-w-sm mx-auto">
          <div className="text-center mb-4">
            <p className="font-bold text-lg">LLANO SELECTA DEALER</p>
            <p className="text-xs text-gray-500">Official Receipt</p>
            <hr className="my-2" />
          </div>
          <p><strong>Invoice #:</strong> {invoice.invoiceNumber}</p>
          <p><strong>Date:</strong> {formatDate(invoice.createdAt)}</p>
          <p><strong>Customer:</strong> {invoice.customer.name}</p>
          {invoice.deliveryRun && <p><strong>Delivery Run:</strong> {invoice.deliveryRun.runNumber}</p>}
          <hr className="my-3" />
          <div className="flex justify-between"><span>Loaded product total</span><span>{formatPeso(invoice.grossDeliveryAmount)}</span></div>
          {invoice.shortDeductionAmount > 0 && <div className="flex justify-between text-amber-700"><span>Short / missing items</span><span>−{formatPeso(invoice.shortDeductionAmount)}</span></div>}
          {invoice.boDeductionAmount > 0 && <div className="flex justify-between text-rose-700"><span>BO returned / credited</span><span>−{formatPeso(invoice.boDeductionAmount)}</span></div>}
          {invoice.intactReturnDeductionAmount > 0 && <div className="flex justify-between"><span>Intact items returned</span><span>−{formatPeso(invoice.intactReturnDeductionAmount)}</span></div>}
          <div className="flex justify-between"><span>Net product bill</span><span>{formatPeso(invoice.billableProducts)}</span></div>
          {invoice.priorBalance > 0 && <div className="flex justify-between"><span>Previous balance</span><span>{formatPeso(invoice.priorBalance)}</span></div>}
          <div className="flex justify-between font-semibold"><span>Total Bill</span><span>{formatPeso(invoice.totalAmount)}</span></div>
          <div className="flex justify-between text-green-700"><span>Amount Collected</span><span>{formatPeso(invoice.amountCollected)}</span></div>
          <div className="flex justify-between"><span>Applied to balance</span><span>{formatPeso(invoice.paidAmount)}</span></div>
          <div className="flex justify-between font-bold"><span>Balance Due</span><span>{formatPeso(invoice.balance)}</span></div>
          {invoice.payments.length > 0 && (
            <>
              <hr className="my-3" />
              <p className="font-semibold mb-1">Payment History</p>
              {invoice.payments.map(p => (
                <div key={p.id} className="flex justify-between text-xs">
                  <span>{formatDate(p.createdAt)} — {p.method} {p.reference ? `(${p.reference})` : ''}</span>
                  <span>{formatPeso(p.amount)}</span>
                </div>
              ))}
            </>
          )}
          <hr className="my-3" />
          <p className="text-center text-xs text-gray-500">Thank you for your business!</p>
        </div>
      </div>

      <style>{`
        @media print {
          body > *:not(.print-only) { display: none !important; }
          .print-only { display: block !important; position: static !important; }
          .no-print { display: none !important; }
        }
        @media screen {
          .print-only { display: none !important; }
        }
      `}</style>
    </>
  );
}

// â”€â”€â”€ Payment Modal â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function PaymentModal({
  invoice,
  onClose,
  onSuccess,
}: {
  invoice: Invoice;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { showToast } = useToast();
  const [amount, setAmount] = useState<string>(String(invoice.balance));
  const [method, setMethod] = useState<'Cash' | 'GCash' | 'Check' | 'Bank Transfer'>('Cash');
  const [reference, setReference] = useState('');
  const [bankName, setBankName] = useState('');
  const [checkDate, setCheckDate] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);

  const handleQuickAmount = (val: number) => {
    setAmount(val.toFixed(2));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      showToast('Enter a valid amount', 'error');
      return;
    }
    if (numAmount > invoice.balance) {
      showToast('Amount exceeds remaining balance', 'error');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/invoices/${invoice.id}/payments`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ amount: numAmount, paymentMethod: method, referenceNumber: reference, bankName, checkDate, notes }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to record payment');
      }
      showToast('Payment recorded successfully! Invoice status updated.', 'success');
      onSuccess();
      onClose();
    } catch (error: any) {
      showToast(error.message || 'Failed to record payment', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-lg border border-gray-100">
        <div className="flex justify-between items-center mb-4 pb-3 border-b border-gray-100">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Record Customer Payment</h2>
            <p className="text-xs text-gray-500">Apply cash, GCash, or check payment to invoice</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl font-bold leading-none">×</button>
        </div>

        {/* Invoice Summary Card */}
        <div className="mb-4 p-4 bg-gradient-to-br from-rose-50 to-orange-50 rounded-xl border border-rose-100 text-sm">
          <div className="flex justify-between items-start mb-2">
            <div>
              <p className="text-xs text-gray-500 font-medium">Customer Store</p>
              <p className="font-bold text-gray-900 text-base">{invoice.customer.name}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-500 font-medium">Invoice #</p>
              <p className="font-mono font-bold text-rose-700">{invoice.invoiceNumber}</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-rose-200/60 text-xs">
            <div>
              <span className="text-gray-500">Total Bill:</span>
              <p className="font-semibold text-gray-800">{formatPeso(invoice.totalAmount)}</p>
            </div>
            <div>
              <span className="text-gray-500">Already Paid:</span>
              <p className="font-semibold text-green-700">{formatPeso(invoice.amountCollected)}</p>
            </div>
            <div>
              <span className="text-gray-500">Balance Due:</span>
              <p className="font-bold text-red-600 text-sm">{formatPeso(invoice.balance)}</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block text-sm font-semibold text-gray-700">Payment Amount (₱)</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickAmount(invoice.balance)}
                  className="text-xs bg-rose-100 hover:bg-rose-200 text-rose-800 font-semibold px-2 py-0.5 rounded transition-colors"
                >
                  Pay Full ({formatPeso(invoice.balance)})
                </button>
                {invoice.balance > 100 && (
                  <button
                    type="button"
                    onClick={() => handleQuickAmount(Math.round(invoice.balance / 2))}
                    className="text-xs bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium px-2 py-0.5 rounded transition-colors"
                  >
                    50% ({formatPeso(Math.round(invoice.balance / 2))})
                  </button>
                )}
              </div>
            </div>
            <input
              type="number"
              min="0.01"
              max={invoice.balance}
              step="0.01"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              required
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-base font-semibold focus:outline-none focus:ring-2 focus:ring-rose-500 text-gray-900"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Payment Method</label>
            <div className="grid grid-cols-4 gap-2">
              {(['Cash', 'GCash', 'Check', 'Bank Transfer'] as const).map(m => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMethod(m)}
                  className={`py-2 text-xs font-semibold rounded-lg border transition-all ${
                    method === m
                      ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                      : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {(method === 'Check' || method === 'GCash' || method === 'Bank Transfer') && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {method === 'Check' ? 'Check Number *' : `${method} Reference / Ref # *`}
              </label>
              <input
                type="text"
                value={reference}
                onChange={e => setReference(e.target.value)}
                placeholder={method === 'Check' ? 'e.g. CHK-109283' : 'e.g. 90283019283'}
                required
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>
          )}

          {method === 'Check' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Bank Name *</label>
                <input
                  value={bankName}
                  onChange={e => setBankName(e.target.value)}
                  placeholder="e.g. BDO, BPI, Landbank"
                  required
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Check Date *</label>
                <input
                  type="date"
                  value={checkDate}
                  onChange={e => setCheckDate(e.target.value)}
                  required
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes / Remarks (optional)</label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={2}
              placeholder="e.g. Customer paid in full at office / route collection"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>

          <div className="flex gap-2 pt-2 border-t border-gray-100">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors shadow-sm"
            >
              {loading ? 'Processing Payment…' : `Confirm & Save Payment (${formatPeso(Number(amount) || 0)})`}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="border border-gray-300 text-gray-700 rounded-lg px-4 py-2.5 text-sm hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Sub-tab: Receipts & Customer Bills ────────────────────────────────────

function ReceiptsTab() {
  const { showToast } = useToast();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [paymentTarget, setPaymentTarget] = useState<Invoice | null>(null);
  const [printTarget, setPrintTarget] = useState<Invoice | null>(null);

  const fetchInvoices = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('paymentStatus', statusFilter);
      if (startDate) params.set('dateFrom', startDate);
      if (endDate) params.set('dateTo', endDate);
      const res = await fetch(`/api/invoices?${params}`, { headers: authHeaders() });
      if (!res.ok) throw new Error();
      const data = await res.json();
      const rows = Array.isArray(data) ? data : data.invoices ?? [];
      setInvoices(rows.map((row: any) => ({
        id: row.id,
        invoiceNumber: row.invoiceNumber,
        customer: { id: row.customerId, name: row.storeName },
        deliveryRun: row.deliveryStop?.deliveryRun,
        totalAmount: Number(row.netAmountDue),
        grossDeliveryAmount: Number(row.grossDeliveryAmount) || Number(row.billableProductAmount || 0) + Number(row.boDeductionAmount || 0) + Number(row.shortDeductionAmount || 0) + Number(row.intactReturnDeductionAmount || 0),
        billableProducts: Number(row.billableProductAmount) || 0,
        boDeductionAmount: Number(row.boDeductionAmount) || 0,
        shortDeductionAmount: Number(row.shortDeductionAmount) || 0,
        intactReturnDeductionAmount: Number(row.intactReturnDeductionAmount) || 0,
        priorBalance: Number(row.priorBalance) || 0,
        paidAmount: Number(row.totalPaid),
        amountCollected: (row.payments ?? []).reduce((sum: number, payment: any) => sum + (Number(payment.amount) || 0), 0),
        balance: Number(row.balanceRemaining),
        status: String(row.paymentStatus).toUpperCase() as 'UNPAID' | 'PARTIAL' | 'PAID' | 'OVERDUE',
        createdAt: row.invoiceDate,
        payments: (row.payments ?? []).map((payment: any) => ({
          id: payment.id,
          amount: Number(payment.amount),
          method: payment.paymentMethod,
          reference: payment.referenceNumber,
          createdAt: payment.recordedAt,
          notes: payment.notes,
        })),
      })));
    } catch {
      showToast('Failed to load invoices', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, startDate, endDate, showToast]);

  useEffect(() => { fetchInvoices(); }, [fetchInvoices]);

  // Derived filter for real-time search
  const filteredInvoices = invoices.filter(inv => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      inv.invoiceNumber.toLowerCase().includes(term) ||
      inv.customer.name.toLowerCase().includes(term) ||
      (inv.deliveryRun?.runNumber && inv.deliveryRun.runNumber.toLowerCase().includes(term))
    );
  });

  // KPI calculations
  const totalBilled = invoices.reduce((s, i) => s + i.totalAmount, 0);
  const unpaidInvoices = invoices.filter(i => i.status === 'UNPAID');
  const unpaidTotal = unpaidInvoices.reduce((s, i) => s + i.balance, 0);
  const partialInvoices = invoices.filter(i => i.status === 'PARTIAL');
  const partialTotal = partialInvoices.reduce((s, i) => s + i.balance, 0);
  const paidInvoices = invoices.filter(i => i.status === 'PAID');
  const paidTotal = invoices.reduce((s, i) => s + i.paidAmount, 0);

  return (
    <div className="space-y-4">
      {/* Quick KPI Status Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter('')}
          className={`p-4 rounded-xl border text-left transition-all ${
            statusFilter === ''
              ? 'bg-rose-50 border-rose-400 shadow-sm ring-2 ring-rose-200'
              : 'bg-white border-gray-200 hover:border-gray-300 shadow-sm'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-gray-500 font-semibold uppercase tracking-wider mb-1">
            <span>All Invoices</span>
            <span className="bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full text-xs font-bold">{invoices.length}</span>
          </div>
          <p className="text-xl font-bold text-gray-900">{formatPeso(totalBilled)}</p>
          <p className="text-xs text-gray-500 mt-1">Total billed customer sales</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'Unpaid' ? '' : 'Unpaid')}
          className={`p-4 rounded-xl border text-left transition-all ${
            statusFilter === 'Unpaid'
              ? 'bg-red-50 border-red-400 shadow-sm ring-2 ring-red-200'
              : 'bg-white border-gray-200 hover:border-red-200 shadow-sm'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-red-600 font-semibold uppercase tracking-wider mb-1">
            <span>Unpaid Invoices</span>
            <span className="bg-red-100 text-red-800 px-2 py-0.5 rounded-full text-xs font-bold">{unpaidInvoices.length}</span>
          </div>
          <p className="text-xl font-bold text-red-600">{formatPeso(unpaidTotal)}</p>
          <p className="text-xs text-red-500 mt-1">Click to view unpaid accounts</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'Partial' ? '' : 'Partial')}
          className={`p-4 rounded-xl border text-left transition-all ${
            statusFilter === 'Partial'
              ? 'bg-amber-50 border-amber-400 shadow-sm ring-2 ring-amber-200'
              : 'bg-white border-gray-200 hover:border-amber-200 shadow-sm'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-amber-600 font-semibold uppercase tracking-wider mb-1">
            <span>Partially Paid</span>
            <span className="bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full text-xs font-bold">{partialInvoices.length}</span>
          </div>
          <p className="text-xl font-bold text-amber-600">{formatPeso(partialTotal)}</p>
          <p className="text-xs text-amber-500 mt-1">Remaining balance on partials</p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(statusFilter === 'Paid' ? '' : 'Paid')}
          className={`p-4 rounded-xl border text-left transition-all ${
            statusFilter === 'Paid'
              ? 'bg-green-50 border-green-400 shadow-sm ring-2 ring-green-200'
              : 'bg-white border-gray-200 hover:border-green-200 shadow-sm'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-green-700 font-semibold uppercase tracking-wider mb-1">
            <span>Fully Paid</span>
            <span className="bg-green-100 text-green-800 px-2 py-0.5 rounded-full text-xs font-bold">{paidInvoices.length}</span>
          </div>
          <p className="text-xl font-bold text-green-700">{formatPeso(paidTotal)}</p>
          <p className="text-xs text-green-600 mt-1">Total collections applied</p>
        </button>
      </div>

      {/* Filters & Search */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-gray-500 mb-1">Search Customer Store or Invoice #</label>
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Type store name or INV-..."
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Status Filter</label>
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
            >
              <option value="">All Statuses</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Partial">Partial</option>
              <option value="Paid">Paid</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={e => setStartDate(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={e => setEndDate(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
        </div>
      </div>

      {/* Invoices Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {loading ? <Spinner /> : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  {['Invoice #', 'Date', 'Customer Store', 'Delivery Run', 'Total Bill', 'BO Credit', 'Applied Paid', 'Balance Due', 'Status', 'Quick Action'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="text-center py-12 text-gray-400">
                      <p className="text-base font-semibold">No invoices match your search.</p>
                      <p className="text-xs text-gray-400 mt-1">Try clearing your filters or search keyword.</p>
                    </td>
                  </tr>
                ) : filteredInvoices.map(inv => (
                  <tr key={inv.id} className="hover:bg-gray-50/80 transition-colors">
                    <td className="px-4 py-3 text-sm font-mono font-bold text-rose-700">{inv.invoiceNumber}</td>
                    <td className="px-4 py-3 text-sm text-gray-600 whitespace-nowrap">{formatDate(inv.createdAt)}</td>
                    <td className="px-4 py-3 text-sm font-semibold text-gray-900">{inv.customer.name}</td>
                    <td className="px-4 py-3 text-sm text-gray-600">{inv.deliveryRun?.runNumber ?? '—'}</td>
                    <td className="px-4 py-3 text-sm text-gray-900 text-right whitespace-nowrap font-medium">{formatPeso(inv.totalAmount)}</td>
                    <td className="px-4 py-3 text-sm text-rose-700 text-right whitespace-nowrap font-medium">
                      {inv.boDeductionAmount > 0 ? `−${formatPeso(inv.boDeductionAmount)}` : '—'}
                    </td>
                    <td className="px-4 py-3 text-sm text-green-700 text-right whitespace-nowrap font-semibold">
                      {formatPeso(inv.paidAmount)}
                    </td>
                    <td className={`px-4 py-3 text-sm text-right font-bold whitespace-nowrap ${inv.balance > 0 ? 'text-red-600' : 'text-green-600'}`}>
                      {formatPeso(inv.balance)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap"><StatusBadge status={inv.status} /></td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        {inv.balance > 0 ? (
                          <button
                            type="button"
                            onClick={() => setPaymentTarget(inv)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs px-3 py-1.5 rounded-lg font-bold shadow-sm transition-all flex items-center gap-1"
                          >
                            <span>💳 Pay Balance</span>
                          </button>
                        ) : (
                          <span className="text-xs text-green-700 font-bold bg-green-50 border border-green-200 px-2.5 py-1 rounded-lg">
                            ✓ Settled
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setPrintTarget(inv)}
                          className="border border-gray-300 hover:bg-gray-100 text-gray-700 text-xs px-2.5 py-1.5 rounded-lg font-semibold transition-colors"
                        >
                          Print
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {paymentTarget && (
        <PaymentModal invoice={paymentTarget} onClose={() => setPaymentTarget(null)} onSuccess={fetchInvoices} />
      )}
      {printTarget && (
        <PrintReceipt invoice={printTarget} onClose={() => setPrintTarget(null)} />
      )}
    </div>
  );
}

// â”€â”€â”€ Sub-tab: Daily Collection â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function CollectionTab() {
  const { showToast } = useToast();
  const { isAdmin } = useAuth();
  const [records, setRecords] = useState<ReconciliationRecord[]>([]);
  const [readyRuns, setReadyRuns] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [route, setRoute] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reconciliationDraft, setReconciliationDraft] = useState<any>(null);
  const [actualCash, setActualCash] = useState('0');
  const [reconciliationNotes, setReconciliationNotes] = useState('');
  const [approveException, setApproveException] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const fetchRecords = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (route) params.set('route', route);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      const [res, runRes] = await Promise.all([
        fetch(`/api/reconciliation?${params}`, { headers: authHeaders() }),
        fetch('/api/delivery?status=Delivered', { headers: authHeaders() }),
      ]);
      const [data, runData] = await Promise.all([res.json(), runRes.json()]);
      if (!res.ok) throw new Error(data.error || 'Failed to load reconciliation records.');
      if (!runRes.ok) throw new Error(runData.error || 'Failed to load completed delivery runs.');
      const rows = Array.isArray(data) ? data : data.records ?? [];
      const mappedRows: ReconciliationRecord[] = rows.map((row: any) => ({
        id: row.id,
        deliveryRunId: row.deliveryRunId,
        deliveryRun: { runNumber: row.deliveryRun?.runNumber ?? '—', route: row.deliveryRun?.route ?? '—', runDate: row.deliveryRun?.deliveryDate ?? row.deliveryRun?.runDate ?? row.reconciliationDate },
        expectedCash: Number(row.expectedCash) || 0,
        actualCash: Number(row.actualCashCounted ?? row.actualCash) || 0,
        variance: Number(row.cashVariance ?? row.variance) || 0,
        status: row.status ?? 'Draft',
        approvedBy: typeof row.approvedBy === 'string' && row.approvedBy ? { name: row.approvedBy } : row.approvedBy,
        createdAt: row.reconciliationDate ?? row.createdAt,
      }));
      setRecords(mappedRows);
      const runs = Array.isArray(runData) ? runData : runData.runs ?? [];
      setReadyRuns(runs.filter((run: any) => run.status === 'Delivered' && !run.reconciliation));
    } catch (error: any) {
      showToast(error.message || 'Failed to load reconciliation records', 'error');
    } finally {
      setLoading(false);
    }
  }, [route, startDate, endDate, showToast]);

  useEffect(() => { fetchRecords(); }, [fetchRecords]);

  const totalExpected = records.reduce((s, r) => s + r.expectedCash, 0);
  const totalActual = records.reduce((s, r) => s + r.actualCash, 0);
  const totalVariance = records.reduce((s, r) => s + r.variance, 0);

  const openReconciliation = async (runId: string) => {
    try {
      const response = await fetch(`/api/reconciliation/${runId}`, { headers: authHeaders() });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not open this run for reconciliation.');
      setReconciliationDraft(data);
      setActualCash(String(data.expectedCash ?? 0));
      setReconciliationNotes('');
      setApproveException(false);
    } catch (error: any) {
      showToast(error.message || 'Could not open this run for reconciliation.', 'error');
    }
  };

  const submitReconciliation = async () => {
    const countedCash = Number(actualCash);
    if (!Number.isFinite(countedCash) || countedCash < 0) {
      showToast('Enter a valid cash amount of zero or more.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch(`/api/reconciliation/${reconciliationDraft.runId}`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          actualCashCounted: countedCash,
          discrepancyReason: reconciliationNotes.trim(),
          notes: reconciliationNotes.trim(),
          approveException: isAdmin && approveException,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save reconciliation.');
      showToast(data.status === 'Pending Approval'
        ? 'Reconciliation saved and sent for Admin approval.'
        : 'Run reconciled. Inventory and booking statuses are now up to date.');
      setReconciliationDraft(null);
      await fetchRecords();
    } catch (error: any) {
      showToast(error.message || 'Could not save reconciliation.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const approveReconciliation = async (recordId: string) => {
    setSubmitting(true);
    try {
      const response = await fetch(`/api/reconciliation/${recordId}/approve`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not approve reconciliation.');
      showToast('Reconciliation approved. Inventory and booking statuses are now up to date.');
      await fetchRecords();
    } catch (error: any) {
      showToast(error.message || 'Could not approve reconciliation.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
        <div className="border-b bg-gray-50 px-4 py-3">
          <h3 className="font-semibold text-gray-800">Completed runs awaiting reconciliation</h3>
          <p className="mt-0.5 text-xs text-gray-500">Reconciliation closes out van stock, booking statuses, and cash collections.</p>
        </div>
        {readyRuns.length === 0 ? <p className="px-4 py-6 text-center text-sm text-gray-400">No completed runs are waiting for reconciliation.</p> : readyRuns.map(run => (
          <div key={run.id} className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 last:border-b-0">
            <div><p className="font-semibold text-rose-700">{run.runNumber}</p><p className="text-xs text-gray-500">{run.area || run.route} · {formatDate(run.deliveryDate)} · {run.stops?.length || 0} stops</p></div>
            <button type="button" onClick={() => openReconciliation(run.id)} className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700">Reconcile run</button>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Route</label>
            <input type="text" value={route} onChange={e => setRoute(e.target.value)} placeholder="All routes"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Start Date</label>
            <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">End Date</label>
            <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500" />
          </div>
          <div className="flex items-end">
            <button onClick={fetchRecords}
              className="w-full bg-rose-600 hover:bg-rose-700 text-white rounded-lg px-4 py-2 text-sm font-semibold transition-colors">
              Search
            </button>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <p className="text-xs font-medium text-gray-500 mb-1">Total Expected Cash</p>
          <p className="text-2xl font-bold text-gray-900">{formatPeso(totalExpected)}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <p className="text-xs font-medium text-gray-500 mb-1">Total Actual Cash</p>
          <p className="text-2xl font-bold text-gray-900">{formatPeso(totalActual)}</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <p className="text-xs font-medium text-gray-500 mb-1">Total Variance</p>
          <p className={`text-2xl font-bold ${totalVariance < 0 ? 'text-red-600' : totalVariance > 0 ? 'text-green-600' : 'text-gray-900'}`}>
            {totalVariance >= 0 ? '+' : ''}{formatPeso(totalVariance)}
          </p>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {loading ? <Spinner /> : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  {['Run #', 'Date', 'Route', 'Expected', 'Actual', 'Variance', 'Status', 'Approved By', 'Action'].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {records.length === 0 ? (
                  <tr><td colSpan={9} className="text-center py-10 text-gray-400">No collection records found.</td></tr>
                ) : records.map(rec => (
                  <tr key={rec.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3 text-sm font-mono font-semibold text-rose-700">{rec.deliveryRun.runNumber}</td>
                    <td className="px-4 py-3 text-sm text-gray-600 whitespace-nowrap">{formatDate(rec.deliveryRun.runDate)}</td>
                    <td className="px-4 py-3 text-sm text-gray-700">{rec.deliveryRun.route}</td>
                    <td className="px-4 py-3 text-sm text-gray-900 text-right whitespace-nowrap">{formatPeso(rec.expectedCash)}</td>
                    <td className="px-4 py-3 text-sm text-gray-900 text-right whitespace-nowrap">{formatPeso(rec.actualCash)}</td>
                    <td className={`px-4 py-3 text-sm text-right font-semibold whitespace-nowrap ${rec.variance < 0 ? 'text-red-600' : rec.variance > 0 ? 'text-green-600' : 'text-gray-600'}`}>
                      {rec.variance >= 0 ? '+' : ''}{formatPeso(rec.variance)}
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={rec.status} /></td>
                    <td className="px-4 py-3 text-sm text-gray-600">{rec.approvedBy?.name ?? '—'}</td>
                    <td className="px-4 py-3">{isAdmin && rec.status === 'Pending Approval' && <button type="button" disabled={submitting} onClick={() => approveReconciliation(rec.id)} className="whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Approve & finalize</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {reconciliationDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => !submitting && setReconciliationDraft(null)}>
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl border border-gray-100" onClick={event => event.stopPropagation()}>
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b px-6 py-4 bg-gradient-to-r from-rose-50 via-white to-orange-50 rounded-t-2xl">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold bg-rose-600 text-white px-2 py-0.5 rounded">
                    {reconciliationDraft.runNumber}
                  </span>
                  <h3 className="text-lg font-bold text-gray-900">Delivery Run End-of-Day Reconciliation</h3>
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  Route: <strong>{reconciliationDraft.run?.area || reconciliationDraft.run?.route || reconciliationDraft.route}</strong>
                  {reconciliationDraft.deliveryDate && ` · Date: ${formatDate(reconciliationDraft.deliveryDate)}`}
                  {reconciliationDraft.driver && ` · Driver: ${reconciliationDraft.driver}`}
                  {reconciliationDraft.collector && ` · Collector: ${reconciliationDraft.collector}`}
                </p>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setReconciliationDraft(null)}
                className="text-gray-400 hover:text-gray-700 text-2xl font-bold p-1 leading-none"
              >
                ×
              </button>
            </div>

            <div className="space-y-5 p-6">
              {/* How Reconciliation Works Guide Banner */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-900">
                <p className="font-bold mb-1 flex items-center gap-1.5">
                  <span>ℹ️</span> What happens when you reconcile this run?
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-blue-800">
                  <p>• <strong>Intact returns</strong> are automatically returned to saleable warehouse stock.</p>
                  <p>• <strong>Bad Order (BO)</strong> items are safely moved to quarantine stock for Unilever credit.</p>
                  <p>• <strong>All stops and bookings</strong> are marked completed / delivered.</p>
                  <p>• <strong>Cash collections and credit balances</strong> are permanently recorded in accounts.</p>
                </div>
              </div>

              {/* Step 1: Physical Van Stock Breakdown */}
              <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-4">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-sm font-bold text-gray-800 flex items-center gap-1.5">
                    <span>📦</span> Step 1: Van Physical Stock Audit
                  </h4>
                  <span className="text-xs text-gray-500 font-mono">
                    Loaded: {reconciliationDraft.summary?.totalLoadedUnits || 0} pcs
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <div className="rounded-lg bg-white p-3 border border-gray-200 shadow-sm text-center">
                    <p className="text-xs text-gray-500 font-medium">Van Loaded</p>
                    <p className="text-lg font-bold text-gray-900 mt-0.5">{reconciliationDraft.summary?.totalLoadedUnits || 0}</p>
                    <p className="text-[10px] text-gray-400">Total units dispatched</p>
                  </div>
                  <div className="rounded-lg bg-white p-3 border border-green-200 shadow-sm text-center">
                    <p className="text-xs text-green-700 font-medium">Delivered Good</p>
                    <p className="text-lg font-bold text-green-700 mt-0.5">{reconciliationDraft.summary?.totalDeliveredAccepted || 0}</p>
                    <p className="text-[10px] text-green-600">Accepted by stores</p>
                  </div>
                  <div className="rounded-lg bg-white p-3 border border-blue-200 shadow-sm text-center">
                    <p className="text-xs text-blue-700 font-medium">Intact Returns</p>
                    <p className="text-lg font-bold text-blue-700 mt-0.5">{reconciliationDraft.summary?.totalIntactReturned || 0}</p>
                    <p className="text-[10px] text-blue-600">Restocked to bodega</p>
                  </div>
                  <div className="rounded-lg bg-white p-3 border border-rose-200 shadow-sm text-center">
                    <p className="text-xs text-rose-700 font-medium">Bad Order (BO)</p>
                    <p className="text-lg font-bold text-rose-700 mt-0.5">{reconciliationDraft.summary?.totalBoReturned || 0}</p>
                    <p className="text-[10px] text-rose-600">Moved to quarantine</p>
                  </div>
                  <div className={`rounded-lg bg-white p-3 border shadow-sm text-center ${
                    (reconciliationDraft.summary?.totalMissingUnaccounted || 0) > 0 ? 'border-red-400 bg-red-50' : 'border-gray-200'
                  }`}>
                    <p className={`text-xs font-medium ${(reconciliationDraft.summary?.totalMissingUnaccounted || 0) > 0 ? 'text-red-700 font-bold' : 'text-gray-500'}`}>Missing / Short</p>
                    <p className={`text-lg font-bold mt-0.5 ${(reconciliationDraft.summary?.totalMissingUnaccounted || 0) > 0 ? 'text-red-700' : 'text-gray-800'}`}>
                      {reconciliationDraft.summary?.totalMissingUnaccounted || 0}
                    </p>
                    <p className="text-[10px] text-gray-400">Unaccounted units</p>
                  </div>
                </div>
              </div>

              {/* Step 2: Financial & Cash Breakdown */}
              <div className="rounded-xl border border-gray-200 bg-gray-50/50 p-4">
                <h4 className="text-sm font-bold text-gray-800 flex items-center gap-1.5 mb-3">
                  <span>💵</span> Step 2: Financial Collections & Accounts Receivable
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div className="rounded-lg border bg-white p-3 shadow-sm">
                    <p className="text-xs text-gray-500">Gross Delivered Value</p>
                    <p className="mt-1 font-bold text-gray-900">{formatPeso(Number(reconciliationDraft.summary?.totalBillableAmount) || 0)}</p>
                    <p className="text-[10px] text-gray-400">Total bills issued</p>
                  </div>
                  <div className="rounded-lg border bg-white p-3 shadow-sm">
                    <p className="text-xs text-amber-700 font-medium">Store Credit (Unpaid)</p>
                    <p className="mt-1 font-bold text-amber-700">{formatPeso(Number(reconciliationDraft.summary?.totalOutstandingCredit) || 0)}</p>
                    <p className="text-[10px] text-amber-600">Remaining store balances</p>
                  </div>
                  <div className="rounded-lg border bg-white p-3 shadow-sm">
                    <p className="text-xs text-blue-700 font-medium">Digital (GCash)</p>
                    <p className="mt-1 font-bold text-blue-700">{formatPeso(Number(reconciliationDraft.summary?.totalGcash) || 0)}</p>
                    <p className="text-[10px] text-blue-600">Direct GCash transfer</p>
                  </div>
                  <div className="rounded-lg border bg-white p-3 shadow-sm">
                    <p className="text-xs text-purple-700 font-medium">Bank Transfers</p>
                    <p className="mt-1 font-bold text-purple-700">{formatPeso(Number(reconciliationDraft.summary?.totalBankTransfer) || 0)}</p>
                    <p className="text-[10px] text-purple-600">Direct deposit / online</p>
                  </div>
                  <div className="rounded-lg border bg-white p-3 shadow-sm">
                    <p className="text-xs text-indigo-700 font-medium">Bank Checks</p>
                    <p className="mt-1 font-bold text-indigo-700">
                      {formatPeso(Number(reconciliationDraft.summary?.totalChecks) || 0)}
                    </p>
                    <p className="text-[10px] text-indigo-600">Cleared: {formatPeso(Number(reconciliationDraft.summary?.totalClearedChecks) || 0)}</p>
                  </div>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 shadow-sm">
                    <p className="text-xs text-emerald-800 font-semibold">Expected Cash From Route</p>
                    <p className="mt-1 font-bold text-emerald-700 text-lg">{formatPeso(Number(reconciliationDraft.expectedCash) || 0)}</p>
                    <p className="text-[10px] text-emerald-600">Cash driver must turn in</p>
                  </div>
                </div>
              </div>

              {/* Step 3: Cash Turn-in & Variance Calculator */}
              <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-bold text-gray-800 flex items-center gap-1.5">
                    <span>💰</span> Step 3: Actual Route Cash Counted
                  </label>
                  <button
                    type="button"
                    onClick={() => setActualCash(String(Number(reconciliationDraft.expectedCash) || 0))}
                    className="text-xs bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-bold px-2.5 py-1 rounded-md transition-colors"
                  >
                    ⚡ Exact Match ({formatPeso(Number(reconciliationDraft.expectedCash) || 0)})
                  </button>
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 font-bold text-gray-500">₱</span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={actualCash}
                    onChange={event => setActualCash(event.target.value)}
                    className="w-full rounded-lg border border-gray-300 pl-8 pr-4 py-2.5 text-lg font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                {/* Dynamic Live Variance Display */}
                {(() => {
                  const counted = Number(actualCash) || 0;
                  const expected = Number(reconciliationDraft.expectedCash) || 0;
                  const variance = Number((counted - expected).toFixed(2));
                  if (variance === 0) {
                    return (
                      <div className="rounded-lg bg-green-50 border border-green-200 p-3 text-xs text-green-800 font-medium flex items-center justify-between">
                        <span>✅ <strong>Balanced!</strong> Cash counted matches the expected route cash collection exactly (₱0.00 variance).</span>
                        <span className="bg-green-600 text-white font-bold px-2 py-0.5 rounded text-[11px]">BALANCED</span>
                      </div>
                    );
                  }
                  if (variance > 0) {
                    return (
                      <div className="rounded-lg bg-blue-50 border border-blue-200 p-3 text-xs text-blue-800 font-medium flex items-center justify-between">
                        <span>ℹ️ <strong>Cash Overage:</strong> Counted cash is higher than expected by +{formatPeso(variance)}.</span>
                        <span className="bg-blue-600 text-white font-bold px-2 py-0.5 rounded text-[11px]">+{formatPeso(variance)}</span>
                      </div>
                    );
                  }
                  return (
                    <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs text-red-800 font-medium flex items-center justify-between">
                      <span>⚠️ <strong>Cash Shortage:</strong> Counted cash is short by −{formatPeso(Math.abs(variance))}.</span>
                      <span className="bg-red-600 text-white font-bold px-2 py-0.5 rounded text-[11px]">−{formatPeso(Math.abs(variance))}</span>
                    </div>
                  );
                })()}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-gray-700">Notes / Reconciliation Remarks (optional)</label>
                  <textarea
                    value={reconciliationNotes}
                    onChange={event => setReconciliationNotes(event.target.value)}
                    rows={2}
                    placeholder="Enter any discrepancy remarks or delivery notes here..."
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>

                {isAdmin && (
                  <label className="flex items-start gap-2.5 rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={approveException}
                      onChange={event => setApproveException(event.target.checked)}
                      className="mt-0.5 rounded border-gray-300 text-rose-600 focus:ring-rose-500"
                    />
                    <span>
                      <strong>Admin Instant Finalization:</strong> Authorize and finalize this delivery run immediately even if there is a cash or stock discrepancy.
                    </span>
                  </label>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex justify-end gap-2 border-t px-6 py-4 bg-gray-50 rounded-b-2xl">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setReconciliationDraft(null)}
                className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={submitReconciliation}
                className="rounded-lg bg-rose-600 hover:bg-rose-700 px-5 py-2 text-sm font-bold text-white shadow-sm disabled:opacity-50 transition-colors"
              >
                {submitting ? 'Saving & Updating Stock…' : 'Save & Finalize Reconciliation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// â”€â”€â”€ Sub-tab: Selecta POS Quota â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

function QuotaTab() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();

  const currentMonth = manilaMonthValue();
  const [month, setMonth] = useState(currentMonth);
  const [quota, setQuota] = useState<Quota | null>(null);
  const [loading, setLoading] = useState(false);

  // Set target form
  const [targetAmount, setTargetAmount] = useState('');
  const [settingTarget, setSettingTarget] = useState(false);
  const [showTargetForm, setShowTargetForm] = useState(false);

  // Add entry form
  const [showEntryForm, setShowEntryForm] = useState(false);
  const [entryAmount, setEntryAmount] = useState('');
  const [entryReference, setEntryReference] = useState('');
  const [entryDate, setEntryDate] = useState(() => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()));
  const [entryNotes, setEntryNotes] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);

  const fetchQuota = useCallback(async () => {
    const selectedMonth = month || currentMonth;
    if (!month) setMonth(currentMonth);
    setLoading(true);
    try {
      const res = await fetch(`/api/quota?month=${encodeURIComponent(selectedMonth)}`, { headers: authHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to load Selecta POS quota');
      setQuota(data);
      setTargetAmount(String(data.target ?? ''));
    } catch (err: any) {
      setQuota(null);
      showToast(err.message || 'Failed to load Selecta POS quota', 'error');
    } finally {
      setLoading(false);
    }
  }, [month, currentMonth, showToast]);

  useEffect(() => { fetchQuota(); }, [fetchQuota]);

  const handleSetTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(targetAmount);
    if (isNaN(target) || target <= 0) { showToast('Enter a valid target amount', 'error'); return; }
    setSettingTarget(true);
    try {
      const res = await fetch('/api/quota/target', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ monthYear: month || currentMonth, targetAmount: target }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to set target');
      showToast('Quota target set!', 'success');
      setShowTargetForm(false);
      await fetchQuota();
    } catch (err: any) {
      showToast(err.message || 'Failed to set target', 'error');
    } finally {
      setSettingTarget(false);
    }
  };

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(entryAmount);
    if (!entryReference.trim()) { showToast('Enter the Selecta POS / Z-read reference', 'error'); return; }
    if (isNaN(amount) || amount <= 0) { showToast('Enter a valid sales amount greater than zero', 'error'); return; }
    setSavingEntry(true);
    try {
      const res = await fetch('/api/quota/entry', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          monthYear: month || currentMonth,
          selectaPosRef: entryReference.trim(),
          amount,
          entryDate,
          remarks: entryNotes.trim(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Failed to add entry');
      showToast('Selecta POS entry recorded!', 'success');
      setShowEntryForm(false);
      setEntryAmount('');
      setEntryReference('');
      setEntryNotes('');
      await fetchQuota();
    } catch (err: any) {
      showToast(err.message || 'Failed to add entry', 'error');
    } finally {
      setSavingEntry(false);
    }
  };

  const pct = quota ? Math.min(quota.percentage, 100) : 0;
  const barColor = quota
    ? quota.percentage >= 100 ? 'bg-green-500'
    : quota.percentage >= 70 ? 'bg-yellow-400'
    : 'bg-red-500'
    : 'bg-gray-300';

  const textColor = quota
    ? quota.percentage >= 100 ? 'text-green-600'
    : quota.percentage >= 70 ? 'text-yellow-600'
    : 'text-red-600'
    : 'text-gray-500';

  return (
    <div className="space-y-4">
      {/* Month picker */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 flex flex-wrap gap-3 items-end">
        <div>
          <label htmlFor="quota-month-input" className="block text-xs font-medium text-gray-500 mb-1">Month</label>
          <input id="quota-month-input" type="month" value={month} onChange={e => setMonth(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500" />
        </div>
        <button type="button" onClick={fetchQuota}
          className="bg-rose-600 hover:bg-rose-700 text-white rounded-lg px-4 py-2 text-sm font-semibold transition-colors">
          Load
        </button>
      </div>

      {loading ? <Spinner /> : (
        <>
          {!quota ? (
            /* No quota set */
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-8 text-center">
              <p className="text-gray-500 mb-4">No quota set for <strong>{month}</strong>.</p>
              {isAdmin && (
                <form onSubmit={handleSetTarget} className="max-w-xs mx-auto space-y-3">
                  <div>
                    <label htmlFor="quota-initial-target" className="block text-sm font-medium text-gray-700 mb-1">Set Monthly Target (₱)</label>
                    <input id="quota-initial-target" type="number" min="1" step="0.01" value={targetAmount} onChange={e => setTargetAmount(e.target.value)}
                      required placeholder="e.g. 500000"
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500" />
                  </div>
                  <button type="submit" disabled={settingTarget}
                    className="w-full bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg px-4 py-2 text-sm font-semibold transition-colors">
                    {settingTarget ? 'Setting…' : 'Set Target'}
                  </button>
                </form>
              )}
            </div>
          ) : (
            <>
              {/* Progress Card */}
              <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
                  <div>
                    <h3 className="text-base font-semibold text-gray-800">Selecta POS Quota — {quota.monthYear || month}</h3>
                    <p className={`text-sm font-medium mt-0.5 ${textColor}`}>
                      {quota.percentage.toFixed(1)}% achieved · Remaining: {formatPeso(quota.remaining)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-bold text-gray-900">{formatPeso(quota.achieved)}</p>
                    <p className="text-sm text-gray-500">of {formatPeso(quota.target)} target</p>
                  </div>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-5 overflow-hidden">
                  <div className={`h-5 rounded-full transition-all duration-700 ${barColor}`} style={{ width: `${pct}%` }} />
                </div>
                <div className="flex justify-between text-xs text-gray-500 mt-1">
                  <span>₱0</span>
                  <span>{formatPeso(quota.target)}</span>
                </div>

                {quota.deliveredSales !== undefined && (
                  <div className="mt-3 flex flex-wrap gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 font-medium text-emerald-800">
                      Delivered Bookings ({quota.deliveredOrdersCount ?? 0}): <strong>{formatPeso(quota.deliveredSales)}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 border border-slate-200 px-3 py-1.5 font-medium text-slate-700">
                      Manual POS Entries ({quota.entries.length}): <strong>{formatPeso(quota.manualSales ?? 0)}</strong>
                    </span>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-expanded={showEntryForm}
                    aria-controls="quota-entry-form"
                    onClick={() => setShowEntryForm(v => !v)}
                    className="bg-rose-600 hover:bg-rose-700 text-white rounded-lg px-4 py-2 text-sm font-semibold transition-colors"
                  >
                    + Add Entry
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      aria-expanded={showTargetForm}
                      aria-controls="quota-target-form"
                      onClick={() => { setTargetAmount(String(quota.target)); setShowTargetForm(v => !v); }}
                      className="border border-gray-300 text-gray-700 hover:bg-gray-50 rounded-lg px-4 py-2 text-sm font-semibold transition-colors"
                    >
                      Edit Monthly Target
                    </button>
                  )}
                </div>

                {isAdmin && showTargetForm && (
                  <form id="quota-target-form" onSubmit={handleSetTarget} className="mt-4 bg-slate-50 rounded-lg p-4 flex flex-col sm:flex-row gap-3 items-end">
                    <div className="flex-1 w-full">
                      <label htmlFor="quota-target-input" className="block text-xs font-medium text-gray-700 mb-1">Monthly target for {month} (₱)</label>
                      <input id="quota-target-input" type="number" min="1" step="0.01" value={targetAmount} onChange={e => setTargetAmount(e.target.value)} required
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
                    </div>
                    <button type="submit" disabled={settingTarget} className="bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg px-4 py-2 text-sm font-semibold">
                      {settingTarget ? 'Saving…' : 'Save Target'}
                    </button>
                  </form>
                )}

                {showEntryForm && (
                  <form id="quota-entry-form" onSubmit={handleAddEntry} className="mt-4 bg-rose-50 rounded-lg p-4 space-y-3 border border-rose-100">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="sm:col-span-2">
                        <label htmlFor="quota-entry-ref" className="block text-xs font-medium text-gray-700 mb-1">Selecta POS / Z-read Reference *</label>
                        <input
                          id="quota-entry-ref"
                          name="selectaPosRef"
                          type="text"
                          value={entryReference}
                          onChange={e => setEntryReference(e.target.value)}
                          required
                          placeholder="e.g. POS-ZREAD-2026-1206"
                          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                      </div>
                      <div>
                        <label htmlFor="quota-entry-amount" className="block text-xs font-medium text-gray-700 mb-1">Amount (₱) *</label>
                        <input
                          id="quota-entry-amount"
                          name="amount"
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={entryAmount}
                          onChange={e => setEntryAmount(e.target.value)}
                          required
                          placeholder="0.00"
                          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                      </div>
                      <div>
                        <label htmlFor="quota-entry-date" className="block text-xs font-medium text-gray-700 mb-1">Entry Date *</label>
                        <input
                          id="quota-entry-date"
                          name="entryDate"
                          type="date"
                          value={entryDate}
                          onChange={e => setEntryDate(e.target.value)}
                          required
                          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="quota-entry-notes" className="block text-xs font-medium text-gray-700 mb-1">Notes / Remarks (optional)</label>
                      <input
                        id="quota-entry-notes"
                        name="remarks"
                        type="text"
                        value={entryNotes}
                        onChange={e => setEntryNotes(e.target.value)}
                        placeholder="e.g. Official Unilever POS Z-Read summary"
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={savingEntry}
                        className="bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg px-4 py-2 text-sm font-semibold transition-colors"
                      >
                        {savingEntry ? 'Saving…' : 'Submit Entry'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowEntryForm(false)}
                        className="border border-gray-300 bg-white text-gray-700 rounded-lg px-4 py-2 text-sm hover:bg-gray-50 transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Entry History */}
              <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between">
                  <h3 id="quota-history-heading" className="text-sm font-semibold text-gray-700">Entry History</h3>
                  <span className="text-xs text-gray-500">{quota.entries.length} entry(ies)</span>
                </div>
                <div tabIndex={0} role="region" aria-labelledby="quota-history-heading" className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        {['Date', 'POS Reference', 'Amount', 'Recorded By', 'Remarks'].map(h => (
                          <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {quota.entries.length === 0 ? (
                        <tr><td colSpan={5} className="text-center py-8 text-gray-400">No entries yet.</td></tr>
                      ) : quota.entries.map(entry => (
                        <tr key={entry.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3 text-sm text-gray-600 whitespace-nowrap">{formatDate(entry.entryDate)}</td>
                          <td className="px-4 py-3 text-sm font-medium text-gray-800">{entry.selectaPosRef}</td>
                          <td className="px-4 py-3 text-sm font-semibold text-gray-900 whitespace-nowrap">{formatPeso(entry.amount)}</td>
                          <td className="px-4 py-3 text-sm text-gray-600">{entry.enteredBy}</td>
                          <td className="px-4 py-3 text-sm text-gray-500">{entry.remarks || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

// â”€â”€â”€ Sub-tab: Reports â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

type ReportKey = 'sales' | 'fulfillment' | 'receivables' | 'cash' | 'freezer' | 'staff';

function ReportsTab() {
  const { showToast } = useToast();

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const monthStart = today.slice(0, 8) + '01';

  // Per-report state
  const [reportData, setReportData] = useState<Partial<Record<ReportKey, any>>>({});
  const [loadingReport, setLoadingReport] = useState<Partial<Record<ReportKey, boolean>>>({});
  const [startDates, setStartDates] = useState<Record<ReportKey, string>>({
    sales: monthStart, fulfillment: monthStart, receivables: '', cash: monthStart, freezer: '', staff: monthStart,
  });
  const [endDates, setEndDates] = useState<Record<ReportKey, string>>({
    sales: today, fulfillment: today, receivables: '', cash: today, freezer: '', staff: today,
  });
  const [routes, setRoutes] = useState<Record<ReportKey, string>>({
    sales: '', fulfillment: '', receivables: '', cash: '', freezer: '', staff: '',
  });

  const generate = async (key: ReportKey) => {
    setLoadingReport(p => ({ ...p, [key]: true }));
    try {
      const params = new URLSearchParams();
      if (startDates[key]) params.set('dateFrom', startDates[key]);
      if (endDates[key]) params.set('dateTo', endDates[key]);
      if (routes[key]) params.set('route', routes[key]);

      const endpointMap: Record<ReportKey, string> = {
        sales: '/api/reports/sales',
        fulfillment: '/api/reports/fulfillment',
        receivables: '/api/reports/receivables',
        cash: '/api/reports/cash-discrepancies',
        freezer: '/api/reports/freezer-compliance',
        staff: '/api/reports/staff-performance',
      };
      const res = await fetch(`${endpointMap[key]}?${params}`, { headers: authHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed to generate report');
      setReportData(p => ({ ...p, [key]: data }));
    } catch (err: any) {
      showToast(err.message || 'Failed to generate report', 'error');
    } finally {
      setLoadingReport(p => ({ ...p, [key]: false }));
    }
  };

  const exportReport = async (type: string, key: ReportKey) => {
    try {
      const params = new URLSearchParams({ exportExcel: 'true' });
      if (startDates[key]) params.set('dateFrom', startDates[key]);
      if (endDates[key]) params.set('dateTo', endDates[key]);
      if (routes[key]) params.set('route', routes[key]);
      const res = await fetch(`/api/reports/${type}?${params}`, { headers: authHeaders() });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Export failed');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${type}-report.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      showToast(err.message || 'Export failed', 'error');
    }
  };

  const setStart = (k: ReportKey) => (v: string) => setStartDates(p => ({ ...p, [k]: v }));
  const setEnd = (k: ReportKey) => (v: string) => setEndDates(p => ({ ...p, [k]: v }));

  const FilterRow = ({ k, showRoute = false }: { k: ReportKey; showRoute?: boolean }) => (
    <div className="flex flex-wrap gap-2 items-end mt-3">
      <div>
        <label className="block text-xs text-gray-500 mb-1">Start</label>
        <input type="date" value={startDates[k]} onChange={e => setStart(k)(e.target.value)}
          className="border border-gray-300 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-rose-500" />
      </div>
      <div>
        <label className="block text-xs text-gray-500 mb-1">End</label>
        <input type="date" value={endDates[k]} onChange={e => setEnd(k)(e.target.value)}
          className="border border-gray-300 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-rose-500" />
      </div>
      {showRoute && (
        <div>
          <label className="block text-xs text-gray-500 mb-1">Route</label>
          <input type="text" value={routes[k]} onChange={e => setRoutes(p => ({ ...p, [k]: e.target.value }))} placeholder="All"
            className="border border-gray-300 rounded px-2 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-rose-500 w-28" />
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4">

      {/* 1. Sales Summary */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <div className="flex flex-wrap justify-between gap-3">
          <div>
            <h3 className="font-semibold text-gray-800">Sales Summary</h3>
            <p className="text-xs text-gray-500 mt-0.5">Total revenue, top products, and customer breakdown.</p>
            <FilterRow k="sales" showRoute />
          </div>
          <div className="flex flex-col gap-2 items-end justify-start mt-2">
            <button onClick={() => generate('sales')} disabled={loadingReport.sales}
              className="bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors">
              {loadingReport.sales ? '…' : 'Generate'}
            </button>
            <button onClick={() => exportReport('sales', 'sales')}
              className="border border-gray-300 text-gray-600 hover:bg-gray-50 rounded-lg px-4 py-1.5 text-sm transition-colors">
              Export
            </button>
          </div>
        </div>
        {reportData.sales && (() => {
          const d = reportData.sales as SalesReport;
          return (
            <div className="mt-4 space-y-4">
              <div className="flex gap-4 flex-wrap">
                <div className="bg-rose-50 rounded-lg p-3 flex-1 min-w-[140px]">
                  <p className="text-xs text-gray-500">Total Sales</p>
                  <p className="text-lg font-bold text-rose-700">{formatPeso(d.totalSales)}</p>
                </div>
                <div className="bg-rose-50 rounded-lg p-3 flex-1 min-w-[140px]">
                  <p className="text-xs text-gray-500">Total Orders</p>
                  <p className="text-lg font-bold text-rose-700">{d.totalOrders}</p>
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-gray-600 mb-2 uppercase tracking-wide">By Product</p>
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs border rounded-lg overflow-hidden">
                    <thead className="bg-gray-50"><tr>
                      {['Product', 'SKU', 'Qty', 'Revenue'].map(h => <th key={h} className="px-3 py-2 text-left font-semibold text-gray-500">{h}</th>)}
                    </tr></thead>
                    <tbody className="divide-y divide-gray-100">
                      {d.byProduct.length === 0 ? (
                        <tr><td colSpan={4} className="px-3 py-4 text-center text-gray-400">No product sales found for the selected filters.</td></tr>
                      ) : d.byProduct.map((p, i) => (
                        <tr key={i} className="hover:bg-gray-50">
                          <td className="px-3 py-2 font-medium">{p.name}</td>
                          <td className="px-3 py-2 font-mono text-gray-500">{p.sku}</td>
                          <td className="px-3 py-2">{p.qty}</td>
                          <td className="px-3 py-2 font-semibold">{formatPeso(p.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-gray-600 mb-2 uppercase tracking-wide">By Customer</p>
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs border rounded-lg overflow-hidden">
                    <thead className="bg-gray-50"><tr>
                      {['Customer', 'Orders', 'Revenue'].map(h => <th key={h} className="px-3 py-2 text-left font-semibold text-gray-500">{h}</th>)}
                    </tr></thead>
                    <tbody className="divide-y divide-gray-100">
                      {d.byCustomer.length === 0 ? (
                        <tr><td colSpan={3} className="px-3 py-4 text-center text-gray-400">No customer orders found for the selected filters.</td></tr>
                      ) : d.byCustomer.map((c, i) => (
                        <tr key={i} className="hover:bg-gray-50">
                          <td className="px-3 py-2 font-medium">{c.name}</td>
                          <td className="px-3 py-2">{c.orders}</td>
                          <td className="px-3 py-2 font-semibold">{formatPeso(c.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              {d.byRoute.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-gray-600 mb-2 uppercase tracking-wide">By Route</p>
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-xs border rounded-lg overflow-hidden">
                      <thead className="bg-gray-50"><tr>
                        {['Route', 'Orders', 'Revenue'].map(h => <th key={h} className="px-3 py-2 text-left font-semibold text-gray-500">{h}</th>)}
                      </tr></thead>
                      <tbody className="divide-y divide-gray-100">
                        {d.byRoute.map((r, i) => (
                          <tr key={i} className="hover:bg-gray-50">
                            <td className="px-3 py-2 font-medium">{r.route}</td>
                            <td className="px-3 py-2">{r.orders}</td>
                            <td className="px-3 py-2 font-semibold">{formatPeso(r.revenue)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* 2. Delivery Fulfillment Rate */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <div className="flex flex-wrap justify-between gap-3">
          <div>
            <h3 className="font-semibold text-gray-800">Delivery Fulfillment Rate</h3>
            <p className="text-xs text-gray-500 mt-0.5">Track shortages and delivery rates per product.</p>
            <FilterRow k="fulfillment" />
          </div>
          <div className="flex flex-col gap-2 items-end justify-start mt-2">
            <button onClick={() => generate('fulfillment')} disabled={loadingReport.fulfillment}
              className="bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors">
              {loadingReport.fulfillment ? '…' : 'Generate'}
            </button>
            <button onClick={() => exportReport('fulfillment', 'fulfillment')}
              className="border border-gray-300 text-gray-600 hover:bg-gray-50 rounded-lg px-4 py-1.5 text-sm transition-colors">
              Export
            </button>
          </div>
        </div>
        {reportData.fulfillment && (() => {
          const d = reportData.fulfillment as FulfillmentReport;
          return (
            <div className="mt-4 space-y-3">
              <div className="flex gap-4 flex-wrap">
                {[['Ordered', d.totalOrdered], ['Delivered', d.totalDelivered], ['Shortages', d.totalShortages]].map(([k, v]) => (
                  <div key={String(k)} className="bg-rose-50 rounded-lg p-3 flex-1 min-w-[120px]">
                    <p className="text-xs text-gray-500">{k}</p>
                    <p className="text-lg font-bold text-rose-700">{v}</p>
                  </div>
                ))}
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-xs border rounded-lg overflow-hidden">
                  <thead className="bg-gray-50"><tr>
                    {['Product', 'Ordered', 'Delivered', 'Shortage', 'Rate'].map(h => <th key={h} className="px-3 py-2 text-left font-semibold text-gray-500">{h}</th>)}
                  </tr></thead>
                  <tbody className="divide-y divide-gray-100">
                    {d.byProduct.length === 0 ? (
                      <tr><td colSpan={5} className="px-3 py-4 text-center text-gray-400">No delivery runs found for the selected filters.</td></tr>
                    ) : d.byProduct.map((p, i) => (
                      <tr key={i} className="hover:bg-gray-50">
                        <td className="px-3 py-2 font-medium">{p.name}</td>
                        <td className="px-3 py-2">{p.ordered}</td>
                        <td className="px-3 py-2">{p.delivered}</td>
                        <td className={`px-3 py-2 font-semibold ${p.shortage > 0 ? 'text-red-600' : 'text-gray-700'}`}>{p.shortage}</td>
                        <td className="px-3 py-2">
                          <span className={`font-semibold ${p.rate >= 95 ? 'text-green-600' : p.rate >= 80 ? 'text-yellow-600' : 'text-red-600'}`}>
                            {p.rate.toFixed(1)}%
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}
      </div>

      {/* 3. Outstanding Receivables */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <div className="flex flex-wrap justify-between gap-3">
          <div>
            <h3 className="font-semibold text-gray-800">Outstanding Receivables</h3>
            <p className="text-xs text-gray-500 mt-0.5">Customer balances sorted by oldest invoice.</p>
          </div>
          <div className="flex flex-col gap-2 items-end justify-start mt-2">
            <button onClick={() => generate('receivables')} disabled={loadingReport.receivables}
              className="bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors">
              {loadingReport.receivables ? '…' : 'Generate'}
            </button>
            <button onClick={() => exportReport('receivables', 'receivables')}
              className="border border-gray-300 text-gray-600 hover:bg-gray-50 rounded-lg px-4 py-1.5 text-sm transition-colors">
              Export
            </button>
          </div>
        </div>
        {reportData.receivables && (() => {
          const d = reportData.receivables as ReceivablesReport;
          return (
            <div className="mt-4 space-y-3">
              <div className="bg-rose-50 rounded-lg p-3 inline-block">
                <p className="text-xs text-gray-500">Total Outstanding</p>
                <p className="text-xl font-bold text-red-600">{formatPeso(d.totalOutstanding)}</p>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-xs border rounded-lg overflow-hidden">
                  <thead className="bg-gray-50"><tr>
                    {['Customer', 'Invoices', 'Oldest Invoice', 'Balance'].map(h => <th key={h} className="px-3 py-2 text-left font-semibold text-gray-500">{h}</th>)}
                  </tr></thead>
                  <tbody className="divide-y divide-gray-100">
                    {d.customers.length === 0 ? (
                      <tr><td colSpan={4} className="px-3 py-4 text-center text-gray-400">No outstanding customer balances.</td></tr>
                    ) : d.customers.map((c, i) => (
                      <tr key={i} className="hover:bg-gray-50">
                        <td className="px-3 py-2 font-medium">{c.name}</td>
                        <td className="px-3 py-2">{c.invoiceCount}</td>
                        <td className="px-3 py-2 text-gray-500">{formatDate(c.oldestInvoice)}</td>
                        <td className="px-3 py-2 font-bold text-red-600">{formatPeso(c.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}
      </div>

      {/* 4. Cash Discrepancies */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <div className="flex flex-wrap justify-between gap-3">
          <div>
            <h3 className="font-semibold text-gray-800">Cash Discrepancies</h3>
            <p className="text-xs text-gray-500 mt-0.5">Variance history across delivery runs.</p>
            <FilterRow k="cash" />
          </div>
          <div className="flex flex-col gap-2 items-end justify-start mt-2">
            <button onClick={() => generate('cash')} disabled={loadingReport.cash}
              className="bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors">
              {loadingReport.cash ? '…' : 'Generate'}
            </button>
            <button onClick={() => exportReport('cash-discrepancies', 'cash')}
              className="border border-gray-300 text-gray-600 hover:bg-gray-50 rounded-lg px-4 py-1.5 text-sm transition-colors">
              Export
            </button>
          </div>
        </div>
        {reportData.cash && (() => {
          const d = reportData.cash as CashDiscrepanciesReport;
          return (
            <div className="mt-4 space-y-3">
              <div className={`rounded-lg p-3 inline-block ${d.totalVariance < 0 ? 'bg-red-50' : 'bg-green-50'}`}>
                <p className="text-xs text-gray-500">Total Variance</p>
                <p className={`text-xl font-bold ${d.totalVariance < 0 ? 'text-red-600' : 'text-green-600'}`}>
                  {d.totalVariance >= 0 ? '+' : ''}{formatPeso(d.totalVariance)}
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-xs border rounded-lg overflow-hidden">
                  <thead className="bg-gray-50"><tr>
                    {['Run #', 'Route', 'Date', 'Expected', 'Actual', 'Variance'].map(h => <th key={h} className="px-3 py-2 text-left font-semibold text-gray-500">{h}</th>)}
                  </tr></thead>
                  <tbody className="divide-y divide-gray-100">
                    {d.records.length === 0 ? (
                      <tr><td colSpan={6} className="px-3 py-4 text-center text-gray-400">No reconciliation records found for the selected dates.</td></tr>
                    ) : d.records.map((r, i) => (
                      <tr key={i} className="hover:bg-gray-50">
                        <td className="px-3 py-2 font-mono font-semibold text-rose-700">{r.runNumber}</td>
                        <td className="px-3 py-2">{r.route}</td>
                        <td className="px-3 py-2 text-gray-500">{formatDate(r.date)}</td>
                        <td className="px-3 py-2">{formatPeso(r.expected)}</td>
                        <td className="px-3 py-2">{formatPeso(r.actual)}</td>
                        <td className={`px-3 py-2 font-semibold ${r.variance < 0 ? 'text-red-600' : 'text-green-600'}`}>
                          {r.variance >= 0 ? '+' : ''}{formatPeso(r.variance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}
      </div>

      {/* 5. Freezer Compliance */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <div className="flex flex-wrap justify-between gap-3">
          <div>
            <h3 className="font-semibold text-gray-800">Freezer Compliance</h3>
            <p className="text-xs text-gray-500 mt-0.5">Customers overdue for freezer verification.</p>
          </div>
          <div className="flex flex-col gap-2 items-end justify-start mt-2">
            <button onClick={() => generate('freezer')} disabled={loadingReport.freezer}
              className="bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors">
              {loadingReport.freezer ? '…' : 'Generate'}
            </button>
            <button onClick={() => exportReport('freezer-compliance', 'freezer')}
              className="border border-gray-300 text-gray-600 hover:bg-gray-50 rounded-lg px-4 py-1.5 text-sm transition-colors">
              Export
            </button>
          </div>
        </div>
        {reportData.freezer && (() => {
          const d = reportData.freezer as FreezerComplianceReport;
          return (
            <div className="mt-4 space-y-3">
              <div className="flex gap-4 flex-wrap">
                {[['Total Freezers', d.totalFreezers, ''], ['Compliant', d.compliantCount, 'text-green-600'], ['Due Soon', d.dueSoonCount, 'text-amber-600'], ['Overdue / Due', d.overdueCount, 'text-red-600']].map(([label, val, cls]) => (
                  <div key={String(label)} className="bg-rose-50 rounded-lg p-3 flex-1 min-w-[100px]">
                    <p className="text-xs text-gray-500">{label}</p>
                    <p className={`text-lg font-bold ${cls || 'text-rose-700'}`}>{val}</p>
                  </div>
                ))}
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-xs border rounded-lg overflow-hidden">
                  <thead className="bg-gray-50"><tr>
                    {['Serial #', 'Barcode', 'Model', 'Store / Area', 'Last Verified', 'Status'].map(h => <th key={h} className="px-3 py-2 text-left font-semibold text-gray-500">{h}</th>)}
                  </tr></thead>
                  <tbody className="divide-y divide-gray-100">
                    {d.freezers.length === 0 ? (
                      <tr><td colSpan={6} className="px-3 py-4 text-center text-gray-400">No freezers found.</td></tr>
                    ) : d.freezers.map((freezer, i) => (
                      <tr key={i} className="hover:bg-gray-50">
                        <td className="px-3 py-2 font-medium">{freezer.serialNumber}</td>
                        <td className="px-3 py-2 font-mono">{freezer.barcode}</td>
                        <td className="px-3 py-2">{freezer.model}</td>
                        <td className="px-3 py-2">{freezer.assignedStoreName} · {freezer.area}</td>
                        <td className="px-3 py-2 text-gray-500">{freezer.lastVerifiedAt ? formatDate(freezer.lastVerifiedAt) : 'Never'}</td>
                        <td className="px-3 py-2"><StatusBadge status={freezer.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}
      </div>

      {/* 6. Staff Performance */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
        <div className="flex flex-wrap justify-between gap-3">
          <div>
            <h3 className="font-semibold text-gray-800">Staff Performance</h3>
            <p className="text-xs text-gray-500 mt-0.5">Bookings, deliveries, and collections per staff member.</p>
            <FilterRow k="staff" />
          </div>
          <div className="flex flex-col gap-2 items-end justify-start mt-2">
            <button onClick={() => generate('staff')} disabled={loadingReport.staff}
              className="bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors">
              {loadingReport.staff ? '…' : 'Generate'}
            </button>
            <button onClick={() => exportReport('staff-performance', 'staff')}
              className="border border-gray-300 text-gray-600 hover:bg-gray-50 rounded-lg px-4 py-1.5 text-sm transition-colors">
              Export
            </button>
          </div>
        </div>
        {reportData.staff && (() => {
          const d = reportData.staff as StaffReport;
          return (
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full text-xs border rounded-lg overflow-hidden">
                <thead className="bg-gray-50"><tr>
                  {['Name', 'Role', 'Bookings', 'Deliveries', 'Collections', 'Total Collected'].map(h => <th key={h} className="px-3 py-2 text-left font-semibold text-gray-500">{h}</th>)}
                </tr></thead>
                <tbody className="divide-y divide-gray-100">
                  {d.staff.length === 0 ? (
                    <tr><td colSpan={6} className="px-3 py-4 text-center text-gray-400">No staff activity found for the selected dates.</td></tr>
                  ) : d.staff.map((s, i) => (
                    <tr key={i} className="hover:bg-gray-50">
                      <td className="px-3 py-2 font-medium">{s.name}</td>
                      <td className="px-3 py-2 text-gray-500">{s.role}</td>
                      <td className="px-3 py-2">{s.bookings}</td>
                      <td className="px-3 py-2">{s.deliveries}</td>
                      <td className="px-3 py-2">{s.collections}</td>
                      <td className="px-3 py-2 font-semibold">{formatPeso(s.totalCollected ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })()}
      </div>

    </div>
  );
}

// â”€â”€â”€ Main Component â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

const TABS: { id: TabId; label: string }[] = [
  { id: 'receipts', label: 'Receipts & Customer Bills' },
  { id: 'collection', label: 'Daily Collection' },
  { id: 'quota', label: 'Selecta POS Quota' },
  { id: 'reports', label: 'Reports' },
];

export default function SalesReports({ activeTab: controlledTab, setActiveTab: controlledSetTab }: { activeTab?: SalesReportsTab; setActiveTab?: (tab: SalesReportsTab) => void } = {}) {
  const { isAdmin, hasModuleAccess } = useAuth();
  const [internalTab, setInternalTab] = useState<TabId>('receipts');
  const requestedTab = controlledTab ?? internalTab;
  const visibleTabs = isAdmin
    ? TABS
    : TABS.filter((tab) => {
        if (tab.id === 'receipts' || tab.id === 'collection') return hasModuleAccess('sales-reports');
        if (tab.id === 'quota') return hasModuleAccess('sales-quota');
        if (tab.id === 'reports') return hasModuleAccess('sales-analytics');
        return false;
      });
  const activeTab = visibleTabs.some((tab) => tab.id === requestedTab)
    ? requestedTab
    : (visibleTabs[0]?.id ?? 'receipts');
  const setActiveTab = controlledSetTab ?? setInternalTab;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <h1 className="text-xl font-bold text-gray-900">Sales Reports</h1>
          <p className="text-sm text-gray-500 mt-0.5">Invoices, collections, quota tracking, and business reports.</p>
        </div>

        {/* Sub-tab Navigation */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav className="flex overflow-x-auto -mb-px gap-0" aria-label="Sales Report Tabs">
            {visibleTabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'border-rose-600 text-rose-700'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <span>{tab.label}</span>
              </button>
            ))}
          </nav>
        </div>
      </div>

      {/* Tab Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === 'receipts' && <ReceiptsTab />}
        {activeTab === 'collection' && <CollectionTab />}
        {activeTab === 'quota' && <QuotaTab />}
        {activeTab === 'reports' && <ReportsTab />}
      </div>
    </div>
  );
}
