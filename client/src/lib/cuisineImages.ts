import biryaniImg from '../assets/cuisines/biryani.jpg'
import chineseImg from '../assets/cuisines/chinese.jpg'
import dessertsImg from '../assets/cuisines/desserts.jpg'
import healthyImg from '../assets/cuisines/healthy.jpg'
import northIndianImg from '../assets/cuisines/north-indian.jpg'
import seafoodImg from '../assets/cuisines/seafood.jpg'
import southIndianImg from '../assets/cuisines/south-indian.jpg'
import streetFoodImg from '../assets/cuisines/street-food.jpg'

const CUISINE_IMAGE_MAP: Record<string, string> = {
  biryani: biryaniImg,
  chinese: chineseImg,
  desserts: dessertsImg,
  healthy: healthyImg,
  'north indian': northIndianImg,
  seafood: seafoodImg,
  'south indian': southIndianImg,
  'street food': streetFoodImg,
}

const FALLBACK_IMAGES = [
  northIndianImg,
  southIndianImg,
  biryaniImg,
  chineseImg,
  dessertsImg,
  healthyImg,
]

/**
 * Returns a bundled editorial food photograph for the given cuisine.
 * Falls back cleanly to null (triggering the muted gradient fallback) only
 * when no matching asset exists, or uses cuisine-matched photography.
 */
export function getCuisineImage(
  cuisine: string | null,
  seed: string,
): string | null {
  if (!cuisine) {
    let hash = 0
    for (let i = 0; i < seed.length; i += 1) {
      hash = (hash * 31 + seed.charCodeAt(i)) | 0
    }
    return FALLBACK_IMAGES[Math.abs(hash) % FALLBACK_IMAGES.length]
  }

  const normalized = cuisine.trim().toLowerCase()
  const direct = CUISINE_IMAGE_MAP[normalized]
  if (direct) return direct

  if (normalized.includes('biryani') || normalized.includes('rice')) {
    return biryaniImg
  }
  if (normalized.includes('chinese') || normalized.includes('asian')) {
    return chineseImg
  }
  if (normalized.includes('dessert') || normalized.includes('sweet') || normalized.includes('bakery')) {
    return dessertsImg
  }
  if (normalized.includes('health') || normalized.includes('salad')) {
    return healthyImg
  }
  if (normalized.includes('south')) {
    return southIndianImg
  }
  if (normalized.includes('north') || normalized.includes('mughlai')) {
    return northIndianImg
  }
  if (normalized.includes('sea') || normalized.includes('fish') || normalized.includes('coastal')) {
    return seafoodImg
  }
  if (normalized.includes('street') || normalized.includes('chaat')) {
    return streetFoodImg
  }

  return null
}
