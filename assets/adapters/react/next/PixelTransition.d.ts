import type { ComponentProps, ReactElement, ReactNode } from 'react';
import type Link from 'next/link';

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

export type TransitionLinkProps = ComponentProps<typeof Link> & {
  /** Preset for this link only, or false for a plain navigation. */
  transition?: PixelTransitionChoice;
};

export function TransitionLink(props: TransitionLinkProps): ReactElement;

export interface PixelNavigateOptions {
  replace?: boolean;
  scroll?: boolean;
  transition?: PixelTransitionChoice;
}

export function usePixelTransition(): {
  navigate(href: string, options?: PixelNavigateOptions): Promise<void>;
  cover(dir?: 'forward' | 'back', preset?: PixelPreset): Promise<boolean> | undefined;
  reveal(dir?: 'forward' | 'back'): Promise<boolean>;
};
