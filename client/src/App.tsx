import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CartDrawer } from './components/CartDrawer'
import { DietIndicator } from './components/DietIndicator'
import { Header } from './components/Header'
import {
  AlertTriangleIcon,
  LeafIcon,
  MapPinIcon,
  RefreshIcon,
  SearchIcon,
  ShieldCheckIcon,
  SlidersIcon,
  SparkleIcon,
  UtensilsIcon,
  WalletIcon,
  XIcon,
} from './components/Icons'
import { OrderConfirmationModal } from './components/OrderConfirmationModal'
import { OrdersModal } from './components/OrdersModal'
import { PreferencesModal } from './components/PreferencesModal'
import { RestaurantCard } from './components/RestaurantCard'
import { RestaurantMenuView } from './components/RestaurantMenuView'
import { RestaurantGridSkeleton } from './components/Skeletons'
import { type ToastMessage, ToastStack } from './components/Toast'
import {
  addToCart,
  API_BASE_URL,
  ApiError,
  checkHealth,
  clearStoredOrderIds,
  clearStoredToken,
  fetchCart,
  fetchRestaurants,
  getMe,
  getStoredOrderIds,
  getStoredToken,
  placeOrder,
  previewOrder,
  saveStoredOrderId,
} from './lib/api'
import { formatAllergenLabel, formatINR, getDietLabel } from './lib/format'
import type {
  CartResponse,
  Dish,
  OrderPreviewResponse,
  OrderRecord,
  Restaurant,
  UserProfile,
} from './types/api'

const EMPTY_CART: CartResponse = {
  items: [],
  subtotal: 0,
  message: 'Your cart is empty',
}

