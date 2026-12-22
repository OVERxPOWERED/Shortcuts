import { Shortcut, ShortcutAction } from '../types/shortcut';
import { MMKV } from 'react-native-mmkv';

export type TemplateCategory = 'productivity' | 'communication' | 'media' | 'system' | 'custom';

export interface ShortcutTemplate extends Partial<Shortcut> {
  id: string;
  name: string;
  category: TemplateCategory;
  description: string;
  previewIcon: string;
  actions: ShortcutAction[];
  isBuiltIn: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface TemplateSearchOptions {
  query?: string;
  category?: TemplateCategory;
  limit?: number;
  offset?: number;
}

const storage = new MMKV({ id: 'shortcut_templates_v1' });
const USER_TEMPLATES_KEY = 'user_templates';

function getStoredUserTemplates(): ShortcutTemplate[] {
  try {
    const data = storage.getString(USER_TEMPLATES_KEY);
    if (!data) return [];
    const parsed = JSON.parse(data);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function setStoredUserTemplates(templates: ShortcutTemplate[]): void {
  storage.set(USER_TEMPLATES_KEY, JSON.stringify(templates));
}

export const BUILT_IN_TEMPLATES: ShortcutTemplate[] = [
  {
    id: 'template_open_camera',
    name: 'Open Camera',
    category: 'system',
    description: 'Quickly launch the device camera app',
    previewIcon: 'camera',
    isBuiltIn: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    actions: [
      {
        id: 'action_open_camera',
        type: 'open_app',
        payload: { packageName: 'com.android.camera', action: 'android.media.action.IMAGE_CAPTURE' },
        order: 0,
        enabled: true,
      },
    ],
    icon: 'camera',
    color: '#2196F3',
    triggerType: 'tap',
  },
  {
    id: 'template_toggle_flashlight',
    name: 'Toggle Flashlight',
    category: 'system',
    description: 'Turn flashlight on/off instantly',
    previewIcon: 'flashlight',
    isBuiltIn: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    actions: [
      {
        id: 'action_toggle_flashlight',
        type: 'toggle_flashlight',
        payload: {},
        order: 0,
        enabled: true,
      },
    ],
    icon: 'flashlight',
    color: '#FFC107',
    triggerType: 'tap',
  },
  {
    id: 'template_new_tweet',
    name: 'New Tweet',
    category: 'communication',
    description: 'Compose a new tweet in X/Twitter app',
    previewIcon: 'feather',
    isBuiltIn: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    actions: [
      {
        id: 'action_new_tweet',
        type: 'open_app',
        payload: { packageName: 'com.twitter.android', action: 'android.intent.action.SEND', extras: { 'android.intent.extra.TEXT': '' } },
        order: 0,
        enabled: true,
      },
    ],
    icon: 'feather',
    color: '#1DA1F2',
    triggerType: 'tap',
  },
  {
    id: 'template_play_music',
    name: 'Play Music',
    category: 'media',
    description: 'Resume playback in your default music app',
    previewIcon: 'music',
    isBuiltIn: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    actions: [
      {
        id: 'action_play_music',
        type: 'media_control',
        payload: { command: 'play' },
        order: 0,
        enabled: true,
      },
    ],
    icon: 'music',
    color: '#9C27B0',
    triggerType: 'tap',
  },
  {
    id: 'template_open_maps_home',
    name: 'Open Maps Home',
    category: 'productivity',
    description: 'Navigate to your saved home address',
    previewIcon: 'map-pin',
    isBuiltIn: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    actions: [
      {
        id: 'action_open_maps_home',
        type: 'open_url',
        payload: { url: 'https://www.google.com/maps/dir/?api=1&destination=Home' },
        order: 0,
        enabled: true,
      },
    ],
    icon: 'map-pin',
    color: '#4CAF50',
    triggerType: 'tap',
  },
  {
    id: 'template_start_timer',
    name: 'Start Timer',
    category: 'productivity',
    description: 'Start a 5-minute timer',
    previewIcon: 'timer',
    isBuiltIn: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    actions: [
      {
        id: 'action_start_timer',
        type: 'run_shortcut',
        payload: { shortcutId: 'timer_5min' },
        order: 0,
        enabled: true,
      },
    ],
    icon: 'timer',
    color: '#FF5722',
    triggerType: 'tap',
  },
  {
    id: 'template_send_location',
    name: 'Send My Location',
    category: 'communication',
    description: 'Share current location via default messaging app',
    previewIcon: 'send',
    isBuiltIn: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    actions: [
      {
        id: 'action_get_location',
        type: 'get_location',
        payload: { highAccuracy: true },
        order: 0,
        enabled: true,
      },
      {
        id: 'action_share_location',
        type: 'share',
        payload: { text: 'My current location: {latitude}, {longitude}' },
        order: 1,
        enabled: true,
      },
    ],
    icon: 'send',
    color: '#00BCD4',
    triggerType: 'tap',
  },
  {
    id: 'template_toggle_wifi',
    name: 'Toggle WiFi',
    category: 'system',
    description: 'Turn WiFi on/off',
    previewIcon: 'wifi',
    isBuiltIn: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    actions: [
      {
        id: 'action_toggle_wifi',
        type: 'toggle_wifi',
        payload: {},
        order: 0,
        enabled: true,
      },
    ],
    icon: 'wifi',
    color: '#3F51B5',
    triggerType: 'tap',
  },
  {
    id: 'template_toggle_bluetooth',
    name: 'Toggle Bluetooth',
    category: 'system',
    description: 'Turn Bluetooth on/off',
    previewIcon: 'bluetooth',
    isBuiltIn: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    actions: [
      {
        id: 'action_toggle_bluetooth',
        type: 'toggle_bluetooth',
        payload: {},
        order: 0,
        enabled: true,
      },
    ],
    icon: 'bluetooth',
    color: '#3F51B5',
    triggerType: 'tap',
  },
  {
    id: 'template_open_settings',
    name: 'Open Settings',
    category: 'system',
    description: 'Open system settings directly',
    previewIcon: 'settings',
    isBuiltIn: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    actions: [
      {
        id: 'action_open_settings',
        type: 'open_settings',
        payload: {},
        order: 0,
        enabled: true,
      },
    ],
    icon: 'settings',
    color: '#607D8B',
    triggerType: 'tap',
  },
  {
    id: 'template_screenshot',
    name: 'Take Screenshot',
    category: 'system',
    description: 'Capture current screen',
    previewIcon: 'camera',
    isBuiltIn: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    actions: [
      {
        id: 'action_screenshot',
        type: 'screenshot',
        payload: {},
        order: 0,
        enabled: true,
      },
    ],
    icon: 'camera',
    color: '#795548',
    triggerType: 'tap',
  },
  {
    id: 'template_voice_memo',
    name: 'Voice Memo',
    category: 'productivity',
    description: 'Start recording a voice memo',
    previewIcon: 'mic',
    isBuiltIn: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    actions: [
      {
        id: 'action_voice_memo',
        type: 'open_app',
        payload: { packageName: 'com.google.android.apps.recorder', action: 'android.intent.action.MAIN' },
        order: 0,
        enabled: true,
      },
    ],
    icon: 'mic',
    color: '#E91E63',
    triggerType: 'tap',
  },
  {
    id: 'template_open_calendar',
    name: 'Open Calendar',
    category: 'productivity',
    description: 'View today\'s schedule',
    previewIcon: 'calendar',
    isBuiltIn: true,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    actions: [
      {
        id: 'action_open_calendar',
        type: 'open_app',
        payload: { packageName: 'com.google.android.calendar', action: 'android.intent.action.VIEW' },
        order: 0,
        enabled: true,
      },
    ],
    icon: 'calendar',
    color: '#FF9800',
    triggerType: 'tap',
  },
];

export function getTemplates(options: TemplateSearchOptions = {}): ShortcutTemplate[] {
  const { query, category, limit = 50, offset = 0 } = options;
  const userTemplates = getStoredUserTemplates();
  const allTemplates = [...BUILT_IN_TEMPLATES, ...userTemplates];

  let filtered = allTemplates;

  if (category) {
    filtered = filtered.filter(t => t.category === category);
  }

  if (query && query.trim()) {
    const q = query.toLowerCase().trim();
    filtered = filtered.filter(
      t => t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)
    );
  }

  return filtered.slice(offset, offset + limit);
}

export function getTemplateById(id: string): ShortcutTemplate | undefined {
  const userTemplates = getStoredUserTemplates();
  const allTemplates = [...BUILT_IN_TEMPLATES, ...userTemplates];
  return allTemplates.find(t => t.id === id);
}

export function createFromTemplate(templateId: string, overrides: Partial<ShortcutTemplate> = {}): ShortcutTemplate | null {
  const template = getTemplateById(templateId);
  if (!template) return null;

  const now = Date.now();
  const newTemplate: ShortcutTemplate = {
    ...template,
    ...overrides,
    id: overrides.id || `custom_${templateId}_${now}`,
    isBuiltIn: false,
    createdAt: now,
    updatedAt: now,
  };

  const userTemplates = getStoredUserTemplates();
  userTemplates.push(newTemplate);
  setStoredUserTemplates(userTemplates);

  return newTemplate;
}

export function saveUserTemplate(template: Omit<ShortcutTemplate, 'id' | 'isBuiltIn' | 'createdAt' | 'updatedAt'>): ShortcutTemplate {
  const now = Date.now();
  const newTemplate: ShortcutTemplate = {
    ...template,
    id: `custom_${now}`,
    isBuiltIn: false,
    createdAt: now,
    updatedAt: now,
  };

  const userTemplates = getStoredUserTemplates();
  userTemplates.push(newTemplate);
  setStoredUserTemplates(userTemplates);

  return newTemplate;
}

export function updateUserTemplate(id: string, updates: Partial<ShortcutTemplate>): ShortcutTemplate | null {
  const userTemplates = getStoredUserTemplates();
  const index = userTemplates.findIndex(t => t.id === id && !t.isBuiltIn);
  if (index === -1) return null;

  userTemplates[index] = {
    ...userTemplates[index],
    ...updates,
    updatedAt: Date.now(),
  };
  setStoredUserTemplates(userTemplates);
  return userTemplates[index];
}

export function deleteUserTemplate(id: string): boolean {
  const userTemplates = getStoredUserTemplates();
  const index = userTemplates.findIndex(t => t.id === id && !t.isBuiltIn);
  if (index === -1) return false;

  userTemplates.splice(index, 1);
  setStoredUserTemplates(userTemplates);
  return true;
}

export function getCategories(): TemplateCategory[] {
  return ['productivity', 'communication', 'media', 'system', 'custom'];
}

export function getTemplatesByCategory(category: TemplateCategory): ShortcutTemplate[] {
  return getTemplates({ category });
}

export function searchTemplates(query: string, options: Omit<TemplateSearchOptions, 'query'> = {}): ShortcutTemplate[] {
  return getTemplates({ ...options, query });
}