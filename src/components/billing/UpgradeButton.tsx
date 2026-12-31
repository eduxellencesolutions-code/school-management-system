'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { useTranslations as useTx } from 'next-intl'

interface UpgradeButtonProps {
  planKey: string;
  label: string;
}

export default function UpgradeButton({ planKey, label }: UpgradeButtonProps) {
  const tx = useTx('auto.componentsBillingUpgradeButton')
  const [loading, setLoading] = useState(false);

  const handleUpgrade = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/billing/initiate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ planKey }),
      });

      const data = await response.json();

      if (data.paymentLink) {
        window.location.href = data.paymentLink;
      } else {
        toast.error(data.error || tx('failedToInitiatePayment'));
        setLoading(false);
      }
    } catch (error) {
      toast.error(tx('somethingWentWrong'));
      setLoading(false);
    }
  };

  return (
    <button 
      onClick={handleUpgrade} 
      disabled={loading}
      className="btn-primary btn-sm btn"
    >
      {loading ? tx('processing') : tx('upgrade')}
    </button>
  );
}
