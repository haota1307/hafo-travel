import { AsyncLocalStorage } from 'node:async_hooks';

export const kafkaProcessContext = new AsyncLocalStorage<string>();
