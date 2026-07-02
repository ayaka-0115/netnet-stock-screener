export function NetNetBadge({ isNetNet, isNew }: { isNetNet: boolean; isNew?: boolean }) {
  if (!isNetNet) return null
  return (
    <span className="inline-flex items-center gap-1">
      <span className="rounded bg-green-100 px-1.5 py-0.5 text-xs font-medium text-green-800">
        NN
      </span>
      {isNew && (
        <span className="rounded bg-orange-100 px-1.5 py-0.5 text-xs font-medium text-orange-800">
          NEW
        </span>
      )}
    </span>
  )
}
