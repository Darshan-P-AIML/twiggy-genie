import type {
  AddToCartResponse,
  CartResponse,
  EvalTokenPayload,
  EvalTokenResponse,
  HealthResponse,
  MenuResponse,
  MeResponse,
  OrderPreviewResponse,
  OrderResponse,
  RestaurantsResponse,
} from '../types/api'

const RAW_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim() || 'http://localhost:5000'

export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, '')

const TOKEN_STORAGE_KEY = 'twiggy_genie_token'
const RECENT_ORDER_STORAGE_KEY = 'twiggy_genie_recent_orders'

export class ApiError extends Error {
  status: number
  details?: Record<string, unknown>

  constructor(
    message: string,
    status: number,
    details?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

export function getStoredToken(): string | null {
  try {
    return window.sessionStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

export function setStoredToken(token: string): void {
  try {
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token)
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function clearStoredToken(): void {
  try {
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY)
  } catch {
    // Ignore
  }
}

export function getStoredOrderIds(): string[] {
  try {
    const raw = window.sessionStorage.getItem(RECENT_ORDER_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is string => typeof id === 'string')
    }
    return []
  } catch {
    return []
  }
}

export function saveStoredOrderId(orderId: string): void {
  try {
    const existing = getStoredOrderIds().filter((id) => id !== orderId)
    const next = [orderId, ...existing].slice(0, 10)
    window.sessionStorage.setItem(RECENT_ORDER_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Ignore
  }
}

export function clearStoredOrderIds(): void {
  try {
    window.sessionStorage.removeItem(RECENT_ORDER_STORAGE_KEY)
  } catch {
    // Ignore
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST'
  body?: unknown
  auth?: boolean
  signal?: AbortSignal
}

async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = 'GET', body, auth = false, signal } = options

  const headers: Record<string, string> = {
    Accept: 'application/json',
  }

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  if (auth) {
    const token = getStoredToken()
    if (!token) {
      throw new ApiError('Please set your food preferences to continue.', 401)
    }
    headers['Authorization'] = `Bearer ${token}`
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err
    }
    throw new ApiError(
      `Unable to reach the Twiggy Genie API at ${API_BASE_URL}. Please make sure the server is running.`,
      0,
    )
  }

  let payload: Record<string, unknown> | null = null
  const contentType = response.headers.get('content-type') || ''
  if (contentType.includes('application/json')) {
    try {
      payload = (await response.json()) as Record<string, unknown>
    } catch {
      payload = null
    }
  }

  if (!response.ok) {
    const serverMessage =
      payload && typeof payload.error === 'string'
        ? payload.error
        : `Request failed with status ${response.status}`
    throw new ApiError(serverMessage, response.status, payload ?? undefined)
  }

  return payload as T
}

export function checkHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return apiRequest<HealthResponse>('/health', { signal })
}

export function createEvalToken(
  payload: EvalTokenPayload,
): Promise<EvalTokenResponse> {
  return apiRequest<EvalTokenResponse>('/api/eval/token', {
    method: 'POST',
    body: payload,
  })
}

export function getMe(signal?: AbortSignal): Promise<MeResponse> {
  return apiRequest<MeResponse>('/api/me', { auth: true, signal })
}

export interface FetchRestaurantsParams {
  search?: string
  cuisine?: string
  limit?: number
  signal?: AbortSignal
}

export function fetchRestaurants(
  params: FetchRestaurantsParams = {},
): Promise<RestaurantsResponse> {
  const query = new URLSearchParams()
  if (params.search?.trim()) query.set('search', params.search.trim())
  if (params.cuisine?.trim()) query.set('cuisine', params.cuisine.trim())
  query.set('limit', String(params.limit ?? 50))

  const qs = query.toString()
  return apiRequest<RestaurantsResponse>(
    `/api/restaurants${qs ? `?${qs}` : ''}`,
    { auth: true, signal: params.signal },
  )
}

export interface FetchMenuParams {
  search?: string
  limit?: number
  signal?: AbortSignal
}

export function fetchRestaurantMenu(
  restaurantId: string,
  params: FetchMenuParams = {},
): Promise<MenuResponse> {
  const query = new URLSearchParams()
  if (params.search?.trim()) query.set('search', params.search.trim())
  query.set('limit', String(params.limit ?? 100))

  const qs = query.toString()
  return apiRequest<MenuResponse>(
    `/api/restaurants/${encodeURIComponent(restaurantId)}/menu${qs ? `?${qs}` : ''}`,
    { auth: true, signal: params.signal },
  )
}

export function fetchCart(signal?: AbortSignal): Promise<CartResponse> {
  return apiRequest<CartResponse>('/api/cart', { auth: true, signal })
}

export function addToCart(
  dishId: string,
  quantity: number,
): Promise<AddToCartResponse> {
  return apiRequest<AddToCartResponse>('/api/cart/items', {
    method: 'POST',
    auth: true,
    body: { dish_id: dishId, quantity },
  })
}

export function previewOrder(): Promise<OrderPreviewResponse> {
  return apiRequest<OrderPreviewResponse>('/api/orders/preview', {
    method: 'POST',
    auth: true,
  })
}

export function placeOrder(
  confirmationId: string,
  confirmHighValue?: boolean,
): Promise<OrderResponse> {
  const body: Record<string, unknown> = { confirmation_id: confirmationId }
  if (confirmHighValue === true) {
    body.confirm_high_value = true
  }
  return apiRequest<OrderResponse>('/api/orders', {
    method: 'POST',
    auth: true,
    body,
  })
}

export function fetchOrder(
  orderId: string,
  signal?: AbortSignal,
): Promise<OrderResponse> {
  return apiRequest<OrderResponse>(
    `/api/orders/${encodeURIComponent(orderId)}`,
    { auth: true, signal },
  )
}

export function cancelOrder(orderId: string): Promise<OrderResponse> {
  return apiRequest<OrderResponse>(
    `/api/orders/${encodeURIComponent(orderId)}/cancel`,
    { method: 'POST', auth: true },
  )
}

