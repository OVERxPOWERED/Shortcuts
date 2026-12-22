import React, { useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Animated,
  PanResponder,
  StyleSheet,
  Dimensions,
  Platform,
  AccessibilityInfo,
  I18nManager,
} from 'react-native';
import { Shortcut } from '../utils/shortcut';

export interface ShortcutRadialMenuProps {
  shortcuts: Shortcut[];
  onSelect: (shortcut: Shortcut) => void;
  onDismiss: () => void;
  position: { x: number; y: number };
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const RADIAL_RADIUS = 100;
const ITEM_SIZE = 60;
const MAX_ITEMS = 8;

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
  },
  container: {
    position: 'absolute',
    transform: [{ translateX: -ITEM_SIZE / 2 }, { translateY: -ITEM_SIZE / 2 }],
  },
  centerButton: {
    width: ITEM_SIZE,
    height: ITEM_SIZE,
    borderRadius: ITEM_SIZE / 2,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 8,
  },
  centerButtonText: {
    fontSize: 24,
    color: '#333',
  },
  itemContainer: {
    position: 'absolute',
    width: ITEM_SIZE,
    height: ITEM_SIZE,
    transform: [{ translateX: -ITEM_SIZE / 2 }, { translateY: -ITEM_SIZE / 2 }],
  },
  itemButton: {
    width: ITEM_SIZE,
    height: ITEM_SIZE,
    borderRadius: ITEM_SIZE / 2,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 6,
  },
  itemIcon: {
    fontSize: 24,
  },
  itemLabel: {
    position: 'absolute',
    bottom: -20,
    left: '50%',
    transform: [{ translateX: -50 }],
    fontSize: 10,
    color: '#fff',
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    whiteSpace: 'nowrap',
  },
});

