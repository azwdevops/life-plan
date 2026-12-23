import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import { pickDirectory } from '@react-native-documents/picker';
import { colors, type ThemeColors } from '../theme';
import { newId } from '../id';
import {
  loadBeatBpmOverrides,
  loadBeatsFolder,
  saveBeatBpmOverrides,
  saveBeatsFolder,
} from '../storage';
import { listAudioFiles, type PlaylistTrack } from '../nativeFolderPlaylist';
import { useHeaderAction, useHeaderTitle } from '../contexts/HeaderActionContext';
import { clampBpm, displayName, formatBpm, MAX_BPM, MIN_BPM, parseBpm, speedForBpm } from '../bpm';
import {
  clearBeat,
  loadAndPlayBeat,
  setBeatRate,
  stopBeat,
  subscribeToBeatPlaybackErrors,
  subscribeToBeatPlaybackState,
  toggleBeatPlayPause,
} from '../beatPlayer';
import type { Beat, BeatsFolder } from '../types';

function BpmStepButton({ label, step, onStep, c }: { label: string; step: number; onStep: (delta: number) => void; c: ThemeColors }) {
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const repeatsRef = useRef(0);
  const onStepRef = useRef(onStep);
  onStepRef.current = onStep;

  const clearTimers = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (intervalRef.current) clearInterval(intervalRef.current);
    timeoutRef.current = null;
    intervalRef.current = null;
  }, []);

  const start = useCallback(() => {
    onStepRef.current(step);
    repeatsRef.current = 0;
    timeoutRef.current = setTimeout(() => {
      intervalRef.current = setInterval(() => {
        onStepRef.current(repeatsRef.current < 8 ? step : step * 5);
        repeatsRef.current += 1;
      }, 110);
    }, 400);
  }, [step]);

  useEffect(() => clearTimers, [clearTimers]);

  const styles = makeStepButtonStyles(c);
  return (
    <Pressable onPressIn={start} onPressOut={clearTimers} hitSlop={8} accessibilityLabel={label === '+' ? 'Increase tempo' : 'Decrease tempo'} style={styles.button}>
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

function BpmEntryModal({
  beat,
  onConfirm,
  onDismiss,
  c,
}: {
  beat: Beat;
  onConfirm: (bpm: number) => void;
  onDismiss: () => void;
  c: ThemeColors;
}) {
  const [text, setText] = useState('');
  const value = Number(text);
  const valid = text.trim() !== '' && !Number.isNaN(value) && value >= MIN_BPM && value <= MAX_BPM;
  const styles = makeModalStyles(c);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onDismiss}>
      <Pressable style={styles.backdrop} onPress={onDismiss}>
        <Pressable style={styles.dialog} onPress={() => {}}>
          <Text style={styles.title}>Original tempo</Text>
          <Text style={styles.body}>
            No tempo was found in the file name of {displayName(beat.fileName)}. Enter its original BPM once and it
            will be remembered.
          </Text>
          <TextInput
            value={text}
            onChangeText={t => setText(t.replace(/[^0-9.]/g, ''))}
            keyboardType="decimal-pad"
            placeholder="BPM"
            placeholderTextColor={c.textMuted}
            autoFocus
            style={styles.input}
          />
          <View style={styles.actions}>
            <Pressable onPress={onDismiss} style={styles.actionButton}>
              <Text style={styles.actionText}>Cancel</Text>
            </Pressable>
            <Pressable onPress={() => valid && onConfirm(value)} disabled={!valid} style={styles.actionButton}>
              <Text style={[styles.actionText, styles.actionTextPrimary, !valid && styles.actionTextDisabled]}>
                Play
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function BeatsScreen() {
  const isDarkMode = useColorScheme() === 'dark';
  const c = isDarkMode ? colors.dark : colors.light;

  const [folder, setFolder] = useState<BeatsFolder | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [rawFiles, setRawFiles] = useState<PlaylistTrack[]>([]);
  const [bpmOverrides, setBpmOverrides] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const [playError, setPlayError] = useState<string | null>(null);

  const [current, setCurrent] = useState<Beat | null>(null);
  const [originalBpm, setOriginalBpm] = useState<number | null>(null);
  const [bpm, setBpm] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [pendingBpmBeat, setPendingBpmBeat] = useState<Beat | null>(null);

  useHeaderTitle('Beats');

  const beats = useMemo<Beat[]>(() => {
    return rawFiles
      .map(file => ({
        uri: file.uri,
        fileName: file.fileName,
        bpm: parseBpm(file.fileName) ?? bpmOverrides[file.uri] ?? null,
      }))
      .sort((a, b) => displayName(a.fileName).toLowerCase().localeCompare(displayName(b.fileName).toLowerCase()));
  }, [rawFiles, bpmOverrides]);

  const refreshFolder = useCallback(async (target?: BeatsFolder) => {
    const f = target ?? folder;
    if (!f) return;
    setLoading(true);
    setLoadError(null);
    try {
      const contents = await listAudioFiles(f.folderUri);
      setRawFiles(contents.files);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not read folder');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folder]);

  useEffect(() => {
    void (async () => {
      const [savedFolder, overrides] = await Promise.all([loadBeatsFolder(), loadBeatBpmOverrides()]);
      setBpmOverrides(overrides);
      setFolder(savedFolder);
      setInitialized(true);
      if (savedFolder) await refreshFolder(savedFolder);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => subscribeToBeatPlaybackState(setIsPlaying), []);
  useEffect(() => subscribeToBeatPlaybackErrors(setPlayError), []);

  useHeaderAction('refresh', '⟳', 'Refresh folder', useCallback(() => void refreshFolder(), [refreshFolder]));

  const pickFolder = useCallback(async () => {
    setPickError(null);
    try {
      const result = await pickDirectory({ requestLongTermAccess: true });
      const contents = await listAudioFiles(result.uri);
      const next: BeatsFolder = {
        id: newId(),
        name: contents.folderName,
        folderUri: result.uri,
        createdAt: new Date().toISOString(),
      };
      await saveBeatsFolder(next);
      await clearBeat();
      setFolder(next);
      setRawFiles(contents.files);
      setCurrent(null);
      setOriginalBpm(null);
      setBpm(null);
      setPlayError(null);
    } catch (e) {
      setPickError(e instanceof Error ? e.message : 'Could not load folder');
    }
  }, []);

  useHeaderAction('folder', '📁', 'Change folder', pickFolder);

  const start = useCallback(async (beat: Beat, bpmValue: number) => {
    setPlayError(null);
    setCurrent(beat);
    setOriginalBpm(bpmValue);
    setBpm(bpmValue);
    try {
      await loadAndPlayBeat(beat.uri, beat.fileName, 1);
    } catch (e) {
      setPlayError(e instanceof Error ? e.message : 'Could not play this file');
    }
  }, []);

  const selectBeat = useCallback(
    (beat: Beat) => {
      setPlayError(null);
      if (current?.uri === beat.uri) {
        void toggleBeatPlayPause();
        return;
      }
      if (beat.bpm == null) {
        setPendingBpmBeat(beat);
        return;
      }
      void start(beat, beat.bpm);
    },
    [current, start]
  );

  const confirmBpm = useCallback(
    (value: number) => {
      const beat = pendingBpmBeat;
      if (!beat) return;
      const nextOverrides = { ...bpmOverrides, [beat.uri]: value };
      setBpmOverrides(nextOverrides);
      void saveBeatBpmOverrides(nextOverrides);
      setPendingBpmBeat(null);
      void start({ ...beat, bpm: value }, value);
    },
    [pendingBpmBeat, bpmOverrides, start]
  );

  const changeBpm = useCallback(
    (delta: number) => {
      if (originalBpm == null || bpm == null) return;
      const next = clampBpm(bpm + delta, originalBpm);
      setBpm(next);
      void setBeatRate(speedForBpm(next, originalBpm));
    },
    [originalBpm, bpm]
  );

  const resetBpm = useCallback(() => {
    if (originalBpm == null) return;
    setBpm(originalBpm);
    void setBeatRate(1);
  }, [originalBpm]);

  const styles = makeStyles(c);

  return (
    <View style={styles.container}>
      {pickError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{pickError}</Text>
        </View>
      ) : null}

      {!initialized ? null : !folder ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyTitle}>Choose your beats folder</Text>
          <Text style={styles.emptyBody}>
            Pick the folder on this phone that holds your exported loops, for example drums_127bpm.wav.
          </Text>
          <Pressable onPress={() => void pickFolder()} style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>Choose folder</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView contentContainerStyle={[styles.list, current && styles.listWithPlayer]}>
          {loading && beats.length === 0 ? (
            <Text style={styles.empty}>Loading beats…</Text>
          ) : loadError ? (
            <Text style={styles.errorText}>{loadError}</Text>
          ) : beats.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>No beats found</Text>
              <Text style={styles.emptyBody}>
                Export loops from LMMS as WAV and name them like drums_127bpm.wav, then tap Refresh.
              </Text>
            </View>
          ) : (
            beats.map(beat => {
              const selected = current?.uri === beat.uri;
              const playing = selected && isPlaying;
              return (
                <Pressable
                  key={beat.uri}
                  onPress={() => selectBeat(beat)}
                  style={[styles.row, selected && styles.rowActive]}
                >
                  <View style={styles.rowMain}>
                    <Text style={[styles.rowText, selected && styles.rowTextActive]} numberOfLines={1}>
                      {displayName(beat.fileName)}
                    </Text>
                    <Text style={styles.rowSubtext}>{beat.bpm != null ? `${formatBpm(beat.bpm)} BPM` : 'Tap to set tempo'}</Text>
                  </View>
                  {playing ? <Text style={styles.playingLabel}>Playing</Text> : null}
                </Pressable>
              );
            })
          )}
        </ScrollView>
      )}

      {pendingBpmBeat ? (
        <BpmEntryModal beat={pendingBpmBeat} onConfirm={confirmBpm} onDismiss={() => setPendingBpmBeat(null)} c={c} />
      ) : null}

      {current && bpm != null && originalBpm != null ? (
        <View style={styles.playerBar}>
          <Text style={styles.playerTitle} numberOfLines={1}>
            {displayName(current.fileName)}
          </Text>
          {playError ? <Text style={styles.errorText}>{playError}</Text> : null}
          <View style={styles.bpmRow}>
            <BpmStepButton label="−" step={-1} onStep={changeBpm} c={c} />
            <View style={styles.bpmReadout}>
              <Text style={styles.bpmValue}>{formatBpm(bpm)} BPM</Text>
              <Text style={styles.bpmOriginal}>Original {formatBpm(originalBpm)}</Text>
            </View>
            <BpmStepButton label="+" step={1} onStep={changeBpm} c={c} />
          </View>
          <View style={styles.transportRow}>
            <Pressable onPress={() => void stopBeat()} hitSlop={8} accessibilityLabel="Stop" style={styles.transportButton}>
              <Text style={styles.transportIcon}>⏹</Text>
            </Pressable>
            <Pressable
              onPress={() => void toggleBeatPlayPause()}
              hitSlop={8}
              accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
              style={[styles.transportButton, styles.transportButtonPrimary]}
            >
              <Text style={styles.transportIconLarge}>{isPlaying ? '⏸' : '▶'}</Text>
            </Pressable>
            <Pressable onPress={resetBpm} hitSlop={8} accessibilityLabel="Reset tempo" style={styles.transportButton}>
              <Text style={styles.resetText}>Reset</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function makeStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },
    errorBanner: {
      margin: 16,
      marginBottom: 0,
      padding: 10,
      borderRadius: 8,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.danger,
      backgroundColor: c.surface,
    },
    errorText: { color: c.danger, fontSize: 13 },
    emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
    emptyTitle: { color: c.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
    emptyBody: { color: c.textMuted, fontSize: 14, textAlign: 'center' },
    primaryButton: {
      marginTop: 12,
      backgroundColor: c.accent,
      borderRadius: 10,
      paddingVertical: 12,
      paddingHorizontal: 24,
    },
    primaryButtonText: { color: '#ffffff', fontSize: 15, fontWeight: '700' },
    list: { padding: 16, paddingBottom: 32, gap: 8 },
    listWithPlayer: { paddingBottom: 180 },
    empty: { color: c.textMuted, textAlign: 'center', marginTop: 32 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: c.surface,
      borderRadius: 10,
      paddingVertical: 12,
      paddingHorizontal: 14,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
    },
    rowActive: { borderColor: c.accent, backgroundColor: `${c.accent}1f` },
    rowMain: { flex: 1, gap: 2 },
    rowText: { color: c.text, fontSize: 15, fontWeight: '600' },
    rowTextActive: { color: c.accent },
    rowSubtext: { color: c.textMuted, fontSize: 12 },
    playingLabel: { color: c.accent, fontSize: 12, fontWeight: '700' },
    playerBar: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingTop: 12,
      paddingBottom: 10,
      paddingHorizontal: 16,
      backgroundColor: c.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.border,
      gap: 10,
    },
    playerTitle: { color: c.text, fontSize: 14, fontWeight: '700', textAlign: 'center' },
    bpmRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    bpmReadout: { alignItems: 'center', gap: 2 },
    bpmValue: { color: c.text, fontSize: 24, fontWeight: '700' },
    bpmOriginal: { color: c.textMuted, fontSize: 12 },
    transportRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    transportButton: {
      flex: 1,
      height: 52,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      backgroundColor: c.background,
    },
    transportButtonPrimary: { flex: 2, backgroundColor: c.accent, borderColor: c.accent },
    transportIcon: { color: c.text, fontSize: 22 },
    transportIconLarge: { color: '#ffffff', fontSize: 26 },
    resetText: { color: c.text, fontSize: 14, fontWeight: '600' },
  });
}

function makeStepButtonStyles(c: ThemeColors) {
  return StyleSheet.create({
    button: {
      width: 56,
      height: 56,
      borderRadius: 28,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.border,
    },
    text: { color: c.text, fontSize: 24, fontWeight: '700' },
  });
}

function makeModalStyles(c: ThemeColors) {
  return StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
    dialog: {
      width: 300,
      borderRadius: 12,
      backgroundColor: c.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      padding: 16,
      gap: 10,
    },
    title: { color: c.text, fontSize: 16, fontWeight: '700' },
    body: { color: c.textMuted, fontSize: 13 },
    input: {
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      borderRadius: 8,
      paddingVertical: 8,
      paddingHorizontal: 10,
      color: c.text,
      fontSize: 15,
    },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 16, marginTop: 4 },
    actionButton: { paddingVertical: 6, paddingHorizontal: 4 },
    actionText: { color: c.textMuted, fontSize: 14, fontWeight: '600' },
    actionTextPrimary: { color: c.accent },
    actionTextDisabled: { opacity: 0.4 },
  });
}
