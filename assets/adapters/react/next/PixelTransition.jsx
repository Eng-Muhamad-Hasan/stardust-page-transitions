'use client';
/**
 * Pixel page transition: Next.js App Router adapter.
 *
 * app/layout.tsx (a Server Component is fine, this file is a Client Component):
 *   <body>
 *     <PixelTransitionProvider preset="bloom">{children}</PixelTransitionProvider>
 *   </body>
 *
 * Links:   <TransitionLink href="/about">About</TransitionLink>          (a next/link)
 *          <TransitionLink href="/work" transition="iris">Work</TransitionLink>   per-link preset
 *          <TransitionLink href="/cart" transition={false}>Cart</TransitionLink> no transition
 * Code:    const { navigate } = usePixelTransition(); navigate('/thanks', { transition: 'sweep' });
 */
import { useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { PixelTransitionRoot, shouldIntercept, usePixelTransition } from './PixelTransitionRoot.jsx';

export { usePixelTransition };

export function PixelTransitionProvider(props) {
  const router = useRouter();
  const pathname = usePathname();
  const navigate = useCallback(
    (href, { replace, scroll } = {}) => {
      const opts = scroll === undefined ? undefined : { scroll };
      return replace ? router.replace(href, opts) : router.push(href, opts);
    },
    [router]
  );
  return <PixelTransitionRoot navigate={navigate} pathname={pathname} {...props} />;
}

export function TransitionLink({ href, replace, scroll, transition, onClick, ...props }) {
  const { navigate } = usePixelTransition();
  return (
    <Link
      href={href}
      replace={replace}
      scroll={scroll}
      {...props}
      onClick={(e) => {
        onClick?.(e);
        // Only string hrefs are intercepted; UrlObject hrefs fall through to next/link.
        if (typeof href !== 'string' || !shouldIntercept(e, props.target)) return;
        e.preventDefault(); // next/link skips its own navigation when defaultPrevented
        navigate(href, { replace, scroll, transition });
      }}
    />
  );
}
