import { Share } from 'react-native';
import { MMKV } from 'react-native-mmkv';
import { ShortcutParams, ShortcutParamsSchema } from '../types/shortcut';
import { telemetry } from './telemetry';

const storage = new MMKV({ id: 'shortcuts' });
const SHORTCUTS_KEY = 'user_shortcuts';
const CURRENT_VERSION = 2;

export interface ImportResult {
  imported: number;
  skipped: number;
  errors: string[];
}

export interface ExportData {
  version: number;
  timestamp: number;
  shortcuts: ShortcutParams[];
}

function validateShortcutParams(obj: unknown): obj is ShortcutParams {
  if (!obj || typeof obj !== 'object') return false;
  const o = obj as Record<string, unknown>;
  
  if (typeof o.id !== 'string' || !o.id) return false;
  if (typeof o.name !== 'string' || !o.name) return false;
  if (typeof o.icon !== 'string' || !o.icon) return false;
  if (typeof o.color !== 'string' || !o.color) return false;
  if (typeof o.action !== 'object' || !o.action) return false;
  if (typeof o.action.type !== 'string' || !o.action.type) return false;
  if (typeof o.order !== 'number') return false;
  if (typeof o.enabled !== 'boolean') return false;
  if (typeof o.createdAt !== 'number') return false;
  if (typeof o.updatedAt !== 'number') return false;
  
  const action = o.action as Record<string, unknown>;
  if (action.type === 'deep_link' && typeof action.uri !== 'string') return false;
  if (action.type === 'intent' && (typeof action.packageName !== 'string' || typeof action.action !== 'string')) return false;
  if (action.type === 'shortcut' && typeof action.shortcutId !== 'string') return false;
  
  return true;
}

function migrateShortcuts(shortcuts: unknown[], fromVersion: number): ShortcutParams[] {
  if (fromVersion >= CURRENT_VERSION) {
    return shortcuts.filter(validateShortcutParams);
  }

  const migrated: ShortcutParams[] = [];
  
  for (const item of shortcuts) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    
    if (fromVersion === 1) {
      if (!obj.id && obj.name) {
        obj.id = `shortcut_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      }
      if (!obj.order && typeof obj.order !== 'number') {
        obj.order = 0;
      }
      if (!obj.enabled && typeof obj.enabled !== 'boolean') {
        obj.enabled = true;
      }
      if (!obj.createdAt) {
        obj.createdAt = Date.now();
      }
      if (!obj.updatedAt) {
        obj.updatedAt = Date.now();
      }
      if (obj.action && typeof obj.action === 'object') {
        const action = obj.action as Record<string, unknown>;
        if (action.type === 'app' && action.packageName) {
          action.type = 'intent';
          action.action = 'android.intent.action.MAIN';
        }
      }
    }
    
    if (validateShortcutParams(obj)) {
      migrated.push(obj);
    }
  }
  
  return migrated;
}

export async function exportShortcuts(): Promise<string> {
  try {
    const stored = storage.getString(SHORTCUTS_KEY);
    const shortcuts: ShortcutParams[] = stored ? JSON.parse(stored) : [];
    
    const exportData: ExportData = {
      version: CURRENT_VERSION,
      timestamp: Date.now(),
      shortcuts,
    };
    
    const json = JSON.stringify(exportData, null, 2);
    
    telemetry.track('shortcuts_exported', { count: shortcuts.length });
    
    return json;
  } catch (error) {
    telemetry.track('shortcuts_export_failed', { error: String(error) });
    throw new Error(`Export failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

export async function shareShortcuts(): Promise<void> {
  const json = await exportShortcuts();
  const filename = `shortcuts_backup_${new Date().toISOString().split('T')[0]}.json`;
  
  await Share.share({
    title: 'Export Shortcuts',
    message: 'Shortcuts backup file',
    url: `data:application/json;base64,${Buffer.from(json).toString('base64')}`,
    subject: filename,
  });
}

export async function importShortcuts(json: string, mode: 'replace' | 'merge' = 'merge'): Promise<ImportResult> {
  const result: ImportResult = { imported: 0, skipped: 0, errors: [] };
  
  try {
    const parsed = JSON.parse(json);
    
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Invalid JSON structure');
    }
    
    if (!Array.isArray(parsed.shortcuts)) {
      throw new Error('Missing or invalid shortcuts array');
    }
    
    const version = typeof parsed.version === 'number' ? parsed.version : 1;
    const migratedShortcuts = migrateShortcuts(parsed.shortcuts, version);
    
    const existingStored = storage.getString(SHORTCUTS_KEY);
    const existingShortcuts: ShortcutParams[] = existingStored ? JSON.parse(existingStored) : [];
    const existingIds = new Set(existingShortcuts.map(s => s.id));
    
    let finalShortcuts: ShortcutParams[];
    
    if (mode === 'replace') {
      finalShortcuts = migratedShortcuts;
      result.imported = migratedShortcuts.length;
    } else {
      finalShortcuts = [...existingShortcuts];
      for (const shortcut of migratedShortcuts) {
        if (existingIds.has(shortcut.id)) {
          result.skipped++;
          result.errors.push(`Duplicate ID skipped: ${shortcut.id} (${shortcut.name})`);
        } else {
          finalShortcuts.push(shortcut);
          existingIds.add(shortcut.id);
          result.imported++;
        }
      }
    }
    
    finalShortcuts.sort((a, b) => a.order - b.order);
    storage.set(SHORTCUTS_KEY, JSON.stringify(finalShortcuts));
    
    telemetry.track('shortcuts_imported', { 
      imported: result.imported, 
      skipped: result.skipped, 
      mode 
    });
    
    return result;
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    result.errors.push(errorMsg);
    telemetry.track('shortcuts_import_failed', { error: errorMsg });
    return result;
  }
}

export async function pickAndImportShortcuts(mode: 'replace' | 'merge' = 'merge'): Promise<ImportResult> {
  const result: ImportResult = { imported: 0, skipped: 0, errors: [] };
  
  try {
    const response = await fetch('file:///placeholder');
    if (!response.ok) {
      throw new Error('Document picker not available without expo-document-picker');
    }
    const json = await response.text();
    return importShortcuts(json, mode);
  } catch (error) {
    result.errors.push(`Import failed: ${error instanceof Error ? error.message : 'Document picker unavailable'}`);
    return result;
  }
}

export function getShortcuts(): ShortcutParams[] {
  const stored = storage.getString(SHORTCUTS_KEY);
  return stored ? JSON.parse(stored) : [];
}

export function saveShortcuts(shortcuts: ShortcutParams[]): void {
  storage.set(SHORTCUTS_KEY, JSON.stringify(shortcuts));
}