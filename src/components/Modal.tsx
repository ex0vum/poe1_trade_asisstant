import { useId, type ReactNode } from 'react'

type ModalProps = {
  title: string
  children: ReactNode
  onClose?: () => void
  closeLabel?: string
}

export function Modal({ title, children, onClose, closeLabel = 'Понятно' }: ModalProps) {
  const titleId = useId()

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-lg border border-slate-700 bg-slate-900 p-5 shadow-xl"
      >
        <h2 id={titleId} className="text-lg font-semibold">
          {title}
        </h2>
        <div className="mt-3 text-sm text-slate-300">{children}</div>
        {onClose && (
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded bg-sky-600 px-3 py-1 text-sm font-medium text-white hover:bg-sky-500"
            >
              {closeLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
