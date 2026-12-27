import { useCallback, useEffect, useMemo, useState } from 'react'
import { ApiError, fetchRestaurantMenu } from '../lib/api'
import { getCuisineImage } from '../lib/cuisineImages'
import {
  formatAllergenLabel,
  formatINR,
  formatPriceBand,
  formatRating,
  getDietLabel,
  getRestaurantGradient,
  getSpiceCount,
} from '../lib/format'
import type {
  CartResponse,
  Dish,
  MenuResponse,
  Restaurant,
  UserProfile,
} from '../types/api'
import { DishCard } from './DishCard'
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  MapPinIcon,
  RefreshIcon,
  SearchIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  StarIcon,
  UtensilsIcon,
  XIcon,
} from './Icons'
import { DishGridSkeleton } from './Skeletons'

interface RestaurantMenuViewProps {
  restaurant: Restaurant
  cart: CartResponse
  user: UserProfile | null
  cartQuantities: Record<string, number>
  addingDishId: string | null
  onBack: () => void
  onAddToCart: (dish: Dish, quantity: number) => Promise<void>
  onOpenCart: () => void
  onPreviewOrder: () => Promise<void>
  previewLoading: boolean
  onAuthExpired: () => void
}

export function RestaurantMenuView({
  restaurant,
  cart,
  user,
  cartQuantities,
  addingDishId,
  onBack,
  onAddToCart,
  onOpenCart,
  onPreviewOrder,
  previewLoading,
  onAuthExpired,
}: RestaurantMenuViewProps) {
  const [menuData, setMenuData] = useState<MenuResponse | null>(null)
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [jainOnly, setJainOnly] = useState(false)
  const [mildOnly, setMildOnly] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [heroImgFailed, setHeroImgFailed] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
    }, 280)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const loadMenu = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true)
      setError(null)
      try {
        const res = await fetchRestaurantMenu(restaurant.id, {
          search: debouncedSearch,
          limit: 100,
          signal,
        })
        setMenuData(res)
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (err instanceof ApiError && err.status === 401) {
          onAuthExpired()
          return
        }
        setError(
          err instanceof Error ? err.message : 'Failed to load restaurant menu.',
        )
      } finally {
        setLoading(false)
      }
    },
    [restaurant.id, debouncedSearch, onAuthExpired],
  )

  useEffect(() => {
    const controller = new AbortController()
    fetchRestaurantMenu(restaurant.id, {
      search: debouncedSearch,
      limit: 100,
      signal: controller.signal,
    })
      .then((res) => {
        setMenuData(res)
        setError(null)
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return
        if (err instanceof ApiError && err.status === 401) {
          onAuthExpired()
          return
        }
        setError(
          err instanceof Error ? err.message : 'Failed to load restaurant menu.',
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      })
    return () => controller.abort()
  }, [restaurant.id, debouncedSearch, onAuthExpired])

  const visibleDishes = useMemo(() => {
    const dishes = menuData?.dishes ?? []
    return dishes.filter((dish) => {
      if (jainOnly && !dish.jain_friendly) return false
      if (mildOnly) {
        const spice = getSpiceCount(dish.spice_level)
        if (spice > 2) return false
      }
      return true
    })
  }, [menuData, jainOnly, mildOnly])

  const rating = formatRating(restaurant.rating)
  const priceBand = formatPriceBand(restaurant.price_band)
  const heroImage = getCuisineImage(restaurant.cuisine, restaurant.id)
  const fallbackGradient = getRestaurantGradient(
    `${restaurant.id}-${restaurant.cuisine ?? ''}`,
  )
  const totalCartItems = cart.items.reduce((sum, item) => sum + item.quantity, 0)
  const budget = user ? Number(user.budget) : 0
  const overBudget = budget > 0 && cart.subtotal > budget

  return (
    <section className="menu-view page-enter">
      <button type="button" className="back-link" onClick={onBack}>
        <ArrowLeftIcon size={16} />
        Back to restaurants
      </button>

      <div
        className="menu-hero"
        style={
          !heroImage || heroImgFailed
            ? { background: fallbackGradient }
            : undefined
        }
      >
        {heroImage && !heroImgFailed && (
          <img
            src={heroImage}
            alt=""
            className="menu-hero__img"
            aria-hidden="true"
            onError={() => setHeroImgFailed(true)}
          />
        )}
        <div className="menu-hero__scrim" aria-hidden="true" />
        <div className="menu-hero__content">
          <div className="menu-hero__badges">
            {typeof restaurant.is_open === 'boolean' && (
              <span
                className={`open-badge ${restaurant.is_open ? 'open-badge--open' : 'open-badge--closed'}`}
              >
                <span className="open-badge__dot" />
                {restaurant.is_open ? 'Open now' : 'Currently closed'}
              </span>
            )}
            {restaurant.cuisine && (
              <span className="hero-pill">{restaurant.cuisine}</span>
            )}
            {priceBand && <span className="hero-pill">{priceBand}</span>}
          </div>

          <h1 className="menu-hero__title">{restaurant.name}</h1>

          <div className="menu-hero__meta">
            <span>
              <MapPinIcon size={14} />
              {restaurant.city}
            </span>
            {rating && (
              <span className="hero-rating">
                <StarIcon size={13} />
                {rating}
              </span>
            )}
          </div>

          {restaurant.description && (
            <p className="menu-hero__desc">{restaurant.description}</p>
          )}
        </div>
      </div>

      {restaurant.is_open === false && (
        <div className="notice-banner notice-banner--warning">
          <AlertTriangleIcon size={18} />
          <span>
            This restaurant is currently closed and not accepting orders. You
            can still browse its menu.
          </span>
        </div>
      )}

      <div className="menu-layout">
        <div className="menu-layout__main">
          {menuData && (
            <div className="safety-strip">
              <div className="safety-strip__left">
                <ShieldCheckIcon size={17} />
                <span>
                  Filtered for <strong>{getDietLabel(menuData.diet)}</strong>
                  {menuData.excluded_allergens.length > 0 ? (
                    <>
                      {' '}
                      · Excluding{' '}
                      <strong>
                        {menuData.excluded_allergens
                          .map(formatAllergenLabel)
                          .join(', ')}
                      </strong>
                    </>
                  ) : (
                    ' · No allergen exclusions'
                  )}
                </span>
              </div>
              <span className="safety-strip__count">
                {visibleDishes.length}{' '}
                {visibleDishes.length === 1 ? 'dish' : 'dishes'}
              </span>
            </div>
          )}

          <div className="menu-toolbar">
            <div className="search-box search-box--menu">
              <SearchIcon size={17} className="search-box__icon" />
              <input
                type="text"
                className="search-box__input"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={`Search dishes in ${restaurant.name}...`}
                aria-label="Search dishes"
              />
              {searchInput && (
                <button
                  type="button"
                  className="search-box__clear"
                  onClick={() => setSearchInput('')}
                  aria-label="Clear dish search"
                >
                  <XIcon size={15} />
                </button>
              )}
            </div>

            <div className="filter-pills">
              <button
                type="button"
                className={`filter-pill ${jainOnly ? 'filter-pill--active' : ''}`}
                onClick={() => setJainOnly((v) => !v)}
                aria-pressed={jainOnly}
              >
                Jain-friendly
              </button>
              <button
                type="button"
                className={`filter-pill ${mildOnly ? 'filter-pill--active' : ''}`}
                onClick={() => setMildOnly((v) => !v)}
                aria-pressed={mildOnly}
              >
                Mild spice
              </button>
            </div>
          </div>

          {loading ? (
            <DishGridSkeleton count={6} />
          ) : error ? (
            <div className="state-card state-card--error">
              <AlertTriangleIcon size={28} />
              <h3>Could not load the menu</h3>
              <p>{error}</p>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => loadMenu()}
              >
                <RefreshIcon size={16} />
                Try again
              </button>
            </div>
          ) : visibleDishes.length === 0 ? (
            <div className="state-card">
              <UtensilsIcon size={28} />
              <h3>No matching dishes found</h3>
              <p>
                {debouncedSearch || jainOnly || mildOnly
                  ? 'Try clearing your dish search or filters.'
                  : 'No dishes at this restaurant match your current diet and allergen preferences.'}
              </p>
              {(debouncedSearch || jainOnly || mildOnly) && (
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => {
                    setSearchInput('')
                    setJainOnly(false)
                    setMildOnly(false)
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className="dishes-grid">
              {visibleDishes.map((dish) => (
                <DishCard
                  key={dish.id}
                  dish={dish}
                  existingQuantity={cartQuantities[dish.id] ?? 0}
                  restaurantIsOpen={restaurant.is_open}
                  isAdding={addingDishId === dish.id}
                  onAddToCart={onAddToCart}
                />
              ))}
            </div>
          )}
        </div>

        <aside className="menu-layout__rail" aria-label="Cart summary">
          <div className="sticky-cart-card">
            <div className="sticky-cart-card__head">
              <span className="sticky-cart-card__title">
                <ShoppingBagIcon size={17} />
                Your order
              </span>
              {totalCartItems > 0 && (
                <span className="sticky-cart-card__count">
                  {totalCartItems} {totalCartItems === 1 ? 'item' : 'items'}
                </span>
              )}
            </div>

            {cart.items.length === 0 ? (
              <div className="sticky-cart-card__empty">
                <p>Add dishes from the menu to build your order.</p>
                <span className="sticky-cart-card__hint">
                  You always review &amp; confirm before placing an order.
                </span>
              </div>
            ) : (
              <>
                <ul className="sticky-cart-list">
                  {cart.items.slice(0, 5).map((item) => (
                    <li key={item.cart_item_id} className="sticky-cart-list__row">
                      <span className="sticky-cart-list__name">
                        {item.name}
                        <span className="sticky-cart-list__qty">
                          × {item.quantity}
                        </span>
                      </span>
                      <strong>{formatINR(item.line_total)}</strong>
                    </li>
                  ))}
                  {cart.items.length > 5 && (
                    <li className="sticky-cart-list__more">
                      +{cart.items.length - 5} more item(s) in cart
                    </li>
                  )}
                </ul>

                <div className="sticky-cart-card__divider" />

                <div className="sticky-cart-card__subtotal">
                  <span>Subtotal</span>
                  <strong>{formatINR(cart.subtotal)}</strong>
                </div>

                {budget > 0 && (
                  <p
                    className={`sticky-cart-card__budget ${overBudget ? 'text-danger' : 'text-success'}`}
                  >
                    {overBudget
                      ? `${formatINR(cart.subtotal - budget)} above ${formatINR(budget)} budget`
                      : `${formatINR(budget - cart.subtotal)} left in ${formatINR(budget)} budget`}
                  </p>
                )}

                <div className="sticky-cart-card__actions">
                  <button
                    type="button"
                    className="btn btn--primary btn--full"
                    disabled={previewLoading}
                    onClick={onPreviewOrder}
                  >
                    {previewLoading ? (
                      <>
                        <span className="spinner spinner--sm spinner--light" />
                        Previewing...
                      </>
                    ) : (
                      'Preview order'
                    )}
                  </button>
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm btn--full"
                    onClick={onOpenCart}
                  >
                    Manage cart
                  </button>
                </div>
              </>
            )}
          </div>
        </aside>
      </div>
    </section>
  )
}
