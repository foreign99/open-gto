import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { IS_BETA, PRODUCT_NAME, RELEASE_STAGE, TITLE_NAME } from '../src/lib/brand';
import { BetaBadge } from '../src/shell/BetaBadge';

describe('the Beta badge', () => {
  it('renders for the beta stage, as a link named for what it explains', () => {
    const html = renderToStaticMarkup(createElement(BetaBadge, { stage: 'beta' }));
    expect(html).toContain('>Beta<');
    expect(html).toContain('aria-label="Beta: what that means"');
    expect(html).toContain('href="#/about"');
  });

  it('renders nothing for the stable stage', () => {
    expect(renderToStaticMarkup(createElement(BetaBadge, { stage: 'stable' }))).toBe('');
  });

  it('follows the one release flag by default', () => {
    const html = renderToStaticMarkup(createElement(BetaBadge));
    expect(html !== '').toBe(RELEASE_STAGE === 'beta');
    expect(IS_BETA).toBe(RELEASE_STAGE === 'beta');
  });

  it('the tab title name carries Beta only while in beta', () => {
    expect(TITLE_NAME).toBe(IS_BETA ? `${PRODUCT_NAME} Beta` : PRODUCT_NAME);
  });
});
