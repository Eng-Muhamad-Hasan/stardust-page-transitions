# React Router (v6 and v7)

Declarative (`<BrowserRouter>`), data (`createBrowserRouter`) and framework mode (v7 / Remix
successor) all work, since the adapter only uses `useNavigate`, `useLocation`,
`useResolvedPath` and `<Link>`.

## Files

```
src/components/pixel-transition/
  PixelTransition.jsx               ← assets/adapters/react/react-router/PixelTransition.jsx
  PixelTransitionRoot.jsx
  core/engine.js                    state machine (+ VERSION)
  core/helpers.js
  core/overlay.css
  core/preset-names.d.ts            generated preset name type
  core/presets/*.js + index.js      one file per transition + generated registry
  PixelTransition.d.ts              ← TypeScript projects only
```

`scripts/install.mjs` writes these. **Version:** the adapter imports from `'react-router'`
(v7+, tested on v8). With `react-router-dom` 6.x the install script rewrites the imports to
`'react-router-dom'` (by hand: change the one import line in `PixelTransition.jsx` and `.d.ts`).

## Wiring

The provider uses router hooks, so it must be rendered *inside* the router.

Data router / framework mode, root layout route:

```jsx
import { Outlet } from 'react-router';
import { PixelTransitionProvider } from './components/pixel-transition/PixelTransition';

export default function RootLayout() {
  return (
    <PixelTransitionProvider preset="iris" target="main">
      <Header />
      <main><Outlet /></main>
    </PixelTransitionProvider>
  );
}
```

(In framework mode put it in `app/root.tsx`'s default export `App`, around `<Outlet />`.)

Declarative router:

```jsx
<BrowserRouter>
  <PixelTransitionProvider preset="iris">
    <Routes>…</Routes>
  </PixelTransitionProvider>
</BrowserRouter>
```

## Links

`TransitionLink` replaces `Link` and `TransitionNavLink` replaces `NavLink` (same props,
including `NavLink`'s `className={({ isActive }) => …}`), plus one optional prop:

```jsx
import { TransitionLink, TransitionNavLink } from './components/pixel-transition/PixelTransition';

<TransitionNavLink to="/work">Work</TransitionNavLink>              {/* default preset */}
<TransitionLink to="/case/amali" transition="iris">Amali</TransitionLink>   {/* this link only */}
<TransitionLink to="/cart" transition={false}>Cart</TransitionLink> {/* no transition */}
```

Going back from a page replays the preset that brought you there, mirrored (and no transition
if you arrived with `transition={false}`).

Programmatic: `const { navigate } = usePixelTransition(); navigate('/done', { replace: true, transition: 'sweep' })`.
Absolute paths are safest; relative ones and `basename` are resolved against `location.href`
for the "same page?" check.

## How it works

Same as Next.js: cover → `navigate(to)` → `useLocation().pathname` changes (after loaders, in
data routers) → reveal. Any other pathname change (back/forward, a plain `Link`, a loader
`redirect`) is covered instantly in a layout effect before the new page paints, then revealed;
after a history traversal the reveal is mirrored. This doesn't rely on `popstate` ordering
(React Router 8 renders traversals from the Navigation API before `popstate` fires). Failsafe
reveal after 5 s if the pathname never changes.

## Gotchas

- Route loaders that take long keep the pixels up until they resolve; that's intended (no
  half-loaded page). A `HydrateFallback`/pending UI isn't shown under the overlay.
- `ScrollRestoration`: works; the scroll resets while the screen is covered.
- Only pathname changes transition; search/hash-only links navigate normally.
