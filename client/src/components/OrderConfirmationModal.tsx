import { useEffect, useState } from 'react'
import { cancelOrder, fetchOrder } from '../lib/api'
import {
  formatCountdown,
  formatINR,
  formatOrderTimestamp,
} from '../lib/format'
import type { OrderPreviewResponse, OrderRecord } from '../types/api'
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  RefreshIcon,
  ShieldCheckIcon,
  XIcon,
} from './Icons'

interface OrderConfirmationModalProps {
  preview: OrderPreviewResponse | null
  placedOrder: OrderRecord | null
  userBudget: number
  confirming: boolean
  error: string | null
  onClose: () => void
  onConfirmOrder: (confirmHighValue: boolean) => Promise<void>
  onOrderUpdated: (order: OrderRecord) => void
  onRegeneratePreview: () => Promise<void>
}

export function OrderConfirmationModal({
  preview,
  placedOrder,
  userBudget,
  confirming,
  error,
  onClose,
  onConfirmOrder,
  onOrderUpdated,
  onRegeneratePreview,
}: OrderConfirmationModalProps) {
  const [highValueChecked, setHighValueChecked] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [trackingLoading, setTrackingLoading] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [showCancelConfirm, setShowCancelConfirm] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    if (!preview || placedOrder) return
    const interval = window.setInterval(() => {
      setNowMs(Date.now())
    }, 1000)
    return () => window.clearInterval(interval)
  }, [preview, placedOrder])

  if (!preview && !placedOrder) return null

  const expiresAtMs = preview
    ? new Date(preview.confirmation_expires_at).getTime()
    : 0
  const remainingMs = preview ? Math.max(0, expiresAtMs - nowMs) : 0
  const isExpired = Boolean(preview && !placedOrder && remainingMs <= 0)
  const needsHighValue = Boolean(preview?.requires_additional_confirmation)
  const exceedsBudget = Boolean(
    preview && userBudget > 0 && preview.total > userBudget,
  )

  const canConfirm = Boolean(
    preview &&
      !isExpired &&
      !confirming &&
      (!needsHighValue || highValueChecked),
  )

  async function handleRefreshStatus() {
    if (!placedOrder) return
    setTrackingLoading(true)
    setActionError(null)
    try {
      const res = await fetchOrder(placedOrder.id)
      onOrderUpdated(res.order)
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to refresh order status.',
      )
    } finally {
      setTrackingLoading(false)
    }
  }

  async function handleCancelOrder() {
    if (!placedOrder) return
    setCancelling(true)
    setActionError(null)
    try {
      const res = await cancelOrder(placedOrder.id)
      onOrderUpdated(res.order)
      setShowCancelConfirm(false)
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to cancel order.',
      )
    } finally {
      setCancelling(false)
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-modal-title"
    >
      <div className="modal-card modal-card--order">
        {placedOrder ? (
          <>
            <div className="modal-header">
              <div className="order-success-head">
                <div
                  className={`order-status-icon ${placedOrder.status === 'cancelled' ? 'order-status-icon--cancelled' : ''}`}
                >
                  {placedOrder.status === 'cancelled' ? (
                    <AlertTriangleIcon size={24} />
                  ) : (
                    <CheckCircleIcon size={24} />
                  )}
                </div>
                <div>
                  <p className="eyebrow">
                    {placedOrder.status === 'cancelled'
                      ? 'Order Cancelled'
                      : 'Order Confirmed'}
                  </p>
                  <h2 id="order-modal-title" className="modal-title">
                    {placedOrder.status === 'cancelled'
                      ? 'This order was cancelled'
                      : 'Your order has been placed!'}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                className="icon-close-btn"
                onClick={onClose}
                aria-label="Close"
              >
                <XIcon size={18} />
              </button>
            </div>

            <div className="order-receipt">
              <div className="receipt-row">
                <span>Order ID</span>
                <code className="receipt-code">{placedOrder.id}</code>
              </div>
              <div className="receipt-row">
                <span>Status</span>
                <span
                  className={`order-status-badge order-status-badge--${placedOrder.status}`}
                >
                  {placedOrder.status}
                </span>
              </div>
              <div className="receipt-row">
                <span>Placed at</span>
                <span>{formatOrderTimestamp(placedOrder.created_at)}</span>
              </div>
              <div className="receipt-divider" />
              <div className="receipt-row receipt-row--total">
                <span>Total amount</span>
                <strong>{formatINR(placedOrder.total)}</strong>
              </div>
            </div>

            {actionError && (
              <div className="notice-banner notice-banner--error" role="alert">
                <AlertTriangleIcon size={16} />
                <span>{actionError}</span>
              </div>
            )}

            {showCancelConfirm && placedOrder.status === 'placed' && (
              <div className="notice-banner notice-banner--warning">
                <AlertTriangleIcon size={16} />
                <div className="inline-confirm">
                  <span>Cancel this order permanently?</span>
                  <div className="inline-confirm__actions">
                    <button
                      type="button"
                      className="btn btn--danger btn--sm"
                      disabled={cancelling}
                      onClick={handleCancelOrder}
                    >
                      {cancelling ? 'Cancelling...' : 'Yes, cancel order'}
                    </button>
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      disabled={cancelling}
                      onClick={() => setShowCancelConfirm(false)}
                    >
                      Keep order
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="modal-actions modal-actions--spread">
              <div className="modal-actions__left">
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={handleRefreshStatus}
                  disabled={trackingLoading}
                >
                  <RefreshIcon
                    size={15}
                    className={trackingLoading ? 'spin' : ''}
                  />
                  Refresh status
                </button>
                {placedOrder.status === 'placed' && !showCancelConfirm && (
                  <button
                    type="button"
                    className="btn btn--ghost-danger"
                    onClick={() => setShowCancelConfirm(true)}
                  >
                    Cancel order
                  </button>
                )}
              </div>

              <button
                type="button"
                className="btn btn--primary"
                onClick={onClose}
              >
                Done
              </button>
            </div>
          </>
        ) : (
          preview && (
            <>
              <div className="modal-header">
                <div>
                  <p className="eyebrow">
                    <ShieldCheckIcon size={13} />
                    Explicit Confirmation Required
                  </p>
                  <h2 id="order-modal-title" className="modal-title">
                    Review your order summary
                  </h2>
                </div>
                <button
                  type="button"
                  className="icon-close-btn"
                  onClick={onClose}
                  disabled={confirming}
                  aria-label="Close order confirmation"
                >
                  <XIcon size={18} />
                </button>
              </div>

              <div className="confirmation-meta">
                <div className="confirmation-meta__item">
                  <span className="meta-label">Confirmation ID</span>
                  <code className="receipt-code">
                    {preview.confirmation_id}
                  </code>
                </div>
                <div
                  className={`expiry-pill ${isExpired ? 'expiry-pill--expired' : remainingMs < 60000 ? 'expiry-pill--warn' : ''}`}
                >
                  <ClockIcon size={14} />
                  {isExpired
                    ? 'Expired'
                    : `Expires in ${formatCountdown(remainingMs)}`}
                </div>
              </div>

              <div className="preview-items">
                {preview.items.map((item) => (
                  <div key={item.cart_item_id} className="preview-item">
                    <div>
                      <span className="preview-item__restaurant">
                        {item.restaurant_name}
                      </span>
                      <div className="preview-item__title">
                        {item.name}{' '}
                        <span className="preview-item__qty">
                          × {item.quantity}
                        </span>
                      </div>
                    </div>
                    <strong className="preview-item__price">
                      {formatINR(item.line_total)}
                    </strong>
                  </div>
                ))}
              </div>

              <div className="preview-total-box">
                <span>Total payable ({preview.currency})</span>
                <strong>{formatINR(preview.total)}</strong>
              </div>

              {exceedsBudget && (
                <div className="notice-banner notice-banner--warning">
                  <AlertTriangleIcon size={17} />
                  <span>
                    This order exceeds your stated budget of{' '}
                    <strong>{formatINR(userBudget)}</strong> by{' '}
                    <strong>{formatINR(preview.total - userBudget)}</strong>.
                  </span>
                </div>
              )}

              {needsHighValue && (
                <label className="high-value-confirm">
                  <input
                    type="checkbox"
                    checked={highValueChecked}
                    onChange={(e) => setHighValueChecked(e.target.checked)}
                    disabled={confirming || isExpired}
                  />
                  <span>
                    <strong>High-value order check:</strong> This order is over
                    ₹2,000. I explicitly confirm I want to place this order for{' '}
                    <strong>{formatINR(preview.total)}</strong>.
                  </span>
                </label>
              )}

              <p className="confirmation-instruction">{preview.instruction}</p>

              {(error || isExpired) && (
                <div className="notice-banner notice-banner--error" role="alert">
                  <AlertTriangleIcon size={17} />
                  <span>
                    {isExpired
                      ? 'This confirmation token has expired. Please generate a fresh order preview before placing your order.'
                      : error}
                  </span>
                </div>
              )}

              <div className="modal-actions modal-actions--spread">
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={onClose}
                  disabled={confirming}
                >
                  Go back
                </button>

                {isExpired ? (
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={onRegeneratePreview}
                  >
                    <RefreshIcon size={16} />
                    Refresh order preview
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn--primary btn--lg"
                    disabled={!canConfirm}
                    onClick={() => onConfirmOrder(needsHighValue && highValueChecked)}
                  >
                    {confirming ? (
                      <>
                        <span className="spinner spinner--sm spinner--light" />
                        Placing order...
                      </>
                    ) : (
                      `Confirm & Place Order • ${formatINR(preview.total)}`
                    )}
                  </button>
                )}
              </div>
            </>
          )
        )}
      </div>
    </div>
  )
}
