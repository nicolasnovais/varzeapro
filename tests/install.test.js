import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isIosDevice, isStandaloneDisplay, installMode } from '../assets/js/lib/install.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const IPAD_DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0 Mobile Safari/537.36';

test('detecta iPhone e iPad (que se apresenta como Mac com toque)', () => {
  assert.equal(isIosDevice(IPHONE, 5), true);
  assert.equal(isIosDevice(IPAD_DESKTOP, 5), true);
  assert.equal(isIosDevice(IPAD_DESKTOP, 0), false, 'Mac de verdade');
  assert.equal(isIosDevice(ANDROID, 5), false);
  assert.equal(isIosDevice(undefined, undefined), false);
});

test('standalone por display-mode ou navigator.standalone', () => {
  assert.equal(isStandaloneDisplay({ displayModeStandalone: true }), true);
  assert.equal(isStandaloneDisplay({ navigatorStandalone: true }), true);
  assert.equal(isStandaloneDisplay({}), false);
  assert.equal(isStandaloneDisplay(), false);
});

test('modo de instalação', () => {
  assert.equal(installMode({ standalone: true, hasPrompt: true, ios: false }), 'installed');
  assert.equal(installMode({ standalone: false, hasPrompt: true, ios: false }), 'prompt');
  assert.equal(installMode({ standalone: false, hasPrompt: false, ios: true }), 'ios');
  assert.equal(installMode({ standalone: false, hasPrompt: false, ios: false }), 'manual');
});
