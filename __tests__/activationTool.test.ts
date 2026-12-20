/**
 * @jest-environment node
 *
 * End-to-end check of the owner tool against the public key compiled into the app.
 */
/// <reference types="node" />
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { verifyActivationCode } from '../src/services/deviceRegistration';

const tool = path.join(__dirname, '..', 'tools', 'activation.js');
const hasKey = fs.existsSync(
  path.join(__dirname, '..', 'tools', 'keys', 'activation-private.json'),
);

(hasKey ? test : test.skip)(
  'code from tools/activation.js is accepted only on its own device',
  () => {
    const out = execFileSync(
      process.execPath,
      [tool, 'sign', '0123-4567-89ab-cdef'],
      { encoding: 'utf8' },
    );
    const code = /Activation code: (\S+)/.exec(out)![1];
    expect(verifyActivationCode(code, '0123-4567-89AB-CDEF')).toBe('valid');
    expect(verifyActivationCode(code, 'FFFF-4567-89AB-CDEF')).toBe(
      'other-device',
    );
  },
);
