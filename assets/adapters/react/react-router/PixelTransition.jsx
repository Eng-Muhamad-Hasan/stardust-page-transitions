/**
 * Pixel page transition: React Router adapter (v7+; for v6 see the import note below).
 *
 * v7+: the import below uses the react-router package. For v6 the install script rewrites it to
 * 'react-router-dom' (or change it by hand).
 *
 * The provider uses router hooks, so it must render inside the router:
 *   - createBrowserRouter / framework mode: in the root layout route, around <Outlet />
 *   - <BrowserRouter>: as a child of <BrowserRouter>
 *
 *   <PixelTransitionProvider preset="iris"><Outlet /></PixelTransitionProvider>
 *
 * Links:   <TransitionLink to="/about">About</TransitionLink>                    (a <Link>)
 *          <TransitionNavLink to="/work">Work</TransitionNavLink>               (a <NavLink>)
 *          <TransitionLink to="/work" transition="sweep">Work</TransitionLink>  per-link preset
 *          <TransitionLink to="/cart" transition={false}>Cart</TransitionLink>  no transition
 * Code:    const { navigate } = usePixelTransition(); navigate('/done', { transition: 'iris' });
 */
import { useCallback } from 'react';
import { Link, NavLink, useLocation, useNavigate, useResolvedPath } from 'react-router';
import { PixelTransitionRoot, shouldIntercept, usePixelTransition } from './PixelTransitionRoot.jsx';

export { usePixelTransition };

export function PixelTransitionProvider(props) {
  const routerNavigate = useNavigate();
  const { pathname } = useLocation();
  const navigate = useCallback((to, opts = {}) => routerNavigate(to, opts), [routerNavigate]);
  return <PixelTransitionRoot navigate={navigate} pathname={pathname} {...props} />;
}

function useTransitionClick({ to, replace, state, transition, onClick, target, reloadDocument }) {
  const { navigate } = usePixelTransition();
  // Resolved against the current route and without the basename, like useLocation().pathname.
  const { pathname } = useResolvedPath(to);
  return (e) => {
    onClick?.(e);
    if (reloadDocument || !shouldIntercept(e, target)) return;
    e.preventDefault(); // <Link>/<NavLink> skip their own navigation when defaultPrevented
    navigate(to, { replace, state, transition, pathname });
  };
}

export function TransitionLink({ transition, onClick, ...props }) {
  const handleClick = useTransitionClick({ ...props, transition, onClick });
  return <Link {...props} onClick={handleClick} />;
}

export function TransitionNavLink({ transition, onClick, ...props }) {
  const handleClick = useTransitionClick({ ...props, transition, onClick });
  return <NavLink {...props} onClick={handleClick} />;
}
