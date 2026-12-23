import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import { colors } from '../theme';
import { RowActionsMenu } from '../components/RowActionsMenu';
import { useAuth } from '../contexts/AuthContext';
import { useHeaderAction, useHeaderSearchBox, useHeaderTitle } from '../contexts/HeaderActionContext';
import { clearScreenBackHandler, setScreenBackHandler } from '../screenBackHandler';
import Clipboard from '@react-native-clipboard/clipboard';
import { newId } from '../id';
import { syncIdeas } from '../ideaSync';
import {
  loadIdeaCategories,
  loadIdeaLastSyncedAt,
  loadIdeaPendingDeletes,
  loadIdeas,
  saveIdeaCategories,
  saveIdeaPendingDeletes,
  saveIdeas,
} from '../storage';
import type { LocalIdea, LocalIdeaCategory } from '../types';
import { stripHtml, toHtml } from '../htmlContent';
import { LoginScreen } from './LoginScreen';

export function IdeasScreen() {
  const isDarkMode = useColorScheme() === 'dark';
  const c = isDarkMode ? colors.dark : colors.light;
  const auth = useAuth();
  useHeaderTitle('Ideas');

  const [categories, setCategories] = useState<LocalIdeaCategory[]>([]);
  const [ideas, setIdeas] = useState<LocalIdea[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [activeFilterIds, setActiveFilterIds] = useState<Set<string>>(new Set());
  const [searchActive, setSearchActive] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');

  const [viewingId, setViewingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<Set<string>>(new Set());
  const [newCategoryName, setNewCategoryName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [managingCategories, setManagingCategories] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingCategoryName, setEditingCategoryName] = useState('');
  const [managingNewName, setManagingNewName] = useState('');
  const [managingError, setManagingError] = useState<string | null>(null);

  // Local-first: the screen never hits the network on its own - this reads
  // whatever was last synced (or created offline since) straight off the
  // device. Only the header sync button (below) talks to the server.
  useEffect(() => {
    let cancelled = false;
    Promise.all([loadIdeaCategories(), loadIdeas(), loadIdeaLastSyncedAt()]).then(
      ([loadedCategories, loadedIdeas, loadedLastSyncedAt]) => {
        if (cancelled) return;
        setCategories(loadedCategories);
        setIdeas(loadedIdeas);
        setLastSyncedAt(loadedLastSyncedAt);
        setLoading(false);
      }
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedSearchQuery(searchQuery), 250);
    return () => clearTimeout(timeout);
  }, [searchQuery]);

  const toggleSearch = useCallback(() => setSearchActive(prev => !prev), []);

  useEffect(() => {
    if (!searchActive) {
      setSearchQuery('');
      setDebouncedSearchQuery('');
    }
  }, [searchActive]);

  useHeaderSearchBox(
    searchActive ? { value: searchQuery, onChangeText: setSearchQuery, placeholder: 'Search ideas' } : null
  );

  const openManageCategories = useCallback(() => {
    setManagingNewName('');
    setEditingCategoryId(null);
    setManagingError(null);
    setManagingCategories(true);
  }, []);

  const runSync = useCallback(async () => {
    if (!auth.token || syncing) return;
    setSyncing(true);
    setSyncError(null);
    try {
      const result = await syncIdeas(auth.backendUrl, auth.token);
      setCategories(result.categories);
      setIdeas(result.ideas);
      setLastSyncedAt(result.lastSyncedAt);
    } catch (e) {
      setSyncError(e instanceof Error ? e.message : 'Sync failed.');
    } finally {
      setSyncing(false);
    }
  }, [auth.backendUrl, auth.token, syncing]);

  useHeaderAction('search', '🔍', 'Search ideas', toggleSearch);
  useHeaderAction('manage', '🏷', 'Manage categories', openManageCategories);
  useHeaderAction('sync', syncing ? '⏳' : '🔄', 'Sync ideas', runSync);

  useEffect(() => {
    if (syncError) Alert.alert('Sync failed', syncError);
  }, [syncError]);

  const categoryNameById = useMemo(() => new Map(categories.map(cat => [cat.id, cat.name])), [categories]);

  const filteredIdeas = useMemo(() => {
    const q = debouncedSearchQuery.trim().toLowerCase();
    return ideas.filter(idea => {
      if (activeFilterIds.size > 0 && !idea.categoryIds.some(id => activeFilterIds.has(id))) return false;
      if (q && !stripHtml(idea.content).toLowerCase().includes(q)) return false;
      return true;
    });
  }, [ideas, activeFilterIds, debouncedSearchQuery]);

  const toggleFilter = (id: string) => {
    setActiveFilterIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openAddForm = () => {
    setEditingId(null);
    setText('');
    setSelectedCategoryIds(new Set());
    setNewCategoryName('');
    setFormError(null);
    setFormOpen(true);
  };

  const openEditForm = (idea: LocalIdea) => {
    setEditingId(idea.id);
    setText(stripHtml(idea.content));
    setSelectedCategoryIds(new Set(idea.categoryIds));
    setNewCategoryName('');
    setFormError(null);
    setFormOpen(true);
  };

  const closeForm = useCallback(() => {
    setFormOpen(false);
    setEditingId(null);
    setFormError(null);
  }, []);

  useEffect(() => {
    if (!formOpen && viewingId == null && !managingCategories) return;
    const handler = () => {
      closeForm();
      setViewingId(null);
      setManagingCategories(false);
      return true;
    };
    setScreenBackHandler(handler);
    return () => clearScreenBackHandler(handler);
  }, [formOpen, viewingId, managingCategories, closeForm]);

  const toggleFormCategory = (id: string) => {
    setSelectedCategoryIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Everything below is a pure local mutation - saved to AsyncStorage
  // immediately, pushed to the server only on the next manual sync.

  const addCategoryLocally = async (name: string): Promise<LocalIdeaCategory> => {
    const created: LocalIdeaCategory = { id: newId(), name, dirty: true };
    const next = [...categories, created];
    setCategories(next);
    await saveIdeaCategories(next);
    return created;
  };

  const addNewCategoryInForm = async () => {
    const name = newCategoryName.trim();
    if (!name) return;
    const created = await addCategoryLocally(name);
    setSelectedCategoryIds(prev => new Set(prev).add(created.id));
    setNewCategoryName('');
  };

  const saveForm = async () => {
    const trimmed = text.trim();
    if (!trimmed) {
      setFormError('Write or dictate something first.');
      return;
    }
    setFormError(null);
    const html = toHtml(trimmed);
    const categoryIds = [...selectedCategoryIds];
    const now = new Date().toISOString();

    let next: LocalIdea[];
    if (editingId != null) {
      next = ideas.map(idea =>
        idea.id === editingId ? { ...idea, content: html, categoryIds, updatedAt: now, dirty: true } : idea
      );
    } else {
      const created: LocalIdea = {
        id: newId(),
        content: html,
        categoryIds,
        createdAt: now,
        updatedAt: now,
        dirty: true,
      };
      next = [...ideas, created];
    }
    setIdeas(next);
    await saveIdeas(next);
    closeForm();
  };

  const deleteIdeaPrompt = (idea: LocalIdea) => {
    Alert.alert('Delete idea?', 'This idea will be permanently deleted.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            const next = ideas.filter(i => i.id !== idea.id);
            setIdeas(next);
            await saveIdeas(next);
            const pending = await loadIdeaPendingDeletes();
            await saveIdeaPendingDeletes({ ...pending, ideaIds: [...pending.ideaIds, idea.id] });
          })();
        },
      },
    ]);
  };

  const closeManageCategories = () => {
    setManagingCategories(false);
    setEditingCategoryId(null);
  };

  const addManagedCategory = async () => {
    const name = managingNewName.trim();
    if (!name) return;
    setManagingError(null);
    await addCategoryLocally(name);
    setManagingNewName('');
  };

  const saveRenamedCategory = async (id: string) => {
    const name = editingCategoryName.trim();
    if (!name) return;
    setManagingError(null);
    const next = categories.map(cat => (cat.id === id ? { ...cat, name, dirty: true } : cat));
    setCategories(next);
    await saveIdeaCategories(next);
    setEditingCategoryId(null);
  };

  const deleteManagedCategory = (category: LocalIdeaCategory) => {
    Alert.alert(
      'Delete category?',
      `"${category.name}" will be deleted. Ideas tagged with it just lose this tag - they are not deleted.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              const nextCategories = categories.filter(cat => cat.id !== category.id);
              const nextIdeas = ideas.map(idea =>
                idea.categoryIds.includes(category.id)
                  ? { ...idea, categoryIds: idea.categoryIds.filter(id => id !== category.id), dirty: true }
                  : idea
              );
              setCategories(nextCategories);
              setIdeas(nextIdeas);
              setActiveFilterIds(prev => {
                const next = new Set(prev);
                next.delete(category.id);
                return next;
              });
              await Promise.all([saveIdeaCategories(nextCategories), saveIdeas(nextIdeas)]);
              const pending = await loadIdeaPendingDeletes();
              await saveIdeaPendingDeletes({ ...pending, categoryIds: [...pending.categoryIds, category.id] });
            })();
          },
        },
      ]
    );
  };

  const styles = makeStyles(c);

  if (!auth.token) return <LoginScreen />;

  const viewingIdea = viewingId != null ? ideas.find(i => i.id === viewingId) ?? null : null;

  if (managingCategories) {
    return (
      <View style={styles.container}>
        <View style={styles.manageHeader}>
          <Text style={styles.formTitle}>Manage categories</Text>
          <Pressable onPress={closeManageCategories}>
            <Text style={styles.closeLink}>Done</Text>
          </Pressable>
        </View>
        <View style={styles.manageAddRow}>
          <TextInput
            value={managingNewName}
            onChangeText={setManagingNewName}
            placeholder="New category name"
            placeholderTextColor={c.textMuted}
            style={styles.manageInput}
            onSubmitEditing={() => void addManagedCategory()}
          />
          <Pressable
            onPress={() => void addManagedCategory()}
            disabled={!managingNewName.trim()}
            style={[styles.addSmallButton, !managingNewName.trim() && styles.buttonDisabled]}
          >
            <Text style={styles.addSmallButtonText}>Add</Text>
          </Pressable>
        </View>
        {managingError ? <Text style={styles.error}>{managingError}</Text> : null}
        <ScrollView contentContainerStyle={styles.list}>
          {categories.length === 0 ? (
            <Text style={styles.empty}>No categories yet.</Text>
          ) : (
            categories.map(cat => (
              <View key={cat.id} style={styles.row}>
                {editingCategoryId === cat.id ? (
                  <View style={styles.manageEditRow}>
                    <TextInput
                      value={editingCategoryName}
                      onChangeText={setEditingCategoryName}
                      autoFocus
                      style={styles.manageInput}
                      onSubmitEditing={() => void saveRenamedCategory(cat.id)}
                    />
                    <Pressable onPress={() => void saveRenamedCategory(cat.id)} style={styles.addSmallButton}>
                      <Text style={styles.addSmallButtonText}>Save</Text>
                    </Pressable>
                    <Pressable onPress={() => setEditingCategoryId(null)} style={styles.cancelButton}>
                      <Text style={styles.cancelButtonText}>Cancel</Text>
                    </Pressable>
                  </View>
                ) : (
                  <>
                    <View style={styles.rowMain}>
                      <Text style={styles.rowText}>{cat.name}</Text>
                    </View>
                    <RowActionsMenu
                      c={c}
                      items={[
                        {
                          label: 'Rename',
                          onPress: () => {
                            setEditingCategoryId(cat.id);
                            setEditingCategoryName(cat.name);
                          },
                        },
                        { label: 'Delete', onPress: () => deleteManagedCategory(cat), danger: true },
                      ]}
                    />
                  </>
                )}
              </View>
            ))
          )}
        </ScrollView>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior="height">
      {viewingIdea ? (
        <View style={styles.form}>
          <View style={styles.viewHeader}>
            <Text style={styles.formTitle}>Idea</Text>
            <Pressable onPress={() => setViewingId(null)}>
              <Text style={styles.closeLink}>Close</Text>
            </Pressable>
          </View>
          <CategoryChipsRow c={c} categoryIds={viewingIdea.categoryIds} categoryNameById={categoryNameById} />
          <ScrollView>
            <Text style={styles.viewText}>{stripHtml(viewingIdea.content) || '(empty)'}</Text>
          </ScrollView>
        </View>
      ) : formOpen ? (
        <ScrollView style={styles.form} contentContainerStyle={styles.formContent}>
          <Text style={styles.formTitle}>{editingId != null ? 'Edit idea' : 'New idea'}</Text>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Type, or tap the keyboard's mic to dictate…"
            placeholderTextColor={c.textMuted}
            multiline
            autoFocus
            style={styles.textArea}
          />
          <Text style={styles.sectionLabel}>Categories</Text>
          {categories.length === 0 ? (
            <Text style={styles.empty}>No categories yet - add one below.</Text>
          ) : (
            <ChipRow c={c} categories={categories} activeIds={selectedCategoryIds} onToggle={toggleFormCategory} />
          )}
          <View style={styles.manageAddRow}>
            <TextInput
              value={newCategoryName}
              onChangeText={setNewCategoryName}
              placeholder="New category name"
              placeholderTextColor={c.textMuted}
              style={styles.manageInput}
              onSubmitEditing={() => void addNewCategoryInForm()}
            />
            <Pressable
              onPress={() => void addNewCategoryInForm()}
              disabled={!newCategoryName.trim()}
              style={[styles.addSmallButton, !newCategoryName.trim() && styles.buttonDisabled]}
            >
              <Text style={styles.addSmallButtonText}>+ Add</Text>
            </Pressable>
          </View>
          {formError ? <Text style={styles.error}>{formError}</Text> : null}
          <View style={styles.formActions}>
            <Pressable onPress={closeForm} style={styles.cancelButton}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </Pressable>
            <Pressable onPress={() => void saveForm()} style={styles.addButton}>
              <Text style={styles.addButtonText}>Save</Text>
            </Pressable>
          </View>
        </ScrollView>
      ) : (
        <>
          {categories.length > 0 ? (
            <View style={styles.filterBarWrap}>
              <ChipRow c={c} categories={categories} activeIds={activeFilterIds} onToggle={toggleFilter} />
            </View>
          ) : null}
          <ScrollView contentContainerStyle={styles.list}>
            {loading ? (
              <ActivityIndicator style={styles.loading} color={c.accent} />
            ) : filteredIdeas.length === 0 ? (
              <Text style={styles.empty}>
                {ideas.length > 0
                  ? 'No ideas match the current filters.'
                  : lastSyncedAt == null
                    ? 'No ideas yet - tap the sync icon above to load from the server, or "+" to write one.'
                    : 'No ideas yet - tap "+" to add your first one.'}
              </Text>
            ) : (
              filteredIdeas.map(idea => (
                <IdeaRow
                  key={idea.id}
                  idea={idea}
                  c={c}
                  categoryNameById={categoryNameById}
                  onView={() => setViewingId(idea.id)}
                  onEdit={() => openEditForm(idea)}
                  onDelete={() => deleteIdeaPrompt(idea)}
                />
              ))
            )}
          </ScrollView>
          <Pressable onPress={openAddForm} style={styles.fab} accessibilityLabel="Add idea">
            <Text style={styles.fabIcon}>+</Text>
          </Pressable>
        </>
      )}
    </KeyboardAvoidingView>
  );
}

function ChipRow({
  c,
  categories,
  activeIds,
  onToggle,
}: {
  c: typeof colors.light;
  categories: LocalIdeaCategory[];
  activeIds: Set<string>;
  onToggle: (id: string) => void;
}) {
  const styles = makeStyles(c);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
      {categories.map(cat => {
        const active = activeIds.has(cat.id);
        return (
          <Pressable
            key={cat.id}
            onPress={() => onToggle(cat.id)}
            style={[styles.chip, active && styles.chipActive]}
          >
            <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat.name}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function CategoryChipsRow({
  c,
  categoryIds,
  categoryNameById,
}: {
  c: typeof colors.light;
  categoryIds: string[];
  categoryNameById: Map<string, string>;
}) {
  const styles = makeStyles(c);
  if (categoryIds.length === 0) return null;
  return (
    <View style={styles.readOnlyChipRow}>
      {categoryIds.map(id => (
        <View key={id} style={styles.readOnlyChip}>
          <Text style={styles.readOnlyChipText}>{categoryNameById.get(id) ?? 'Unknown'}</Text>
        </View>
      ))}
    </View>
  );
}

function IdeaRow({
  idea,
  c,
  categoryNameById,
  onView,
  onEdit,
  onDelete,
}: {
  idea: LocalIdea;
  c: typeof colors.light;
  categoryNameById: Map<string, string>;
  onView: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const preview = stripHtml(idea.content) || '(empty)';
  const styles = makeStyles(c);

  return (
    <View style={styles.row}>
      <View style={styles.rowMain}>
        <Text style={styles.rowText} numberOfLines={2}>
          {preview}
        </Text>
        <CategoryChipsRow c={c} categoryIds={idea.categoryIds} categoryNameById={categoryNameById} />
      </View>
      <RowActionsMenu
        c={c}
        items={[
          { label: 'View', onPress: onView },
          { label: 'Edit', onPress: onEdit },
          { label: 'Copy', onPress: () => Clipboard.setString(preview) },
          { label: 'Delete', onPress: onDelete, danger: true },
        ]}
      />
    </View>
  );
}

function makeStyles(c: typeof colors.light) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },
    loading: { marginTop: 32 },
    empty: { color: c.textMuted, textAlign: 'center', marginTop: 16, paddingHorizontal: 16 },
    error: { color: c.danger, fontSize: 13, marginHorizontal: 16, marginTop: 12 },
    list: { padding: 16, paddingBottom: 96, gap: 10 },
    filterBarWrap: { paddingTop: 12, paddingBottom: 4 },
    chipRow: { paddingHorizontal: 16, gap: 8 },
    chip: {
      paddingVertical: 6,
      paddingHorizontal: 12,
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      backgroundColor: c.surface,
    },
    chipActive: { backgroundColor: c.accent, borderColor: c.accent },
    chipText: { color: c.text, fontSize: 12 },
    chipTextActive: { color: '#ffffff', fontWeight: '600' },
    readOnlyChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
    readOnlyChip: {
      paddingVertical: 2,
      paddingHorizontal: 8,
      borderRadius: 10,
      backgroundColor: c.surface,
    },
    readOnlyChipText: { color: c.accent, fontSize: 11, fontWeight: '600' },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: c.surface,
      borderRadius: 10,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      padding: 12,
    },
    rowMain: { flex: 1, gap: 4 },
    rowText: { color: c.text, fontSize: 14 },
    fab: {
      position: 'absolute',
      right: 16,
      bottom: 16,
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: c.accent,
      alignItems: 'center',
      justifyContent: 'center',
      elevation: 4,
      shadowColor: '#000',
      shadowOpacity: 0.2,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 3 },
    },
    fabIcon: { fontSize: 24 },
    form: { margin: 16, padding: 14, borderRadius: 10, backgroundColor: c.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, flex: 1 },
    formContent: { gap: 10, paddingBottom: 16 },
    formTitle: { color: c.text, fontSize: 14, fontWeight: '700' },
    sectionLabel: { color: c.text, fontSize: 13, fontWeight: '600', marginTop: 4 },
    viewHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    closeLink: { color: c.accent, fontSize: 13, fontWeight: '600' },
    viewText: { color: c.text, fontSize: 15, lineHeight: 22, marginTop: 10 },
    textArea: {
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 8,
      color: c.text,
      backgroundColor: c.background,
      minHeight: 120,
      textAlignVertical: 'top',
    },
    formActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 12, marginTop: 8 },
    cancelButton: { paddingVertical: 8, paddingHorizontal: 12, justifyContent: 'center' },
    cancelButtonText: { color: c.textMuted },
    addButton: {
      backgroundColor: c.accent,
      borderRadius: 8,
      paddingVertical: 8,
      paddingHorizontal: 16,
      justifyContent: 'center',
    },
    addButtonText: { color: '#ffffff', fontWeight: '600' },
    manageHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingTop: 16,
    },
    manageAddRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, marginTop: 12 },
    manageEditRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
    manageInput: {
      flex: 1,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 8,
      color: c.text,
      backgroundColor: c.background,
    },
    addSmallButton: {
      backgroundColor: c.accent,
      borderRadius: 8,
      paddingVertical: 8,
      paddingHorizontal: 12,
      justifyContent: 'center',
    },
    addSmallButtonText: { color: '#ffffff', fontWeight: '600', fontSize: 13 },
    buttonDisabled: { opacity: 0.5 },
  });
}
