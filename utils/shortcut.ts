/**
 * Core domain data models and type contracts for the floating bubble shortcuts system.
 * Defines strict TypeScript interfaces for Shortcut, BubbleConfig, and Trigger entities.
 */

import { z } from 'zod';

/**
 * Enumeration of supported shortcut action types.
 * Defines the category of action a shortcut can perform.
 */
export enum ShortcutAction {
  /** Opens a specific application via deep link or package name */
  APP_SHORTCUT = 'APP_SHORTCUT',
  /** Opens a URL in the default browser or specified app */
  URL = 'URL',
  /** Triggers a system-level action (e.g., toggle WiFi, open settings) */
  SYSTEM_ACTION = 'SYSTEM_ACTION',
  /** Executes a custom JavaScript function or script */
  CUSTOM = 'CUSTOM',
  /** Sends an intent to another application */
  INTENT = 'INTENT',
  /** Copies text to clipboard */
  COPY_TO_CLIPBOARD = 'COPY_TO_CLIPBOARD',
  /** Triggers a shortcut from another app (e.g., Shortcuts app on iOS) */
  EXTERNAL_SHORTCUT = 'EXTERNAL_SHORTCUT',
}

/**
 * Enumeration of supported trigger types.
 */
export enum TriggerType {
  /** Triggered by a gesture on the bubble (long press, double tap, etc.) */
  GESTURE = 'GESTURE',
  /** Triggered by a system event (boot, network change, etc.) */
  SYSTEM_EVENT = 'SYSTEM_EVENT',
  /** Triggered by a scheduled time or interval */
  SCHEDULE = 'SCHEDULE',
  /** Triggered by an external intent or deep link */
  EXTERNAL_INTENT = 'EXTERNAL_INTENT',
  /** Triggered by a hardware button or key combination */
  HARDWARE_BUTTON = 'HARDWARE_BUTTON',
  /** Triggered when entering/exiting a geographic region */
  GEOFENCE = 'GEOFENCE',
  /** Triggered by NFC tag detection */
  NFC = 'NFC',
}

/**
 * Configuration for a shortcut trigger.
 * Defines how a shortcut can be activated beyond the bubble menu.
 */
export interface Trigger {
  /** The type of trigger mechanism */
  type: TriggerType;
  /** Configuration specific to the trigger type */
  config: TriggerConfig;
}

/**
 * Union type for trigger-specific configuration.
 * Each trigger type has its own configuration structure.
 */
export type TriggerConfig =
  | GestureTriggerConfig
  | SystemEventTriggerConfig
  | ScheduleTriggerConfig
  | ExternalIntentTriggerConfig
  | HardwareButtonTriggerConfig
  | GeofenceTriggerConfig
  | NFCTriggerConfig;

/**
 * Configuration for gesture-based triggers.
 */
export interface GestureTriggerConfig {
  /** The gesture type that activates the shortcut */
  gesture: 'long_press' | 'double_tap' | 'swipe_up' | 'swipe_down' | 'swipe_left' | 'swipe_right' | 'force_touch';
  /** Minimum duration in ms for long press gestures */
  minDuration?: number;
  /** Maximum duration in ms for double tap gestures */
  maxDuration?: number;
  /** Required number of taps for tap-based gestures */
  tapCount?: number;
  /** Direction threshold for swipe gestures (pixels) */
  swipeThreshold?: number;
}

/**
 * Configuration for system event triggers.
 */
export interface SystemEventTriggerConfig {
  /** The system event to listen for */
  event: 'boot_completed' | 'network_changed' | 'battery_low' | 'battery_charging' | 'screen_on' | 'screen_off' | 'app_foreground' | 'app_background';
  /** Optional filter for the event (e.g., specific network type) */
  filter?: Record<string, string>;
}

/**
 * Configuration for scheduled triggers.
 */
export interface ScheduleTriggerConfig {
  /** Cron expression for recurring schedules */
  cronExpression?: string;
  /** ISO 8601 timestamp for one-time triggers */
  timestamp?: string;
  /** Interval in milliseconds for repeating triggers */
  intervalMs?: number;
  /** Timezone for the schedule (IANA timezone identifier) */
  timezone?: string;
  /** Whether the schedule repeats */
  repeating?: boolean;
  /** Days of week for weekly schedules (0 = Sunday) */
  daysOfWeek?: number[];
  /** Start date for the schedule (ISO 8601) */
  startDate?: string;
  /** End date for the schedule (ISO 8601) */
  endDate?: string;
}