export const ShortcutRadialMenu: React.FC<ShortcutRadialMenuProps> = ({
  shortcuts,
  onSelect,
  onDismiss,
  position,
}) => {
  const scaleAnim = useRef(new Animated.Value(0)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const itemAnimations = useRef<Animated.Value[]>([]).current;
  const panResponder = useRef<PanResponder | null>(null);
  const isOpen = useRef(false);
  const selectedIndex = useRef<number | null>(null);

  const itemCount = Math.min(shortcuts.length, MAX_ITEMS);
  const isRTL = I18nManager.isRTL;

  useEffect(() => {
    if (itemAnimations.length !== itemCount) {
      itemAnimations = Array.from({ length: itemCount }, () => new Animated.Value(0));
    }
  }, [itemCount]);

  const calculateItemPosition = useCallback(
    (index: number) => {
      const angleStep = (2 * Math.PI) / itemCount;
      const startAngle = -Math.PI / 2;
      const direction = isRTL ? -1 : 1;
      const angle = startAngle + direction * index * angleStep;
      
      return {
        x: Math.cos(angle) * RADIAL_RADIUS,
        y: Math.sin(angle) * RADIAL_RADIUS,
      };
    },
    [itemCount, isRTL]
  );

  const openMenu = useCallback(() => {
    isOpen.current = true;
    
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        useNativeDriver: true,
        tension: 200,
        friction: 20,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }),
      ...itemAnimations.slice(0, itemCount).map((anim, index) =>
        Animated.spring(anim, {
          toValue: 1,
          useNativeDriver: true,
          tension: 250,
          friction: 25,
          delay: index * 30,
        })
      ),
    ]).start();
  }, [scaleAnim, opacityAnim, itemAnimations, itemCount]);

  const closeMenu = useCallback(() => {
    isOpen.current = false;
    
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 0,
        useNativeDriver: true,
        tension: 200,
        friction: 25,
      }),
      Animated.timing(opacityAnim, {
        toValue: 0,
        duration: 100,
        useNativeDriver: true,
      }),
      ...itemAnimations.slice(0, itemCount).map((anim) =>
        Animated.spring(anim, {
          toValue: 0,
          useNativeDriver: true,
          tension: 200,
          friction: 25,
        })
      ),
    ]).start(() => {
      onDismiss();
    });
  }, [scaleAnim, opacityAnim, itemAnimations, itemCount, onDismiss]);

  const handleItemPress = useCallback(
    (index: number) => {
      const shortcut = shortcuts[index];
      if (!shortcut) return;

      selectedIndex.current = index;
      
      if (Platform.OS === 'ios') {
        // Haptic feedback for iOS
        const { Haptics } = require('expo-haptics');
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } else {
        // Android vibration
        const { Vibration } = require('react-native');
        Vibration.vibrate(10);
      }

      Animated.sequence([
        Animated.spring(itemAnimations[index], {
          toValue: 1.3,
          useNativeDriver: true,
          tension: 300,
          friction: 10,
        }),
        Animated.spring(itemAnimations[index], {
          toValue: 1,
          useNativeDriver: true,
          tension: 300,
          friction: 15,
        }),
      ]).start(() => {
        onSelect(shortcut);
        closeMenu();
      });
    },
    [shortcuts, itemAnimations, onSelect, closeMenu]
  );

  const handleOverlayPress = useCallback(() => {
    closeMenu();
  }, [closeMenu]);

  useEffect(() => {
    panResponder.current = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        if (!isOpen.current) {
          openMenu();
        }
      },
      onPanResponderMove: (_, gestureState) => {
        if (!isOpen.current) return;

        const { dx, dy } = gestureState;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance > RADIAL_RADIUS * 0.5) {
          const angle = Math.atan2(dy, dx);
          const direction = isRTL ? -1 : 1;
          const adjustedAngle = direction * angle + Math.PI / 2;
          const normalizedAngle = (adjustedAngle + 2 * Math.PI) % (2 * Math.PI);
          const index = Math.round((normalizedAngle / (2 * Math.PI)) * itemCount) % itemCount;
          
          if (index !== selectedIndex.current) {
            selectedIndex.current = index;
            
            if (Platform.OS === 'ios') {
              const { Haptics } = require('expo-haptics');
              Haptics.selectionAsync();
            }
          }
        }
      },
      onPanResponderRelease: (_, gestureState) => {
        if (!isOpen.current) return;

        const { dx, dy } = gestureState;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance > RADIAL_RADIUS * 0.5 && selectedIndex.current !== null) {
          handleItemPress(selectedIndex.current);
        } else {
          closeMenu();
        }
        selectedIndex.current = null;
      },
      onPanResponderTerminate: () => {
        closeMenu();
        selectedIndex.current = null;
      },
    });

    return () => {
      panResponder.current = null;
    };
  }, [openMenu, closeMenu, handleItemPress, itemCount, isRTL]);

  useEffect(() => {
    openMenu();
  }, [openMenu]);

  const centerButtonStyle: any = [
    styles.centerButton,
    {
      transform: [
        { translateX: -ITEM_SIZE / 2 },
        { translateY: -ITEM_SIZE / 2 },
        { scale: scaleAnim },
      ],
      opacity: opacityAnim,
    },
  ];

  const itemStyles = shortcuts.slice(0, MAX_ITEMS).map((_, index) => {
    const pos = calculateItemPosition(index);
    const anim = itemAnimations[index];
    
    return [
      styles.itemContainer,
      {
        transform: [
          { translateX: pos.x - ITEM_SIZE / 2 },
          { translateY: pos.y - ITEM_SIZE / 2 },
          {
            scale: anim.interpolate({
              inputRange: [0, 1],
              outputRange: [0, 1],
            }),
          },
        ],
        opacity: anim.interpolate({
          inputRange: [0, 0.3, 1],
          outputRange: [0, 0.5, 1],
        }),
      },
    ];
  });

  return (
    <View
      style={styles.overlay}
      onStartShouldSetResponder={() => true}
      onResponderGrant={handleOverlayPress}
      accessible={false}
    >
      <View
        style={{
          ...styles.container,
          left: position.x,
          top: position.y,
        }}
        {...panResponder.current?.panHandlers}
      >
        <Animated.View style={centerButtonStyle} accessible={false}>
          <Text style={styles.centerButtonText}>×</Text>
        </Animated.View>

        {shortcuts.slice(0, MAX_ITEMS).map((shortcut, index) => (
          <Animated.View
            key={shortcut.id}
            style={itemStyles[index]}
            accessibilityLabel={`Shortcut: ${shortcut.label}`}
            accessibilityRole="button"
            accessibilityHint="Drag and release to select, or tap to dismiss"
          >
            <TouchableOpacity
              onPress={() => handleItemPress(index)}
              style={styles.itemButton}
              activeOpacity={0.8}
              accessibilityLabel={shortcut.label}
              accessibilityRole="button"
            >
              <Text style={styles.itemIcon}>{shortcut.icon}</Text>
            </TouchableOpacity>
            <Text style={styles.itemLabel}>{shortcut.label}</Text>
          </Animated.View>
        ))}
      </View>
    </View>
  );
};

export default ShortcutRadialMenu;