export function App() {
  const [apiStatus, setApiStatus] = useState<'checking' | 'online' | 'offline'>(
    'checking',
  )
  const [initializing, setInitializing] = useState(() =>
    Boolean(getStoredToken()),
  )
  const [user, setUser] = useState<UserProfile | null>(null)
  const [showPreferences, setShowPreferences] = useState(
    () => !getStoredToken(),
  )

  // Restaurants state
  const [restaurants, setRestaurants] = useState<Restaurant[]>([])
  const [availableCuisines, setAvailableCuisines] = useState<string[]>([])
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [selectedCuisine, setSelectedCuisine] = useState('')
  const [restaurantsLoading, setRestaurantsLoading] = useState(false)
  const [restaurantsError, setRestaurantsError] = useState<string | null>(null)
  const [selectedRestaurant, setSelectedRestaurant] =
    useState<Restaurant | null>(null)

  // Cart state
  const [cart, setCart] = useState<CartResponse>(EMPTY_CART)
  const [cartOpen, setCartOpen] = useState(false)
  const [cartLoading, setCartLoading] = useState(false)
  const [cartError, setCartError] = useState<string | null>(null)
  const [addingDishId, setAddingDishId] = useState<string | null>(null)
  const [incrementingDishId, setIncrementingDishId] = useState<string | null>(
    null,
  )

  // Order preview & confirmation state
  const [previewLoading, setPreviewLoading] = useState(false)
  const [orderPreview, setOrderPreview] = useState<OrderPreviewResponse | null>(
    null,
  )
  const [placedOrder, setPlacedOrder] = useState<OrderRecord | null>(null)
  const [confirmingOrder, setConfirmingOrder] = useState(false)
  const [orderError, setOrderError] = useState<string | null>(null)

  // Recent orders tracking
  const [recentOrderIds, setRecentOrderIds] = useState<string[]>(() =>
    getStoredOrderIds(),
  )
  const [ordersOpen, setOrdersOpen] = useState(false)

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const toastIdRef = useRef(0)

  const pushToast = useCallback(
    (type: ToastMessage['type'], text: string) => {
      const id = ++toastIdRef.current
      setToasts((prev) => [...prev.slice(-2), { id, type, text }])
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id))
      }, 3600)
    },
    [],
  )

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const handleAuthExpired = useCallback(() => {
    clearStoredToken()
    setUser(null)
    setCart(EMPTY_CART)
    setRestaurants([])
    setSelectedRestaurant(null)
    setCartOpen(false)
    setOrderPreview(null)
    setShowPreferences(true)
    pushToast('error', 'Your session expired. Please confirm your preferences.')
  }, [pushToast])

  // Check API health & restore session token on initial load
  useEffect(() => {
    const controller = new AbortController()

    checkHealth(controller.signal)
      .then(() => setApiStatus('online'))
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setApiStatus('offline')
      })

    const existingToken = getStoredToken()
    if (!existingToken) {
      return () => controller.abort()
    }

    getMe(controller.signal)
      .then((res) => {
        setUser(res.user)
        setApiStatus('online')
        setShowPreferences(false)
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (err instanceof ApiError && err.status === 401) {
          clearStoredToken()
          setShowPreferences(true)
        } else {
          setShowPreferences(true)
          pushToast(
            'error',
            err instanceof Error
              ? err.message
              : 'Could not restore your session.',
          )
        }
      })
      .finally(() => {
        setInitializing(false)
      })

    return () => controller.abort()
  }, [pushToast])

  // Debounce home restaurant search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
    }, 280)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  // Load restaurants from API
  const loadRestaurants = useCallback(
    async (signal?: AbortSignal) => {
      if (!user) return
      setRestaurantsLoading(true)
      setRestaurantsError(null)
      try {
        const res = await fetchRestaurants({
          search: debouncedSearch,
          cuisine: selectedCuisine,
          limit: 50,
          signal,
        })
        setRestaurants(res.restaurants)
        setApiStatus('online')
        if (!debouncedSearch && !selectedCuisine) {
          const cuisines = Array.from(
            new Set(
              res.restaurants
                .map((r) => r.cuisine?.trim())
                .filter((c): c is string => Boolean(c)),
            ),
          ).sort()
          setAvailableCuisines(cuisines)
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (err instanceof ApiError && err.status === 401) {
          handleAuthExpired()
          return
        }
        setRestaurantsError(
          err instanceof Error ? err.message : 'Failed to load restaurants.',
        )
      } finally {
        setRestaurantsLoading(false)
      }
    },
    [user, debouncedSearch, selectedCuisine, handleAuthExpired],
  )

  useEffect(() => {
    if (!user) return
    const controller = new AbortController()
    fetchRestaurants({
      search: debouncedSearch,
      cuisine: selectedCuisine,
      limit: 50,
      signal: controller.signal,
    })
      .then((res) => {
        setRestaurants(res.restaurants)
        setRestaurantsError(null)
        setApiStatus('online')
        if (!debouncedSearch && !selectedCuisine) {
          const cuisines = Array.from(
            new Set(
              res.restaurants
                .map((r) => r.cuisine?.trim())
                .filter((c): c is string => Boolean(c)),
            ),
          ).sort()
          setAvailableCuisines(cuisines)
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (err instanceof ApiError && err.status === 401) {
          handleAuthExpired()
          return
        }
        setRestaurantsError(
          err instanceof Error ? err.message : 'Failed to load restaurants.',
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setRestaurantsLoading(false)
        }
      })
    return () => controller.abort()
  }, [user, debouncedSearch, selectedCuisine, handleAuthExpired])

  // Load cart from API
  const loadCart = useCallback(
    async (signal?: AbortSignal) => {
      if (!user) return
      setCartLoading(true)
      setCartError(null)
      try {
        const res = await fetchCart(signal)
        setCart(res)
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (err instanceof ApiError && err.status === 401) {
          handleAuthExpired()
          return
        }
        setCartError(
          err instanceof Error ? err.message : 'Failed to load cart.',
        )
      } finally {
        setCartLoading(false)
      }
    },
    [user, handleAuthExpired],
  )

  useEffect(() => {
    if (!user) return
    const controller = new AbortController()
    fetchCart(controller.signal)
      .then((res) => {
        setCart(res)
        setCartError(null)
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (err instanceof ApiError && err.status === 401) {
          handleAuthExpired()
          return
        }
        setCartError(
          err instanceof Error ? err.message : 'Failed to load cart.',
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setCartLoading(false)
        }
      })
    return () => controller.abort()
  }, [user, handleAuthExpired])

  const cartQuantities = useMemo(() => {
    const map: Record<string, number> = {}
    for (const item of cart.items) {
      map[item.dish_id] = item.quantity
    }
    return map
  }, [cart.items])

  const cartCount = useMemo(
    () => cart.items.reduce((sum, item) => sum + item.quantity, 0),
    [cart.items],
  )

  function handlePreferencesSaved(
    savedUser: UserProfile,
    isNewSession: boolean,
  ) {
    setUser(savedUser)
    setApiStatus('online')
    setShowPreferences(false)
    setSelectedRestaurant(null)
    setSearchInput('')
    setDebouncedSearch('')
    setSelectedCuisine('')
    setAvailableCuisines([])
    setRestaurantsLoading(true)
    setCart(EMPTY_CART)
    setOrderPreview(null)
    setPlacedOrder(null)
    clearStoredOrderIds()
    setRecentOrderIds([])
    pushToast(
      'success',
      isNewSession
        ? `Welcome! Showing restaurants in ${savedUser.city}.`
        : `Preferences updated for ${savedUser.city} (${getDietLabel(savedUser.diet)}).`,
    )
  }

  async function handleAddToCart(dish: Dish, quantity: number) {
    setAddingDishId(dish.id)
    try {
      await addToCart(dish.id, quantity)
      await loadCart()
      pushToast(
        'success',
        `Added ${quantity} × ${dish.name} to your cart.`,
      )
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleAuthExpired()
        return
      }
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Could not add dish to cart.',
      )
    } finally {
      setAddingDishId(null)
    }
  }

  async function handleIncrementCartItem(dishId: string) {
    setIncrementingDishId(dishId)
    setCartError(null)
    try {
      await addToCart(dishId, 1)
      await loadCart()
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleAuthExpired()
        return
      }
      setCartError(
        err instanceof Error ? err.message : 'Could not update item quantity.',
      )
    } finally {
      setIncrementingDishId(null)
    }
  }

  async function handlePreviewOrder() {
    setPreviewLoading(true)
    setOrderError(null)
    setPlacedOrder(null)
    try {
      const preview = await previewOrder()
      setCartOpen(false)
      setOrderPreview(preview)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleAuthExpired()
        return
      }
      const message =
        err instanceof Error ? err.message : 'Could not preview your order.'
      setCartError(message)
      pushToast('error', message)
    } finally {
      setPreviewLoading(false)
    }
  }

  async function handleConfirmOrder(confirmHighValue: boolean) {
    if (!orderPreview) return
    setConfirmingOrder(true)
    setOrderError(null)
    try {
      const res = await placeOrder(
        orderPreview.confirmation_id,
        confirmHighValue,
      )
      setOrderPreview(null)
      setPlacedOrder(res.order)
      saveStoredOrderId(res.order.id)
      setRecentOrderIds(getStoredOrderIds())
      setCart(EMPTY_CART)
      pushToast('success', 'Order placed successfully!')
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleAuthExpired()
        return
      }
      setOrderError(
        err instanceof Error ? err.message : 'Failed to place order.',
      )
    } finally {
      setConfirmingOrder(false)
    }
  }

  function handleOpenCart() {
    setCartOpen(true)
    if (user) {
      loadCart()
    }
  }

  function handleGoHome() {
    setSelectedRestaurant(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="app-shell">
      <Header
        user={user}
        cartCount={cartCount}
        cartSubtotal={cart.subtotal}
        recentOrderCount={recentOrderIds.length}
        apiStatus={apiStatus}
        onGoHome={handleGoHome}
        onOpenPreferences={() => setShowPreferences(true)}
        onOpenCart={handleOpenCart}
        onOpenOrders={() => setOrdersOpen(true)}
      />

      <main className="container main-content">
        {apiStatus === 'offline' && (
          <div className="notice-banner notice-banner--error banner-top">
            <AlertTriangleIcon size={18} />
            <span>
              Unable to connect to the backend API at <code>{API_BASE_URL}</code>.
              Make sure your Express server is running on port 5000.
            </span>
          </div>
        )}

        {initializing ? (
          <div className="initial-loader">
            <span className="spinner spinner--lg" />
            <p>Preparing Twiggy Genie...</p>
          </div>
        ) : !user ? (
          <div className="state-card state-card--hero">
            <SparkleIcon size={28} />
            <h2>Set your dining preferences to start</h2>
            <p>
              Choose your diet, allergens, city, and budget so Twiggy Genie can
              fetch safe, real-time restaurants and menus for you.
            </p>
            <button
              type="button"
              className="btn btn--primary btn--lg"
              onClick={() => setShowPreferences(true)}
            >
              Set preferences
            </button>
          </div>
        ) : selectedRestaurant ? (
          <RestaurantMenuView
            key={selectedRestaurant.id}
            restaurant={selectedRestaurant}
            cart={cart}
            user={user}
            cartQuantities={cartQuantities}
            addingDishId={addingDishId}
            onBack={handleGoHome}
            onAddToCart={handleAddToCart}
            onOpenCart={handleOpenCart}
            onPreviewOrder={handlePreviewOrder}
            previewLoading={previewLoading}
            onAuthExpired={handleAuthExpired}
          />
        ) : (
          <div className="page-enter">
            <section className="hero-section">
              <div className="hero-copy">
                <p className="eyebrow">
                  <SparkleIcon size={12} />
                  Curated for {user.city}
                </p>
                <h1 className="hero-title">
                  Good food. <span className="hero-highlight">Better choices.</span>{' '}
                  Made for you.
                </h1>
                <p className="hero-subtitle">
                  Discover restaurants and dishes that match your taste, dietary
                  preferences and budget — intelligently.
                </p>

                <div className="search-box search-box--hero">
                  <SearchIcon size={19} className="search-box__icon" />
                  <input
                    type="text"
                    className="search-box__input"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search dishes, restaurants or cuisines..."
                    aria-label="Search dishes, restaurants or cuisines"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      className="search-box__clear"
                      onClick={() => setSearchInput('')}
                      aria-label="Clear search"
                    >
                      <XIcon size={15} />
                    </button>
                  )}
                </div>

                <div className="trust-row" aria-label="Safety and control guarantees">
                  <span className="trust-item">
                    <LeafIcon size={14} />
                    Diet-aware discovery
                  </span>
                  <span className="trust-item">
                    <ShieldCheckIcon size={14} />
                    Allergen-conscious
                  </span>
                  <span className="trust-item">
                    <SparkleIcon size={12} />
                    You stay in control
                  </span>
                </div>
              </div>

              <aside className="hero-profile-card">
                <div className="profile-card__head">
                  <div>
                    <span className="profile-card__kicker">Personalization</span>
                    <h2 className="profile-card__title">Active preferences</h2>
                  </div>
                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={() => setShowPreferences(true)}
                  >
                    <SlidersIcon size={13} />
                    Edit
                  </button>
                </div>

                <div className="profile-list">
                  <div className="profile-row">
                    <span className="profile-row__label">
                      <MapPinIcon size={14} />
                      City
                    </span>
                    <strong className="profile-row__value">{user.city}</strong>
                  </div>
                  <div className="profile-row">
                    <span className="profile-row__label">Diet</span>
                    <strong className="profile-row__value profile-row__diet">
                      <DietIndicator type={user.diet} size="sm" />
                      {getDietLabel(user.diet)}
                    </strong>
                  </div>
                  <div className="profile-row">
                    <span className="profile-row__label">
                      <ShieldCheckIcon size={14} />
                      Allergens
                    </span>
                    <strong className="profile-row__value">
                      {user.allergens.length > 0
                        ? user.allergens.map(formatAllergenLabel).join(', ')
                        : 'None excluded'}
                    </strong>
                  </div>
                  <div className="profile-row">
                    <span className="profile-row__label">
                      <WalletIcon size={14} />
                      Budget
                    </span>
                    <strong className="profile-row__value profile-row__budget">
                      {formatINR(user.budget)}
                    </strong>
                  </div>
                </div>
              </aside>
            </section>

            <section className="catalog-section">
              <div className="catalog-header">
                <div>
                  <h2 className="section-title">
                    {debouncedSearch || selectedCuisine
                      ? 'Matching restaurants'
                      : `Curated restaurants in ${user.city}`}
                  </h2>
                  {!restaurantsLoading && !restaurantsError && (
                    <p className="section-subtitle">
                      {restaurants.length} hand-matched{' '}
                      {restaurants.length === 1 ? 'kitchen' : 'kitchens'} ·
                      sorted by rating
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => loadRestaurants()}
                  disabled={restaurantsLoading}
                >
                  <RefreshIcon
                    size={14}
                    className={restaurantsLoading ? 'spin' : ''}
                  />
                  Refresh
                </button>
              </div>

              {availableCuisines.length > 0 && (
                <div
                  className="cuisine-bar"
                  role="tablist"
                  aria-label="Filter by cuisine"
                >
                  <button
                    type="button"
                    className={`cuisine-chip ${selectedCuisine === '' ? 'cuisine-chip--active' : ''}`}
                    onClick={() => setSelectedCuisine('')}
                  >
                    All cuisines
                  </button>
                  {availableCuisines.map((cuisine) => (
                    <button
                      key={cuisine}
                      type="button"
                      className={`cuisine-chip ${selectedCuisine === cuisine ? 'cuisine-chip--active' : ''}`}
                      onClick={() =>
                        setSelectedCuisine((prev) =>
                          prev === cuisine ? '' : cuisine,
                        )
                      }
                    >
                      {cuisine}
                    </button>
                  ))}
                </div>
              )}

              {restaurantsLoading ? (
                <RestaurantGridSkeleton count={6} />
              ) : restaurantsError ? (
                <div className="state-card state-card--error">
                  <AlertTriangleIcon size={28} />
                  <h3>Could not fetch restaurants</h3>
                  <p>{restaurantsError}</p>
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => loadRestaurants()}
                  >
                    <RefreshIcon size={16} />
                    Try again
                  </button>
                </div>
              ) : restaurants.length === 0 ? (
                <div className="state-card">
                  <UtensilsIcon size={28} />
                  <h3>No restaurants found</h3>
                  <p>
                    {debouncedSearch || selectedCuisine
                      ? `No results matched your search in ${user.city}. Try a different keyword or clear filters.`
                      : `We couldn't find any restaurants listed in ${user.city}. Try switching your city in preferences.`}
                  </p>
                  <div className="state-card__actions">
                    {(debouncedSearch || selectedCuisine) && (
                      <button
                        type="button"
                        className="btn btn--secondary"
                        onClick={() => {
                          setSearchInput('')
                          setSelectedCuisine('')
                        }}
                      >
                        Clear search &amp; filters
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn--primary"
                      onClick={() => setShowPreferences(true)}
                    >
                      Change city / preferences
                    </button>
                  </div>
                </div>
              ) : (
                <div className="restaurants-grid">
                  {restaurants.map((restaurant) => (
                    <RestaurantCard
                      key={restaurant.id}
                      restaurant={restaurant}
                      onSelect={(chosen) => {
                        setSelectedRestaurant(chosen)
                        window.scrollTo({ top: 0, behavior: 'smooth' })
                      }}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <span>
            <strong>Twiggy Genie</strong> — AI-powered food ordering
          </span>
          <span className="footer-meta">
            Connected to <code>{API_BASE_URL}</code> • Explicit order confirmation enabled
          </span>
        </div>
      </footer>

      {cartCount > 0 && !cartOpen && !orderPreview && !placedOrder && !showPreferences && (
        <button
          type="button"
          className="floating-cart-bar"
          onClick={handleOpenCart}
        >
          <span className="floating-cart-bar__left">
            <strong>
              {cartCount} item{cartCount === 1 ? '' : 's'}
            </strong>
            <span className="floating-cart-bar__dot">•</span>
            <span>{formatINR(cart.subtotal)}</span>
          </span>
          <span className="floating-cart-bar__cta">View Cart →</span>
        </button>
      )}

      {showPreferences && (
        <PreferencesModal
          initialUser={user}
          isDismissible={Boolean(user)}
          onClose={() => setShowPreferences(false)}
          onSaved={handlePreferencesSaved}
        />
      )}

      <CartDrawer
        isOpen={cartOpen}
        cart={cart}
        user={user}
        loading={cartLoading}
        error={cartError}
        incrementingDishId={incrementingDishId}
        previewLoading={previewLoading}
        onClose={() => setCartOpen(false)}
        onRefresh={() => loadCart()}
        onIncrementItem={handleIncrementCartItem}
        onPreviewOrder={handlePreviewOrder}
        onExplore={handleGoHome}
      />

      {(orderPreview || placedOrder) && (
        <OrderConfirmationModal
          key={orderPreview?.confirmation_id ?? placedOrder?.id ?? 'order-modal'}
          preview={orderPreview}
          placedOrder={placedOrder}
          userBudget={user ? Number(user.budget) : 0}
          confirming={confirmingOrder}
          error={orderError}
          onClose={() => {
            setOrderPreview(null)
            setPlacedOrder(null)
            setOrderError(null)
          }}
          onConfirmOrder={handleConfirmOrder}
          onOrderUpdated={(updated) => setPlacedOrder(updated)}
          onRegeneratePreview={handlePreviewOrder}
        />
      )}

      {ordersOpen && (
        <OrdersModal
          isOpen={ordersOpen}
          orderIds={recentOrderIds}
          onClose={() => setOrdersOpen(false)}
          onOrderCancelled={(updated) => {
            if (placedOrder?.id === updated.id) {
              setPlacedOrder(updated)
            }
            pushToast('info', 'Order cancelled.')
          }}
        />
      )}

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  )
}

export default App
