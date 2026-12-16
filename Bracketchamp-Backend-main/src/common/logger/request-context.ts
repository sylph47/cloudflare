import { AsyncLocalStorage } from 'async_hooks';

export interface RequestContextStore {
  correlationId: string;
  userId?: string;
}

export class RequestContext {
  private static storage = new AsyncLocalStorage<RequestContextStore>();

  static run(store: RequestContextStore, callback: () => void) {
    this.storage.run(store, callback);
  }

  static get(): RequestContextStore | undefined {
    return this.storage.getStore();
  }

  static getCorrelationId(): string | undefined {
    return this.get()?.correlationId;
  }

  static getUserId(): string | undefined {
    return this.get()?.userId;
  }
}
