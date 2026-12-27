import {
  formatPriceBand,
  formatRating,
  getRestaurantGradient,
} from '../lib/format'
import { getCuisineImage } from '../lib/cuisineImages'
import { useState } from 'react'
import type { Restaurant } from '../types/api'
import { ArrowRightIcon, MapPinIcon, StarIcon, UtensilsIcon } from './Icons'

interface RestaurantCardProps {
  restaurant: Restaurant
  onSelect: (restaurant: Restaurant) => void
}

export function RestaurantCard({ restaurant, onSelect }: RestaurantCardProps) {
  const [imageFailed, setImageFailed] = useState(false)
  const rating = formatRating(restaurant.rating)
  const priceBand = formatPriceBand(restaurant.price_band)
  const imageSrc = getCuisineImage(restaurant.cuisine, restaurant.id)
  const fallbackGradient = getRestaurantGradient(
    `${restaurant.id}-${restaurant.cuisine ?? ''}`,
  )
  const hasOpenStatus = typeof restaurant.is_open === 'boolean'

  return (
    <article
      className={`restaurant-card ${restaurant.is_open === false ? 'restaurant-card--closed' : ''}`}
      onClick={() => onSelect(restaurant)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect(restaurant)
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`View menu for ${restaurant.name}`}
    >
      <div
        className="restaurant-card__media"
        style={!imageSrc || imageFailed ? { background: fallbackGradient } : undefined}
      >
        {imageSrc && !imageFailed ? (
          <img
            src={imageSrc}
            alt={`${restaurant.name} — ${restaurant.cuisine ?? 'Restaurant'} cuisine`}
            className="restaurant-card__img"
            loading="lazy"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <div className="restaurant-card__fallback" aria-hidden="true">
            <UtensilsIcon size={32} />
            {restaurant.cuisine && <span>{restaurant.cuisine}</span>}
          </div>
        )}

        <div className="restaurant-card__scrim" aria-hidden="true" />

        <div className="restaurant-card__top-row">
          {hasOpenStatus ? (
            <span
              className={`open-badge ${restaurant.is_open ? 'open-badge--open' : 'open-badge--closed'}`}
            >
              <span className="open-badge__dot" />
              {restaurant.is_open ? 'Open now' : 'Closed'}
            </span>
          ) : (
            <span />
          )}

          {priceBand && (
            <span className="price-band-badge" title="Price band">
              {priceBand}
            </span>
          )}
        </div>

        {restaurant.cuisine && (
          <span className="restaurant-card__cuisine-pill">
            {restaurant.cuisine}
          </span>
        )}
      </div>

      <div className="restaurant-card__body">
        <div className="restaurant-card__header">
          <h3 className="restaurant-card__name">{restaurant.name}</h3>
          {rating && (
            <span
              className="rating-badge"
              aria-label={`Rated ${rating} out of 5`}
            >
              <StarIcon size={12} />
              {rating}
            </span>
          )}
        </div>

        <div className="restaurant-card__meta">
          <span className="restaurant-card__location">
            <MapPinIcon size={13} />
            {restaurant.city}
          </span>
          {restaurant.cuisine && (
            <>
              <span className="meta-dot" aria-hidden="true">
                ·
              </span>
              <span>{restaurant.cuisine}</span>
            </>
          )}
        </div>

        {restaurant.description && (
          <p className="restaurant-card__desc">{restaurant.description}</p>
        )}

        <div className="restaurant-card__footer">
          <span className="restaurant-card__cta">
            {restaurant.is_open === false ? 'Browse menu' : 'Explore menu'}
            <ArrowRightIcon size={15} />
          </span>
        </div>
      </div>
    </article>
  )
}
