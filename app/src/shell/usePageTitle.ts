import { useEffect } from 'react';
import { PRODUCT_NAME } from '../lib/brand';

/** Sets the browser tab title while a screen is shown, and puts the old one back after. */
export function usePageTitle(title: string): void {
  useEffect(() => {
    const previous = document.title;
    document.title = `${title} | ${PRODUCT_NAME}`;
    return () => {
      document.title = previous;
    };
  }, [title]);
}
