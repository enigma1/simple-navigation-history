import { createCache } from './cache';
import * as vscode from 'vscode';

const configCache = createCache<ReturnType<typeof getConfig>>();

export const getConfig = (): {
  maxItems: number;
} => {
  const cached = configCache.get();
  if (cached) return cached;

  const maxItems =
    vscode.workspace
      .getConfiguration('simpleNavigationHistory')
      .get<number>('maxItems') ?? 30;
  const config = {
    maxItems,
  };
  configCache.set(config);
  return config;
};

export const clearConfigCache = () => configCache.clear();
