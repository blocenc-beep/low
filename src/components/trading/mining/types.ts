// Investment Queue Mining System Types

export interface InvestmentPackage {
  id: string;
  name: string;
  amount: number;
  multiplier: number; // 1.5 = 150%
  hashRate: number;
  tag: string;
  popular?: boolean;
  vip?: boolean;
}

export interface Investment {
  id: string;
  user_id: string;
  amount: number;
  target_payout: number;
  hash_rate: number;
  queue_position: number | null;
  amount_paid: number;
  status: 'pending' | 'partial' | 'completed';
  created_at: string;
  completed_at: string | null;
}

export interface InvestmentPool {
  id: string;
  total_invested: number;
  total_paid_out: number;
  pool_balance: number;
  active_queue_count: number;
  global_hash_rate: number;
  last_payout_at: string | null;
  updated_at: string;
}

export interface InvestmentPayout {
  id: string;
  investment_id: string;
  recipient_id: string;
  amount: number;
  from_investment_id: string | null;
  created_at: string;
}

// Investment packages with psychological pricing
export const INVESTMENT_PACKAGES: InvestmentPackage[] = [
  {
    id: 'starter',
    name: 'Starter',
    amount: 10,
    multiplier: 1.5,
    hashRate: 1000,
    tag: 'Low Risk',
  },
  {
    id: 'basic',
    name: 'Basic',
    amount: 50,
    multiplier: 1.5,
    hashRate: 5000,
    tag: 'Popular',
  },
  {
    id: 'growth',
    name: 'Growth',
    amount: 100,
    multiplier: 1.5,
    hashRate: 12000,
    tag: 'Most Popular',
    popular: true,
  },
  {
    id: 'premium',
    name: 'Premium',
    amount: 300,
    multiplier: 1.6,
    hashRate: 40000,
    tag: 'Priority Queue',
  },
  {
    id: 'elite',
    name: 'Elite',
    amount: 1000,
    multiplier: 1.7,
    hashRate: 150000,
    tag: 'VIP',
    vip: true,
  },
];

// Calculate multiplier based on custom amount
export const getMultiplierForAmount = (amount: number): number => {
  if (amount >= 1000) return 1.7;
  if (amount >= 300) return 1.6;
  return 1.5;
};

// Calculate hash rate based on amount (100 H/s per $1)
export const getHashRateForAmount = (amount: number): number => {
  return amount * 100;
};

// Format hash rate for display
export const formatHashRate = (hashRate: number): string => {
  if (hashRate >= 1000000) {
    return `${(hashRate / 1000000).toFixed(1)}M H/s`;
  }
  if (hashRate >= 1000) {
    return `${(hashRate / 1000).toFixed(1)}K H/s`;
  }
  return `${hashRate} H/s`;
};
