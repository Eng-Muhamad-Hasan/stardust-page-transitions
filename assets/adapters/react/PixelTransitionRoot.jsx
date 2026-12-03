'use client';
/**
 * Router-agnostic React core for the pixel page transition. Use it through an adapter:
 *   next/PixelTransition.jsx          (Next.js App Router)
 *   react-router/PixelTransition.jsx  (React Router)
 *
 * Flow: TransitionLink click → cover() → router navigate → pathname changes → reveal().
 *
 * Any other route change (browser back/forward, a plain <Link>, a redirect): when the new
 * pathname commits, a layout effect covers the screen instantly, before the browser paints
 * the new page, then reveals it. Back/forward uses the mirrored animation. This doesn't
 * depend on whether the router renders before or after `popstate` (routers differ).
 *
 * GSAP only runs inside effects and event handlers, so this is SSR-safe.
 */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { createPixelTransition } from './core/engine.js';
import './core/overlay.css';

// If the route never changes after a cover (failed navigation, redirect to the same
// path), reveal anyway after this long so the site is never stuck behind the pixels.
const NAV_FAILSAFE_MS = 5000;
// A pathname change this soon after a history traversal counts as back/forward.
const TRAVERSE_WINDOW_MS = 1000;

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const PixelTransitionContext = createContext(null);

/** { navigate(to, opts), cover(dir), reveal() } */
export function usePixelTransition() {
  const ctx = useContext(PixelTransitionContext);
  if (!ctx) throw new Error('usePixelTransition must be used inside <PixelTransitionProvider>.');
  return ctx;
}

const isModifiedClick = (e) =>
  e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;

/** Should a link click run the transition instead of the router's own navigation? */
export function shouldIntercept(e, target) {
  return !isModifiedClick(e) && (!target || target === '_self');
}

/**
 * @param {object} props
 * @param {(to: any, opts: { replace?: boolean, state?: any }) => void} props.navigate  router navigation
 * @param {string} props.pathname   current pathname from the router
 * @param {string|object} [props.preset='rain']  rain | bloom | sweep | iris | scanline | shutter (or a demo1–demo6 alias, or a custom preset object)
 * @param {string} [props.color]    cell colour (default: the preset's colour or --pixel-transition-color)
 * @param {string|object|null} [props.target='main']  selector/ref of the element that animates out/in; null = none
 */
