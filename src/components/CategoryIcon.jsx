import {
  Briefcase,
  Laptop,
  TrendingUp,
  Receipt,
  Home,
  Utensils,
  ShoppingBag,
  Car,
  Zap,
  Film,
  HeartPulse,
  Tag,
} from 'lucide-react';

// Maps each transaction or budget category to a matching Lucide icon
const ICON_MAP = {
  Salary: Briefcase,
  Freelance: Laptop,
  Investment: TrendingUp,
  Reimbursement: Receipt,
  Housing: Home,
  'Food & Dining': Utensils,
  Shopping: ShoppingBag,
  Transport: Car,
  Utilities: Zap,
  Entertainment: Film,
  Healthcare: HeartPulse,
};

export default function CategoryIcon({ category, size = 18 }) {
  const IconComponent = ICON_MAP[category] || Tag;
  return <IconComponent size={size} aria-hidden="true" />;
}
