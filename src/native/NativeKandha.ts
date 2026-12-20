/**
 * Codegen spec for the app's own native TurboModule
 * (android/app/src/main/java/com/kandhacovering/KandhaNativeModule.kt).
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export type StorageInfo = {
  /** bytes available to the app on the internal data partition */
  freeBytes: number;
  totalBytes: number;
};

export type SavedDocument = {
  /** content:// URI returned by the Storage Access Framework */
  uri: string;
  displayName: string;
  /** human readable location, e.g. "Internal storage/Download/x.xlsx" */
  location: string;
  /** size reported by the provider after writing, -1 if unknown */
  sizeBytes: number;
  /** bytes the app wrote */
  writtenBytes: number;
};

export type DeviceBinding = {
  /** one-way hash of this device's app-scoped identity; safe to show/share */
  requestCode: string;
  /** UNREGISTERED | ACTIVATED | UNREADABLE | DEVICE_CHANGED */
  recordState: string;
  /** stored activation code ('' when none) */
  activationCode: string;
  /** request code the stored record was created for ('' when none) */
  storedRequestCode: string;
};

export type DatabaseInfo = {
  /** size of the bills database on disk */
  sizeBytes: number;
  billCount: number;
};

export interface Spec extends TurboModule {
  getStorageInfo(): Promise<StorageInfo>;
  saveDocument(
    fileName: string,
    mimeType: string,
    base64Data: string,
  ): Promise<SavedDocument>;
  getDocumentSize(uri: string): Promise<number>;
  openDocument(uri: string, mimeType: string): Promise<boolean>;
  shareDocument(uri: string, mimeType: string): Promise<boolean>;
  getDeviceBinding(): Promise<DeviceBinding>;
  saveActivation(activationCode: string, requestCode: string): Promise<boolean>;
  resetRegistration(): Promise<boolean>;
  /** JSON array of all stored bills, newest first */
  dbLoadBills(): Promise<string>;
  dbInsertBill(billJson: string): Promise<boolean>;
  /** returns number of rows deleted */
  dbDeleteBills(idsJson: string): Promise<number>;
  dbMarkExported(idsJson: string, exportedAt: number): Promise<number>;
  dbGetInfo(): Promise<DatabaseInfo>;
  getPreference(key: string): Promise<string | null>;
  setPreference(key: string, value: string): Promise<boolean>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('KandhaNative');
