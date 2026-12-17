import { Linking, Platform, NativeModules } from 'react-native';
import { telemetryService } from './telemetryService';
import { MMKV } from 'react-native-mmkv';

export interface Shortcut {
  id: string;
  name: string;
  actionType: 'open_url' | 'open_app' | 'run_shortcut' | 'send_intent' | 'custom';
  payload: Record<string, unknown>;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ExecutionResult {
  success: boolean;
  error?: string;
  timestamp: number;
  actionType: string;
  shortcutId: string;
}

type CustomHandler = (payload: Record<string, unknown>) => Promise<ExecutionResult>;

const { IntentLauncher } = NativeModules;

const storage = new MMKV({ id: 'shortcut-executor' });

export class ShortcutExecutor {
  private customHandlers: Map<string, CustomHandler> = new Map();
  private isInitialized = false;

  async initialize(): Promise<void> {
    if (this.isInitialized) return;
    
    try {
      const savedHandlers = storage.getString('customHandlers');
      if (savedHandlers) {
        const parsed = JSON.parse(savedHandlers) as Record<string, string>;
        for (const [key, handlerCode] of Object.entries(parsed)) {
          try {
            const handler = new Function('payload', `return (async () => { ${handlerCode} })()`) as CustomHandler;
            this.customHandlers.set(key, handler);
          } catch (e) {
            console.warn(`Failed to load custom handler ${key}:`, e);
          }
        }
      }
      this.isInitialized = true;
    } catch (error) {
      console.error('ShortcutExecutor initialization failed:', error);
      this.isInitialized = true;
    }
  }

  registerCustomHandler(name: string, handler: CustomHandler): void {
    this.customHandlers.set(name, handler);
    this.persistCustomHandlers();
  }

  unregisterCustomHandler(name: string): void {
    this.customHandlers.delete(name);
    this.persistCustomHandlers();
  }

  private persistCustomHandlers(): void {
    const handlersObj: Record<string, string> = {};
    for (const [key, handler] of this.customHandlers.entries()) {
      handlersObj[key] = handler.toString();
    }
    storage.set('customHandlers', JSON.stringify(handlersObj));
  }

  async execute(shortcut: Shortcut): Promise<ExecutionResult> {
    if (!shortcut.enabled) {
      return this.createResult(false, 'Shortcut is disabled', shortcut);
    }

    await this.initialize();

    const startTime = Date.now();
    let result: ExecutionResult;

    try {
      switch (shortcut.actionType) {
        case 'open_url':
          result = await this.handleOpenUrl(shortcut);
          break;
        case 'open_app':
          result = await this.handleOpenApp(shortcut);
          break;
        case 'run_shortcut':
          result = await this.handleRunShortcut(shortcut);
          break;
        case 'send_intent':
          result = await this.handleSendIntent(shortcut);
          break;
        case 'custom':
          result = await this.handleCustom(shortcut);
          break;
        default:
          result = this.createResult(false, `Unknown action type: ${(shortcut as any).actionType}`, shortcut);
      }
    } catch (error) {
      result = this.createResult(
        false,
        error instanceof Error ? error.message : 'Unknown execution error',
        shortcut
      );
    }

    const duration = Date.now() - startTime;
    await this.recordTelemetry(shortcut, result, duration);

    return result;
  }

  private async handleOpenUrl(shortcut: Shortcut): Promise<ExecutionResult> {
    const url = shortcut.payload.url as string;
    if (!url) {
      return this.createResult(false, 'Missing URL in payload', shortcut);
    }

    const supported = await Linking.canOpenURL(url);
    if (!supported) {
      return this.createResult(false, `Cannot open URL: ${url}`, shortcut);
    }

    await Linking.openURL(url);
    return this.createResult(true, undefined, shortcut);
  }

  private async handleOpenApp(shortcut: Shortcut): Promise<ExecutionResult> {
    const { scheme, packageName, appStoreId, playStoreId, fallbackUrl } = shortcut.payload as {
      scheme?: string;
      packageName?: string;
      appStoreId?: string;
      playStoreId?: string;
      fallbackUrl?: string;
    };

    if (Platform.OS === 'ios') {
      if (scheme) {
        const supported = await Linking.canOpenURL(`${scheme}://`);
        if (supported) {
          await Linking.openURL(`${scheme}://`);
          return this.createResult(true, undefined, shortcut);
        }
      }
      if (appStoreId) {
        const appStoreUrl = `https://apps.apple.com/app/id${appStoreId}`;
        await Linking.openURL(appStoreUrl);
        return this.createResult(true, 'Opened App Store fallback', shortcut);
      }
      if (fallbackUrl) {
        await Linking.openURL(fallbackUrl);
        return this.createResult(true, 'Opened fallback URL', shortcut);
      }
      return this.createResult(false, 'No iOS app scheme or App Store ID provided', shortcut);
    }

    if (Platform.OS === 'android') {
      if (packageName) {
        try {
          const intent = IntentLauncher?.getLaunchIntentForPackage(packageName);
          if (intent) {
            await IntentLauncher.startActivity(intent);
            return this.createResult(true, undefined, shortcut);
          }
        } catch (e) {
          console.warn('Failed to launch app via package name:', e);
        }
      }
      if (scheme) {
        const supported = await Linking.canOpenURL(`${scheme}://`);
        if (supported) {
          await Linking.openURL(`${scheme}://`);
          return this.createResult(true, undefined, shortcut);
        }
      }
      if (playStoreId) {
        const playStoreUrl = `https://play.google.com/store/apps/details?id=${playStoreId}`;
        await Linking.openURL(playStoreUrl);
        return this.createResult(true, 'Opened Play Store fallback', shortcut);
      }
      if (fallbackUrl) {
        await Linking.openURL(fallbackUrl);
        return this.createResult(true, 'Opened fallback URL', shortcut);
      }
      return this.createResult(false, 'No Android package name or Play Store ID provided', shortcut);
    }

    return this.createResult(false, `Unsupported platform: ${Platform.OS}`, shortcut);
  }

