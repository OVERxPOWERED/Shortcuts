import {
  StyleSheet,
  Text,
  View,
  Modal,
  Pressable,
  ScrollView,
  FlatList,
  Dimensions,
  NativeModules,
  TextInput,
  TouchableOpacity,
  Alert,
  Platform,
  Keyboard,
  PanResponder,
  Animated,
  Image,
} from 'react-native';
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useMMKVObject } from 'react-native-mmkv';
import { storage } from '../storage/mmkv';
import { shortcutsService, Shortcut } from '../services/shortcutsService';
import { shortcutExecutor } from '../services/shortcutExecutor';
import { useToast } from '../hooks/useToast';

const { height, width } = Dimensions.get('window');
const { InstalledApps } = NativeModules;

interface ShortcutFormData {
  name: string;
  actionType: 'app' | 'setting' | 'shortcut' | 'url' | 'intent';
  payload: string;
  icon: string;
  color: string;
  trigger: 'single' | 'double' | 'triple' | 'long';
}

const DEFAULT_FORM_DATA: ShortcutFormData = {
  name: '',
  actionType: 'app',
  payload: '',
  icon: '⚡',
  color: '#3B82F6',
  trigger: 'single',
};

const ICONS = ['⚡', '🚀', '⭐', '🔥', '💎', '🎯', '🌟', '⚙️', '📱', '🎮', '🎨', '🎵', '📷', '💡', '🔧', '🎪'];
const COLORS = ['#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#06B6D4', '#84CC16'];

export interface ShortcutSettingPanelProps {
  modalVisible: boolean;
  setModalVisible: (visible: boolean) => void;
}

