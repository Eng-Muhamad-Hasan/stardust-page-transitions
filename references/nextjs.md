# Next.js (App Router)

Next 13.4+ with the `app/` directory. The Pages Router is not supported.

## Files

```
components/pixel-transition/        (or src/components/…)
  PixelTransition.jsx               ← assets/adapters/react/next/PixelTransition.jsx
  PixelTransitionRoot.jsx
  core/engine.js                    state machine (+ VERSION)
  core/helpers.js
  core/overlay.css
  core/preset-names.d.ts            generated preset name type
  core/presets/*.js + index.js      one file per transition + generated registry
  PixelTransition.d.ts              ← TypeScript projects only (typed props, preset names)
```

`scripts/install.mjs` writes these and picks `@/…` imports when the project has the alias.
Both `.jsx` files start with `'use client'`. Global CSS imported from a client component is
allowed in the App Router.

## Wiring

`app/layout.tsx` (stays a Server Component):

```tsx
import { PixelTransitionProvider } from '@/components/pixel-transition/PixelTransition';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <PixelTransitionProvider preset="bloom" color="#0b0b0f" target="main">
          {children}
        </PixelTransitionProvider>
      </body>
    </html>
  );
}
```

Links: replace `next/link`'s `Link` with `TransitionLink` for internal navigation
(same props, `href` must be a string to get the transition; `UrlObject` hrefs fall back to a
normal `Link`). Prefetching still works since it renders a real `next/link`.

```tsx
import { TransitionLink } from '@/components/pixel-transition/PixelTransition';

<TransitionLink href="/work">Work</TransitionLink>                          {/* default preset */}
<TransitionLink href="/work/amali" transition="iris">Amali</TransitionLink>  {/* this link only */}
<TransitionLink href="/cart" transition={false}>Cart</TransitionLink>       {/* no transition */}
```

Going back from a page replays the preset that brought you there, mirrored (and no transition
if you arrived with `transition={false}`).

Programmatic (client components): `const { navigate } = usePixelTransition();`
`navigate('/thanks', { transition: 'sweep' })`. `replace: true` uses `router.replace`;
`scroll: false` is passed through like on `next/link`.

`target` must match an element present on every route (usually `<main>` in each page or in the
layout). If `<main>` lives in the layout it persists across routes; that's fine, `pageIn`
resets it.

## How it works

1. `TransitionLink` click → `preventDefault` (so `next/link` doesn't navigate) → `cover()`.
2. When the pixels cover the screen → `router.push(href)`.
3. `usePathname()` changes once the new route commits → `reveal()`.
4. Any other pathname change (browser back/forward, a plain `Link`, `redirect()`): a layout
   effect covers the screen instantly when the new route commits, before the browser paints
   it, then reveals. After a history traversal the reveal is the mirrored (`back`) one. So
   links you didn't convert still get a reveal, just not the cover.
5. If the pathname never changes (navigation error, redirect to the same path), a failsafe
   reveals after 5 s.

Tested with Next.js 16.5 (Turbopack, React Compiler, `cacheComponents`); the APIs used
(`useRouter`, `usePathname`, `next/link` honouring `preventDefault`) are the same since 13.4.

## Gotchas

- Only pathname changes transition. Query-only (`?tab=2`) or hash links navigate normally.
- Slow server components: the pixels stay up until the route commits. `loading.tsx` commits
  the new route *early* (the pathname changes when the loading UI shows), so the reveal shows
  the loading state. That's usually fine; mention it if the project has `loading.tsx`.
- `basePath`: pass `href` without it, as with `next/link`.
- `redirect()` in a server action/page to another path transitions normally (pathname changes);
  `router.refresh()` doesn't transition.
- With `next-view-transitions` or the experimental `viewTransition` flag, ask which to keep.
