import { AlertTriangleIcon, CheckCircleIcon, XIcon } from './Icons'

export interface ToastMessage {
  id: number
  type: 'success' | 'error' | 'info'
  text: string
}

interface ToastStackProps {
  toasts: ToastMessage[]
  onDismiss: (id: number) => void
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (!toasts.length) return null

  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`toast toast--${toast.type}`}
        >
          <span className="toast__icon">
            {toast.type === 'error' ? (
              <AlertTriangleIcon size={17} />
            ) : (
              <CheckCircleIcon size={17} />
            )}
          </span>
          <span className="toast__text">{toast.text}</span>
          <button
            type="button"
            className="toast__close"
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss notification"
          >
            <XIcon size={14} />
          </button>
        </div>
      ))}
    </div>
  )
}

