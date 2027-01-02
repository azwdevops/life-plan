import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { RowActionsMenu } from '../components/RowActionsMenu';
import { playClip, stopPlayback, subscribeToPlaybackEnd, subscribeToPlaybackErrors } from '../audioPlayer';
import { loadListenedApp, saveListenedApp } from '../storage';
import { requestMicrophonePermission } from '../nativeSoundRecorder';
import {
  deleteAppRecording,
  getAppListenerState,
  listAppRecordings,
  listInstalledApps,
  requestNotificationPermission,
  startAppListening,
  stopAppListening,
  subscribeToAppListenerUpdates,
  type AppListenerState,
  type AppRecording,
  type InstalledApp,
} from '../nativeAppListener';

function formatDuration(totalSeconds: number): string {
  const s = Math.round(totalSeconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function formatDateTime(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function AppListenerScreen() {
  const isDarkMode = useColorScheme() === 'dark';
  const c = isDarkMode ? colors.dark : colors.light;
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<AppListenerState | null>(null);
  const [recordings, setRecordings] = useState<AppRecording[]>([]);
  const [selected, setSelected] = useState<InstalledApp | null>(null);
  const [apps, setApps] = useState<InstalledApp[] | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [playingFile, setPlayingFile] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [nextState, nextRecordings] = await Promise.all([getAppListenerState(), listAppRecordings()]);
    setState(nextState);
    setRecordings(nextRecordings);
  }, []);

  useEffect(() => {
    void refresh();
    void loadListenedApp().then(setSelected);
    const unsubscribeUpdates = subscribeToAppListenerUpdates(() => void refresh());
    const appState = AppState.addEventListener('change', next => {
      if (next === 'active') void refresh();
    });
    const unsubscribeEnd = subscribeToPlaybackEnd(() => setPlayingFile(null));
    const unsubscribeErrors = subscribeToPlaybackErrors(message => {
      setPlayingFile(null);
      setError(message);
    });
    return () => {
      unsubscribeUpdates();
      appState.remove();
      unsubscribeEnd();
      unsubscribeErrors();
    };
  }, [refresh]);

  const openPicker = async () => {
    setQuery('');
    setPickerOpen(true);
    try {
      setApps(await listInstalledApps());
    } catch (e) {
      setPickerOpen(false);
      setError(e instanceof Error ? e.message : 'Could not list apps');
    }
  };

  const selectApp = async (app: InstalledApp) => {
    setSelected(app);
    setPickerOpen(false);
    setError(null);
    await saveListenedApp(app);
  };

  const onToggle = async (value: boolean) => {
    setError(null);
    try {
      if (!value) {
        await stopAppListening();
        return;
      }
      if (!selected) {
        await openPicker();
        return;
      }
      if (!(await requestMicrophonePermission())) {
        Alert.alert('Microphone permission required', 'Android needs it to capture app audio. The microphone is not recorded.');
        return;
      }
      await requestNotificationPermission();
      await startAppListening(selected.packageName);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not change listening');
    }
  };

  const togglePlay = async (recording: AppRecording) => {
    setError(null);
    try {
      if (playingFile === recording.fileName) {
        await stopPlayback();
        setPlayingFile(null);
        return;
      }
      await playClip(encodeURI(`file://${recording.path}`), recording.fileName);
      setPlayingFile(recording.fileName);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not play recording');
    }
  };

  const removeRecording = (recording: AppRecording) => {
    Alert.alert('Delete recording?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (playingFile === recording.fileName) {
            await stopPlayback();
            setPlayingFile(null);
          }
          await deleteAppRecording(recording.fileName);
          await refresh();
        },
      },
    ]);
  };

  const styles = makeStyles(c);
  const listening = state?.isListening ?? false;
  const supported = state?.supported ?? true;
  const notice = !supported ? 'App Listener needs Android 10 or later.' : error ?? state?.message;
  const filteredApps = (apps ?? []).filter(app => app.appName.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <View style={styles.container}>
      <FlatList
        data={recordings}
        keyExtractor={item => item.fileName}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.card}>
              <Pressable
                onPress={() => void openPicker()}
                disabled={listening || !supported}
                style={[styles.appRow, listening && styles.disabled]}
              >
                {selected ? <Image source={{ uri: selected.icon }} style={styles.appIcon} /> : null}
                <Text style={styles.appName} numberOfLines={1}>
                  {selected ? selected.appName : 'Choose an app'}
                </Text>
                <Text style={styles.chevron}>›</Text>
              </Pressable>
              <View style={styles.toggleRow}>
                <Text style={styles.toggleLabel}>
                  {state?.isRecording ? 'Recording…' : listening ? 'Listening…' : 'Listen'}
                </Text>
                <Switch value={listening} onValueChange={value => void onToggle(value)} disabled={!supported} />
              </View>
            </View>
            {notice ? (
              <View style={styles.notice}>
                <Text style={styles.noticeText}>{notice}</Text>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={<Text style={styles.empty}>No recordings yet.</Text>}
        renderItem={({ item }) => {
          const isPlaying = playingFile === item.fileName;
          return (
            <View style={styles.row}>
              <View style={styles.rowMain}>
                <Text style={styles.rowText} numberOfLines={1}>
                  {item.appName}
                </Text>
                <Text style={styles.rowMeta}>
                  {formatDateTime(item.createdAtMillis)} · {formatDuration(item.durationSeconds)}
                </Text>
              </View>
              <Pressable
                onPress={() => void togglePlay(item)}
                hitSlop={8}
                accessibilityLabel={isPlaying ? 'Stop' : 'Play'}
              >
                <Text style={isPlaying ? styles.stopIcon : styles.playIcon}>{isPlaying ? '⏹' : '▶'}</Text>
              </Pressable>
              <RowActionsMenu c={c} items={[{ label: 'Delete', onPress: () => removeRecording(item), danger: true }]} />
            </View>
          );
        }}
      />

      <Modal visible={pickerOpen} animationType="slide" onRequestClose={() => setPickerOpen(false)}>
        <View style={[styles.picker, { paddingTop: insets.top + 8, paddingBottom: insets.bottom }]}>
          <View style={styles.pickerHeader}>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search apps"
              placeholderTextColor={c.textMuted}
              style={styles.search}
            />
            <Pressable onPress={() => setPickerOpen(false)} hitSlop={10} accessibilityLabel="Close">
              <Text style={styles.close}>✕</Text>
            </Pressable>
          </View>
          {apps === null ? (
            <ActivityIndicator color={c.accent} style={styles.loading} />
          ) : (
            <FlatList
              data={filteredApps}
              keyExtractor={item => item.packageName}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <Pressable onPress={() => void selectApp(item)} style={styles.pickerRow}>
                  <Image source={{ uri: item.icon }} style={styles.appIcon} />
                  <Text style={styles.appName} numberOfLines={1}>
                    {item.appName}
                  </Text>
                </Pressable>
              )}
            />
          )}
        </View>
      </Modal>
    </View>
  );
}

