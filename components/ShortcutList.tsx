import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { Shortcut, getAllCategories, getShortcutsGroupedByCategory, getShortcutsByCategory } from '../services/shortcuts';

interface ShortcutListProps {
  shortcuts?: Shortcut[];
  shortcutListTitle?: string;
  setShortcut?: (action: string, shortcut: Shortcut) => void;
  activeShortcut?: Shortcut | null;
  handleDelete?: (action: string, index: number) => void;
}

export default function ShortcutList({
  shortcuts: initialShortcuts = [],
  shortcutListTitle = 'Shortcuts',
  setShortcut,
  activeShortcut,
  handleDelete,
}: ShortcutListProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [categories, setCategories] = useState<string[]>([]);
  const [groupedShortcuts, setGroupedShortcuts] = useState<Record<string, Shortcut[]>>({});
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      try {
        setIsLoading(true);
        const [cats, grouped] = await Promise.all([
          getAllCategories(),
          getShortcutsGroupedByCategory(),
        ]);
        setCategories(cats);
        setGroupedShortcuts(grouped);
      } catch (error) {
        console.error('Failed to load shortcuts:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, []);

  const allShortcuts = useMemo(() => {
    return Object.values(groupedShortcuts).flat();
  }, [groupedShortcuts]);

  const displayShortcuts = useMemo(() => {
    if (selectedCategory === 'all') {
      return groupedShortcuts;
    }
    return { [selectedCategory]: groupedShortcuts[selectedCategory] || [] };
  }, [selectedCategory, groupedShortcuts]);

  const handleShortcutPress = (shortcut: Shortcut) => {
    if (setShortcut) {
      setShortcut(shortcut.action, shortcut);
    }
  };

  const handleDeletePress = (action: string, index: number) => {
    if (handleDelete) {
      handleDelete(action, index);
    }
  };

  const getRadioColor = (shortcut: Shortcut) => {
    if (shortcut.task === 'Launch App') {
      return shortcut.packageName === activeShortcut?.packageName ? 'black' : 'transparent';
    }
    return shortcut.settingName === activeShortcut?.settingName ? 'black' : 'transparent';
  };

  if (isLoading) {
    return (
      <View style={Style.loadingContainer}>
        <Text style={Style.loadingText}>Loading shortcuts...</Text>
      </View>
    );
  }

  return (
    <View style={[Style.shortcutList, Style.section]}>
      <Text style={Style.shortcutListTitle}>{shortcutListTitle}</Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={Style.categoryTabsContainer}
        style={Style.categoryTabsScroll}
      >
        <TouchableOpacity
          style={[
            Style.categoryTab,
            selectedCategory === 'all' && Style.categoryTabActive,
          ]}
          onPress={() => setSelectedCategory('all')}
        >
          <Text
            style={[
              Style.categoryTabText,
              selectedCategory === 'all' && Style.categoryTabTextActive,
            ]}
          >
            All
          </Text>
        </TouchableOpacity>
        {categories.map((category) => (
          <TouchableOpacity
            key={category}
            style={[
              Style.categoryTab,
              selectedCategory === category && Style.categoryTabActive,
            ]}
            onPress={() => setSelectedCategory(category)}
          >
            <Text
              style={[
                Style.categoryTabText,
                selectedCategory === category && Style.categoryTabTextActive,
              ]}
            >
              {category}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView contentContainerStyle={Style.shortcutListScroll}>
        {Object.entries(displayShortcuts).map(([category, shortcuts]) => (
          <View key={category} style={Style.categorySection}>
            {selectedCategory === 'all' && (
              <Text style={Style.categoryHeader}>{category}</Text>
            )}
            {shortcuts.map((shortcut, index) => (
              <View key={`${category}-${index}`} style={Style.shortcutListItem}>
                <TouchableOpacity
                  onPress={() => handleShortcutPress(shortcut)}
                  style={Style.shortcutListItemButton}
                  activeOpacity={0.7}
                >
                  <Text style={Style.shortcutListItemText}>
                    {shortcut.task === 'Change Settings'
                      ? shortcut.settingName
                      : shortcut.appName}
                  </Text>
                  <View
                    style={[
                      Style.radio,
                      { backgroundColor: getRadioColor(shortcut) },
                    ]}
                  ></View>
                </TouchableOpacity>
                <TouchableOpacity
                  style={Style.shortcutListItemDeleteButton}
                  onPress={() => handleDeletePress(shortcut.action, index)}
                  activeOpacity={0.7}
                >
                  <Text style={Style.shortcutListItemDeleteButtonText}>🗑️</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        ))}
        {Object.keys(displayShortcuts).length === 0 && (
          <View style={Style.emptyState}>
            <Text style={Style.emptyStateText}>
              {selectedCategory === 'all'
                ? 'No shortcuts available'
                : `No shortcuts in ${selectedCategory}`}
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const Style = StyleSheet.create({
  section: {
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#000',
    padding: 10,
    marginTop: 10,
  },
  shortcutList: {
    width: '95%',
    gap: 10,
  },
  shortcutListTitle: {
    fontSize: 25,
    fontWeight: 'bold',
    color: '#000',
    textAlign: 'center',
    marginBottom: 10,
  },
  categoryTabsScroll: {
    marginBottom: 10,
  },
  categoryTabsContainer: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  categoryTab: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#000',
    backgroundColor: '#fff',
  },
  categoryTabActive: {
    backgroundColor: '#000',
  },
  categoryTabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#000',
  },
  categoryTabTextActive: {
    color: '#fff',
  },
  categorySection: {
    marginBottom: 16,
  },
  categoryHeader: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#000',
    marginBottom: 8,
    paddingLeft: 4,
  },
  shortcutListScroll: {
    paddingBottom: 10,
  },
  shortcutListItem: {
    height: 50,
    borderColor: '#000',
    borderWidth: 2,
    borderRadius: 10,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 3,
    flexDirection: 'row',
    paddingHorizontal: 5,
  },
  shortcutListItemButton: {
    height: 50,
    alignItems: 'center',
    justifyContent: 'space-between',
    flexDirection: 'row',
    width: '85%',
    paddingHorizontal: 10,
  },
  shortcutListItemText: {
    fontSize: 20,
    color: '#000',
    flex: 1,
  },
  shortcutListItemDeleteButton: {
    height: 35,
    borderColor: 'black',
    borderWidth: 2,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    width: '10%',
  },
  shortcutListItemDeleteButtonText: {
    fontSize: 15,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: '#000',
  },
  loadingContainer: {
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 16,
    color: '#666',
  },
  emptyState: {
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyStateText: {
    fontSize: 16,
    color: '#999',
    textAlign: 'center',
  },
});