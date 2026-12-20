/**
 * @jest-environment node
 */
/// <reference types="node" />
import nacl from 'tweetnacl';
import Native from '../src/native/NativeKandha';
import {
  checkRegistration,
  activate,
  verifyActivationCode,
} from '../src/services/deviceRegistration';
import {
  checkStorage,
  isCritical,
  isSnoozed,
  snoozeWarning,
  STORAGE_FULL_MESSAGE,
  APP_DATA_LIMIT_BYTES,
} from '../src/services/storageMonitor';

const mockNative = Native as jest.Mocked<typeof Native>;
const b64url = (u: Uint8Array) =>
  Buffer.from(u)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

// Throw-away owner key for tests (the real one lives in tools/keys).
const owner = nacl.sign.keyPair.fromSeed(new Uint8Array(32).fill(7));
const PUB = b64url(owner.publicKey);
const sign = (req: string) =>
  `KC1-${req.replace(/-/g, '')}-${b64url(
    nacl.sign.detached(Buffer.from(`KC1|${req}`), owner.secretKey),
  )}`;

const PHONE_A = '1A2B-3C4D-5E6F-7A8B';
const PHONE_B = '9F8E-7D6C-5B4A-3928';

jest.mock('../src/config/activationKey', () => {
  const n = require('tweetnacl');
  const kp = n.sign.keyPair.fromSeed(new Uint8Array(32).fill(7));
  return {
    ACTIVATION_PUBLIC_KEY: Buffer.from(kp.publicKey)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, ''),
  };
});

describe('activation code verification', () => {
  test('valid on its own device', () => {
    expect(verifyActivationCode(sign(PHONE_A), PHONE_A, PUB)).toBe('valid');
  });
  test('copied to another device -> other-device', () => {
    expect(verifyActivationCode(sign(PHONE_A), PHONE_B, PUB)).toBe(
      'other-device',
    );
  });
  test('tampered request code / signature -> invalid', () => {
    const code = sign(PHONE_A);
    const swapped = code.replace(
      PHONE_A.replace(/-/g, ''),
      PHONE_B.replace(/-/g, ''),
    );
    expect(verifyActivationCode(swapped, PHONE_B, PUB)).toBe('invalid');
    const badSig = code.slice(0, -2) + (code.endsWith('AA') ? 'BA' : 'AA');
    expect(verifyActivationCode(badSig, PHONE_A, PUB)).toBe('invalid');
    expect(verifyActivationCode('hello', PHONE_A, PUB)).toBe('invalid');
  });
  test('code signed by a different key -> invalid', () => {
    const other = nacl.sign.keyPair();
    const forged = `KC1-${PHONE_A.replace(/-/g, '')}-${b64url(
      nacl.sign.detached(Buffer.from(`KC1|${PHONE_A}`), other.secretKey),
    )}`;
    expect(verifyActivationCode(forged, PHONE_A, PUB)).toBe('invalid');
  });
  test('whitespace/newlines from pasting are tolerated', () => {
    const code = sign(PHONE_A);
    expect(
      verifyActivationCode(
        `${code.slice(0, 30)}\n ${code.slice(30)} `,
        PHONE_A,
        PUB,
      ),
    ).toBe('valid');
  });
});

