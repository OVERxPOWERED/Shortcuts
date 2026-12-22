import { useCallback, useEffect, useRef, useState } from 'react';
import { PanResponder, PanResponderGestureState, Platform, Animated, Easing } from 'react-native';
import { useMMKVString } from 'react-native-mmkv';
import { storage } from '@/storage';
import { shortcutsService } from '@/services/shortcutsService';
import { shortcutExecutor } from '@/services/shortcutExecutor';
import { useHapticFeedback } from '@/hooks/useHapticFeedback';
import { useNavigation } from '@react-navigation/native';
import type { Shortcut } from '@/types/shortcut';
import ShortcutRadialMenu from './ShortcutRadialMenu';

export interface RadialMenuItem {
  id: string;
  shortcut: Shortcut;
  angle: number;
  distance: number;
  animatedValue: Animated.Value;
}

export interface UseBubbleClickListenerReturn {
  panResponder: PanResponder;
  bubblePosition: { x: number; y: number };
  setBubblePosition: (position: { x: number; y: number }) => void;
  radialMenuItems: RadialMenuItem[];
  isRadialMenuOpen: boolean;
  openRadialMenu: (position: { x: number; y: number }) => void;
  closeRadialMenu: () => void;
  handleShortcutSelect: (shortcutId: string) => Promise<void>;
  RadialMenuComponent: React.ComponentType<{ items: RadialMenuItem[]; onSelect: (id: string) => void; onClose: () => void }>;
}

const BUBBLE_POSITION_KEY = 'bubble_position';
const RADIAL_MENU_RADIUS = 100;
const RADIAL_MENU_ANIMATION_DURATION = 200;
const LONG_PRESS_DELAY = 500;
const TAP_THRESHOLD = 10;

