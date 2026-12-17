import type { ReactNode } from 'react';

import { GlassSurface } from './ui/glass';

/** Floating glass for navigation pieces (tab bar, live pill, live-workout controls). */
export function Glass({
  children,
  style,
  radius,
  interactive,
  tint,
  scheme,
}: {
  children?: ReactNode;
  style?: object;
  radius: number;
  interactive?: boolean;
  tint?: string;
  scheme?: 'auto' | 'light' | 'dark';
}) {
  return (
    <GlassSurface radius={radius} interactive={interactive} tint={tint} scheme={scheme} style={style}>
      {children}
    </GlassSurface>
  );
}
