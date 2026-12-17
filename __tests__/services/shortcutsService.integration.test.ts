import { jest } from '@jest/globals';
import { Platform, Linking, NativeModules } from 'react-native';
import { MMKV } from 'react-native-mmkv';

// Mock react-native modules
jest.mock('react-native', () => ({
  Platform: {
    OS: 'ios',
    select: jest.fn((obj) => obj.ios),
  },
  Linking: {
    openURL: jest.fn(),
    canOpenURL: jest.fn(),
  },
  NativeModules: {
    ShortcutExecutorModule: {
      executeAction: jest.fn(),
    },
  },
}));

// Mock react-native-mmkv
jest.mock('react-native-mmkv', () => ({
  MMKV: jest.fn().mockImplementation(() => ({
    getString: jest.fn(),
    setString: jest.fn(),
    delete: jest.fn(),
    getAllKeys: jest.fn(),
    contains: jest.fn(),
    clearAll: jest.fn(),
  })),
}));

// Import after mocks
import { shortcutsService } from '../../services/shortcutsService';
import { shortcutExecutor } from '../../services/shortcutExecutor';
import { ShortcutParamsSchema, ShortcutActionType } from '../../types/shortcuts';
import { testSuiteVerificationService } from '../../utils/testSuiteVerificationService';

