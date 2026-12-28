export type AccountType = 'savings' | 'credit' | 'wallet' | 'cash';
export type TxType = 'expense' | 'income' | 'refund' | 'transfer' | 'settlement' | 'adjustment';
export type TxSource = 'manual' | 'sms' | 'csv' | 'emi';
export type Theme = 'amoled' | 'tactile';
export const LEDS = ['orange', 'amber', 'mint', 'cyan'] as const;
export type Led = (typeof LEDS)[number];
export const VIBES = ['hinglish', 'marathi', 'bambaiyya', 'desi', 'clean'] as const;
export type Vibe = (typeof VIBES)[number];
export const MOODS = ['worth', 'regret', 'essential'] as const;
export type Mood = (typeof MOODS)[number];
export const SOUND_LEVELS = ['soft', 'crisp', 'loud'] as const;
export type SoundLevel = (typeof SOUND_LEVELS)[number];

/** Calendar date in local time, formatted YYYY-MM-DD. */
export type ISODate = string;

export interface Account {
  id: string;
  name: string;
  short: string;
  type: AccountType;
  /** Last digits of the account or card number, used to match bank SMS. */
  mask: string;
  /** Other numbers that belong to this account, such as its debit card. */
  altMasks: string[];
  /** Balance (or amount owed, for credit cards) at the moment `openedAt`. */
  openingBalance: number;
  /** Epoch ms. Transactions from before this moment do not affect the balance. */
  openedAt: number;
  color: string;
  limit?: number;
  billDay?: number;
  dueDay?: number;
  /** Time of the newest bank-reported balance that has been applied. */
  balanceAsOf?: number;
}

export interface Split {
  /** The part of the amount that other people owe back. */
  recoverable: number;
  person: string;
}

export interface Transaction {
  id: string;
  title: string;
  /**
   * Always positive, except for `adjustment`, where the sign is the change, and
   * `settlement`, which is negative when you are the one paying.
   */
  amount: number;
  type: TxType;
  category: string;
  date: ISODate;
  createdAt: number;
  /** Exact time, when known (bank SMS). */
  occurredAt?: number;
  accountId: string;
  toAccountId?: string;
  mode: string;
  note: string;
  source: TxSource;
  ref?: string;
  split?: Split;
  /** For settlements: the split transaction being repaid. */
  linkedTxId?: string;
  /** For EMI payments: the EMI this pays. */
  emiId?: string;
  /** For bill payments: the monthly bill this pays. */
  billId?: string;
  /** For money lent, borrowed or repaid: the loan it belongs to. */
  loanId?: string;
  /** How the user feels about an expense. */
  mood?: Mood;
}

/** A bill, monthly unless `once` is set. It is paid when a linked transaction exists. */
export interface Bill {
  id: string;
  name: string;
  amount: number;
  dueDay: number;
  /** The first due date. Bills made before 0.3.0 do not have one. */
  startsOn?: ISODate;
  /** Due only on `startsOn`. */
  once?: boolean;
  accountId: string;
  createdAt: number;
}

/** Something the user wants to buy but is sleeping on. */
export interface Impulse {
  id: string;
  name: string;
  amount: number;
  createdAt: number;
}

export interface Game {
  xp: number;
  /** The last day whose quests are still open. Empty before the first one. */
  day: ISODate;
  /** The last day a goal quest was completed. */
  goalDay: ISODate;
  /** Spending days that do not break the streak, and when each was forgiven. */
  freezes: { day: ISODate; usedOn: ISODate }[];
  /** Start of the cycle whose payday suggestion was answered. */
  salaryCycle: ISODate;
}

/** Udhaar outside a split. `lena` is owed to you, `dena` is owed by you. */
export interface Loan {
  id: string;
  person: string;
  direction: 'lena' | 'dena';
  amount: number;
  note: string;
  createdAt: number;
  settledOn?: ISODate;
}

/** Money set aside for something. It stays in your accounts. */
export interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  createdAt: number;
}

export interface Sip {
  monthly: number;
  rate: number;
  years: number;
}

export interface Emi {
  id: string;
  name: string;
  lender: string;
  emiType: string;
  accountId: string;
  monthlyAmount: number;
  totalMonths: number;
  /** Instalments paid before tracking began. Later ones are linked transactions. */
  paidBefore: number;
  /** Set when the current instalment was already paid at the time of adding. */
  alreadyPaidOn?: ISODate;
  debitDay: number;
  createdAt: number;
}

export type TxDraft = Omit<Transaction, 'id' | 'createdAt'>;

export interface EmiDraft {
  name: string;
  lender: string;
  monthlyAmount: number;
  totalMonths: number;
}

export interface ReviewItem {
  id: string;
  reason: string;
  /** Original message, kept only until the item is resolved. */
  text: string;
  createdAt: number;
  draft?: TxDraft;
  emi?: EmiDraft;
  /** Account digits from the message that matched no account. */
  unknownMask?: string;
}

export interface Profile {
  name: string;
  theme: Theme;
  led: Led;
  vibe: Vibe;
  tourSeen: boolean;
  /** Ask GitHub once a day whether a newer version exists. */
  checkUpdates: boolean;
  soundEnabled: boolean;
  soundLevel: SoundLevel;
  salaryCycleDay: number;
  monthlyBudget: number;
}

export interface AppState {
  onboarded: boolean;
  demoMode: boolean;
  profile: Profile;
  accounts: Account[];
  transactions: Transaction[];
  emis: Emi[];
  bills: Bill[];
  loans: Loan[];
  goals: Goal[];
  impulses: Impulse[];
  game: Game;
  sip: Sip;
  review: ReviewItem[];
  /** Fingerprints of imported messages and rows, so nothing is added twice. */
  seen: string[];
}
