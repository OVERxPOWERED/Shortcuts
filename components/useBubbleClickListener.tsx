import { useCallback, useEffect, useRef } from 'react';
import { Platform, Vibration, Linking, NativeModules } from 'react-native';
import { useFloatingBubble } from 'react-native-floating-bubble';
import { getShortcutsByCategory } from '../services/shortcuts';
import { Shortcut, ShortcutAction } from '../types/shortcuts';

interface UseBubbleClickListenerProps {
  categoryFilter?: string;
  onShortcutExecuted?: (shortcut: Shortcut) => void;
  onError?: (error: Error) => void;
}

interface BubbleClickListenerReturn {
  bubbleRef: React.RefObject<any>;
  isExpanded: boolean;
  setIsExpanded: (expanded: boolean) => void;
}

export function useBubbleClickListener({
  categoryFilter,
  onShortcutExecuted,
  onError,
}: UseBubbleClickListenerProps = {}): BubbleClickListenerReturn {
  const {
    bubbleRef,
    isExpanded,
    setIsExpanded,
    x,
    y,
    width,
    height,
  } = useFloatingBubble();

  const isProcessingRef = useRef(false);
  const lastCategoryRef = useRef<string | undefined>(categoryFilter);

  useEffect(() => {
    lastCategoryRef.current = categoryFilter;
  }, [categoryFilter]);

  const triggerHapticFeedback = useCallback(() => {
    if (Platform.OS === 'ios') {
      const { HapticFeedback } = NativeModules;
      if (HapticFeedback && typeof HapticFeedback.impactOccurred === 'function') {
        HapticFeedback.impactOccurred('medium');
      }
    } else if (Platform.OS === 'android') {
      Vibration.vibrate(50);
    }
  }, []);

  const executeShortcutAction = useCallback(
    async (shortcut: Shortcut): Promise<void> => {
      const { action, payload } = shortcut;

      try {
        switch (action) {
          case 'open_app': {
            const packageName = payload?.packageName as string | undefined;
            if (!packageName) throw new Error('Missing packageName for open_app action');
            
            if (Platform.OS === 'android') {
              const { IntentLauncher } = NativeModules;
              if (IntentLauncher?.startActivity) {
                await IntentLauncher.startActivity(packageName);
              } else {
                await Linking.openURL(`intent://#Intent;package=${packageName};scheme=;end`);
              }
            } else {
              const url = payload?.url as string | undefined;
              if (url) {
                await Linking.openURL(url);
              } else {
                throw new Error('iOS requires URL scheme for open_app');
              }
            }
            break;
          }

          case 'open_url': {
            const url = payload?.url as string | undefined;
            if (!url) throw new Error('Missing url for open_url action');
            const supported = await Linking.canOpenURL(url);
            if (!supported) throw new Error(`Cannot open URL: ${url}`);
            await Linking.openURL(url);
            break;
          }

          case 'run_shortcut': {
            const shortcutName = payload?.shortcutName as string | undefined;
            if (!shortcutName) throw new Error('Missing shortcutName for run_shortcut action');
            
            if (Platform.OS === 'ios') {
              const url = `shortcuts://run-shortcut?name=${encodeURIComponent(shortcutName)}`;
              const supported = await Linking.canOpenURL(url);
              if (!supported) throw new Error('Shortcuts app not available');
              await Linking.openURL(url);
            } else {
              throw new Error('run_shortcut action only supported on iOS');
            }
            break;
          }

          case 'send_intent': {
            if (Platform.OS !== 'android') {
              throw new Error('send_intent action only supported on Android');
            }
            const { IntentSender } = NativeModules;
            const intentAction = payload?.action as string | undefined;
            const intentData = payload?.data as string | undefined;
            const intentExtras = payload?.extras as Record<string, any> | undefined;
            
            if (!intentAction) throw new Error('Missing action for send_intent');
            if (!IntentSender?.sendBroadcast) {
              throw new Error('IntentSender module not available');
            }
            await IntentSender.sendBroadcast(intentAction, intentData, intentExtras);
            break;
          }

          case 'custom': {
            const customHandler = payload?.handler as ((payload: any) => Promise<void>) | undefined;
            if (!customHandler || typeof customHandler !== 'function') {
              throw new Error('Missing or invalid handler for custom action');
            }
            await customHandler(payload);
            break;
          }

          default:
            throw new Error(`Unknown shortcut action: ${(action as ShortcutAction)}`);
        }

        onShortcutExecuted?.(shortcut);
      } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error));
        onError?.(err);
        throw err;
      }
    },
    [onShortcutExecuted, onError]
  );

  const handleBubblePress = useCallback(async () => {
    if (isProcessingRef.current) return;
    isProcessingRef.current = true;

    try {
      triggerHapticFeedback();

      const shortcuts = await getShortcutsByCategory(lastCategoryRef.current);
      const enabledShortcuts = shortcuts.filter((s) => s.enabled);

      if (enabledShortcuts.length === 0) {
        console.warn('No enabled shortcuts found for category:', lastCategoryRef.current);
        return;
      }

      const shortcutToExecute = enabledShortcuts[0];
      await executeShortcutAction(shortcutToExecute);
    } catch (error) {
      console.error('Failed to execute shortcut:', error);
    } finally {
      isProcessingRef.current = false;
    }
  }, [executeShortcutAction, triggerHapticFeedback]);

  useEffect(() => {
    if (!bubbleRef.current) return;

    const bubble = bubbleRef.current;
    const pressHandler = bubble.onPress || bubble.props?.onPress;

    if (pressHandler) {
      const originalHandler = pressHandler;
      bubble.onPress = (...args: any[]) => {
        handleBubblePress();
        return originalHandler(...args);
      };
    } else {
      bubble.onPress = handleBubblePress;
    }

    return () => {
      if (bubble.onPress === handleBubblePress) {
        bubble.onPress = undefined;
      }
    };
  }, [bubbleRef, handleBubblePress]);

  return {
    bubbleRef,
    isExpanded,
    setIsExpanded,
  };
}