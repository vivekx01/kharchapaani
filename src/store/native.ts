import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface StoredRecord {
  collection: string;
  id: string;
  json: string;
}

export interface QueuedSms {
  id: number;
  text: string;
  at: number;
}

export interface KharchaNativePlugin {
  /** Reads every stored record. */
  load(): Promise<{ records: StoredRecord[] }>;
  /** Writes and deletes records in a single transaction. */
  apply(changes: { puts: StoredRecord[]; deletes: Omit<StoredRecord, 'json'>[] }): Promise<void>;
  smsStatus(): Promise<{ enabled: boolean }>;
  /** Turning capture on asks for the SMS permission if needed. */
  setSmsEnabled(options: { enabled: boolean }): Promise<{ enabled: boolean }>;
  /** Bank messages received since the last acknowledgement. */
  queuedSms(): Promise<{ messages: QueuedSms[] }>;
  acknowledgeSms(options: { ids: number[] }): Promise<void>;
  /** Bank messages already in the inbox. Asks for permission to read SMS. */
  readInbox(options: { since: number }): Promise<{ granted: boolean; messages: QueuedSms[] }>;
  /** Asks GitHub for the newest released version, such as "0.2.0". The app's only use of the internet. */
  latestVersion(): Promise<{ version: string }>;
  /** Saves a base64 PNG to the gallery. Android 9 and older cannot, without another permission. */
  savePicture(options: { name: string; data: string }): Promise<{ saved: boolean }>;
  addListener(event: 'smsQueued', listener: () => void): Promise<PluginListenerHandle>;
}

export const isNative = Capacitor.isNativePlatform();
export const Native = registerPlugin<KharchaNativePlugin>('KharchaNative');
