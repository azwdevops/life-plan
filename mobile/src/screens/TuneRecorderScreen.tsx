import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import { colors } from '../theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RowActionsMenu } from '../components/RowActionsMenu';
import { newId } from '../id';
import { loadTunes, saveTunes } from '../storage';
import type { Tune } from '../types';
import { playClip, stopPlayback, subscribeToPlaybackEnd, subscribeToPlaybackErrors } from '../audioPlayer';
import { requestMicrophonePermission } from '../nativeSoundRecorder';
import {
  cancelTuneRecording,
  deleteTuneFile,
  getTuneAmplitude,
  pauseTuneRecording,
  resumeTuneRecording,
  startTuneRecording,
  stopTuneRecording,
  type RecordedTuneFile,
} from '../nativeTuneRecorder';

type Phase = 'idle' | 'recording' | 'paused';

const BAR_COUNT = 44;
const MAX_BAR_HEIGHT = 56;
const MIN_BAR_HEIGHT = 3;
const emptyLevels = (): number[] => new Array(BAR_COUNT).fill(0);

const pad = (n: number) => String(n).padStart(2, '0');

function formatClock(totalMs: number): string {
  const s = Math.floor(totalMs / 1000);
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

function formatDuration(totalSeconds: number): string {
  const s = Math.round(totalSeconds);
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

function formatWhen(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function defaultName(ms: number): string {
  return `Tune ${formatWhen(ms)}`;
}

async function appendTune(file: RecordedTuneFile, name: string): Promise<void> {
  const tunes = await loadTunes();
  const tune: Tune = {
    id: newId(),
    name: name.trim() || defaultName(file.createdAtMillis),
    fileName: file.fileName,
    path: file.path,
    createdAtMillis: file.createdAtMillis,
    durationSeconds: file.durationSeconds,
  };
  await saveTunes([tune, ...tunes]);
}

export function TuneRecorderScreen() {
  const isDarkMode = useColorScheme() === 'dark';
  const c = isDarkMode ? colors.dark : colors.light;
  const insets = useSafeAreaInsets();

  const [tunes, setTunes] = useState<Tune[]>([]);
  const [phase, setPhase] = useState<Phase>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [levels, setLevels] = useState<number[]>(emptyLevels);
  const [pendingFile, setPendingFile] = useState<RecordedTuneFile | null>(null);
  const [renaming, setRenaming] = useState<Tune | null>(null);
  const [nameText, setNameText] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const phaseRef = useRef<Phase>('idle');
  const pendingRef = useRef<RecordedTuneFile | null>(null);
  const segmentStartRef = useRef(0);
  const accumulatedRef = useRef(0);

  const setPhaseBoth = (next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  };

  const setPending = (file: RecordedTuneFile | null) => {
    pendingRef.current = file;
    setPendingFile(file);
  };

  const refresh = useCallback(async () => {
    setTunes(await loadTunes());
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (phase !== 'recording') return;
    const timer = setInterval(() => {
      setElapsedMs(accumulatedRef.current + (Date.now() - segmentStartRef.current));
    }, 200);
    return () => clearInterval(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'recording') return;
    let inFlight = false;
    const poll = setInterval(() => {
      if (inFlight) return;
      inFlight = true;
      getTuneAmplitude()
        .then(amplitude => {
          const level = Math.min(1, Math.sqrt(Math.max(0, amplitude) / 32767));
          setLevels(prev => [...prev.slice(1), level]);
        })
        .catch(() => undefined)
        .finally(() => {
          inFlight = false;
        });
    }, 70);
    return () => clearInterval(poll);
  }, [phase]);

  useEffect(() => {
    const offError = subscribeToPlaybackErrors(message => {
      setPlayingId(null);
      setError(message);
    });
    const offEnd = subscribeToPlaybackEnd(() => setPlayingId(null));
    return () => {
      offError();
      offEnd();
    };
  }, []);

  useEffect(() => {
    return () => {
      void stopPlayback();
      if (phaseRef.current !== 'idle') {
        void stopTuneRecording()
          .then(file => appendTune(file, ''))
          .catch(() => undefined);
      } else if (pendingRef.current) {
        void appendTune(pendingRef.current, '');
      }
    };
  }, []);

  const startRecording = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const granted = await requestMicrophonePermission();
      if (!granted) {
        Alert.alert('Microphone permission required', 'Enable microphone access to record a tune.');
        return;
      }
      if (playingId) {
        await stopPlayback();
        setPlayingId(null);
      }
      await startTuneRecording();
      accumulatedRef.current = 0;
      segmentStartRef.current = Date.now();
      setElapsedMs(0);
      setLevels(emptyLevels());
      setPhaseBoth('recording');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start recording.');
    } finally {
      setBusy(false);
    }
  };

  const togglePause = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (phaseRef.current === 'recording') {
        await pauseTuneRecording();
        accumulatedRef.current += Date.now() - segmentStartRef.current;
        setElapsedMs(accumulatedRef.current);
        setLevels(emptyLevels());
        setPhaseBoth('paused');
      } else if (phaseRef.current === 'paused') {
        await resumeTuneRecording();
        segmentStartRef.current = Date.now();
        setPhaseBoth('recording');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not pause or resume.');
    } finally {
      setBusy(false);
    }
  };

  const stopRecording = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const file = await stopTuneRecording();
      setPhaseBoth('idle');
      setLevels(emptyLevels());
      setNameText(defaultName(file.createdAtMillis));
      setPending(file);
    } catch (e) {
      setPhaseBoth('idle');
      setError(e instanceof Error ? e.message : 'Could not stop recording.');
    } finally {
      setBusy(false);
    }
  };

  const saveNewTune = async () => {
    if (!pendingFile || busy) return;
    setBusy(true);
    try {
      await appendTune(pendingFile, nameText);
      setPending(null);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the tune.');
    } finally {
      setBusy(false);
    }
  };

  const discardPending = () => {
    if (!pendingFile) return;
    Alert.alert('Discard this tune?', 'The recording will be deleted. This cannot be undone.', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: async () => {
          const file = pendingFile;
          setPending(null);
          await deleteTuneFile(file.fileName);
        },
      },
    ]);
  };

  const openRename = (tune: Tune) => {
    setNameText(tune.name);
    setRenaming(tune);
  };

  const saveRename = async () => {
    if (!renaming) return;
    const trimmed = nameText.trim();
    if (!trimmed) {
      setError('A tune needs a name.');
      return;
    }
    const current = await loadTunes();
    const next = current.map(t => (t.id === renaming.id ? { ...t, name: trimmed } : t));
    await saveTunes(next);
    setRenaming(null);
    setError(null);
    await refresh();
  };

  const removeTune = (tune: Tune) => {
    Alert.alert(`Delete "${tune.name}"?`, 'The recording will be removed. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (playingId === tune.id) {
            await stopPlayback();
            setPlayingId(null);
          }
          await deleteTuneFile(tune.fileName);
          const current = await loadTunes();
          await saveTunes(current.filter(t => t.id !== tune.id));
          await refresh();
        },
      },
    ]);
  };

  const togglePlay = async (tune: Tune) => {
    setError(null);
    try {
      if (playingId === tune.id) {
        await stopPlayback();
        setPlayingId(null);
        return;
      }
      await playClip(`file://${tune.path}`, tune.name);
      setPlayingId(tune.id);
    } catch (e) {
      setPlayingId(null);
      setError(e instanceof Error ? e.message : 'Could not play the tune.');
    }
  };

  const sortedTunes = useMemo(() => [...tunes].sort((a, b) => b.createdAtMillis - a.createdAtMillis), [tunes]);
  const styles = makeStyles(c, insets.bottom);
  const modalOpen = pendingFile !== null || renaming !== null;
  const isNew = pendingFile !== null;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.recorderCard}>
          <Text style={[styles.clock, phase === 'recording' && styles.clockLive]}>{formatClock(elapsedMs)}</Text>
          <View style={styles.waveform}>
            {levels.map((level, index) => (
              <View
                key={index}
                style={[
                  styles.waveBar,
                  {
                    height: Math.max(MIN_BAR_HEIGHT, level * MAX_BAR_HEIGHT),
                    opacity: phase === 'recording' ? 0.35 + level * 0.65 : 0.35,
                  },
                ]}
              />
            ))}
          </View>
          <Text style={styles.status}>
            {phase === 'recording' ? 'Recording…' : phase === 'paused' ? 'Paused' : 'Ready to capture a tune'}
          </Text>
          {phase === 'idle' ? (
            <Pressable
              onPress={() => void startRecording()}
              disabled={busy}
              style={[styles.recordButton, busy && styles.disabled]}
              accessibilityLabel="Start recording"
            >
              <Text style={styles.recordButtonText}>● Record</Text>
            </Pressable>
          ) : (
            <View style={styles.controlRow}>
              <Pressable
                onPress={() => void togglePause()}
                disabled={busy}
                style={[styles.secondaryButton, busy && styles.disabled]}
                accessibilityLabel={phase === 'paused' ? 'Resume recording' : 'Pause recording'}
              >
                <Text style={styles.secondaryButtonText}>{phase === 'paused' ? '▶ Resume' : '⏸ Pause'}</Text>
              </Pressable>
              <Pressable
                onPress={() => void stopRecording()}
                disabled={busy}
                style={[styles.stopButton, busy && styles.disabled]}
                accessibilityLabel="Stop and save"
              >
                <Text style={styles.recordButtonText}>⏹ Stop</Text>
              </Pressable>
            </View>
          )}
        </View>

        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.list}>
          {sortedTunes.length === 0 ? (
            <Text style={styles.empty}>No tunes yet. Hum one in as it comes to you.</Text>
          ) : (
            sortedTunes.map(tune => {
              const isPlaying = playingId === tune.id;
              return (
                <View key={tune.id} style={styles.row}>
                  <View style={styles.rowMain}>
                    <Text style={styles.rowText} numberOfLines={2}>
                      {tune.name}
                    </Text>
                    <Text style={styles.rowMeta}>
                      {formatWhen(tune.createdAtMillis)} · {formatDuration(tune.durationSeconds)}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => void togglePlay(tune)}
                    hitSlop={8}
                    accessibilityLabel={isPlaying ? 'Stop' : 'Play'}
                  >
                    <Text style={isPlaying ? styles.stopIcon : styles.playIcon}>{isPlaying ? '⏹' : '▶'}</Text>
                  </Pressable>
                  <RowActionsMenu
                    c={c}
                    items={[
                      { label: 'Rename', onPress: () => openRename(tune) },
                      { label: 'Delete', onPress: () => removeTune(tune), danger: true },
                    ]}
                  />
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      <Modal
        visible={modalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => {
          if (renaming) setRenaming(null);
        }}
      >
        <KeyboardAvoidingView style={styles.overlay} behavior="height">
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (renaming) setRenaming(null);
            }}
          />
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{isNew ? 'Save tune' : 'Rename tune'}</Text>
            {isNew && pendingFile ? (
              <Text style={styles.rowMeta}>Length {formatDuration(pendingFile.durationSeconds)}</Text>
            ) : null}
            <TextInput
              value={nameText}
              onChangeText={setNameText}
              placeholder="Tune name"
              placeholderTextColor={c.textMuted}
              autoFocus
              selectTextOnFocus
              style={styles.input}
            />
            <View style={styles.sheetActions}>
              <Pressable
                onPress={isNew ? discardPending : () => setRenaming(null)}
                style={styles.sheetSecondary}
              >
                <Text style={isNew ? styles.sheetDanger : styles.sheetSecondaryText}>
                  {isNew ? 'Discard' : 'Cancel'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void (isNew ? saveNewTune() : saveRename())}
                disabled={busy}
                style={[styles.sheetPrimary, busy && styles.disabled]}
              >
                <Text style={styles.sheetPrimaryText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function makeStyles(c: typeof colors.light, bottomInset: number) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },
    scrollContent: { paddingBottom: 24 },
    recorderCard: {
      marginHorizontal: 16,
      marginTop: 16,
      padding: 20,
      borderRadius: 12,
      backgroundColor: c.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      alignItems: 'center',
      gap: 12,
    },
    clock: { color: c.text, fontSize: 44, fontWeight: '300', fontVariant: ['tabular-nums'] },
    clockLive: { color: c.danger },
    waveform: {
      alignSelf: 'stretch',
      height: MAX_BAR_HEIGHT,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    waveBar: { width: 3, borderRadius: 2, backgroundColor: c.danger },
    status: { color: c.textMuted, fontSize: 13 },
    recordButton: {
      alignSelf: 'stretch',
      backgroundColor: c.danger,
      borderRadius: 12,
      paddingVertical: 16,
      alignItems: 'center',
    },
    recordButtonText: { color: '#ffffff', fontSize: 16, fontWeight: '700' },
    controlRow: { flexDirection: 'row', gap: 10, alignSelf: 'stretch' },
    secondaryButton: {
      flex: 1,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      borderRadius: 12,
      paddingVertical: 16,
      alignItems: 'center',
      backgroundColor: c.background,
    },
    secondaryButtonText: { color: c.text, fontSize: 16, fontWeight: '600' },
    stopButton: {
      flex: 1,
      backgroundColor: c.danger,
      borderRadius: 12,
      paddingVertical: 16,
      alignItems: 'center',
    },
    disabled: { opacity: 0.5 },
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
    list: { padding: 16, gap: 10 },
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
    rowText: { color: c.text, fontSize: 14, fontWeight: '600' },
    rowMeta: { color: c.textMuted, fontSize: 12 },
    playIcon: { color: c.accent, fontSize: 20 },
    stopIcon: { color: c.danger, fontSize: 20 },
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
    sheet: {
      backgroundColor: c.background,
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      padding: 16,
      paddingBottom: 16 + bottomInset,
      gap: 12,
    },
    sheetTitle: { color: c.text, fontSize: 16, fontWeight: '700' },
    input: {
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: c.text,
      backgroundColor: c.surface,
      fontSize: 15,
    },
    sheetActions: { flexDirection: 'row', gap: 10 },
    sheetSecondary: {
      flex: 1,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.border,
      borderRadius: 10,
      paddingVertical: 13,
      alignItems: 'center',
    },
    sheetSecondaryText: { color: c.text, fontSize: 15, fontWeight: '600' },
    sheetDanger: { color: c.danger, fontSize: 15, fontWeight: '600' },
    sheetPrimary: {
      flex: 1,
      backgroundColor: c.accent,
      borderRadius: 10,
      paddingVertical: 13,
      alignItems: 'center',
    },
    sheetPrimaryText: { color: '#ffffff', fontSize: 15, fontWeight: '700' },
  });
}
