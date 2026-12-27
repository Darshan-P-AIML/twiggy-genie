interface DietIndicatorProps {
  type: 'veg' | 'jain' | 'egg' | 'nonveg' | string
  size?: 'sm' | 'md'
}

export function DietIndicator({ type, size = 'sm' }: DietIndicatorProps) {
  const normalized = type.toLowerCase()
  const variant =
    normalized === 'jain'
      ? 'jain'
      : normalized === 'egg' || normalized === 'eggetarian'
        ? 'egg'
        : normalized === 'nonveg' || normalized === 'non-veg'
          ? 'nonveg'
          : 'veg'

  const label =
    variant === 'jain'
      ? 'Jain vegetarian'
      : variant === 'egg'
        ? 'Contains egg'
        : variant === 'nonveg'
          ? 'Non-vegetarian'
          : 'Vegetarian'

  return (
    <span
      className={`diet-mark diet-mark--${variant} diet-mark--${size}`}
      title={label}
      aria-label={label}
    >
      {variant === 'nonveg' ? (
        <span className="diet-mark__triangle" />
      ) : (
        <span className="diet-mark__dot" />
      )}
    </span>
  )
}

