// Lets style objects set CSS custom properties such as { '--brand': '#0f766e' } (type checking only).
import 'react';

declare module 'react' {
  interface CSSProperties {
    [property: `--${string}`]: string | number | undefined;
  }
}
