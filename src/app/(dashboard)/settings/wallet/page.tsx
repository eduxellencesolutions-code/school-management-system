"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MessageSquare, Phone, Plus, TrendingDown, TrendingUp, AlertCircle } from "lucide-react";
import { useTranslations as useTx } from 'next-intl'

interface WalletSummary {
  balance: number;
  currency: string;
  low_balance_threshold: number;
  sms_provider: string | null;
  whatsapp_provider: string | null;
}

interface LedgerEntry {
  id: string;
  entry_type: string;
  amount: number;
  balance_after: number;
  currency: string;
  reference: string | null;
  notes: string | null;
  created_at: string;
}

export default function WalletPage() {
  const tx = useTx('auto.dashboardSettingsWalletPage')
  const router = useRouter();
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadWallet();
  }, []);

  async function loadWallet() {
    setLoading(true);
    try {
      const res = await fetch("/api/wallet/summary");
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to load wallet");
      }
      const data = await res.json();
      setWallet(data.wallet);
      setLedger(data.ledger ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : tx('unknownError'));
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-gray-500" />
      </div>
    );
  }

  if (!wallet) {
    return (
      <div className="max-w-2xl mx-auto p-6">
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <AlertCircle className="w-5 h-5 text-red-600 inline mr-2" />
          <span className="text-red-800">{error || tx('walletNotAvailable')}</span>
        </div>
      </div>
    );
  }

  const isLow = wallet.balance <= wallet.low_balance_threshold;

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{tx('communicationWallet')}</h1>
        <p className="text-gray-600 mt-1">
          {tx('prepaidSmsAndWhatsappCredits')}
        </p>
      </div>

      {isLow && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <AlertCircle className="w-5 h-5 text-amber-600 inline mr-2" />
          <span className="text-amber-900 text-sm">
            {tx('lowBalanceTopUpTo')}
          </span>
        </div>
      )}

      {/* Balance card */}
      <div className="bg-gradient-to-br from-blue-600 to-blue-700 text-white rounded-lg p-6">
        <p className="text-sm opacity-90">{tx('availableBalance')}</p>
        <p className="text-4xl font-bold mt-2">
          {wallet.currency === "NGN" ? "₦" : ""}
          {wallet.balance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
        </p>
        <div className="flex gap-2 mt-4">
          <button
            onClick={() => router.push("/settings/wallet/purchase")}
            className="flex items-center gap-2 bg-white text-blue-700 px-4 py-2 rounded-lg font-medium hover:bg-blue-50 transition"
          >
            <Plus className="w-4 h-4" />
            {tx('topUp')}
          </button>
        </div>
      </div>

      {/* Channels */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-gray-200 rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <Phone className="w-5 h-5 text-blue-600" />
            <span className="font-medium text-gray-900">SMS</span>
          </div>
          <p className="text-sm text-gray-600">
            {tx('provider')} <span className="font-mono text-xs bg-gray-100 px-1 py-0.5 rounded">{wallet.sms_provider || "not configured"}</span>
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {wallet.sms_provider ? tx('configuredAndReady') : tx('configureSmsProviderToSend')}
          </p>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <MessageSquare className="w-5 h-5 text-green-600" />
            <span className="font-medium text-gray-900">{tx('whatsapp')}</span>
          </div>
          <p className="text-sm text-gray-600">
            {tx('provider')} <span className="font-mono text-xs bg-gray-100 px-1 py-0.5 rounded">{wallet.whatsapp_provider || "not configured"}</span>
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {wallet.whatsapp_provider ? tx('connectWhatsappBusinessToSend') : tx('whatsappNotYetConfigured')}
          </p>
        </div>
      </div>

      {/* Ledger */}
      <div className="bg-white border border-gray-200 rounded-lg">
        <div className="px-4 py-3 border-b">
          <h2 className="font-semibold text-gray-900">{tx('transactionHistory')}</h2>
        </div>
        {ledger.length === 0 ? (
          <p className="p-6 text-center text-gray-500 text-sm">
            {tx('noTransactionsYetTopUp')}
          </p>
        ) : (
          <div className="divide-y">
            {ledger.map((entry) => (
              <div key={entry.id} className="flex items-center justify-between px-4 py-3 text-sm">
                <div className="flex items-center gap-3">
                  {entry.amount > 0 ? (
                    <TrendingUp className="w-4 h-4 text-green-600" />
                  ) : (
                    <TrendingDown className="w-4 h-4 text-red-600" />
                  )}
                  <div>
                    <div className="font-medium text-gray-900 capitalize">
                      {entry.entry_type}
                    </div>
                    <div className="text-xs text-gray-500">
                      {new Date(entry.created_at).toLocaleString()}
                      {entry.reference && ` · ${entry.reference}`}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className={`font-semibold ${entry.amount > 0 ? "text-green-600" : "text-red-600"}`}>
                    {entry.amount > 0 ? "+" : ""}
                    {entry.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </div>
                  <div className="text-xs text-gray-500">
                    {tx('balance')} {entry.balance_after.toLocaleString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}