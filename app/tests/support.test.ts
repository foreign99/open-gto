import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Footer } from '../src/components/Footer';
import { SUPPORT_ENABLED, SUPPORT_LINK_LABEL, SUPPORT_URL } from '../src/lib/brand';
import { aboutSections, SupportBlock } from '../src/screens/AboutScreen';

describe('the support switch', () => {
  it('is off until the sponsor page is live', () => {
    expect(SUPPORT_ENABLED).toBe(false);
    expect(SUPPORT_URL).toBe('https://github.com/sponsors/foreign99');
  });
});

describe('footer', () => {
  it('has no support link when the switch is off', () => {
    const html = renderToStaticMarkup(createElement(Footer, { supportEnabled: false }));
    expect(html).not.toMatch(/support/i);
    expect(html).not.toContain('sponsors');
    expect(html).toContain('Feedback');
  });

  it('has a support link next to Feedback when the switch is on', () => {
    const html = renderToStaticMarkup(createElement(Footer, { supportEnabled: true }));
    expect(html).toContain(`href="${SUPPORT_URL}"`);
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain(`aria-label="${SUPPORT_LINK_LABEL}"`);
    expect(SUPPORT_LINK_LABEL).toBe('Support the project on GitHub Sponsors (opens in a new tab)');
    expect(html.indexOf('>Feedback<')).toBeLessThan(html.indexOf('>Support<'));
  });
});

describe('About page', () => {
  it('leaves the support section out when the switch is off and puts it in when on', () => {
    expect(aboutSections(true, false).some((s) => s.id === 'about-support')).toBe(false);
    const on = aboutSections(true, true).find((s) => s.id === 'about-support');
    expect(on?.title).toBe('Support the project');
  });

  it('says it in plain words with a descriptive link', () => {
    const html = renderToStaticMarkup(createElement(SupportBlock));
    expect(html).toContain('GTO Libre is free to use. If it helps you, you can support the solve costs here.');
    expect(html).toContain('>Support on GitHub Sponsors<');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toMatch(/forever|no ads|never charge|paywall/i);
  });
});
