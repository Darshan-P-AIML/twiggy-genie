export function RestaurantGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="restaurants-grid" aria-label="Loading restaurants">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton-card">
          <div className="skeleton skeleton--banner" />
          <div className="skeleton-card__body">
            <div className="skeleton skeleton--title" />
            <div className="skeleton skeleton--meta" />
            <div className="skeleton skeleton--line" />
            <div className="skeleton skeleton--line skeleton--short" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function DishGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="dishes-grid" aria-label="Loading menu">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton-dish">
          <div className="skeleton-dish__left">
            <div className="skeleton skeleton--pill" />
            <div className="skeleton skeleton--title" />
            <div className="skeleton skeleton--meta" />
            <div className="skeleton skeleton--line skeleton--short" />
          </div>
          <div className="skeleton skeleton--btn" />
        </div>
      ))}
    </div>
  )
}

