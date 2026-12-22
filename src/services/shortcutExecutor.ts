import { Linking, Platform, NativeModules, PanResponder, PanResponderGestureState } from 'react-native';
import { telemetryService } from './telemetryService';
import { MMKV } from 'react-native-mmkv';

export type ShortcutTriggerType = 'tap' | 'long_press' | 'swipe' | 'gesture' | 'voice' | 'schedule';

export interface ShortcutTrigger {
  type: ShortcutTriggerType;
  config?: SwipeTriggerConfig | GestureTriggerConfig;
}

export interface SwipeTriggerConfig {
  minVelocity?: number;
  angle?: number;
  direction?: 'left' | 'right' | 'up' | 'down' | 'any';
  minDistance?: number;
}

export interface GestureTriggerConfig {
  pattern: 'pinch' | 'rotate' | 'multi_tap' | 'custom';
  fingers?: number;
  taps?: number;
  threshold?: number;
  customPattern?: GesturePoint[];
}

export interface GesturePoint {
  x: number;
  y: number;
  timestamp: number;
}

export interface Shortcut {
  id: string;
  name: string;
  actionType: 'open_url' | 'open_app' | 'run_shortcut' | 'send_intent' | 'custom';
  payload: Record<string, unknown>;
  enabled: boolean;
  trigger?: ShortcutTrigger;
  createdAt: number;
  updatedAt: number;
}

export interface ExecutionResult {
  success: boolean;
  error?: string;
  timestamp: number;
  actionType: string;
  shortcutId: string;
  triggerType?: ShortcutTriggerType;
  gestureData?: GestureValidationResult;
}

export interface GestureValidationResult {
  valid: boolean;
  recognizedPattern?: string;
  confidence?: number;
  details?: Record<string, unknown>;
}

type CustomHandler = (payload: Record<string, unknown>) => Promise<ExecutionResult>;

interface RegisteredHandler {
  name: string;
  handler: CustomHandler;
  version: number;
}

const { IntentLauncher } = NativeModules;

const storage = new MMKV({ id: 'shortcut-executor' });
const HANDLER_REGISTRY_KEY = 'handler_registry';
const REGISTRY_VERSION = 1;

