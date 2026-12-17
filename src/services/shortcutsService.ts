import { MMKV } from 'react-native-mmkv';
import { EventEmitter } from 'events';
import { z } from 'zod';
import {
  Shortcut,
  ShortcutTrigger,
  ShortcutAction,
  ShortcutTriggerType,
  ShortcutActionType,
} from '../utils/shortcut';
import { ShortcutParamsSchema } from './inputSanitizationService';

const STORAGE_KEY = 'shortcuts_v2';
const STORAGE_VERSION_KEY = 'shortcuts_version';
const CURRENT_VERSION = 2;

interface ShortcutEventMap {
  change: (shortcuts: Shortcut[]) => void;
  create: (shortcut: Shortcut) => void;
  update: (shortcut: Shortcut) => void;
  delete: (id: string) => void;
  reorder: (shortcuts: Shortcut[]) => void;
}

type ShortcutEventName = keyof ShortcutEventMap;

class ShortcutsService extends EventEmitter<ShortcutEventMap> {
  private storage: MMKV;
  private cache: Shortcut[] | null = null;

  constructor() {
    super();
    this.storage = new MMKV({ id: 'shortcuts-storage' });
    this.migrateIfNeeded();
    this.loadCache();
  }

  private migrateIfNeeded(): void {
    const storedVersion = this.storage.getNumber(STORAGE_VERSION_KEY) ?? 0;

    if (storedVersion === CURRENT_VERSION) {
      return;
    }

    if (storedVersion === 0) {
      this.migrateFromV1();
    } else if (storedVersion === 1) {
      this.migrateFromV1ToV2();
    }

    this.storage.set(STORAGE_VERSION_KEY, CURRENT_VERSION);
  }

  private migrateFromV1(): void {
    const oldKey = 'shortcuts';
    const oldData = this.storage.getString(oldKey);

    if (oldData) {
      try {
        const parsed = JSON.parse(oldData);
        const migrated = this.migrateShortcutsArray(parsed);
        this.storage.set(STORAGE_KEY, JSON.stringify(migrated));
        this.storage.delete(oldKey);
      } catch (error) {
        console.error('[ShortcutsService] Migration from v1 failed:', error);
        this.storage.delete(oldKey);
      }
    }
  }

  private migrateFromV1ToV2(): void {
    const data = this.storage.getString(STORAGE_KEY);
    if (data) {
      try {
        const parsed = JSON.parse(data);
        const migrated = this.migrateShortcutsArray(parsed);
        this.storage.set(STORAGE_KEY, JSON.stringify(migrated));
      } catch (error) {
        console.error('[ShortcutsService] Migration from v1 to v2 failed:', error);
      }
    }
  }

  private migrateShortcutsArray(shortcuts: unknown[]): Shortcut[] {
    return shortcuts.map((s: unknown) => {
      const shortcut = s as Record<string, unknown>;
      return {
        id: (shortcut.id as string) ?? crypto.randomUUID(),
        name: (shortcut.name as string) ?? 'Unnamed Shortcut',
        description: (shortcut.description as string) ?? '',
        trigger: this.migrateTrigger(shortcut.trigger as Record<string, unknown>),
        actions: this.migrateActions(shortcut.actions as unknown[]),
        enabled: shortcut.enabled as boolean ?? true,
        createdAt: (shortcut.createdAt as number) ?? Date.now(),
        updatedAt: (shortcut.updatedAt as number) ?? Date.now(),
        order: (shortcut.order as number) ?? 0,
      };
    });
  }