export default function ShortcutSettingPanel({
  modalVisible,
  setModalVisible,
}: ShortcutSettingPanelProps) {
  const [readyToRenderModal, setReadyToRenderModal] = useState(false);
  const [settingList] = useState([
    'Airplane Mode',
    'Bluetooth',
    'Hotspot',
    'Location',
    'Screen-Rotation',
    'Wi-Fi',
  ]);
  const [appList, setAppList] = useState<Array<{ appName: string; packageName: string; icon?: string }>>([]);
  const [shortcuts, setShortcuts] = useState<Shortcut[]>([]);
  const [selectedShortcut, setSelectedShortcut] = useState<Shortcut | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState<ShortcutFormData>(DEFAULT_FORM_DATA);
  const [showFormModal, setShowFormModal] = useState(false);
  const [formErrors, setFormErrors] = useState<Partial<Record<keyof ShortcutFormData, string>>>({});
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [dragAnim] = useState(new Animated.Value(0));
  const { showToast } = useToast();

  const [mmkvShortcuts] = useMMKVObject<Shortcut[]>('shortcuts', []);

  useEffect(() => {
    if (modalVisible) {
      const timeout = setTimeout(() => setReadyToRenderModal(true), 50);
      return () => clearTimeout(timeout);
    } else {
      setReadyToRenderModal(false);
      setShowFormModal(false);
      setSelectedShortcut(null);
      setIsEditing(false);
      setFormData(DEFAULT_FORM_DATA);
      setFormErrors({});
    }
  }, [modalVisible]);

  useEffect(() => {
    InstalledApps.getInstalledApps()
      .then((apps) => {
        setAppList(
          apps
            .filter((a: any) => a.appName && a.packageName)
            .sort((a: any, b: any) => a.appName.localeCompare(b.appName))
        );
      })
      .catch((err) => console.error('Failed to load apps:', err));
  }, []);

  useEffect(() => {
    const loaded = shortcutsService.getAll();
    setShortcuts(loaded);
  }, [mmkvShortcuts]);

  const validateForm = useCallback((): boolean => {
    const errors: Partial<Record<keyof ShortcutFormData, string>> = {};
    if (!formData.name.trim()) errors.name = 'Name is required';
    if (!formData.payload.trim()) errors.payload = 'Payload is required';
    if (formData.actionType === 'app' && !formData.payload) errors.payload = 'Select an app';
    if (formData.actionType === 'setting' && !settingList.includes(formData.payload)) {
      errors.payload = 'Invalid setting';
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  }, [formData, settingList]);

  const handleSaveShortcut = useCallback(async () => {
    if (!validateForm()) return;

    const shortcut: Shortcut = {
      id: isEditing && selectedShortcut ? selectedShortcut.id : `shortcut_${Date.now()}`,
      name: formData.name.trim(),
      actionType: formData.actionType,
      payload: formData.payload,
      icon: formData.icon,
      color: formData.color,
      trigger: formData.trigger,
      enabled: true,
      order: isEditing && selectedShortcut ? selectedShortcut.order : shortcuts.length,
      createdAt: isEditing && selectedShortcut ? selectedShortcut.createdAt : Date.now(),
      updatedAt: Date.now(),
    };

    try {
      if (isEditing && selectedShortcut) {
        await shortcutsService.update(shortcut);
        showToast('Shortcut updated', 'success');
      } else {
        await shortcutsService.create(shortcut);
        showToast('Shortcut created', 'success');
      }
      setShowFormModal(false);
      setSelectedShortcut(null);
      setIsEditing(false);
      setFormData(DEFAULT_FORM_DATA);
      setFormErrors({});
    } catch (error) {
      showToast(`Failed to save: ${error}`, 'error');
    }
  }, [formData, isEditing, selectedShortcut, shortcuts.length, validateForm, showToast]);

  const handleDeleteShortcut = useCallback(async (shortcut: Shortcut) => {
    Alert.alert(
      'Delete Shortcut',
      `Are you sure you want to delete "${shortcut.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await shortcutsService.delete(shortcut.id);
              showToast('Shortcut deleted', 'success');
            } catch (error) {
              showToast(`Failed to delete: ${error}`, 'error');
            }
          },
        },
      ]
    );
  }, [showToast]);

  const handleTestShortcut = useCallback(async (shortcut: Shortcut) => {
    try {
      const result = await shortcutExecutor.execute(shortcut);
      if (result.success) {
        showToast(`Executed: ${result.message}`, 'success');
      } else {
        showToast(`Failed: ${result.message}`, 'error');
      }
    } catch (error) {
      showToast(`Execution error: ${error}`, 'error');
    }
  }, [showToast]);

  const openCreateModal = useCallback(() => {
    setIsEditing(false);
    setSelectedShortcut(null);
    setFormData(DEFAULT_FORM_DATA);
    setFormErrors({});
    setShowFormModal(true);
  }, []);

  const openEditModal = useCallback((shortcut: Shortcut) => {
    setIsEditing(true);
    setSelectedShortcut(shortcut);
    setFormData({
      name: shortcut.name,
      actionType: shortcut.actionType,
      payload: shortcut.payload,
      icon: shortcut.icon,
      color: shortcut.color,
      trigger: shortcut.trigger,
    });
    setFormErrors({});
    setShowFormModal(true);
  }, []);

  const handleReorder = useCallback(
    async (from: number, to: number) => {
      if (from === to) return;
      const newShortcuts = [...shortcuts];
      const [moved] = newShortcuts.splice(from, 1);
      newShortcuts.splice(to, 0, moved);
      const updated = newShortcuts.map((s, i) => ({ ...s, order: i }));
      try {
        await shortcutsService.reorder(updated);
        setShortcuts(updated);
        showToast('Order updated', 'success');
      } catch (error) {
        showToast(`Failed to reorder: ${error}`, 'error');
      }
    },
    [shortcuts, showToast]
  );

  const renderShortcutItem = useCallback(
    ({ item, index }: { item: Shortcut; index: number }) => (
      <Animated.View
        style={[
          styles.shortcutItem,
          { backgroundColor: item.color + '20', borderLeftColor: item.color },
          draggingIndex === index && styles.draggingItem,
        ]}
      >
        <TouchableOpacity
          onPress={() => openEditModal(item)}
          style={styles.itemContent}
          activeOpacity={0.8}
        >
          <View style={styles.iconContainer}>
            <Text style={styles.iconText}>{item.icon}</Text>
          </View>
          <View style={styles.infoContainer}>
            <Text style={styles.shortcutName}>{item.name}</Text>
            <Text style={styles.shortcutMeta}>
              {item.actionType} • {item.trigger} • {item.enabled ? 'Enabled' : 'Disabled'}
            </Text>
          </View>
        </TouchableOpacity>
        <View style={styles.actionButtons}>
          <TouchableOpacity
            onPress={() => handleTestShortcut(item)}
            style={[styles.actionButton, styles.testButton]}
            accessibilityLabel={`Test ${item.name}`}
          >
            <Text style={styles.actionButtonText}>Test</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => handleDeleteShortcut(item)}
            style={[styles.actionButton, styles.deleteButton]}
            accessibilityLabel={`Delete ${item.name}`}
          >
            <Text style={styles.actionButtonText}>Delete</Text>
          </TouchableOpacity>
        </View>
        <Pressable
          onPress={() => {}}
          onLongPress={() => setDraggingIndex(index)}
          onPressOut={() => setDraggingIndex(null)}
          style={styles.dragHandle}
          accessibilityLabel="Drag to reorder"
        >
          <Text style={styles.dragIcon}>⋮⋮</Text>
        </Pressable>
      </Animated.View>
    ),
    [draggingIndex, openEditModal, handleTestShortcut, handleDeleteShortcut]
  );

  const renderFormField = (
    label: string,
    children: React.ReactNode,
    error?: string
  ) => (
    <View style={styles.formField}>
      <Text style={styles.formLabel}>{label}</Text>
      {children}
      {error && <Text style={styles.formError}>{error}</Text>}
    </View>
  );

  if (!readyToRenderModal) return null;

  return (
    <View style={styles.container}>
      <Modal
        animationType="slide"
        visible={modalVisible}
        backdropColor="rgba(0,0,0,0.5)"
        onRequestClose={() => setModalVisible(false)}
      >
        <Pressable onPress={() => setModalVisible(false)} style={styles.backdrop} />
        <View style={styles.modalContent}>
          <View style={styles.header}>
            <Text style={styles.title}>Shortcuts</Text>
            <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.closeButton}>
              <Text style={styles.closeButtonText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.scrollView} keyboardShouldPersistTaps="handled">
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Configured Shortcuts</Text>
              {shortcuts.length === 0 ? (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyText}>No shortcuts configured</Text>
                  <Text style={styles.emptySubtext}>Tap + to create your first shortcut</Text>
                </View>
              ) : (
                <FlatList
                  data={shortcuts}
                  renderItem={renderShortcutItem}
                  keyExtractor={(item) => item.id}
                  ItemSeparatorComponent={() => <View style={styles.separator} />}
                  ListEmptyComponent={() => null}
                />
              )
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Create New Shortcut</Text>
              <TouchableOpacity onPress={openCreateModal} style={styles.createButton}>
                <Text style={styles.createButtonText}>+ Add Shortcut</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Quick Actions</Text>
              <View style={styles.quickActionsGrid}>
                {settingList.map((setting) => (
                  <TouchableOpacity
                    key={setting}
                    onPress={() => {
                      const shortcut: Shortcut = {
                        id: `shortcut_${Date.now()}`,
                        name: setting,
                        actionType: 'setting',
                        payload: setting,
                        icon: '⚙️',
                        color: '#3B82F6',
                        trigger: 'single',
                        enabled: true,
                        order: shortcuts.length,
                        createdAt: Date.now(),
                        updatedAt: Date.now(),
                      };
                      shortcutsService.create(shortcut);
                      showToast(`Added ${setting} shortcut`, 'success');
                    }}
                    style={styles.quickActionButton}
                  >
                    <Text style={styles.quickActionIcon}>⚙️</Text>
                    <Text style={styles.quickActionText}>{setting}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      <Modal
        animationType="slide"
        visible={showFormModal}
        backdropColor="rgba(0,0,0,0.5)"
        onRequestClose={() => setShowFormModal(false)}
      >
        <Pressable onPress={() => setShowFormModal(false)} style={styles.backdrop} />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.formModalContent}
          keyboardVerticalOffset={100}
        >
          <ScrollView style={styles.formScrollView} keyboardShouldPersistTaps="handled">
            <View style={styles.formHeader}>
              <Text style={styles.formTitle}>{isEditing ? 'Edit Shortcut' : 'Create Shortcut'}</Text>
              <TouchableOpacity onPress={() => setShowFormModal(false)} style={styles.closeButton}>
                <Text style={styles.closeButtonText}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.formBody}>
              {renderFormField(
                'Name *',
                <TextInput
                  style={styles.textInput}
                  value={formData.name}
                  onChangeText={(v) => setFormData({ ...formData, name: v })}
                  placeholder="My Shortcut"
                  autoCapitalize="words"
                />,
                formErrors.name
              )}

              {renderFormField(
                'Action Type *',
                <View style={styles.radioGroup}>
                  {(['app', 'setting', 'shortcut', 'url', 'intent'] as const).map((type) => (
                    <TouchableOpacity
                      key={type}
                      onPress={() => setFormData({ ...formData, actionType: type, payload: '' })}
                      style={[
                        styles.radioButton,
                        formData.actionType === type && styles.radioButtonActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.radioButtonText,
                          formData.actionType === type && styles.radioButtonTextActive,
                        ]}
                      >
                        {type.charAt(0).toUpperCase() + type.slice(1)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {renderFormField