function makeStyles(c: typeof colors.light) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },
    list: { padding: 16, gap: 10 },
    header: { gap: 12, marginBottom: 6 },
    card: {
      padding: 14,
      borderRadius: 10,
      backgroundColor: c.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      gap: 14,
    },
    appRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40 },
    disabled: { opacity: 0.5 },
    appIcon: { width: 40, height: 40 },
    appName: { flex: 1, color: c.text, fontSize: 15, fontWeight: '500' },
    chevron: { color: c.textMuted, fontSize: 22 },
    toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    toggleLabel: { color: c.text, fontSize: 15, fontWeight: '600' },
    notice: {
      padding: 10,
      borderRadius: 8,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.danger,
      backgroundColor: c.surface,
    },
    noticeText: { color: c.danger, fontSize: 13 },
    empty: { color: c.textMuted, textAlign: 'center', marginTop: 32 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: c.surface,
      borderRadius: 10,
      padding: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    rowMain: { flex: 1, gap: 2 },
    rowText: { color: c.text, fontSize: 14, fontWeight: '500' },
    rowMeta: { color: c.textMuted, fontSize: 12 },
    playIcon: { color: c.accent, fontSize: 18 },
    stopIcon: { color: c.danger, fontSize: 18 },
    picker: { flex: 1, backgroundColor: c.background },
    pickerHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
    search: {
      flex: 1,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 8,
      color: c.text,
      backgroundColor: c.surface,
    },
    close: { color: c.textMuted, fontSize: 18 },
    loading: { marginTop: 32 },
    pickerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  });
}
