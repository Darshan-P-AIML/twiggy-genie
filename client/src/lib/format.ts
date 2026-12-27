import type { DietPreference } from '../types/api'

export const SUPPORTED_CITIES = [
  'Bengaluru',
  'Mumbai',
  'Delhi',
  'Hyderabad',
  'Chennai',
  'Pune',
] as const

export const COMMON_ALLERGENS = [
  { id: 'dairy', label: 'Dairy' },
  { id: 'egg', label: 'Egg' },
  { id: 'gluten', label: 'Gluten' },
  { id: 'peanut', label: 'Peanut' },
  { id: 'shellfish', label: 'Shellfish' },
  { id: 'soy', label: 'Soy' },
  { id: 'tree_nut', label: 'Tree Nut' },
] as const

export const BUDGET_PRESETS = [300, 500, 800, 1200, 2000] as const

export const DIET_OPTIONS: ReadonlyArray<{
  value: DietPreference
  label: string
  subtitle: string
  indicator: 'veg' | 'jain' | 'egg' | 'nonveg'
}> = [
  {
    value: 'veg',
    label: 'Veg',
    subtitle: 'Strictly vegetarian dishes',
    indicator: 'veg',
  },
  {
    value: 'jain',
    label: 'Jain',
    subtitle: 'Jain-friendly vegetarian only',
    indicator: 'jain',
  },
  {
    value: 'eggetarian',
    label: 'Eggetarian',
    subtitle: 'Vegetarian & egg dishes',
    indicator: 'egg',
  },
  {
    value: 'nonveg',
    label: 'Non-Veg',
    subtitle: 'All dishes including meat',
    indicator: 'nonveg',
  },
]

export function formatINR(value: number | string | null | undefined): string {
  const num = Number(value ?? 0)
  if (!Number.isFinite(num)) return '₹0'
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: Number.isInteger(num) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(num)
}

export function formatRating(
  value: number | string | null | undefined,
): string | null {
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  if (!Number.isFinite(num)) return null
  return num.toFixed(1)
}

export function formatPriceBand(
  value: string | number | null | undefined,
): string | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = Number(value)
  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 4) {
    return '₹'.repeat(parsed)
  }
  return String(value)
}

export function getDietLabel(diet: DietPreference): string {
  switch (diet) {
    case 'veg':
      return 'Veg'
    case 'jain':
      return 'Jain'
    case 'eggetarian':
      return 'Eggetarian'
    case 'nonveg':
      return 'Non-Veg'
  }
}

export function formatAllergenLabel(allergen: string): string {
  return allergen
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}

export function getSpiceCount(
  spiceLevel: string | number | null | undefined,
): number {
  if (spiceLevel === null || spiceLevel === undefined) return 0
  const n = Number(spiceLevel)
  if (Number.isFinite(n) && n >= 1 && n <= 5) return Math.round(n)
  const lower = String(spiceLevel).toLowerCase()
  if (lower.includes('extra') || lower.includes('fiery')) return 5
  if (lower.includes('high') || lower.includes('hot')) return 4
  if (lower.includes('med')) return 3
  if (lower.includes('mild') || lower.includes('low')) return 1
  return 0
}

export function formatOrderTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatCountdown(msRemaining: number): string {
  const totalSeconds = Math.max(0, Math.floor(msRemaining / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

const CUISINE_GRADIENTS = [
  'linear-gradient(145deg, #c7622b 0%, #7d3616 100%)',
  'linear-gradient(145deg, #4b6b57 0%, #273e30 100%)',
  'linear-gradient(145deg, #b85d38 0%, #5c2817 100%)',
  'linear-gradient(145deg, #a66c3e 0%, #4e2e16 100%)',
  'linear-gradient(145deg, #6d5548 0%, #33241d 100%)',
  'linear-gradient(145deg, #c2591e 0%, #6b2a0b 100%)',
]

export function getRestaurantGradient(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0
  }
  const index = Math.abs(hash) % CUISINE_GRADIENTS.length
  return CUISINE_GRADIENTS[index]
}

export function getCuisineMonogram(
  cuisine: string | null,
  name: string,
): string {
  const source = (cuisine || name || 'TG').trim()
  const words = source.split(/\s+/).filter(Boolean)
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