export function PixelTransitionRoot({ navigate, pathname, preset = 'rain', color, target = 'main', children }) {
  const overlayRef = useRef(null);
  const engineRef = useRef(null);
  const pathRef = useRef(pathname);
  const navigateRef = useRef(navigate);
  const tokenRef = useRef(0);
  const failsafeRef = useRef(0);
  const traversedAtRef = useRef(-Infinity);
  const skipNextRef = useRef(false); // next route change was opted out (transition={false})
  const arrivedWithRef = useRef(new Map()); // pathname → preset override that brought us there

  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  // Create the engine on the client; recreate it if the preset or colour changes.
  useEffect(() => {
    const engine = createPixelTransition(overlayRef.current, { preset, color });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      if (engineRef.current === engine) engineRef.current = null;
    };
  }, [preset, color]);

  const reveal = useCallback(
    (dir = 'forward') => {
      clearTimeout(failsafeRef.current);
      return engineRef.current?.reveal({ dir, page: target }) ?? Promise.resolve(true);
    },
    [target]
  );

  // Route changes we didn't start (back/forward, a plain <Link>) are covered instantly when
  // they commit. Here, before the router renders: remember traversals so the reveal can mirror
  // itself, and let snapshot presets (Inner) copy the old page while it's still on screen.
  // Capture phase, so these run before the routers' own listeners.
  useEffect(() => {
    const prepare = (traverse) => {
      const engine = engineRef.current;
      if (!engine || engine.state !== 'idle') return;
      const preset = traverse ? arrivedWithRef.current.get(pathRef.current) : undefined;
      if (preset === false) return;
      engine.prepareInstant({ preset });
    };
    const onPopstate = () => {
      traversedAtRef.current = performance.now();
      prepare(true);
    };
    const onNavigate = (e) => {
      if (e.navigationType === 'traverse') {
        traversedAtRef.current = performance.now();
        prepare(true);
      } else if (e.destination?.url) {
        const url = new URL(e.destination.url);
        if (url.origin === window.location.origin && url.pathname !== pathRef.current) prepare(false);
      }
    };
    window.addEventListener('popstate', onPopstate, true);
    window.navigation?.addEventListener?.('navigate', onNavigate, true);
    return () => {
      window.removeEventListener('popstate', onPopstate, true);
      window.navigation?.removeEventListener?.('navigate', onNavigate, true);
    };
  }, []);

  // The new route has committed (DOM updated, not painted yet): clear the pixels.
  useIsomorphicLayoutEffect(() => {
    if (pathRef.current === pathname) return;
    const leaving = pathRef.current;
    pathRef.current = pathname;
    const engine = engineRef.current;
    if (!engine) return;
    tokenRef.current++; // a cover still waiting to navigate (e.g. back pressed mid-cover) is cancelled
    if (skipNextRef.current) {
      skipNextRef.current = false;
      return;
    }
    let dir = 'forward';
    if (engine.state === 'idle') {
      // Not started by TransitionLink: cover before this frame paints, then reveal.
      let preset;
      if (performance.now() - traversedAtRef.current < TRAVERSE_WINDOW_MS) {
        dir = 'back';
        preset = arrivedWithRef.current.get(leaving); // mirror the effect that brought us here
        if (preset === false) return;
      }
      engine.coverInstant({ preset });
    }
    reveal(dir);
  }, [pathname, reveal]);

  useEffect(() => () => clearTimeout(failsafeRef.current), []);

  /**
   * Cover, then navigate.
   *   opts.transition  preset name for this navigation, or false for none
   *   opts.pathname    destination pathname as the router reports it (adapters pass it;
   *                    otherwise it is parsed from `to`)
   *   everything else (replace, state, scroll…) goes to the router.
   */
  const transitionTo = useCallback(
    async (to, opts = {}) => {
      const { pathname: destPath, transition, ...navOpts } = opts;
      let nextPath = destPath;
      if (nextPath == null && typeof to === 'string') {
        const url = new URL(to, window.location.href);
        if (url.origin !== window.location.origin) {
          window.location.assign(url.href);
          return;
        }
        nextPath = url.pathname;
      }
      const engine = engineRef.current;
      // Same page (hash/query change) or no engine yet: plain navigation.
      if (!engine || nextPath == null || nextPath === pathRef.current) {
        navigateRef.current(to, navOpts);
        return;
      }
      const off = transition === false || transition === 'off' || transition === 'none';
      arrivedWithRef.current.set(nextPath, off ? false : transition || undefined);
      if (off) {
        skipNextRef.current = engine.state === 'idle';
        navigateRef.current(to, navOpts);
        return;
      }
      const token = ++tokenRef.current;
      const ok = await engine.cover({ dir: 'forward', page: target, preset: transition || undefined });
      if (!ok || token !== tokenRef.current) return; // superseded by a newer navigation
      clearTimeout(failsafeRef.current);
      failsafeRef.current = window.setTimeout(() => reveal(), NAV_FAILSAFE_MS);
      navigateRef.current(to, navOpts);
    },
    [target, reveal]
  );

  const value = useMemo(
    () => ({
      navigate: transitionTo,
      cover: (dir = 'forward', preset) => engineRef.current?.cover({ dir, page: target, preset }),
      reveal,
    }),
    [transitionTo, reveal, target]
  );

  return (
    <PixelTransitionContext.Provider value={value}>
      {children}
      <div ref={overlayRef} className="pt-overlay" aria-hidden="true" />
    </PixelTransitionContext.Provider>
  );
}
