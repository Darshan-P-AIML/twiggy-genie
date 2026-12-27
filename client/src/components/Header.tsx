import { formatINR, getDietLabel } from '../lib/format'
import type { UserProfile } from '../types/api'
import { DietIndicator } from './DietIndicator'
import {
  BrandMark,
  ChevronDownIcon,
  MapPinIcon,
  ReceiptIcon,
  ShoppingBagIcon,
  SlidersIcon,
} from './Icons'

interface HeaderProps {
  user: UserProfile | null
  cartCount: number
  cartSubtotal: number
  recentOrderCount: number
  apiStatus: 'checking' | 'online' | 'offline'
  onGoHome: () => void
  onOpenPreferences: () => void
  onOpenCart: () => void
  onOpenOrders: () => void
}

export function Header({
  user,
  cartCount,
  cartSubtotal,
  recentOrderCount,
  apiStatus,
  onGoHome,
  onOpenPreferences,
  onOpenCart,
  onOpenOrders,
}: HeaderProps) {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <button
          type="button"
          className="brand-button"
          onClick={onGoHome}
          aria-label="Twiggy Genie Home"
        >
          <BrandMark size={38} />
          <span className="brand-text">
            <span className="brand-name">Twiggy Genie</span>
            <span className="brand-tagline">
              <span
                className={`status-dot status-dot--${apiStatus}`}
                aria-hidden="true"
              />
              Your intelligent food companion
            </span>
          </span>
        </button>

        {user && (
          <nav className="header-nav" aria-label="Dining context">
            <button
              type="button"
              className="nav-pill"
              onClick={onOpenPreferences}
              title="Change delivery city"
            >
              <MapPinIcon size={15} className="nav-pill__accent" />
              <span className="nav-pill__label">{user.city}</span>
              <ChevronDownIcon size={14} className="nav-pill__muted" />
            </button>

            <button
              type="button"
              className="nav-pill nav-pill--diet"
              onClick={onOpenPreferences}
              title="Update dietary & allergen preferences"
            >
              <DietIndicator type={user.diet} size="sm" />
              <span className="nav-pill__label">{getDietLabel(user.diet)}</span>
              {user.allergens.length > 0 && (
                <span className="nav-pill__badge">
                  {user.allergens.length} excl.
                </span>
              )}
              <SlidersIcon size={13} className="nav-pill__muted" />
            </button>
          </nav>
        )}

        <div className="header-actions">
          {user && recentOrderCount > 0 && (
            <button
              type="button"
              className="icon-pill-btn"
              onClick={onOpenOrders}
              title="Track your recent orders"
            >
              <ReceiptIcon size={16} />
              <span className="hide-mobile">Orders</span>
              <span className="pill-count">{recentOrderCount}</span>
            </button>
          )}

          <button
            type="button"
            className={`cart-trigger ${cartCount > 0 ? 'cart-trigger--filled' : ''}`}
            onClick={onOpenCart}
            aria-label={`Open cart with ${cartCount} items`}
          >
            <ShoppingBagIcon size={17} />
            <span className="cart-trigger__label">
              {cartCount > 0 ? formatINR(cartSubtotal) : 'Cart'}
            </span>
            <span className="cart-trigger__count">{cartCount}</span>
          </button>
        </div>
      </div>
    </header>
  )
}
