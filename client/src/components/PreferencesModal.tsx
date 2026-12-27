import { type FormEvent, useState } from 'react'
import { createEvalToken, setStoredToken } from '../lib/api'
import {
  BUDGET_PRESETS,
  COMMON_ALLERGENS,
  DIET_OPTIONS,
  formatAllergenLabel,
  formatINR,
  SUPPORTED_CITIES,
} from '../lib/format'
import type { DietPreference, UserProfile } from '../types/api'
import { DietIndicator } from './DietIndicator'
import {
  AlertTriangleIcon,
  BrandMark,
  MapPinIcon,
  PlusIcon,
  ShieldCheckIcon,
  SparkleIcon,
  WalletIcon,
  XIcon,
} from './Icons'

interface PreferencesModalProps {
  initialUser: UserProfile | null
  isDismissible: boolean
  onClose: () => void
  onSaved: (user: UserProfile, isNewSession: boolean) => void
}

export function PreferencesModal({
  initialUser,
  isDismissible,
  onClose,
  onSaved,
}: PreferencesModalProps) {
  const [diet, setDiet] = useState<DietPreference>(initialUser?.diet ?? 'veg')
  const [city, setCity] = useState<string>(initialUser?.city ?? 'Bengaluru')
  const [allergens, setAllergens] = useState<string[]>(
    initialUser?.allergens ?? [],
  )
  const [customAllergen, setCustomAllergen] = useState('')
  const [budget, setBudget] = useState<string>(
    initialUser ? String(Number(initialUser.budget) || 500) : '500',
  )
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const knownAllergenIds = new Set<string>(COMMON_ALLERGENS.map((a) => a.id))
  const customSelected = allergens.filter((a) => !knownAllergenIds.has(a))

  function toggleAllergen(allergenId: string) {
    setAllergens((prev) =>
      prev.includes(allergenId)
        ? prev.filter((item) => item !== allergenId)
        : [...prev, allergenId],
    )
  }

  function addCustomAllergen() {
    const cleaned = customAllergen.trim().toLowerCase().replace(/\s+/g, '_')
    if (!cleaned) return
    if (!allergens.includes(cleaned)) {
      setAllergens((prev) => [...prev, cleaned])
    }
    setCustomAllergen('')
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    const trimmedCity = city.trim()
    if (!trimmedCity) {
      setError('Please select or enter your city.')
      return
    }

    const numericBudget = Number(budget)
    if (!Number.isFinite(numericBudget) || numericBudget <= 0) {
      setError('Please enter a valid positive budget in INR.')
      return
    }

    setSubmitting(true)
    try {
      const response = await createEvalToken({
        diet,
        allergens,
        city: trimmedCity,
        budget: numericBudget,
      })

      setStoredToken(response.token)
      onSaved(response.user, !initialUser)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save preferences. Please try again.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="modal-backdrop modal-backdrop--warm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pref-modal-title"
    >
      <div className="modal-card modal-card--prefs">
        <div className="modal-header modal-header--brand">
          <div className="pref-brand-row">
            <BrandMark size={40} />
            <div>
              <p className="eyebrow">
                <SparkleIcon size={12} />
                {initialUser ? 'Update Profile' : 'Welcome to Twiggy Genie'}
              </p>
              <h2 id="pref-modal-title" className="modal-title">
                {initialUser
                  ? 'Tune your dining preferences'
                  : 'Tell us how you like to eat'}
              </h2>
            </div>
          </div>

          {isDismissible && (
            <button
              type="button"
              className="icon-close-btn"
              onClick={onClose}
              aria-label="Close preferences"
            >
              <XIcon size={18} />
            </button>
          )}
        </div>

        <p className="modal-subtitle">
          Every menu and cart action is filtered server-side to strictly honor
          your diet and allergen choices.
        </p>

        {initialUser && (
          <div className="notice-banner notice-banner--info">
            <ShieldCheckIcon size={16} />
            <span>
              Saving updated preferences creates a fresh authenticated session
              and cart.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="prefs-form">
          <section className="form-section">
            <label className="form-label">Diet preference</label>
            <div className="diet-grid">
              {DIET_OPTIONS.map((option) => {
                const selected = diet === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    className={`diet-option ${selected ? 'diet-option--selected' : ''}`}
                    onClick={() => setDiet(option.value)}
                    aria-pressed={selected}
                  >
                    <div className="diet-option__top">
                      <DietIndicator type={option.indicator} size="md" />
                      <span className="diet-option__label">{option.label}</span>
                    </div>
                    <span className="diet-option__sub">{option.subtitle}</span>
                  </button>
                )
              })}
            </div>
          </section>

          <section className="form-section">
            <label className="form-label" htmlFor="pref-city-input">
              <MapPinIcon size={14} />
              City
            </label>
            <div className="chip-group">
              {SUPPORTED_CITIES.map((cityOption) => {
                const selected =
                  city.trim().toLowerCase() === cityOption.toLowerCase()
                return (
                  <button
                    key={cityOption}
                    type="button"
                    className={`select-chip ${selected ? 'select-chip--selected' : ''}`}
                    onClick={() => setCity(cityOption)}
                  >
                    {cityOption}
                  </button>
                )
              })}
            </div>
            <input
              id="pref-city-input"
              type="text"
              className="text-input"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Or type another city"
              autoComplete="address-level2"
            />
          </section>

          <section className="form-section">
            <div className="form-label-row">
              <label className="form-label">
                <ShieldCheckIcon size={14} />
                Allergens to exclude
              </label>
              <span className="form-hint">
                {allergens.length === 0
                  ? 'None selected'
                  : `${allergens.length} excluded`}
              </span>
            </div>

            <div className="chip-group">
              {COMMON_ALLERGENS.map((allergen) => {
                const selected = allergens.includes(allergen.id)
                return (
                  <button
                    key={allergen.id}
                    type="button"
                    className={`select-chip select-chip--allergen ${selected ? 'select-chip--danger' : ''}`}
                    onClick={() => toggleAllergen(allergen.id)}
                    aria-pressed={selected}
                  >
                    {selected ? '✕ ' : ''}
                    {allergen.label}
                  </button>
                )
              })}
              {customSelected.map((custom) => (
                <button
                  key={custom}
                  type="button"
                  className="select-chip select-chip--danger"
                  onClick={() => toggleAllergen(custom)}
                >
                  ✕ {formatAllergenLabel(custom)}
                </button>
              ))}
            </div>

            <div className="inline-add">
              <input
                type="text"
                className="text-input"
                value={customAllergen}
                onChange={(e) => setCustomAllergen(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addCustomAllergen()
                  }
                }}
                placeholder="Add custom allergen (e.g., sesame)"
              />
              <button
                type="button"
                className="btn btn--secondary"
                onClick={addCustomAllergen}
              >
                <PlusIcon size={15} />
                Add
              </button>
            </div>
          </section>

          <section className="form-section">
            <div className="form-label-row">
              <label className="form-label" htmlFor="pref-budget-input">
                <WalletIcon size={14} />
                Budget per order (INR)
              </label>
              {Number(budget) > 0 && Number.isFinite(Number(budget)) && (
                <span className="form-hint form-hint--strong">
                  {formatINR(Number(budget))}
                </span>
              )}
            </div>

            <div className="chip-group">
              {BUDGET_PRESETS.map((preset) => {
                const selected = Number(budget) === preset
                return (
                  <button
                    key={preset}
                    type="button"
                    className={`select-chip ${selected ? 'select-chip--selected' : ''}`}
                    onClick={() => setBudget(String(preset))}
                  >
                    {formatINR(preset)}
                  </button>
                )
              })}
            </div>

            <div className="currency-input-wrap">
              <span className="currency-prefix" aria-hidden="true">
                ₹
              </span>
              <input
                id="pref-budget-input"
                type="number"
                min="1"
                step="any"
                className="text-input text-input--currency"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="500"
              />
            </div>
          </section>

          {error && (
            <div className="notice-banner notice-banner--error" role="alert">
              <AlertTriangleIcon size={17} />
              <span>{error}</span>
            </div>
          )}

          <div className="modal-actions">
            {isDismissible && (
              <button
                type="button"
                className="btn btn--ghost"
                onClick={onClose}
                disabled={submitting}
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              className="btn btn--primary btn--lg btn--full"
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <span className="spinner spinner--sm spinner--light" />
                  Personalizing your feed...
                </>
              ) : initialUser ? (
                'Save preferences & refresh feed'
              ) : (
                'Start exploring restaurants'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

