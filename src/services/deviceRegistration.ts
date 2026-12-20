/**
 * Device registration / verification.
 *
 * How it works (fully offline):
 *  1. On first launch the native module creates a random installation id and an
 *     AES key inside the Android Keystore, and stores the encrypted installation
 *     record in app-private storage.
 *  2. The phone shows a REQUEST CODE: a one-way SHA-256 hash of the app-scoped
 *     Android ID. It is not the raw identifier and cannot be reversed.
 *  3. The shop owner runs `node tools/activation.js sign <REQUEST CODE>` on their
 *     PC. The tool signs the request code with the owner's PRIVATE Ed25519 key.
 *  4. The app verifies the signature with the PUBLIC key compiled into the APK
 *     and stores the activation (encrypted with the Keystore key).
 *  5. Every launch re-checks: record decrypts with this device's Keystore key,
 *     request code still matches this device, and signature is valid.
 *
 * A copied APK on another phone produces a different request code, so the
 * original phone's activation code is rejected there with the
 * "registered to another device" message.
 */
import nacl from 'tweetnacl';
import Native from '../native/NativeKandha';
import { ACTIVATION_PUBLIC_KEY } from '../config/activationKey';

export const FOREIGN_DEVICE_MESSAGE =
  'This Kandha Covering application is registered to another device and cannot be used here.';

export type RegistrationStatus =
  | { state: 'ok' }
  | { state: 'unregistered'; requestCode: string }
  | { state: 'foreign'; requestCode: string }
  | { state: 'error'; message: string };

export type ActivationCheck =
  | 'valid'
  | 'invalid'
  | 'other-device'
  | 'not-configured';

const B64URL =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function decodeBase64Url(input: string): Uint8Array | null {
  const clean = input.replace(/=+$/, '');
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of clean) {
    const v = B64URL.indexOf(ch);
    if (v < 0) {
      return null;
    }
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

function utf8(s: string): Uint8Array {
  // ASCII-only message, so a direct mapping is exact.
  const a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) {
    a[i] = s.charCodeAt(i) & 0x7f;
  }
  return a;
}

export function normalizeRequestCode(code: string): string | null {
  const hex = code.toUpperCase().replace(/[^0-9A-F]/g, '');
  if (hex.length !== 16) {
    return null;
  }
  return (hex.match(/.{4}/g) as string[]).join('-');
}

export function parseActivationCode(
  code: string,
): { requestCode: string; signature: Uint8Array } | null {
  const compact = code.replace(/\s+/g, '');
  const m = /^KC1-([0-9A-Fa-f]{16})-([A-Za-z0-9_-]{86})$/.exec(compact);
  if (!m) {
    return null;
  }
  const signature = decodeBase64Url(m[2]);
  if (!signature || signature.length !== 64) {
    return null;
  }
  return { requestCode: normalizeRequestCode(m[1]) as string, signature };
}

export function verifyActivationCode(
  code: string,
  deviceRequestCode: string,
  publicKeyB64: string = ACTIVATION_PUBLIC_KEY,
): ActivationCheck {
  const publicKey = publicKeyB64 ? decodeBase64Url(publicKeyB64) : null;
  if (!publicKey || publicKey.length !== 32) {
    return 'not-configured';
  }
  const parsed = parseActivationCode(code);
  if (!parsed) {
    return 'invalid';
  }
  const genuine = nacl.sign.detached.verify(
    utf8(`KC1|${parsed.requestCode}`),
    parsed.signature,
    publicKey,
  );
  if (!genuine) {
    return 'invalid';
  }
  return parsed.requestCode === normalizeRequestCode(deviceRequestCode)
    ? 'valid'
    : 'other-device';
}

export async function checkRegistration(): Promise<RegistrationStatus> {
  try {
    const b = await Native.getDeviceBinding();
    switch (b.recordState) {
      case 'UNREGISTERED':
        return { state: 'unregistered', requestCode: b.requestCode };
      case 'UNREADABLE':
      case 'DEVICE_CHANGED':
        return { state: 'foreign', requestCode: b.requestCode };
      case 'ACTIVATED': {
        if (b.storedRequestCode !== b.requestCode) {
          return { state: 'foreign', requestCode: b.requestCode };
        }
        const check = verifyActivationCode(b.activationCode, b.requestCode);
        if (check === 'valid') {
          return { state: 'ok' };
        }
        if (check === 'not-configured') {
          return {
            state: 'error',
            message: 'Activation key is not configured in this build.',
          };
        }
        return { state: 'foreign', requestCode: b.requestCode };
      }
      default:
        return {
          state: 'error',
          message: `Unknown registration state: ${b.recordState}`,
        };
    }
  } catch (e: any) {
    return {
      state: 'error',
      message: e?.message ?? 'Unable to verify registration.',
    };
  }
}

/** Verifies and stores an activation code. Returns the check result. */
export async function activate(
  code: string,
  requestCode: string,
): Promise<ActivationCheck> {
  const compact = code.replace(/\s+/g, '');
  const check = verifyActivationCode(compact, requestCode);
  if (check !== 'valid') {
    return check;
  }
  await Native.saveActivation(compact, requestCode);
  return 'valid';
}

export async function resetRegistration(): Promise<void> {
  await Native.resetRegistration();
}