/**
 * Configuration for external intent triggers.
 */
export interface ExternalIntentTriggerConfig {
  /** The intent action to listen for */
  action: string;
  /** Optional intent category filter */
  category?: string;
  /** Optional data URI pattern to match */
  dataPattern?: string;
  /** Optional MIME type filter */
  mimeType?: string;
  /** Optional package name filter */
  packageName?: string;
}

/**
 * Configuration for hardware button triggers.
 */
export interface HardwareButtonTriggerConfig {
  /** The hardware button or key combination */
  button: 'volume_up' | 'volume_down' | 'power' | 'camera' | 'headset_hook' | 'media_play_pause' | 'media_next' | 'media_previous';
  /** Number of presses required */
  pressCount?: number;
  /** Maximum time between presses in ms */
  pressIntervalMs?: number;
  /** Whether to consume the button event */
  consumeEvent?: boolean;
}

/**
 * Configuration for geofence triggers.
 */
export interface GeofenceTriggerConfig {
  /** Latitude of the geofence center */
  latitude: number;
  /** Longitude of the geofence center */
  longitude: number;
  /** Radius in meters */
  radius: number;
  /** Transition types to trigger on */
  transitions: ('enter' | 'exit' | 'dwell')[];
  /** Minimum dwell time in ms for dwell transition */
  dwellDelayMs?: number;
  /** Notification responsiveness in ms */
  notificationResponsivenessMs?: number;
}

/**
 * Configuration for NFC tag triggers.
 */
export interface NFCTriggerConfig {
  /** NFC tag technology filter (e.g., 'android.nfc.tech.Ndef') */
  techList?: string[];
  /** NDEF record type filter */
  recordType?: string;
  /** Tag ID pattern to match (hex string) */
  tagIdPattern?: string;
  /** Whether to handle tag in foreground only */
  foregroundOnly?: boolean;
}

/**
 * Configuration for shortcut action parameters.
 * Varies based on the ShortcutAction type.
 */
export type ShortcutActionConfig =
  | AppShortcutConfig
  | UrlConfig
  | SystemActionConfig
  | CustomConfig
  | IntentConfig
  | CopyToClipboardConfig
  | ExternalShortcutConfig;

/**
 * Configuration for APP_SHORTCUT action.
 */
export interface AppShortcutConfig {
  /** Platform-specific package name (Android) or bundle identifier (iOS) */
  packageName: string;
  /** Optional activity/class name to launch */
  className?: string;
  /** Optional deep link URI */
  deepLink?: string;
  /** Optional intent extras */
  extras?: Record<string, string | number | boolean>;
}

/**
 * Configuration for URL action.
 */
export interface UrlConfig {
  /** The URL to open */
  url: string;
  /** Optional target application package name */
  targetPackage?: string;
  /** Whether to open in external browser vs in-app */
  openInExternalBrowser?: boolean;
  /** Optional headers for the request */
  headers?: Record<string, string>;
}

/**
 * Configuration for SYSTEM_ACTION action.
 */
export interface SystemActionConfig {
  /** The system action to perform */
  action: 'toggle_wifi' | 'toggle_bluetooth' | 'toggle_flashlight' | 'open_settings' | 'open_quick_settings' | 'take_screenshot' | 'lock_screen' | 'volume_up' | 'volume_down' | 'media_play_pause' | 'media_next' | 'media_previous' | 'vibrate' | 'speak_text';
  /** Optional parameters for the action */
  params?: Record<string, string | number | boolean>;
  /** Text to speak for speak_text action */
  textToSpeak?: string;
}

/**
 * Configuration for CUSTOM action.
 */
export interface CustomConfig {
  /** JavaScript function name or script content */
  script: string;
  /** Optional parameters passed to the script */
  params?: Record<string, unknown>;
  /** Whether the script runs in a sandboxed environment */
  sandboxed?: boolean;
  /** Timeout in milliseconds */
  timeoutMs?: number;
}

