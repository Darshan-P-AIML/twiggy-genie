import { useCallback, useEffect, useState } from 'react'
import { cancelOrder, fetchOrder } from '../lib/api'
import { formatINR, formatOrderTimestamp } from '../lib/format'
import type { OrderRecord } from '../types/api'
import {
  AlertTriangleIcon,
  ReceiptIcon,
  RefreshIcon,
  XIcon,
} from './Icons'

interface OrdersModalProps {
  isOpen: boolean
  orderIds: string[]
  onClose: () => void
  onOrderCancelled: (order: OrderRecord) => void
}

export function OrdersModal({
  isOpen,
  orderIds,
  onClose,
  onOrderCancelled,
}: OrdersModalProps) {
  const [orders, setOrders] = useState<OrderRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null)
  const [cancellingId, setCancellingId] = useState<string | null>(null)

  const refreshOrders = useCallback(async () => {
    if (!orderIds.length) {
      setOrders([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const results = await Promise.allSettled(
        orderIds.map((id) => fetchOrder(id)),
      )
      const fetched: OrderRecord[] = []
      for (const result of results) {
        if (result.status === 'fulfilled') {
          fetched.push(result.value.order)
        }
      }
      setOrders(fetched)
      if (fetched.length === 0 && results.length > 0) {
        setError('Could not load recent order details for this session.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load orders.')
    } finally {
      setLoading(false)
    }
  }, [orderIds])

  useEffect(() => {
    if (!isOpen) return
    let active = true
    if (!orderIds.length) {
      Promise.resolve().then(() => {
        if (active) {
          setOrders([])
          setLoading(false)
        }
      })
      return () => {
        active = false
      }
    }

    Promise.allSettled(orderIds.map((id) => fetchOrder(id)))
      .then((results) => {
        if (!active) return
        const fetched: OrderRecord[] = []
        for (const result of results) {
          if (result.status === 'fulfilled') {
            fetched.push(result.value.order)
          }
        }
        setOrders(fetched)
        if (fetched.length === 0 && results.length > 0) {
          setError('Could not load recent order details for this session.')
        }
      })
      .catch((err) => {
        if (!active) return
        setError(err instanceof Error ? err.message : 'Failed to load orders.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [isOpen, orderIds])

  if (!isOpen) return null

  async function handleCancel(orderId: string) {
    setCancellingId(orderId)
    setError(null)
    try {
      const res = await cancelOrder(orderId)
      setOrders((prev) =>
        prev.map((order) => (order.id === orderId ? res.order : order)),
      )
      setConfirmCancelId(null)
      onOrderCancelled(res.order)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel order.')
    } finally {
      setCancellingId(null)
    }
  }

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="orders-modal-title"
    >
      <div className="modal-card modal-card--orders">
        <div className="modal-header">
          <div>
            <p className="eyebrow">
              <ReceiptIcon size={13} />
              Live Tracking
            </p>
            <h2 id="orders-modal-title" className="modal-title">
              Your session orders
            </h2>
          </div>

          <div className="cart-drawer__header-actions">
            <button
              type="button"
              className="icon-close-btn"
              onClick={refreshOrders}
              disabled={loading}
              aria-label="Refresh orders"
            >
              <RefreshIcon size={16} className={loading ? 'spin' : ''} />
            </button>
            <button
              type="button"
              className="icon-close-btn"
              onClick={onClose}
              aria-label="Close orders"
            >
              <XIcon size={18} />
            </button>
          </div>
        </div>

        {error && (
          <div className="notice-banner notice-banner--error" role="alert">
            <AlertTriangleIcon size={16} />
            <span>{error}</span>
          </div>
        )}

        {loading && orders.length === 0 ? (
          <div className="cart-loading">
            <span className="spinner" />
            <p>Fetching order statuses...</p>
          </div>
        ) : orders.length === 0 ? (
          <div className="state-card">
            <ReceiptIcon size={28} />
            <h3>No orders placed yet</h3>
            <p>Confirmed orders in this session will appear here.</p>
          </div>
        ) : (
          <div className="orders-list">
            {orders.map((order) => (
              <div key={order.id} className="order-history-card">
                <div className="order-history-card__top">
                  <code className="receipt-code">{order.id}</code>
                  <span
                    className={`order-status-badge order-status-badge--${order.status}`}
                  >
                    {order.status}
                  </span>
                </div>
                <div className="order-history-card__mid">
                  <span className="order-history-card__date">
                    {formatOrderTimestamp(order.created_at)}
                  </span>
                  <strong>{formatINR(order.total)}</strong>
                </div>

                {order.status === 'placed' && (
                  <div className="order-history-card__actions">
                    {confirmCancelId === order.id ? (
                      <div className="inline-confirm__actions">
                        <button
                          type="button"
                          className="btn btn--danger btn--sm"
                          disabled={cancellingId === order.id}
                          onClick={() => handleCancel(order.id)}
                        >
                          {cancellingId === order.id
                            ? 'Cancelling...'
                            : 'Confirm cancel'}
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => setConfirmCancelId(null)}
                        >
                          Keep
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="btn btn--ghost-danger btn--sm"
                        onClick={() => setConfirmCancelId(order.id)}
                      >
                        Cancel order
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