export function useBubbleClickListener(): UseBubbleClickListenerReturn {
  const navigation = useNavigation<any>();
  const { triggerHaptic } = useHapticFeedback();

  const [bubblePosition, setBubblePositionState] = useState<{ x: number; y: number }>({ x: 100, y: 100 });
  const [radialMenuItems, setRadialMenuItems] = useState<RadialMenuItem[]>([]);
  const [isRadialMenuOpen, setIsRadialMenuOpen] = useState(false);

  const dragStartPosition = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isDragging = useRef(false);
  const radialMenuAnimations = useRef<Map<string, Animated.TimingAnimation>>(new Map());
  const panResponderRef = useRef<PanResponder | null>(null);
  const currentTouchPosition = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const [storedPosition] = useMMKVString(BUBBLE_POSITION_KEY, storage);

  useEffect(() => {
    if (storedPosition) {
      try {
        const parsed = JSON.parse(storedPosition);
        if (parsed.x !== undefined && parsed.y !== undefined) {
          setBubblePositionState(parsed);
        }
      } catch {
        // Ignore parse errors
      }
    }
  }, [storedPosition]);

  const saveBubblePosition = useCallback((position: { x: number; y: number }) => {
    storage.set(BUBBLE_POSITION_KEY, JSON.stringify(position));
  }, []);

  const setBubblePosition = useCallback((position: { x: number; y: number }) => {
    setBubblePositionState(position);
    saveBubblePosition(position);
  }, [saveBubblePosition]);

  const calculateRadialMenuPositions = useCallback(
    (shortcuts: Shortcut[], centerX: number, centerY: number): RadialMenuItem[] => {
      const enabledShortcuts = shortcuts.filter((s) => s.enabled);
      const count = enabledShortcuts.length;
      if (count === 0) return [];

      const angleStep = (2 * Math.PI) / count;
      const startAngle = -Math.PI / 2;

      return enabledShortcuts.map((shortcut, index) => {
        const angle = startAngle + angleStep * index;
        return {
          id: shortcut.id,
          shortcut,
          angle,
          distance: RADIAL_MENU_RADIUS,
          animatedValue: new Animated.Value(0),
        };
      });
    },
    []
  );

  const openRadialMenu = useCallback(
    async (position: { x: number; y: number }) => {
      try {
        const shortcuts = await shortcutsService.getShortcuts();
        const items = calculateRadialMenuPositions(shortcuts, position.x, position.y);
        setRadialMenuItems(items);
        setIsRadialMenuOpen(true);

        items.forEach((item, index) => {
          const delay = index * 30;
          const animation = Animated.timing(item.animatedValue, {
            toValue: 1,
            duration: RADIAL_MENU_ANIMATION_DURATION,
            delay,
            easing: Easing.out(Easing.back(1.5)),
            useNativeDriver: false,
          });
          radialMenuAnimations.current.set(item.id, animation);
          animation.start();
        });

        triggerHaptic('light');
      } catch (error) {
        console.error('Failed to open radial menu:', error);
      }
    },
    [calculateRadialMenuPositions, triggerHaptic]
  );

  const closeRadialMenu = useCallback(() => {
    radialMenuAnimations.current.forEach((animation) => {
      animation.stop();
    });
    radialMenuAnimations.current.clear();

    setRadialMenuItems([]);
    setIsRadialMenuOpen(false);
  }, []);

  const handleShortcutSelect = useCallback(
    async (shortcutId: string) => {
      try {
        const shortcuts = await shortcutsService.getShortcuts();
        const shortcut = shortcuts.find((s) => s.id === shortcutId);
        
        if (!shortcut || !shortcut.enabled) {
          return;
        }

        await shortcutExecutor.execute(shortcut);
        
        // Track telemetry
        if (typeof __DEV__ !== 'undefined' && __DEV__) {
          console.log('[Telemetry] shortcut_executed', { shortcutId });
        }

        closeRadialMenu();
        triggerHaptic('medium');
      } catch (error) {
        console.error('Failed to execute shortcut:', error);
        triggerHaptic('error');
      }
    },
    [closeRadialMenu, triggerHaptic]
  );

  const handleLongPress = useCallback(() => {
    if (isDragging.current) return;
    
    navigation.navigate('ShortcutSettingPanel' as never);
    triggerHaptic('heavy');
  }, [navigation, triggerHaptic]);

  const handlePanResponderGrant = useCallback(
    (_event: any, gestureState: PanResponderGestureState) => {
      dragStartPosition.current = { x: gestureState.x0, y: gestureState.y0 };
      currentTouchPosition.current = { x: gestureState.moveX, y: gestureState.moveY };
      isDragging.current = false;

      longPressTimer.current = setTimeout(() => {
        if (!isDragging.current) {
          handleLongPress();
        }
      }, LONG_PRESS_DELAY);
    },
    [handleLongPress]
  );

  const handlePanResponderMove = useCallback(
    (_event: any, gestureState: PanResponderGestureState) => {
      currentTouchPosition.current = { x: gestureState.moveX, y: gestureState.moveY };

      const dx = gestureState.moveX - gestureState.x0;
      const dy = gestureState.moveY - gestureState.y0;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance > TAP_THRESHOLD) {
        isDragging.current = true;
        if (longPressTimer.current) {
          clearTimeout(longPressTimer.current);
          longPressTimer.current = null;
        }

        const newPosition = {
          x: bubblePosition.x + dx,
          y: bubblePosition.y + dy,
        };
        setBubblePosition(newPosition);
      }
    },
    [bubblePosition, setBubblePosition]
  );

  const handlePanResponderRelease = useCallback(
    (_event: any, gestureState: PanResponderGestureState) => {
      if (longPressTimer.current) {
        clearTimeout(longPressTimer.current);
        longPressTimer.current = null;
      }

      const dx = gestureState.moveX - gestureState.x0;
      const dy = gestureState.moveY - gestureState.y0;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (!isDragging.current && distance <= TAP_THRESHOLD) {
        openRadialMenu(currentTouchPosition.current);
      }

      isDragging.current = false;
    },
    [openRadialMenu]
  );

  const handlePanResponderTerminate = useCallback(() => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
    isDragging.current = false;
  }, []);

  const handlePanResponderTerminationRequest = useCallback(() => true, []);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderGrant: handlePanResponderGrant,
      onPanResponderMove: handlePanResponderMove,
      onPanResponderRelease: handlePanResponderRelease,
      onPanResponderTerminate: handlePanResponderTerminate,
      onPanResponderTerminationRequest: handlePanResponderTerminationRequest,
      onShouldBlockNativeResponder: () => true,
    })
  ).current;

  useEffect(() => {
    return () => {
      if (longPressTimer.current) {
        clearTimeout(longPressTimer.current);
      }
      radialMenuAnimations.current.forEach((animation) => {
        animation.stop();
      });
    };
  }, []);

  return {
    panResponder,
    bubblePosition,
    setBubblePosition,
    radialMenuItems,
    isRadialMenuOpen,
    openRadialMenu,
    closeRadialMenu,
    handleShortcutSelect,
    RadialMenuComponent: ShortcutRadialMenu,
  };
}