/**
 * Configuration for INTENT action.
 */
export interface IntentConfig {
  /** Intent action */
  action: string;
  /** Intent category */
  category?: string;
  /** Data URI */
  data?: string;
  /** MIME type */
  mimeType?: string;
  /** Target package name */
  packageName?: string;
  /** Target class name */
  className?: string;
  /** Intent extras */
  extras?: Record<string, string | number | boolean | string[] | number[]>;
  /** Intent flags */
  flags?: number;
}

/**
 * Configuration for COPY_TO_CLIPBOARD action.
 */
export interface CopyToClipboardConfig {
  /** Text to copy */
  text: string;
  /** Optional label for the clipboard entry */
  label?: string;
  /** Whether to show confirmation toast */
  showConfirmation?: boolean;
}

/**
 * Configuration for EXTERNAL_SHORTCUT action.
 */
export interface ExternalShortcutConfig {
  /** The shortcut identifier */
  shortcutId: string;
  /** The app/package that owns the shortcut */
  sourcePackage: string;
  /** Optional parameters to pass */
  params?: Record<string, unknown>;
}

/**
 * Represents a shortcut in the floating bubble system.
 */
export interface Shortcut {
  /** Unique identifier for the shortcut */
  id: string;
  /** Human-readable name */
  name: string;
  /** Optional description */
  description?: string;
  /** Icon identifier (system icon name, emoji, or base64 encoded image) */
  icon: string;
  /** The action type this shortcut performs */
  action: ShortcutAction;
  /** Action-specific configuration */
  actionConfig: ShortcutActionConfig;
  /** Optional category for organization (NEW) */
  category?: string;
  /** Optional tags for filtering and grouping (NEW) */
  tags?: string[];
  /** Whether the shortcut is enabled */
  enabled: boolean;
  /** Display order in the bubble menu */
  order: number;
  /** Optional triggers for automatic activation */
  triggers?: Trigger[];
  /** Creation timestamp (ISO 8601) */
  createdAt: string;
  /** Last modified timestamp (ISO 8601) */
  updatedAt: string;
  /** Optional color theme override */
  color?: string;
  /** Whether this is a system/default shortcut */
  isSystem?: boolean;
  /** Optional metadata for extensibility */
  metadata?: Record<string, unknown>;
}

/**
 * Configuration for the floating bubble appearance and behavior.
 */
export interface BubbleConfig {
  /** Bubble size in dp */
  size: number;
  /** Bubble position on screen */
  position: { x: number; y: number };
  /** Bubble color (hex) */
  color: string;
  /** Bubble opacity (0-1) */
  opacity: number;
  /** Whether the bubble is visible */
  visible: boolean;
  /** Whether the bubble can be dragged */
  draggable: boolean;
  /** Whether to show shortcut labels */
  showLabels: boolean;
  /** Animation duration in ms */
  animationDuration: number;
  /** Maximum number of shortcuts to show in menu */
  maxShortcuts: number;
  /** Menu layout style */
  menuLayout: 'radial' | 'linear' | 'grid';
  /** Haptic feedback intensity */
  hapticFeedback: 'light' | 'medium' | 'heavy' | 'none';
  /** Whether to auto-hide bubble on shortcut activation */
  autoHideOnAction: boolean;
  /** Auto-hide delay in ms */
  autoHideDelayMs: number;
  /** Edge magnetism enabled */
  edgeMagnetism: boolean;
  /** Magnetism threshold in dp */
  magnetismThreshold: number;
}

/**
 * Default bubble configuration.
 */
export const DEFAULT_BUBBLE_CONFIG: BubbleConfig = {
  size: 56,
  position: { x: 0, y: 0 },
  color: '#6200EE',
  opacity: 0.9,
  visible: true,
  draggable: true,
  showLabels: true,
  animationDuration: 200,
  maxShortcuts: 8,
  menuLayout: 'radial',
  hapticFeedback: 'medium',
  autoHideOnAction: true,
  autoHideDelayMs: 500,
  edgeMagnetism: true,
  magnetismThreshold: 50,
};