export class ShortcutExecutor {
  private handlerRegistry: Map<string, RegisteredHandler> = new Map();
  private gestureRecognizers: Map<string, GestureRecognizer> = new Map();
  private isInitialized = false;

  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      await this.loadHandlerRegistry();
      this.registerBuiltInGestureRecognizers();
      this.isInitialized = true;
    } catch (error) {
      console.error('ShortcutExecutor initialization failed:', error);
      this.isInitialized = true;
    }
  }

  private async loadHandlerRegistry(): Promise<void> {
    const saved = storage.getString(HANDLER_REGISTRY_KEY);
    if (!saved) return;

    try {
      const parsed = JSON.parse(saved) as Record<string, { code: string; version: number }>;
      for (const [name, { code, version }] of Object.entries(parsed)) {
        if (version !== REGISTRY_VERSION) continue;
        
        const handler = this.createSafeHandler(code);
        if (handler) {
          this.handlerRegistry.set(name, { name, handler, version });
        }
      }
    } catch (e) {
      console.warn('Failed to load handler registry:', e);
    }
  }

  private createSafeHandler(code: string): CustomHandler | null {
    const allowedGlobals = new Set([
      'Promise', 'Object', 'Array', 'String', 'Number', 'Boolean',
      'JSON', 'Math', 'Date', 'RegExp', 'Error', 'console',
      'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'
    ]);

    try {
      const fn = new Function('payload', 'globals', `
        "use strict";
        const allowed = globals;
        ${code}
      `);
      
      return (payload: Record<string, unknown>) => 
        fn(payload, Object.fromEntries(
          Array.from(allowedGlobals).map(k => [k, (global as any)[k]])
        )) as Promise<ExecutionResult>;
    } catch (e) {
      console.warn('Handler compilation failed:', e);
      return null;
    }
  }

  private registerBuiltInGestureRecognizers(): void {
    this.gestureRecognizers.set('swipe', new SwipeGestureRecognizer());
    this.gestureRecognizers.set('pinch', new PinchGestureRecognizer());
    this.gestureRecognizers.set('rotate', new RotateGestureRecognizer());
    this.gestureRecognizers.set('multi_tap', new MultiTapGestureRecognizer());
  }

  registerCustomHandler(name: string, handler: CustomHandler): void {
    if (this.handlerRegistry.has(name)) {
      throw new Error(`Handler "${name}" already registered`);
    }
    const registered: RegisteredHandler = { name, handler, version: REGISTRY_VERSION };
    this.handlerRegistry.set(name, registered);
    this.persistHandlerRegistry();
  }

  unregisterCustomHandler(name: string): void {
    if (!this.handlerRegistry.has(name)) {
      throw new Error(`Handler "${name}" not found`);
    }
    this.handlerRegistry.delete(name);
    this.persistHandlerRegistry();
  }

  private persistHandlerRegistry(): void {
    const obj: Record<string, { code: string; version: number }> = {};
    for (const [name, { handler, version }] of this.handlerRegistry.entries()) {
      obj[name] = { code: handler.toString(), version };
    }
    storage.set(HANDLER_REGISTRY_KEY, JSON.stringify(obj));
  }

  async execute(shortcut: Shortcut, triggerContext?: { triggerType: ShortcutTriggerType; gestureData?: GesturePoint[] }): Promise<ExecutionResult> {
    if (!shortcut.enabled) {
      return this.createResult(false, 'Shortcut is disabled', shortcut, triggerContext?.triggerType);
    }

    await this.initialize();

    const startTime = Date.now();
    let result: ExecutionResult;

    try {
      if (triggerContext?.triggerType && shortcut.trigger) {
        const validation = await this.validateTrigger(shortcut.trigger, triggerContext);
        if (!validation.valid) {
          return this.createResult(
            false, 
            `Trigger validation failed: ${validation.details?.reason || 'Invalid gesture'}`, 
            shortcut, 
            triggerContext.triggerType,
            validation
          );
        }
      }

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
          result = this.createResult(false, `Unknown action type: ${(shortcut as any).actionType}`, shortcut, triggerContext?.triggerType);
      }
    } catch (error) {
      result = this.createResult(
        false,
        error instanceof Error ? error.message : 'Unknown execution error',
        shortcut,
        triggerContext?.triggerType
      );
    }

    const duration = Date.now() - startTime;
    await this.recordTelemetry(shortcut, result, duration, triggerContext?.triggerType);

    return { ...result, triggerType: triggerContext?.triggerType };
  }

  private async validateTrigger(
    trigger: ShortcutTrigger, 
    context: { triggerType: ShortcutTriggerType; gestureData?: GesturePoint[] }
  ): Promise<GestureValidationResult> {
    if (trigger.type !== context.triggerType) {
      return { valid: false, details: { reason: 'Trigger type mismatch' } };
    }

    const recognizer = this.gestureRecognizers.get(trigger.type);
    if (!recognizer) {
      return { valid: true };
    }

    return recognizer.validate(trigger.config, context.gestureData || []);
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
    const { packageName, scheme, appStoreUrl } = shortcut.payload as {
      packageName?: string;
      scheme?: string;
      appStoreUrl?: string;
    };

    if (Platform.OS === 'android' && packageName) {
      try {
        if (IntentLauncher) {
          await IntentLauncher.openApp(packageName);
          return this.createResult(true, undefined, shortcut);
        }
      } catch (e) {
        if (appStoreUrl) {
          await Linking.openURL(appStoreUrl);
          return this.createResult(true, undefined, shortcut);
        }
        return this.createResult(false, `Failed to open app: ${e}`, shortcut);
      }
    }

    if (scheme) {
      const supported = await Linking.canOpenURL(scheme);
      if (supported) {
        await Linking.openURL(scheme);
        return this.createResult(true, undefined, shortcut);
      }
    }

    if (appStoreUrl) {
      await Linking.openURL(appStoreUrl);
      return this.createResult(true, undefined, shortcut);
    }

    return this.createResult(false, 'No valid app launch method configured', shortcut);
  }

  private async handleRunShortcut(shortcut: Shortcut): Promise<ExecutionResult> {
    const { shortcutId, params } = shortcut.payload as {
      shortcutId?: string;
      params?: Record<string, unknown>;
    };

    if (!shortcutId) {
      return this.createResult(false, 'Missing shortcutId in payload', shortcut);
    }

    try {
      if (Platform.OS === 'ios') {
        const url = `shortcuts://run-shortcut?name=${encodeURIComponent(shortcutId)}` +
          (params ? `&input=${encodeURIComponent(JSON.stringify(params))}` : '');
        const supported = await Linking.canOpenURL(url);
        if (supported) {
          await Linking.openURL(url);
          return this.createResult(true, undefined, shortcut);
        }
      }
      return this.createResult(false, 'Shortcuts app not available or shortcut not found', shortcut);
    } catch (error) {
      return this.createResult(false, `Failed to run shortcut: ${error}`, shortcut);
    }
  }

  private async handleSendIntent(shortcut: Shortcut): Promise<ExecutionResult> {
    if (Platform.OS !== 'android' || !IntentLauncher) {
      return this.createResult(false, 'Intents only supported on Android', shortcut);
    }

    const { action, category, data, extras, package: pkg, className } = shortcut.payload as {
      action?: string;
      category?: string;
      data?: string;
      extras?: Record<string, unknown>;
      package?: string;
      className?: string;
    };

    if (!action) {
      return this.createResult(false, 'Missing action in intent payload', shortcut);
    }

    try {
      await IntentLauncher.sendIntent({
        action,
        category,
        data,
        extras,
        package: pkg,
        className,
      });
      return this.createResult(true, undefined, shortcut);
    } catch (error) {
      return this.createResult(false, `Failed to send intent: ${error}`, shortcut);
    }
  }

  private async handleCustom(shortcut: Shortcut): Promise<ExecutionResult> {
    const { handlerName } = shortcut.payload as { handlerName?: string };
    
    if (!handlerName) {
      return this.createResult(false, 'Missing handlerName in custom payload', shortcut);
    }

    const registered = this.handlerRegistry.get(handlerName);
    if (!registered) {
      return this.createResult(false, `Custom handler not found: ${handlerName}`, shortcut);
    }

    try {
      return await registered.handler(shortcut.payload);
    } catch (error) {
      return this.createResult(
        false,
        `Custom handler error: ${error instanceof Error ? error.message : 'Unknown error'}`,
        shortcut
      );
    }
  }

  private createResult(
    success: boolean,
    error: string | undefined,
    shortcut: Shortcut,
    triggerType?: ShortcutTriggerType,
    gestureData?: GestureValidationResult
  ): ExecutionResult {
    return {
      success,
      error,
      timestamp: Date.now(),
      actionType: shortcut.actionType,
      shortcutId: shortcut.id,
      triggerType,
      gestureData,
    };
  }

  private async recordTelemetry(
    shortcut: Shortcut,
    result: ExecutionResult,
    duration: number,
    triggerType?: ShortcutTriggerType
  ): Promise<void> {
    await telemetryService.track('shortcut_executed', {
      shortcutId: shortcut.id,
      shortcutName: shortcut.name,
      actionType: shortcut.actionType,
      triggerType: triggerType || shortcut.trigger?.type || 'tap',
      success: result.success,
      duration,
      error: result.error,
      hasGestureData: !!result.gestureData,
    });
  }

  createSwipePanResponder(
    trigger: ShortcutTrigger,
    onValidSwipe: (result: GestureValidationResult) => void
  ): PanResponder {
    const recognizer = this.gestureRecognizers.get('swipe') as SwipeGestureRecognizer;
    if (!recognizer) {
      throw new Error('Swipe recognizer not registered');
    }

    let startX = 0;
    let startY = 0;
    let startTime = 0;

    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: (_evt, gestureState) => {
        startX = gestureState.x0;
        startY = gestureState.y0;
        startTime = Date.now();
      },
      onPanResponderRelease: (_evt, gestureState: PanResponderGestureState) => {
        const endX = gestureState.moveX;
        const endY = gestureState.moveY;
        const duration = Date.now() - startTime;
        
        const velocityX = (endX - startX) / duration * 1000;
        const velocityY = (endY - startY) / duration * 1000;
        const velocity = Math.sqrt(velocityX * velocityX + velocityY * velocityY);
        
        const angle = Math.atan2(endY - startY, endX - startX) * 180 / Math.PI;
        const distance = Math.sqrt(
          Math.pow(endX - startX, 2) + Math.pow(endY - startY, 2)
        );

        const gestureData: GesturePoint[] = [
          { x: startX, y: startY, timestamp: startTime },
          { x: endX, y: endY, timestamp: Date.now() }
        ];

        const result = recognizer.validate(trigger.config as SwipeTriggerConfig, gestureData, {
          velocity,
          angle,
          distance,
          velocityX,
          velocityY,