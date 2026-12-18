# Skinova Design Spec

Premium skincare storefront. Language: Arabic RTL. Palette: blush pink + violet.

## Type scale
- Display font: `El Messiri` (headings, prices, brand). Body/UI: `IBM Plex Sans Arabic`.
- Fonts load from Google Fonts with `display=swap`; system fallback keeps text readable.
- Scale: `--fs-xs .75rem` · `--fs-sm .875rem` · `--fs-base 1rem` · `--fs-lg 1.25rem` · `--fs-xl 1.75rem` · `--fs-2xl clamp(1.9rem, 4vw, 2.75rem)`.
- Body line-height 1.7; headings 1.3.

## Spacing scale
`--sp-1 4px` · `--sp-2 8px` · `--sp-3 12px` · `--sp-4 16px` · `--sp-5 24px` · `--sp-6 32px` · `--sp-7 48px` · `--sp-8 72px`.
Sections use `--sp-7` on mobile and `--sp-8` on desktop.

## Colors
- Brand pink `#EC4899`, brand violet `#8B5CF6`, gradient `135deg pink -> violet`.
- Ink `#1F1235`, dim `#6B5B7B`, soft `#9A8CA8`.
- Surfaces: white and soft lavender `#F7F4FF`; page `#FBF8FF`; blush `#FDF2F8`.
- Status: success `#16A34A`, warning `#D97706`, danger `#DC2626`.
- Contrast: ink on white ≥ 10:1, dim on white ≥ 5:1.

## Radii
`--radius-sm .75rem` · `--radius 1rem` · `--radius-lg 1.5rem` · `--radius-pill 999px`.

## Shadows
- `--shadow-sm` soft card lift.
- `--shadow` hover lift.
- `--shadow-lg` drawers/dialogs.
- `--shadow-brand` violet glow behind primary buttons.

## Components
- Glass sticky header: white 72% + blur 18px, thin border.
- Primary button: gradient, pill, glow, lift on hover, press scale; min height 44px.
- Product card: rounded, image hover zoom, badges, quick-add hint, price + old price LTR-isolated row, two actions.
- Offer card: same language, bigger radius, savings pill.
- Cart drawer: glass overlay, rounded line items, quantity stepper (44px touch targets).
- Checkout: step progress bar, summary card, sticky mobile order bar on product/offer pages.
- Toasts, scroll-reveal, skeleton shimmer, custom 404.
- `prefers-reduced-motion: reduce` removes all animation/transition.

## Dashboard
Same palette. Sidebar becomes a horizontal bar on mobile. Stat cards (today orders, revenue, pending), filter card, sticky table header, colored status selects, icon delete buttons.

## Accessibility
- Focus-visible ring on every control, 44px minimum touch target, labels on inputs, alt text on product images, `aria-label` on icon buttons.