describe('launch verification', () => {
  const binding = (
    over: Partial<Awaited<ReturnType<typeof Native.getDeviceBinding>>>,
  ) =>
    mockNative.getDeviceBinding.mockResolvedValueOnce({
      requestCode: PHONE_A,
      recordState: 'UNREGISTERED',
      activationCode: '',
      storedRequestCode: '',
      ...over,
    });

  test('first launch -> unregistered with request code (billing blocked)', async () => {
    binding({});
    expect(await checkRegistration()).toEqual({
      state: 'unregistered',
      requestCode: PHONE_A,
    });
  });
  test('activated on this device -> ok', async () => {
    binding({
      recordState: 'ACTIVATED',
      activationCode: sign(PHONE_A),
      storedRequestCode: PHONE_A,
    });
    expect(await checkRegistration()).toEqual({ state: 'ok' });
  });
  test('data copied from another phone -> foreign', async () => {
    binding({
      requestCode: PHONE_B,
      recordState: 'ACTIVATED',
      activationCode: sign(PHONE_A),
      storedRequestCode: PHONE_A,
    });
    expect((await checkRegistration()).state).toBe('foreign');
    binding({ requestCode: PHONE_B, recordState: 'UNREADABLE' });
    expect((await checkRegistration()).state).toBe('foreign');
    binding({ requestCode: PHONE_B, recordState: 'DEVICE_CHANGED' });
    expect((await checkRegistration()).state).toBe('foreign');
  });
  test('native failure -> error (billing still blocked)', async () => {
    mockNative.getDeviceBinding.mockRejectedValueOnce(
      new Error('keystore broken'),
    );
    expect(await checkRegistration()).toEqual({
      state: 'error',
      message: 'keystore broken',
    });
  });
  test('activate stores only a valid code for this device', async () => {
    expect(await activate(sign(PHONE_B), PHONE_A)).toBe('other-device');
    expect(mockNative.saveActivation).not.toHaveBeenCalled();
    expect(await activate(sign(PHONE_A), PHONE_A)).toBe('valid');
    expect(mockNative.saveActivation).toHaveBeenCalledWith(
      sign(PHONE_A),
      PHONE_A,
    );
  });
});

describe('storage monitoring', () => {
  const MB = 1024 * 1024;
  const GB = 1024 * MB;
  test('critical thresholds', () => {
    expect(isCritical(150 * MB, 128 * GB)).toBe(true);
    expect(isCritical(500 * MB, 128 * GB)).toBe(false);
    // small phones: limit is 2% of total when that is below 200 MB (4 GB -> ~82 MB)
    expect(isCritical(150 * MB, 4 * GB)).toBe(false);
    expect(isCritical(60 * MB, 4 * GB)).toBe(true);
  });
  test('warning text is exact', () => {
    expect(STORAGE_FULL_MESSAGE).toBe(
      'Storage Space Full! Please export your sales records to Excel and then clear the stored billing data to free up space.',
    );
  });
  test('checkStorage: phone almost full -> critical (phone-full)', async () => {
    mockNative.getStorageInfo.mockResolvedValueOnce({
      freeBytes: 50 * MB,
      totalBytes: 64 * GB,
    });
    mockNative.dbGetInfo.mockResolvedValueOnce({
      sizeBytes: 2 * MB,
      billCount: 900,
    });
    expect(await checkStorage()).toMatchObject({
      freeBytes: 50 * MB,
      appDataBytes: 2 * MB,
      billCount: 900,
      critical: true,
      reason: 'phone-full',
    });
  });
  test('checkStorage: app billing data reached its limit -> critical (app-data-full)', async () => {
    mockNative.getStorageInfo.mockResolvedValueOnce({
      freeBytes: 20 * GB,
      totalBytes: 64 * GB,
    });
    mockNative.dbGetInfo.mockResolvedValueOnce({
      sizeBytes: APP_DATA_LIMIT_BYTES,
      billCount: 150000,
    });
    expect(await checkStorage()).toMatchObject({
      critical: true,
      reason: 'app-data-full',
      appDataUsage: 1,
    });
  });
  test('checkStorage: plenty of space -> not critical', async () => {
    mockNative.getStorageInfo.mockResolvedValueOnce({
      freeBytes: 20 * GB,
      totalBytes: 64 * GB,
    });
    mockNative.dbGetInfo.mockResolvedValueOnce({
      sizeBytes: 5 * MB,
      billCount: 4000,
    });
    expect(await checkStorage()).toMatchObject({
      critical: false,
      reason: null,
    });
    mockNative.getStorageInfo.mockRejectedValueOnce(new Error('x'));
    expect(await checkStorage()).toBeNull();
  });
  test('cancel snoozes the automatic warning', () => {
    const now = 1_000_000;
    expect(isSnoozed(now)).toBe(false);
    snoozeWarning(now);
    expect(isSnoozed(now + 60_000)).toBe(true);
    expect(isSnoozed(now + 16 * 60_000)).toBe(false);
  });
});
