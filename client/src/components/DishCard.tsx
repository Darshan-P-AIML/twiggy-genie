import { useState } from 'react'
import {
  formatAllergenLabel,
  formatINR,
  formatRating,
  getSpiceCount,
} from '../lib/format'
import type { Dish } from '../types/api'
import { DietIndicator } from './DietIndicator'
import {
  ClockIcon,
  FlameIcon,
  MinusIcon,
  PlusIcon,
  StarIcon,
} from './Icons'

interface DishCardProps {
  dish: Dish
  existingQuantity: number
  restaurantIsOpen: boolean
  isAdding: boolean
  onAddToCart: (dish: Dish, quantity: number) => Promise<void>
}

export function DishCard({
  dish,
  existingQuantity,
  restaurantIsOpen,
  isAdding,
  onAddToCart,
}: DishCardProps) {
  const [quantity, setQuantity] = useState(1)
  const remainingAllowed = Math.max(0, 20 - existingQuantity)
  const maxSelectable = Math.min(remainingAllowed, 10)
  const effectiveQty = Math.min(quantity, Math.max(1, maxSelectable))

  const rating = formatRating(dish.rating)
  const spiceCount = getSpiceCount(dish.spice_level)
  const allergens = Array.isArray(dish.allergens)
    ? dish.allergens.filter(Boolean)
    : []

  const dietLabel =
    dish.veg_type === 'veg'
      ? 'Veg'
      : dish.veg_type === 'egg'
        ? 'Egg'
        : dish.veg_type === 'nonveg'
          ? 'Non-Veg'
          : dish.veg_type

  const canAdd = restaurantIsOpen && remainingAllowed > 0 && !isAdding

  async function handleAdd() {
    if (!canAdd) return
    await onAddToCart(dish, effectiveQty)
    setQuantity(1)
  }

  return (
    <article className="dish-card">
      <div className="dish-card__main">
        <div className="dish-card__badges">
          <DietIndicator type={dish.veg_type} size="md" />
          <span className="dish-tag">{dietLabel}</span>
          {dish.jain_friendly && (
            <span className="dish-tag dish-tag--jain">Jain-friendly</span>
          )}
          {spiceCount > 0 && (
            <span
              className="spice-meter"
              title={`Spice level: ${spiceCount}/5`}
              aria-label={`Spice level ${spiceCount} out of 5`}
            >
              {Array.from({ length: 5 }).map((_, i) => (
                <FlameIcon
                  key={i}
                  size={12}
                  className={i < spiceCount ? 'flame--active' : 'flame--muted'}
                />
              ))}
            </span>
          )}
        </div>

        <h3 className="dish-card__name">{dish.name}</h3>

        <div className="dish-card__price-row">
          <span className="dish-card__price">{formatINR(dish.price)}</span>
          {rating && (
            <span className="dish-card__rating">
              <StarIcon size={12} />
              {rating}
            </span>
          )}
          {dish.prep_minutes != null && (
            <span className="dish-card__prep">
              <ClockIcon size={13} />
              {dish.prep_minutes} min
            </span>
          )}
        </div>

        <div className="dish-card__allergens">
          {allergens.length > 0 ? (
            <>
              <span className="allergens-label">Allergens:</span>
              {allergens.map((allergen) => (
                <span key={allergen} className="allergen-chip">
                  {formatAllergenLabel(allergen)}
                </span>
              ))}
            </>
          ) : (
            <span className="allergen-none">No listed allergens</span>
          )}
        </div>
      </div>

      <div className="dish-card__actions">
        {existingQuantity > 0 && (
          <span className="in-cart-pill">{existingQuantity} in cart</span>
        )}

        {restaurantIsOpen && remainingAllowed > 0 && (
          <div className="qty-stepper" aria-label="Select quantity">
            <button
              type="button"
              className="qty-stepper__btn"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              disabled={effectiveQty <= 1 || isAdding}
              aria-label="Decrease quantity"
            >
              <MinusIcon size={13} />
            </button>
            <span className="qty-stepper__value">{effectiveQty}</span>
            <button
              type="button"
              className="qty-stepper__btn"
              onClick={() =>
                setQuantity((q) => Math.min(maxSelectable, q + 1))
              }
              disabled={effectiveQty >= maxSelectable || isAdding}
              aria-label="Increase quantity"
            >
              <PlusIcon size={13} />
            </button>
          </div>
        )}

        <button
          type="button"
          className={`btn btn--add ${!canAdd ? 'btn--disabled' : ''}`}
          disabled={!canAdd}
          onClick={handleAdd}
        >
          {isAdding ? (
            <>
              <span className="spinner spinner--sm" />
              Adding...
            </>
          ) : !restaurantIsOpen ? (
            'Closed'
          ) : remainingAllowed === 0 ? (
            'Max 20 in cart'
          ) : (
            <>
              <PlusIcon size={15} />
              Add{effectiveQty > 1 ? ` (${effectiveQty})` : ''}
            </>
          )}
        </button>
      </div>
    </article>
  )
}

