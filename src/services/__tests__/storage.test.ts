import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_SETTINGS, normalizeSettings, storage } from '../storage';
import { AppSettings } from '../../types';

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key: string) => store.get(key) ?? null),
      setItem: jest.fn(async (key: string, value: string) => {
        store.set(key, value);
      }),
      removeItem: jest.fn(async (key: string) => {
        store.delete(key);
      }),
      multiRemove: jest.fn(async (keys: string[]) => {
        keys.forEach((k) => store.delete(k));
      }),
      clear: jest.fn(async () => {
        store.clear();
      }),
    },
  };
});

describe('storage & settings migration', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('returns default settings with uiSoundsEnabled=true on clean install', async () => {
    const loaded = await storage.loadAll();
    expect(loaded.settings).toEqual(DEFAULT_SETTINGS);
    expect(loaded.settings.uiSoundsEnabled).toBe(true);
    expect(loaded.settings.theme).toBe('dark');
  });

  it('migrates legacy v1.2 settings without uiSoundsEnabled to default true', async () => {
    await AsyncStorage.setItem(
      '@anonygym/settings',
      JSON.stringify({
        theme: 'light',
        defaultRestSec: 45,
        soundEnabled: false,
        hapticsEnabled: true,
        notificationsEnabled: false,
      })
    );

    const loaded = await storage.loadAll();
    expect(loaded.settings).toEqual({
      theme: 'light',
      defaultRestSec: 45,
      soundEnabled: false,
      uiSoundsEnabled: true,
      hapticsEnabled: true,
      notificationsEnabled: false,
    });
  });

  it('persists uiSoundsEnabled=false across save/load cycles', async () => {
    await storage.saveSettings({
      ...DEFAULT_SETTINGS,
      uiSoundsEnabled: false,
    });

    const loaded = await storage.loadAll();
    expect(loaded.settings.uiSoundsEnabled).toBe(false);
  });

  it('falls back safely when stored settings JSON is corrupted or contains invalid field types', () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);

    const corrupted = {
      theme: 'neon',
      defaultRestSec: -5,
      uiSoundsEnabled: 'yes',
    } as unknown as Partial<AppSettings>;
    expect(normalizeSettings(corrupted)).toEqual(DEFAULT_SETTINGS);
  });

  it('clears all keys on clearAll()', async () => {
    await storage.saveSettings({ ...DEFAULT_SETTINGS, uiSoundsEnabled: false });
    await storage.saveDismissedUpdateVersion('1.3.0');

    const beforeClear = await storage.loadAll();
    expect(beforeClear.settings.uiSoundsEnabled).toBe(false);
    expect(beforeClear.dismissedUpdateVersion).toBe('1.3.0');

    await storage.clearAll();

    const afterClear = await storage.loadAll();
    expect(afterClear.settings.uiSoundsEnabled).toBe(true);
    expect(afterClear.dismissedUpdateVersion).toBeNull();
  });

  it('persists customWorkouts and clears them on clearAll()', async () => {
    await storage.saveCustomWorkouts([
      {
        id: 'cw-1',
        name: 'Segunda-feira bacana',
        exercises: [
          {
            exerciseId: 'flexao-braco',
            sets: 3,
            reps: 12,
            durationSec: 40,
            isTimeBased: false,
            restSec: 60,
          },
        ],
        muscleGroups: ['Peito'],
        estimatedMinutes: 10,
        createdAt: '2026-12-10T12:00:00.000Z',
        updatedAt: '2026-12-10T12:00:00.000Z',
      },
    ]);

    const loaded = await storage.loadAll();
    expect(loaded.customWorkouts).toHaveLength(1);
    expect(loaded.customWorkouts[0].name).toBe('Segunda-feira bacana');

    await storage.clearAll();
    const afterClear = await storage.loadAll();
    expect(afterClear.customWorkouts).toEqual([]);
    expect(afterClear.presetWeeklyPlan).toBeNull();
  });
});
