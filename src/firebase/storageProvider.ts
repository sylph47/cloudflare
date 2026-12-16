/**
 * Storage Provider Abstraction
 */

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: any;
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const message = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: message,
    authInfo: {},
    operationType,
    path
  };
  console.error('[FirestoreProvider Error]: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface StorageProvider {
  name: string;
  saveState(state: any): Promise<boolean>;
  loadState(): Promise<any | null>;
  
  saveItem(collectionName: string, id: string, data: any): Promise<boolean>;
  getItem(collectionName: string, id: string): Promise<any | null>;
  deleteItem(collectionName: string, id: string): Promise<boolean>;
  listCollection(collectionName: string): Promise<any[]>;
}

export class LocalStorageProvider implements StorageProvider {
  public name = "LocalStorage";

  async saveState(state: any): Promise<boolean> {
    try {
      localStorage.setItem("bracket_champ_state", JSON.stringify(state));
      return true;
    } catch (e) {
      console.error("[LocalStorageProvider] Failed to save state:", e);
      return false;
    }
  }

  async loadState(): Promise<any | null> {
    try {
      const saved = localStorage.getItem("bracket_champ_state");
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.error("[LocalStorageProvider] Failed to load state:", e);
    }
    return null;
  }

  async saveItem(collectionName: string, id: string, data: any): Promise<boolean> {
    try {
      const key = `bc_col_${collectionName}`;
      const existing = localStorage.getItem(key);
      const items = existing ? JSON.parse(existing) : {};
      items[id] = { ...data, updatedAt: new Date().toISOString() };
      localStorage.setItem(key, JSON.stringify(items));
      return true;
    } catch (e) {
      console.error(`[LocalStorageProvider] Failed to save item to ${collectionName}:`, e);
      return false;
    }
  }

  async getItem(collectionName: string, id: string): Promise<any | null> {
    try {
      const key = `bc_col_${collectionName}`;
      const existing = localStorage.getItem(key);
      if (existing) {
        const items = JSON.parse(existing);
        return items[id] || null;
      }
    } catch (e) {
      console.error(`[LocalStorageProvider] Failed to get item from ${collectionName}:`, e);
    }
    return null;
  }

  async deleteItem(collectionName: string, id: string): Promise<boolean> {
    try {
      const key = `bc_col_${collectionName}`;
      const existing = localStorage.getItem(key);
      if (existing) {
        const items = JSON.parse(existing);
        if (items[id]) {
          delete items[id];
          localStorage.setItem(key, JSON.stringify(items));
          return true;
        }
      }
    } catch (e) {
      console.error(`[LocalStorageProvider] Failed to delete item from ${collectionName}:`, e);
    }
    return false;
  }

  async listCollection(collectionName: string): Promise<any[]> {
    try {
      const key = `bc_col_${collectionName}`;
      const existing = localStorage.getItem(key);
      if (existing) {
        const items = JSON.parse(existing);
        return Object.values(items);
      }
    } catch (e) {
      console.error(`[LocalStorageProvider] Failed to list collection ${collectionName}:`, e);
    }
    return [];
  }
}

export class FirestoreProvider extends LocalStorageProvider {
  public override name = "FirestoreStub";
}

let activeProviderOverride: StorageProvider | null = null;

export const getActiveStorageProvider = (): StorageProvider => {
  if (activeProviderOverride) {
    return activeProviderOverride;
  }
  return new LocalStorageProvider();
};

export const setActiveStorageProvider = (provider: StorageProvider | null): void => {
  activeProviderOverride = provider;
};

export async function validateFirestoreConnection(): Promise<boolean> {
  return false;
}
