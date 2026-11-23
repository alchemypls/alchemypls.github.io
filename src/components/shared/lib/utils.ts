import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * tailwind-merge, taught the site's own tokens (globals.css @theme). Without
 * this it reads `text-micro` as a color and drops it next to `text-gold`.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['micro', 'small', 'body', 'lead', 'title', 'display', 'hero'],
      tracking: ['wide', 'spaced', 'spread'],
      shadow: ['glow-hover', 'glow-active', 'glow-dot'],
    },
  },
});

/**
 * Utility function to merge Tailwind CSS classes with proper precedence.
 * Combines clsx for conditional classes and tailwind-merge for deduplication.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
