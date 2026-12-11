import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const shell = readFileSync(new URL('../src/components/layout/AppShell.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/app/globals.css', import.meta.url), 'utf8');
test('the hamburger, account and Home all work as native controls before hydration', () => {
  assert.match(shell, /<details className="mwMobileNavToggle"[^>]*>\s*<summary className="mwHamburger"/);
  assert.match(shell, /<details className="mwAccountToggle"[^>]*>\s*<summary className="mwProfileBtn"/);
  assert.match(shell, /<Link\s+href="\/dashboard"\s+prefetch=\{false\}\s+className="mwBrandButton mwDesktopHidden mwHeaderBrand"/);
  assert.match(shell, /aria-controls="mw-mobile-navigation"/);
  assert.match(shell, /aria-controls="mw-account-navigation"/);
});
test('mobile header and disclosures are above the page, bounded and independently scrollable', () => {
  assert.match(css, /@media \(max-width: 920px\)\s*\{\s*\.mwTopInner\s*\{\s*z-index: 60;[^}]*backdrop-filter: none;/);
  assert.match(css, /\.mwTopInner \.mwMenu\s*\{[^}]*max-height:[^}]*overflow: auto/);
  assert.match(css, /\.mwTopInner \.mwDrawer\s*\{[^}]*max-height:[^}]*overflow-y: auto/);
});
