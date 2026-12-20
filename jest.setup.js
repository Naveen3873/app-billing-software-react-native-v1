/* eslint-env jest */
/* Mock of the app's own TurboModule so services can be tested in Node. */
jest.mock('./src/native/NativeKandha', () => {
  const prefs = {};
  return {
    __esModule: true,
    default: {
      getStorageInfo: jest.fn(async () => ({ freeBytes: 8 * 1024 ** 3, totalBytes: 64 * 1024 ** 3 })),
      saveDocument: jest.fn(),
      getDocumentSize: jest.fn(),
      openDocument: jest.fn(async () => true),
      shareDocument: jest.fn(async () => true),
      getDeviceBinding: jest.fn(),
      saveActivation: jest.fn(async () => true),
      resetRegistration: jest.fn(async () => true),
      dbLoadBills: jest.fn(async () => '[]'),
      dbInsertBill: jest.fn(async () => true),
      dbDeleteBills: jest.fn(async () => 0),
      dbMarkExported: jest.fn(async () => 0),
      dbGetInfo: jest.fn(async () => ({ sizeBytes: 0, billCount: 0 })),
      getPreference: jest.fn(async k => (k in prefs ? prefs[k] : null)),
      setPreference: jest.fn(async (k, v) => {
        prefs[k] = v;
        return true;
      }),
    },
  };
});
