export type DietPreference = 'veg' | 'jain' | 'eggetarian' | 'nonveg'

export interface UserProfile {
  id: string
  diet: DietPreference
  allergens: string[]
  city: string
  budget: number | string
}

export interface EvalTokenPayload {
  diet: DietPreference
  allergens: string[]
  city: string
  budget: number
}

export interface EvalTokenResponse {
  user: UserProfile
  token: string
}

export interface MeResponse {
  user: UserProfile
}

export interface HealthResponse {
  status: string
  service: string
}

export interface Restaurant {
  id: string
  name: string
  city: string
  cuisine: string | null
  description: string | null
  rating: number | string | null
  price_band: string | number | null
  is_open: boolean
}

export interface RestaurantsResponse {
  count: number
  restaurants: Restaurant[]
}

export interface Dish {
  id: string
  restaurant_id: string
  name: string
  veg_type: 'veg' | 'egg' | 'nonveg' | string
  jain_friendly: boolean
  spice_level: string | number | null
  allergens: string[] | null
  price: number | string
  prep_minutes: number | null
  rating: number | string | null
}

export interface MenuResponse {
  restaurant_id: string
  diet: DietPreference
  excluded_allergens: string[]
  count: number
  dishes: Dish[]
}

export interface CartItem {
  cart_item_id: string
  dish_id: string
  name: string
  price: number | string
  quantity: number
  line_total: number | string
  restaurant_name: string
}

export interface CartResponse {
  cart_id?: string
  status?: string
  items: CartItem[]
  subtotal: number
  message?: string
}

export interface AddedCartItemRecord {
  id: string
  cart_id: string
  dish_id: string
  quantity: number
}

export interface AddToCartResponse {
  message: string
  cart_id: string
  item: AddedCartItemRecord
}

export interface OrderPreviewResponse {
  message: string
  cart_id: string
  items: CartItem[]
  total: number
  currency: string
  confirmation_id: string
  confirmation_expires_at: string
  requires_additional_confirmation: boolean
  instruction: string
}

export interface OrderRecord {
  id: string
  user_id?: string
  cart_id?: string
  total: number | string
  status: string
  created_at: string
}

export interface OrderResponse {
  message: string
  order: OrderRecord
  currency?: string
}

