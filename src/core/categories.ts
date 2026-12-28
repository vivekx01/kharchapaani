export const CATEGORIES = [
  { id: 'Food', icon: '🍴' },
  { id: 'UPI/Transfers', icon: '⚡' },
  { id: 'Transport', icon: '🚕' },
  { id: 'Shopping', icon: '🛍️' },
  { id: 'Bills', icon: '💡' },
  { id: 'Entertainment', icon: '🎬' },
  { id: 'Health', icon: '💊' },
  { id: 'Cash', icon: '💵' },
  { id: 'EMI', icon: '📅' },
  { id: 'Income', icon: '💰' },
] as const;

export const categoryIcon = (id: string): string =>
  (id === 'Udhaar' ? '🤝' : CATEGORIES.find((c) => c.id === id)?.icon) ?? '💳';

/**
 * First match wins. Every pattern starts at a word boundary so that "ola" does
 * not match "chocolate"; short words are also closed so "med" skips "media".
 */
const RULES: [RegExp, string][] = [
  [/\b(emi|nach|ecs|loan)\b|\bbajaj ?fin/, 'EMI'],
  [
    /\b(swiggy|zomato|zepto|blinkit|bigbasket|instamart|domino|mcdonald|starbucks|restaurant|grocer|snack|biryani|dinner|lunch|breakfast|bakery)|\b(chai|tea|coffee|cafe|milk|kfc|food|eats)\b/,
    'Food',
  ],
  [
    /\b(rapido|irctc|petrol|diesel|hpcl|bpcl|iocl|fastag|redbus|indigo|makemytrip)|\b(uber|ola|metro|auto|cab|taxi|bus|train|toll|parking)\b/,
    'Transport',
  ],
  [/\b(amazon|flipkart|myntra|nykaa|decathlon|meesho|ajio)|\b(croma|apple|ikea|zara)\b/, 'Shopping'],
  [
    /\b(netflix|spotify|hotstar|jiohotstar|bookmyshow|youtube|sonyliv)|\b(pvr|inox|movie|movies)\b/,
    'Entertainment',
  ],
  [
    /\b(apollo|pharmeasy|netmeds|hospital|clinic|pharmac|medic|practo)|\b(1mg|doctor|med|meds|gym)\b/,
    'Health',
  ],
  [
    /\b(airtel|bescom|adani|broadband|electricity|recharge|tata ?power)|\b(jio|vi|rent|fiber|bill|cred|gas|insurance|lic|wifi)\b/,
    'Bills',
  ],
  [/\b(salary|payroll|dividend|stipend)\b/, 'Income'],
];

export function autoCategorize(text: string): string {
  const s = text.toLowerCase();
  return RULES.find(([re]) => re.test(s))?.[1] ?? 'UPI/Transfers';
}