describe('ShortcutsService Integration Tests', () => {
  let mockStorage: jest.Mocked<MMKV>;
  const STORAGE_KEY = '@shortcuts:v1';

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Create fresh mock storage for each test
    mockStorage = new MMKV() as jest.Mocked<MMKV>;
    
    // Mock the internal storage reference
    (shortcutsService as any).storage = mockStorage;
    (shortcutExecutor as any).storage = mockStorage;
  });

  describe('CRUD Operations', () => {
    describe('createShortcut', () => {
      it('should create a valid shortcut with all required fields', async () => {
        const validShortcut = {
          name: 'Test Shortcut',
          actionType: ShortcutActionType.OPEN_URL,
          params: { url: 'https://example.com' },
          icon: 'link',
          color: '#007AFF',
        };

        mockStorage.getString.mockReturnValue(JSON.stringify([]));
        mockStorage.setString.mockImplementation(() => {});

        const result = await shortcutsService.createShortcut(validShortcut);

        expect(result).toBeDefined();
        expect(result.id).toBeDefined();
        expect(result.name).toBe(validShortcut.name);
        expect(result.actionType).toBe(validShortcut.actionType);
        expect(result.params).toEqual(validShortcut.params);
        expect(result.icon).toBe(validShortcut.icon);
        expect(result.color).toBe(validShortcut.color);
        expect(result.createdAt).toBeDefined();
        expect(result.updatedAt).toBeDefined();
        expect(result.order).toBe(0);
        expect(mockStorage.setString).toHaveBeenCalledWith(
          STORAGE_KEY,
          expect.stringContaining(validShortcut.name)
        );
      });

      it('should validate shortcut name length (max 100 chars)', async () => {
        const longName = 'a'.repeat(101);
        const invalidShortcut = {
          name: longName,
          actionType: ShortcutActionType.OPEN_URL,
          params: { url: 'https://example.com' },
        };

        mockStorage.getString.mockReturnValue(JSON.stringify([]));

        await expect(shortcutsService.createShortcut(invalidShortcut))
          .rejects.toThrow('Name must be 100 characters or less');
      });

      it('should validate required fields', async () => {
        const invalidShortcut = {
          name: '',
          actionType: ShortcutActionType.OPEN_URL,
          params: { url: 'https://example.com' },
        };

        mockStorage.getString.mockReturnValue(JSON.stringify([]));

        await expect(shortcutsService.createShortcut(invalidShortcut))
          .rejects.toThrow('Name is required');
      });

      it('should validate action type against schema', async () => {
        const invalidShortcut = {
          name: 'Test',
          actionType: 'INVALID_ACTION' as ShortcutActionType,
          params: { url: 'https://example.com' },
        };

        mockStorage.getString.mockReturnValue(JSON.stringify([]));

        await expect(shortcutsService.createShortcut(invalidShortcut))
          .rejects.toThrow('Invalid action type');
      });

      it('should validate params against ShortcutParamsSchema for each action type', async () => {
        const testCases = [
          {
            actionType: ShortcutActionType.OPEN_URL,
            params: { invalid: 'param' },
            error: 'URL is required',
          },
          {
            actionType: ShortcutActionType.CALL_PHONE,
            params: { phoneNumber: '' },
            error: 'Phone number is required',
          },
          {
            actionType: ShortcutActionType.SEND_SMS,
            params: { phoneNumber: '', body: '' },
            error: 'Phone number is required',
          },
          {
            actionType: ShortcutActionType.OPEN_APP,
            params: { packageName: '' },
            error: 'Package name is required',
          },
          {
            actionType: ShortcutActionType.RUN_SHORTCUT,
            params: { shortcutId: '' },
            error: 'Shortcut ID is required',
          },
        ];

        for (const testCase of testCases) {
          mockStorage.getString.mockReturnValue(JSON.stringify([]));
          
          await expect(shortcutsService.createShortcut({
            name: 'Test',
            actionType: testCase.actionType,
            params: testCase.params,
          })).rejects.toThrow(testCase.error);
        }
      });

      it('should enforce max shortcuts limit (1000)', async () => {
        const existingShortcuts = Array.from({ length: 1000 }, (_, i) => ({
          id: `shortcut-${i}`,
          name: `Shortcut ${i}`,
          actionType: ShortcutActionType.OPEN_URL,
          params: { url: `https://example.com/${i}` },
          order: i,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        }));

        mockStorage.getString.mockReturnValue(JSON.stringify(existingShortcuts));

        await expect(shortcutsService.createShortcut({
          name: 'New Shortcut',
          actionType: ShortcutActionType.OPEN_URL,
          params: { url: 'https://example.com/new' },
        })).rejects.toThrow('Maximum shortcuts limit reached (1000)');
      });

      it('should assign correct order index for new shortcuts', async () => {
        const existingShortcuts = [
          { id: '1', name: 'First', actionType: ShortcutActionType.OPEN_URL, params: { url: 'https://a.com' }, order: 0, createdAt: 1000, updatedAt: 1000 },
          { id: '2', name: 'Second', actionType: ShortcutActionType.OPEN_URL, params: { url: 'https://b.com' }, order: 1, createdAt: 2000, updatedAt: 2000 },
        ];

        mockStorage.getString.mockReturnValue(JSON.stringify(existingShortcuts));
        mockStorage.setString.mockImplementation(() => {});

        const result = await shortcutsService.createShortcut({
          name: 'Third',
          actionType: ShortcutActionType.OPEN_URL,
          params: { url: 'https://c.com' },
        });

        expect(result.order).toBe(2);
      });
    });

    describe('getShortcuts', () => {
      it('should return all shortcuts sorted by order', async () => {
        const shortcuts = [
          { id: '1', name: 'First', actionType: ShortcutActionType.OPEN_URL, params: { url: 'https://a.com' }, order: 2, createdAt: 1000, updatedAt: 1000 },
          { id: '2', name: 'Second', actionType: ShortcutActionType.OPEN_URL, params: { url: 'https://b.com' }, order: 0, createdAt: 2000, updatedAt: 2000 },
          { id: '3', name: 'Third', actionType: ShortcutActionType.OPEN_URL, params: { url: 'https://c.com' }, order: 1, createdAt: 3000, updatedAt: 3000 },
        ];

        mockStorage.getString.mockReturnValue(JSON.stringify(shortcuts));

        const result = await shortcutsService.getShortcuts();

        expect(result).toHaveLength(3);
        expect(result[0].order).toBe(0);
        expect(result[1].order).toBe(1);
        expect(result[2].order).toBe(2);
      });

      it('should return empty array when no shortcuts exist', async () => {
        mockStorage.getString.mockReturnValue(null);

        const result = await shortcutsService.getShortcuts();

        expect(result).toEqual([]);
      });

      it('should handle corrupted storage data gracefully', async () => {
        mockStorage.getString.mockReturnValue('invalid json');

        const result = await shortcutsService.getShortcuts();

        expect(result).toEqual([]);
      });

      it('should filter out invalid shortcut entries', async () => {
        const shortcuts = [
          { id: '1', name: 'Valid', actionType: ShortcutActionType.OPEN_URL, params: { url: 'https://a.com' }, order: 0, createdAt: 1000, updatedAt: 1000 },
          { id: '2', name: '', actionType: ShortcutActionType.OPEN_URL, params: { url: 'https://b.com' }, order: 1, createdAt: 2000, updatedAt: 2000 }, // invalid name
          { id: '3', name: 'Also Valid', actionType: ShortcutActionType.OPEN_URL, params: { url: 'https://c.com' }, order: 2, createdAt: 3000, updatedAt: 3000 },
        ];

        mockStorage.getString.mockReturnValue(JSON.stringify(shortcuts));

        const result = await shortcutsService.getShortcuts();

        expect(result).toHaveLength(2);
        expect(result.map(s => s.id)).toEqual(['1', '3']);
      });
    });

    describe('getShortcutById', () => {
      it('should return shortcut when found', async () => {
        const shortcuts = [
          { id: '1', name: 'First', actionType: ShortcutActionType.OPEN_URL, params: { url: 'https://a.com' }, order: 0, createdAt: 1000, updatedAt: 1000 },
          { id: '2', name: 'Second', actionType: ShortcutActionType.OPEN_URL, params: { url: 'https://b.com' }, order: 1, createdAt: 2000, updatedAt: 2000 },
        ];

        mockStorage.getString.mockReturnValue(JSON.stringify(shortcuts));

        const result = await shortcutsService.getShortcutById('2');

        expect(result).toBeDefined();
        expect(result?.id).toBe('2');
        expect(result?.name).toBe('Second');
      });

      it('should return null when shortcut not found', async () => {
        const shortcuts = [
          { id: '1', name: 'First', actionType: ShortcutActionType.OPEN_URL, params: { url: 'https://a.com' }, order: 0, createdAt: 1000, updatedAt: 1000 },
        ];

        mockStorage.getString.mockReturnValue(JSON.stringify(shortcuts));

        const result = await shortcutsService.getShortcutById('nonexistent');

        expect(result).toBeNull();
      });

      it('should return null for invalid UUID format', async () => {
        mockStorage.getString.mockReturnValue(JSON.stringify([]));

        const result = await shortcutsService.getShortcutById('invalid-uuid');

        expect(result).toBeNull();
      });
    });

    describe('updateShortcut', () => {
      it('should update shortcut with valid data', async () => {
        const existingShortcuts = [
          { id: '1', name: 'Original', actionType: ShortcutActionType.OPEN_URL, params: { url: 'https://a.com' }, order: 0, createdAt: 1000, updatedAt: 1000 },
        ];

        mockStorage.getString.mockReturnValue(JSON.stringify(existingShortcuts));
        mockStorage.setString.mockImplementation(() => {});

        const result = await shortcutsService.updateShortcut('1', {
          name: 'Updated',
          color: '#FF0000',
        });

        expect(result).toBeDefined();
        expect(result?.name).toBe('Updated');
        expect(result?.color).toBe('#FF0000');
        expect(result?.updatedAt).toBeGreaterThan(1000);
        expect(mockStorage.setString).toHaveBeenCalled();
      });

      it('should not allow updating id or createdAt', async () => {
        const existingShortcuts = [
          { id: '1', name: 'Original', actionType: ShortcutActionType.OPEN_URL, params: { url: 'https://a.com' }, order: 0, createdAt: 1000, updatedAt: 1000 },
        ];

        mockStorage.getString.mockReturnValue(JSON.stringify(existingShortcuts));
        mockStorage.setString.mockImplementation(() => {});

        const result = await shortcutsService.updateShortcut('1', {
          id: '2',
          createdAt: 9999,
          name: 'Updated',
        });

        expect(result?.id).toBe('1');
        expect(result?.createdAt).toBe(1000);
        expect(result?.name).toBe('Updated');
      });

      it('should validate updated fields', async () => {
        const existingShortcuts = [
          { id: '1', name: 'Original', actionType: ShortcutActionType.OPEN_URL, params: { url: 'https://a.com' }, order: 0, createdAt: 1000, updatedAt: 1000 },
        ];

        mockStorage.getString.mockReturnValue(JSON.stringify(existingShortcuts));

        await expect(shortcutsService.updateShortcut('1', {
          name: 'a'.repeat(101),
        })).rejects.toThrow('Name must be 100 characters or less');
      });

      it('should return null when shortcut not found', async () => {
        mockStorage.getString.mockReturnValue(JSON.stringify([]));

        const result = await shortcutsService.updateShortcut('nonexistent', { name: 'Updated' });

        expect(result).toBeNull();
      });

      it('should validate params when actionType is changed', async () => {
        const existingShortcuts = [
          { id: '1', name: 'Original', actionType: ShortcutActionType.OPEN_URL, params: { url: 'https://a.com' }, order: 0, createdAt: 1000, updatedAt: 1000 },
        ];

        mockStorage.getString.mockReturnValue(JSON.stringify(existingShortcuts));

        await expect(shortcutsService.updateShortcut('1', {
          actionType: ShortcutActionType.CALL_PHONE,
          params: { phoneNumber: '' },
        })).rejects.toThrow('Phone number is required');
      });
    });

    describe('deleteShortcut', () => {
      it('should delete shortcut and return true', async () => {
        const existingShortcuts = [
          { id: '1', name: 'First', actionType: ShortcutActionType.OPEN_URL, params: { url: 'https://a.com' }, order: 0, createdAt: 1000, updatedAt: 1000 },
          { id: '2', name: 'Second', actionType: ShortcutActionType.OPEN_URL, params: { url: 'https://b.com' }, order: 1, createdAt: 2000, updatedAt: 2000 },
        ];

        mockStorage.getString.mockReturnValue(JSON.stringify(existingShortcuts));
        mockStorage.setString.mockImplementation(() => {});

        const result = await shortcutsService.deleteShortcut('1');

        expect(result).toBe(true);
        expect(mockStorage.setString).toHaveBeenCalledWith(
          STORAGE_KEY,
          expect.stringContaining('"id":"2"')
        );
        expect(mockStorage.setString).toHaveBeenCalledWith(
          STORAGE_KEY,
          expect.not.stringContaining('"id":"1"')
        );
      });

      it('should return false when shortcut not found', async () => {
        const existingShortcuts = [
          { id: '1', name: 'First', actionType: Shortcut