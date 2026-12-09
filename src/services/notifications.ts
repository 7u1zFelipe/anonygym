import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

const REST_CHANNEL_ID = 'rest-timer';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function configureNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(REST_CHANNEL_ID, {
      name: 'Cronômetro de Descanso',
      importance: 4, // AndroidImportance.HIGH
      vibrationPattern: [0, 250, 150, 250],
      sound: 'default',
      enableVibrate: true,
    });
  } catch (error) {
    console.warn('[notifications] Channel setup failed:', error);
  }
}

export async function getNotificationPermissionGranted(): Promise<boolean> {
  try {
    const settings = await Notifications.getPermissionsAsync();
    return settings.granted;
  } catch {
    return false;
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  try {
    await configureNotificationChannel();
    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
  } catch (error) {
    console.warn('[notifications] Permission request failed:', error);
    return false;
  }
}

export async function scheduleRestNotification(
  restEndAtMs: number,
  exerciseName?: string
): Promise<string | null> {
  try {
    const granted = await getNotificationPermissionGranted();
    if (!granted) return null;

    await configureNotificationChannel();
    const seconds = Math.max(1, Math.ceil((restEndAtMs - Date.now()) / 1000));

    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Descanso finalizado!',
        body: exerciseName
          ? `Volte para: ${exerciseName}.`
          : 'Hora de voltar para a próxima série.',
        sound: true,
        data: { screen: 'workout' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds,
        channelId: Platform.OS === 'android' ? REST_CHANNEL_ID : undefined,
      },
    });
    return id;
  } catch (error) {
    console.warn('[notifications] Failed to schedule:', error);
    return null;
  }
}

export async function cancelScheduledNotification(id: string | null): Promise<void> {
  if (!id) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch (error) {
    console.warn('[notifications] Failed to cancel:', error);
  }
}
