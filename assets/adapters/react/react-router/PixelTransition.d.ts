import type { ReactElement, ReactNode } from 'react';
import type { LinkProps, NavLinkProps, To } from 'react-router';

import type { PixelPreset } from './core/preset-names';
export type { PixelPreset };

/** A preset name for one navigation, or false / 'off' for none. */
export type PixelTransitionChoice = PixelPreset | false | 'off';

export interface PixelTransitionProviderProps {
  /** Default transition. @default 'rain' */
  preset?: PixelPreset;
  /** Cell colour; defaults to the preset colour or the --pixel-transition-color CSS variable. */
  color?: string;
  /** Element that animates out/in with the pixels (selector or ref). null = pixels only. @default 'main' */
  target?: string | { current: Element | null } | null;
  children?: ReactNode;
}

export function PixelTransitionProvider(props: PixelTransitionProviderProps): ReactElement;

export function TransitionLink(props: LinkProps & { transition?: PixelTransitionChoice }): ReactElement;
export function TransitionNavLink(props: NavLinkProps & { transition?: PixelTransitionChoice }): ReactElement;

export interface PixelNavigateOptions {
  replace?: boolean;
  state?: unknown;
  transition?: PixelTransitionChoice;
}

export function usePixelTransition(): {
  navigate(to: To, options?: PixelNavigateOptions): Promise<void>;
  cover(dir?: 'forward' | 'back', preset?: PixelPreset): Promise<boolean> | undefined;
  reveal(dir?: 'forward' | 'back'): Promise<boolean>;
};