  private async handleRunShortcut(shortcut: Shortcut): Promise<ExecutionResult> {
    if (Platform.OS !== 'ios') {
      return this.createResult(false, 'run_shortcut action is only supported on iOS', shortcut);
    }

    const { name, input } = shortcut.payload as {
      name: string;
      input?: Record<string, unknown>;
    };

    if (!name) {
      return this.createResult(false, 'Missing shortcut name in payload', shortcut);
    }

    let url = `shortcuts://run-shortcut?name=${encodeURIComponent(name)}`;
    if (input) {
      const inputParam = encodeURIComponent(JSON.stringify(input));
      url += `&input=${inputParam}`;
    }

    const supported = await Linking.canOpenURL(url);
    if (!supported) {
      return this.createResult(false, 'Shortcuts app not available or cannot open URL', shortcut);
    }

    await Linking.openURL(url);
    return this.createResult(true, undefined, shortcut);
  }

  private async handleSendIntent(shortcut: Shortcut): Promise<ExecutionResult> {
    if (Platform.OS !== 'android') {
      return this.createResult(false, 'send_intent action is only supported on Android', shortcut);
    }

    if (!IntentLauncher) {
      return this.createResult(false, 'IntentLauncher native module not available', shortcut);
    }

    const {
      action,
      package: packageName,
      className,
      data,
      type,
      extras,
      flags,
    } = shortcut.payload as {
      action?: string;
      package?: string;
      className?: string;
      data?: string;
      type?: string;
      extras?: Record<string, unknown>;
      flags?: number;
    };

    try {
      const intent = IntentLauncher.createIntent(action || 'android.intent.action.VIEW');
      
      if (packageName) {
        intent.setPackage(packageName);
      }
      if (className) {
        intent.setClassName(packageName || '', className);
      }
      if (data) {
        intent.setData(data);
      }
      if (type) {
        intent.setType(type);
      }
      if (extras) {
        for (const [key, value] of Object.entries(extras)) {
          if (typeof value === 'string') {
            intent.putExtra(key, value);
          } else if (typeof value === 'number') {
            intent.putExtra(key, value);
          } else if (typeof value === 'boolean') {
            intent.putExtra(key, value);
          } else {
            intent.putExtra(key, JSON.stringify(value));
          }
        }
      }
      if (flags) {
        intent.addFlags(flags);
      }

      await IntentLauncher.startActivity(intent);
      return this.createResult(true, undefined, shortcut);
    } catch (error) {
      return this.createResult(
        false,
        error instanceof Error ? error.message : 'Failed to send intent',
        shortcut
      );
    }
  }

  private async handleCustom(shortcut: Shortcut): Promise<ExecutionResult> {
    const { handlerName } = shortcut.payload as { handlerName?: string };
    
    if (!handlerName) {
      return this.createResult(false, 'Missing handlerName in custom action payload', shortcut);
    }

    const handler = this.customHandlers.get(handlerName);
    if (!handler) {
      return this.createResult(false, `Custom handler not found: ${handlerName}`, shortcut);
    }

    try {
      const result = await handler(shortcut.payload);
      return {
        ...result,
        shortcutId: shortcut.id,
        actionType: shortcut.actionType,
        timestamp: result.timestamp || Date.now(),
      };
    } catch (error) {
      return this.createResult(
        false,
        error instanceof Error ? error.message : 'Custom handler execution failed',
        shortcut
      );
    }
  }

  private createResult(success: boolean, error: string | undefined, shortcut: Shortcut): ExecutionResult {
    return {
      success,
      error,
      timestamp: Date.now(),
      actionType: shortcut.actionType,
      shortcutId: shortcut.id,
    };
  }

  private async recordTelemetry(
    shortcut: Shortcut,
    result: ExecutionResult,
    duration: number
  ): Promise<void> {
    try {
      await telemetryService.recordEvent('shortcut_executed', {
        shortcutId: shortcut.id,
        shortcutName: shortcut.name,
        actionType: shortcut.actionType,
        success: result.success,
        error: result.error,
        durationMs: duration,
        platform: Platform.OS,
        timestamp: result.timestamp,
      });
    } catch (error) {
      console.warn('Telemetry recording failed:', error);
    }
  }
}

export const shortcutExecutor = new ShortcutExecutor();