  private migrateTrigger(trigger: Record<string, unknown>): ShortcutTrigger {
    const type = (trigger.type as ShortcutTriggerType) ?? 'gesture';
    const baseTrigger = {
      type,
      config: trigger.config as Record<string, unknown> ?? {},
    };

    switch (type) {
      case 'gesture':
        return {
          ...baseTrigger,
          config: {
            gestureType: (trigger.config?.gestureType as string) ?? 'double_tap',
            ...baseTrigger.config,
          },
        } as ShortcutTrigger;
      case 'voice':
        return {
          ...baseTrigger,
          config: {
            phrase: (trigger.config?.phrase as string) ?? '',
            language: (trigger.config?.language as string) ?? 'en-US',
            ...baseTrigger.config,
          },
        } as ShortcutTrigger;
      case 'shortcut':
        return {
          ...baseTrigger,
          config: {
            keyCombination: (trigger.config?.keyCombination as string) ?? '',
            ...baseTrigger.config,
          },
        } as ShortcutTrigger;
      case 'schedule':
        return {
          ...baseTrigger,
          config: {
            cronExpression: (trigger.config?.cronExpression as string) ?? '',
            timezone: (trigger.config?.timezone as string) ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
            ...baseTrigger.config,
          },
        } as ShortcutTrigger;
      case 'location':
        return {
          ...baseTrigger,
          config: {
            latitude: (trigger.config?.latitude as number) ?? 0,
            longitude: (trigger.config?.longitude as number) ?? 0,
            radius: (trigger.config?.radius as number) ?? 100,
            eventType: (trigger.config?.eventType as 'enter' | 'exit') ?? 'enter',
            ...baseTrigger.config,
          },
        } as ShortcutTrigger;
      case 'nfc':
        return {
          ...baseTrigger,
          config: {
            tagId: (trigger.config?.tagId as string) ?? '',
            ...baseTrigger.config,
          },
        } as ShortcutTrigger;
      default:
        return baseTrigger as ShortcutTrigger;
    }
  }

