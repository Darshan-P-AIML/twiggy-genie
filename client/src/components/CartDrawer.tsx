import { formatINR } from '../lib/format'
import type { CartResponse, UserProfile } from '../types/api'
import {
  AlertTriangleIcon,
  PlusIcon,
  RefreshIcon,
  ShoppingBagIcon,
  XIcon,
} from './Icons'

interface CartDrawerProps {
  isOpen: boolean
  cart: CartResponse
  user: UserProfile | null
  loading: boolean
  error: string | null
  incrementingDishId: string | null
  previewLoading: boolean
  onClose: () => void
  onRefresh: () => void
  onIncrementItem: (dishId: string) => Promise<void>
  onPreviewOrder: () => Promise<void>
  onExplore: () => void
}

export function CartDrawer({
  isOpen,
  cart,
  user,
  loading,
  error,
  incrementingDishId,
  previewLoading,
  onClose,
  onRefresh,
  onIncrementItem,
  onPreviewOrder,
  onExplore,
}: CartDrawerProps) {
  if (!isOpen) return null

  const totalItems = cart.items.reduce((sum, item) => sum + item.quantity, 0)
  const budget = user ? Number(user.budget) : 0
  const overBudget = budget > 0 && cart.subtotal > budget
  const budgetPct =
    budget > 0 ? Math.min(100, Math.round((cart.subtotal / budget) * 100)) : 0

  return (
    <div
      className="drawer-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
    >
      <aside className="cart-drawer">
        <div className="cart-drawer__header">
          <div>
            <h2 id="cart-drawer-title" className="cart-drawer__title">
              Your Cart
            </h2>
            <p className="cart-drawer__subtitle">
              {totalItems === 0
                ? 'Ready when you are'
                : `${totalItems} item${totalItems === 1 ? '' : 's'} selected`}
            </p>
          </div>

          <div className="cart-drawer__header-actions">
            <button
              type="button"
              className="icon-close-btn"
              onClick={onRefresh}
              disabled={loading}
              aria-label="Refresh cart"
              title="Refresh cart"
            >
              <RefreshIcon size={16} className={loading ? 'spin' : ''} />
            </button>
            <button
              type="button"
              className="icon-close-btn"
              onClick={onClose}
              aria-label="Close cart"
            >
              <XIcon size={18} />
            </button>
          </div>
        </div>

        <div className="cart-drawer__body">
          {error && (
            <div className="notice-banner notice-banner--error" role="alert">
              <AlertTriangleIcon size={17} />
              <span>{error}</span>
            </div>
          )}

          {loading && cart.items.length === 0 ? (
            <div className="cart-loading">
              <span className="spinner" />
              <p>Loading your cart...</p>
            </div>
          ) : cart.items.length === 0 ? (
            <div className="empty-cart">
              <div className="empty-cart__icon">
                <ShoppingBagIcon size={34} />
              </div>
              <h3>Your cart is empty</h3>
              <p>
                Explore restaurants matching your dietary preferences and add
                something delicious.
              </p>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  onClose()
                  onExplore()
                }}
              >
                Explore restaurants
              </button>
            </div>
          ) : (
            <>
              <div className="cart-items-list">
                {cart.items.map((item) => {
                  const atMax = item.quantity >= 20
                  const isUpdating = incrementingDishId === item.dish_id
                  return (
                    <div key={item.cart_item_id} className="cart-item">
                      <div className="cart-item__info">
                        <span className="cart-item__restaurant">
                          {item.restaurant_name}
                        </span>
                        <h4 className="cart-item__name">{item.name}</h4>
                        <span className="cart-item__unit">
                          {formatINR(item.price)} each
                        </span>
                      </div>

                      <div className="cart-item__right">
                        <span className="cart-item__total">
                          {formatINR(item.line_total)}
                        </span>
                        <div className="cart-qty-pill">
                          <span className="cart-qty-pill__label">
                            Qty {item.quantity}
                          </span>
                          <button
                            type="button"
                            className="cart-qty-pill__add"
                            disabled={atMax || isUpdating}
                            onClick={() => onIncrementItem(item.dish_id)}
                            title={
                              atMax
                                ? 'Maximum quantity per dish is 20'
                                : 'Add one more'
                            }
                            aria-label={`Add one more ${item.name}`}
                          >
                            {isUpdating ? (
                              <span className="spinner spinner--xs" />
                            ) : (
                              <PlusIcon size={13} />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>

              <p className="cart-note">
                Tip: You can add more of any dish up to 20 per item. To start a
                fresh cart with different items, update your dining preferences.
              </p>
            </>
          )}
        </div>

        {cart.items.length > 0 && (
          <div className="cart-drawer__footer">
            {budget > 0 && (
              <div className="budget-meter">
                <div className="budget-meter__top">
                  <span>Budget ({formatINR(budget)})</span>
                  <span className={overBudget ? 'text-danger' : 'text-success'}>
                    {overBudget
                      ? `${formatINR(cart.subtotal - budget)} over budget`
                      : `${formatINR(budget - cart.subtotal)} remaining`}
                  </span>
                </div>
                <div className="budget-meter__track">
                  <div
                    className={`budget-meter__fill ${overBudget ? 'budget-meter__fill--over' : ''}`}
                    style={{ width: `${budgetPct}%` }}
                  />
                </div>
              </div>
            )}

            <div className="cart-subtotal-row">
              <span>Subtotal</span>
              <strong>{formatINR(cart.subtotal)}</strong>
            </div>

            {cart.subtotal > 2000 && (
              <p className="cart-high-value-note">
                Orders above ₹2,000 require an extra explicit confirmation step
                at checkout.
              </p>
            )}

            <button
              type="button"
              className="btn btn--primary btn--lg btn--full"
              onClick={onPreviewOrder}
              disabled={previewLoading}
            >
              {previewLoading ? (
                <>
                  <span className="spinner spinner--sm spinner--light" />
                  Generating preview...
                </>
              ) : (
                `Preview Order • ${formatINR(cart.subtotal)}`
              )}
            </button>
          </div>
        )}
      </aside>
    </div>
  )
}