/**
 * Zod schema for Category validation.
 * Category must be a non-empty string, max 50 characters, alphanumeric with spaces, hyphens, underscores.
 */
export const CategorySchema = z
  .string()
  .min(1, 'Category cannot be empty')
  .max(50, 'Category must be 50 characters or less')
  .regex(/^[\w\s\-]+$/, 'Category can only contain letters, numbers, spaces, hyphens, and underscores');

/**
 * Zod schema for Tag validation.
 * Tag must be a non-empty string, max 30 characters, alphanumeric with hyphens, underscores.
 */
export const TagSchema = z
  .string()
  .min(1, 'Tag cannot be empty')
  .max(30, 'Tag must be 30 characters or less')
  .regex(/^[\w\-]+$/, 'Tag can only contain letters, numbers, hyphens, and underscores');

/**
 * Zod schema for array of tags.
 * Maximum 10 tags, each validated by TagSchema.
 */
export const TagsArraySchema = z
  .array(TagSchema)
  .max(10, 'Maximum 10 tags allowed')
  .optional();

/**
 * Zod schema for ShortcutAction enum.
 */
export const ShortcutActionSchema = z.nativeEnum(ShortcutAction);

/**
 * Zod schema for TriggerType enum.
 */
export const TriggerTypeSchema = z.nativeEnum(TriggerType);

/**
 * Zod schema for GestureTriggerConfig.
 */
export const GestureTriggerConfigSchema = z.object({
  gesture: z.enum(['long_press', 'double_tap', 'swipe_up', 'swipe_down', 'swipe_left', 'swipe_right', 'force_touch']),
  minDuration: z.number().int().positive().optional(),
  maxDuration: z.number().int().positive().optional(),
  tapCount: z.number().int().positive().optional(),
  swipeThreshold: z.number().int().positive().optional(),
});

/**
 * Zod schema for SystemEventTriggerConfig.
 */
export const SystemEventTriggerConfigSchema = z.object({
  event: z.enum(['boot_completed', 'network_changed', 'battery_low', 'battery_charging', 'screen_on', 'screen_off', 'app_foreground', 'app_background']),
  filter: z.record(z.string()).optional(),
});

/**
 * Zod schema for ScheduleTriggerConfig.
 */
export const ScheduleTriggerConfigSchema = z.object({
  cronExpression: z.string().optional(),
  timestamp: z.string().datetime().optional(),
  intervalMs: z.number().int().positive().optional(),
  timezone: z.string().optional(),
  repeating: z.boolean().optional(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
});

/**
 * Zod schema for ExternalIntentTriggerConfig.
 */
export const ExternalIntentTriggerConfigSchema = z.object({
  action: z.string().min(1),
  category: z.string().optional(),
  dataPattern: z.string().optional(),
  mimeType: z.string().optional(),
  packageName: z.string().optional(),
});

/**
 * Zod schema for HardwareButtonTriggerConfig.
 */
export const HardwareButtonTriggerConfigSchema = z.object({
  button: z.enum(['volume_up', 'volume_down', 'power', 'camera', 'headset_hook', 'media_play_pause', 'media_next', 'media_previous']),
  pressCount: z.number().int().positive().optional(),
  pressIntervalMs: z.number().int().positive().optional(),
  consumeEvent: z.boolean().optional(),
});

/**
 * Zod schema for GeofenceTriggerConfig.
 */
export const GeofenceTriggerConfigSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  radius: z.number().int().positive(),
  transitions: z.array(z.enum(['enter', 'exit', 'dwell'])).min(1),
  dwellDelayMs: z.number().int().positive().optional(),
  notificationResponsivenessMs: z.number().int().positive().optional(),
});

/**
 * Zod schema for NFCTriggerConfig.
 */
export const NFCTriggerConfigSchema = z.object({
  techList: z.array(z.string()).optional(),
  recordType: z.string().optional(),
  tagIdPattern: z.string().optional(),
  foregroundOnly: z.boolean().optional(),
});

/**
 * Zod schema for TriggerConfig union.
 */
export const TriggerConfigSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal(TriggerType.GESTURE), config: GestureTriggerConfigSchema }),
  z.object({ type: z