  private migrateActions(actions: unknown[]): ShortcutAction[] {
    return actions.map((a: unknown) => {
      const action = a as Record<string, unknown>;
      const type = (action.type as ShortcutActionType) ?? 'open_app';
      const baseAction = {
        id: (action.id as string) ?? crypto.randomUUID(),
        type,
        config: action.config as Record<string, unknown> ?? {},
        order: (action.order as number) ?? 0,
        delay: (action.delay as number) ?? 0,
        continueOnError: (action.continueOnError as boolean) ?? false,
      };

      switch (type) {
        case 'open_app':
          return {
            ...baseAction,
            config: {
              packageName: (action.config?.packageName as string) ?? '',
              action: (action.config?.action as string) ?? 'MAIN',
              ...baseAction.config,
            },
          } as ShortcutAction;
        case 'toggle_setting':
          return {
            ...baseAction,
            config: {
              setting: (action.config?.setting as string) ?? '',
              value: action.config?.value ?? true,
              ...baseAction.config,
            },
          } as ShortcutAction;
        case 'send_notification':
          return {
            ...baseAction,
            config: {
              title: (action.config?.title as string) ?? '',
              body: (action.config?.body as string) ?? '',
              ...baseAction.config,
            },
          } as ShortcutAction;
        case 'run_script':
          return {
            ...baseAction,
            config: {
              script: (action.config?.script as string) ?? '',
              language: (action.config?.language as 'javascript' | 'typescript') ?? 'javascript',
              ...baseAction.config,
            },
          } as ShortcutAction;
        case 'http_request':
          return {
            ...baseAction,
            config: {
              url: (action.config?.url as string) ?? '',
              method: (action.config?.method as 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH') ?? 'GET',
              headers: (action.config?.headers as Record<string, string>) ?? {},
              body: (action.config?.body as string) ?? '',
              ...baseAction.config,
            },
          } as ShortcutAction;
        case 'control_media':
          return {
            ...baseAction,
            config: {
              action: (action.config?.action as 'play' | 'pause' | 'next' | 'previous' | 'stop') ?? 'play',
              ...baseAction.config,
            },
          } as ShortcutAction;
        case 'vibrate':
          return {
            ...baseAction,
            config: {
              pattern: (action.config?.pattern as number[]) ?? [100, 50, 100],
              ...baseAction.config,
            },
          } as ShortcutAction;
        default:
          return baseAction as ShortcutAction;
      }
    });
  }

  private loadCache(): void {
    const data = this.storage.getString(STORAGE_KEY);
    if (data) {
      try {
        this.cache = JSON.parse(data) as Shortcut[];
        this.cache.sort((a, b) => a.order - b.order);
      } catch (error) {
        console.error('[ShortcutsService] Failed to parse cached shortcuts:', error);
        this.cache = [];
      }
    } else {
      this.cache = [];
    }
  }

  private persistCache(): void {
    if (this.cache !== null) {
      this.storage.set(STORAGE_KEY, JSON.stringify(this.cache));
    }
  }

  private emitChange(): void {
    if (this.cache !== null) {
      this.emit('change', [...this.cache]);
    }
  }

  private validateShortcut(shortcut: Partial<Shortcut>): Shortcut {
    const validated = ShortcutParamsSchema.parse(shortcut);
    return validated as Shortcut;
  }

  getAll(): Shortcut[] {
    if (this.cache === null) {
      this.loadCache();
    }
    return this.cache ? [...this.cache] : [];
  }

  getById(id: string): Shortcut | undefined {
    if (this.cache === null) {
      this.loadCache();
    }
    return this.cache?.find((s) => s.id === id);
  }

  create(input: Omit<Shortcut, 'id' | 'createdAt' | 'updatedAt' | 'order'>): Shortcut {
    if (this.cache === null) {
      this.loadCache();
    }

    const now = Date.now();
    const maxOrder = this.cache?.reduce((max, s) => Math.max(max, s.order), -1) ?? -1;

    const newShortcut: Shortcut = {
      ...input,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
      order: maxOrder + 1,
    };

    this.validateShortcut(newShortcut);

    this.cache!.push(newShortcut);
    this.persistCache();
    this.emit('create', newShortcut);
    this.emitChange();

    return newShortcut;
  }

  update(id: string, updates: Partial<Omit<Shortcut, 'id' | 'createdAt'>>): Shortcut | null {
    if (this.cache === null) {
      this.loadCache();
    }

    const index = this.cache!.findIndex((s) => s.id === id);
    if (index === -1) {
      return null;
    }

    const updatedShortcut: Shortcut = {
      ...this.cache![index],
      ...updates,
      id,
      updatedAt: Date.now(),
    };

    this.validateShortcut(updatedShortcut);

    this.cache![index] = updatedShortcut;
    this.persistCache();
    this.emit('update', updatedShortcut);
    this.emitChange();

    return updatedShortcut;
  }

  delete(id: string): boolean {
    if (this.cache === null) {
      this.loadCache();
    }

    const index = this.cache!.findIndex((s) => s.id === id);
    if (index === -1) {
      return false;
    }

    this.cache!.splice(index, 1);
    this.persistCache();
    this.emit('delete', id);
    this.emitChange();

    return true;
  }

  reorder(shortcutIds: string[]): Shortcut[] {
    if (this.cache === null) {
      this.loadCache();
    }

    const idToIndex = new Map(shortcutIds.map((id, index) => [id, index]));
    const reordered = [...this.cache!].sort((a, b) => {
      const aIndex = idToIndex.get(a.id) ?? Number.MAX_SAFE_INTEGER;
      const bIndex = idToIndex.get(b.id) ?? Number.MAX_SAFE_INTEGER;
      return aIndex - bIndex;
    });

    reordered.forEach((shortcut, index) => {
      shortcut.order = index;
      shortcut.updatedAt = Date.now();
    });

    this.cache = reordered;
    this.persistCache();
    this.emit('reorder', [...this.cache]);
    this.emitChange();

    return [...this.cache];
  }

  moveToPosition(id: string, newIndex: number): Shortcut[] {
    if (this.cache === null) {
      this.loadCache();
    }

    const currentIndex = this.cache!.findIndex((s) => s.id === id);
    if (currentIndex === -1) {
      return this.getAll();
    }

    const clampedIndex = Math.max(0, Math.min(newIndex, this.cache!.length - 1));
    if (currentIndex === clampedIndex) {
      return this.getAll();
    }

    const [removed] = this.cache!.splice(currentIndex, 1);
    this.cache!.splice(clampedIndex, 0, removed);

    this.cache!.forEach((shortcut, index) => {
      shortcut.order = index;
      shortcut.updatedAt = Date.now();
    });

    this.persistCache();
    this.emit('reorder', [...this.cache]);
    this.emitChange();

    return [...this.cache];
  }

  toggleEnabled(id: string): Shortcut | null {
    const shortcut = this.getById(id);
    if (!shortcut) {
      return null;
    }
    return this.update(id, { enabled: !shortcut.enabled });
  }

  duplicate(id: string): Shortcut | null {
    const shortcut = this.getById(id);
    if (!shortcut) {
      return null;
    }

    const { id: _, createdAt, updatedAt, order, ...rest } = shortcut;
    return this.create({
      ...rest,
      name: `${shortcut.name} (Copy)`,
    });
  }

  clearAll(): void {
    if (this.cache === null) {
      this.loadCache();
    }

    const ids = this.cache!.map((s) => s.id);
    this.cache = [];
    this.persistCache();

    ids.forEach((id) => this.emit('delete', id));
    this.emitChange();
  }

  getEnabledShortcuts(): Shortcut[] {
    return this.getAll().filter((s) => s.enabled);
  }

  getShortcutsByTriggerType(type: ShortcutTriggerType): Shortcut[] {
    return this.getAll().filter((s) => s.trigger.type === type);
  }

  searchShortcuts(query: string): Shortcut[] {
    const lowerQuery = query.toLowerCase();
    return this.getAll().filter(
      (s) =>
        s.name.toLowerCase().includes(lowerQuery) ||
        s.description.toLowerCase().includes(lowerQuery)
    );
  }

  exportShortcuts(): string {
    return JSON.stringify(this.getAll(), null, 2);
  }

  importShortcuts(json: string, overwrite = false): { imported: number; skipped: number; errors: string[] } {
    if (this.cache === null) {
      this.loadCache();
    }

    let parsed: Shortcut[];
    try {
      parsed = JSON.parse(json) as Shortcut[];
    } catch (error) {
      return { imported: 0, skipped: 0, errors: ['Invalid JSON format'] };
    }

    if (!Array.isArray(parsed)) {
      return { imported: 0, skipped: 0, errors: ['Expected array of shortcuts'] };
    }

    const existingIds = new Set(this.cache!.map((s) => s.id));
    let imported = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (const shortcut of parsed) {
      try {
        this.validateShortcut(shortcut);

        if (existingIds.has(shortcut.id)) {
          if (overwrite) {
            const index = this.cache!.findIndex((s) => s.id === shortcut.id);
            if (index !== -1) {
              this.cache![index] = { ...shortcut, updatedAt: Date.now() };
              this.emit('update', this.cache![index]);
              imported++;
            }
          } else {
            skipped++;
          }
        } else {
          const newShortcut = {
            ...shortcut,
            id: crypto.randomUUID(),
            createdAt: Date.now(),
            updatedAt: Date.now(),
            order: (this.cache!.reduce((max, s) => Math.max(max, s.order), -1) + 1) + imported,
          };
          this.cache!.push(newShortcut);
          this.emit('create', newShortcut);
          imported++;
        }
      } catch (error) {
        errors.push(`Shortcut "${shortcut.name ?? 'unknown'}": ${error instanceof Error ? error.message : 'Validation failed'}`);
      }
    }

    if (imported > 0 || (overwrite && skipped > 0)) {
      this.persistCache();
      this.emitChange();
    }

    return { imported, skipped, errors };
  }

  on<K extends ShortcutEventName>(event: K, listener: ShortcutEventMap[K]): this {
    return super.on(event, listener);
  }

  off<K extends ShortcutEventName>(event: K, listener: ShortcutEvent