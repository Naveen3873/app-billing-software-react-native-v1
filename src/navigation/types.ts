import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { ExportSuccess } from '../services/exportService';

export type RootStackParamList = {
  Home: undefined;
  NewBill: undefined;
  DailySales: { dateKey?: string } | undefined;
  PreviousBills: undefined;
  ExcelExport: { fromStorageWarning?: boolean } | undefined;
  StorageWarning: {
    reason: 'phone-full' | 'app-data-full' | 'save-failed' | 'export-failed';
    freeBytes?: number;
  };
  ExportConfirmation: { outcome: ExportSuccess };
  DeviceRegistration: undefined;
};

export type ScreenProps<T extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, T>;
