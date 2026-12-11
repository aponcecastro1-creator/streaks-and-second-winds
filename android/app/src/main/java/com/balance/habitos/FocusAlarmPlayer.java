package com.balance.habitos;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.media.MediaPlayer;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.media.ToneGenerator;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import androidx.core.app.NotificationCompat;
import java.io.File;
import java.io.FileInputStream;
import java.text.DateFormat;
import java.util.Date;

public final class FocusAlarmPlayer {
    public static final String CHANNEL_ID = "balance_focus_alarm_v3";
    public static final String FALLBACK_CHANNEL_ID = "balance_focus_alarm_fallback_v1";
    public static final String COUNTDOWN_CHANNEL_ID = "balance_focus_countdown_v1";
    public static final int NOTIFICATION_ID = 4109;
    public static final int COUNTDOWN_NOTIFICATION_ID = 4108;
    public static final String CUSTOM_AUDIO_FILENAME = "focus_custom_alarm.dat";

    private static final String PREFS_NAME = "balance_focus_alarm";
    private static final String KEY_RINGING = "ringing";
    private static final String KEY_ACTIVE_TRIGGER = "active_trigger";
    private static final String KEY_STOPPED_TRIGGER = "stopped_trigger";
    private static final String KEY_PENDING_TRIGGER = "pending_trigger";
    private static final long AUTO_STOP_MS = 120_000L;

    public interface StateListener {
        void onAlarmStateChanged(boolean ringing, long activeTriggerAtMs, long stoppedTriggerAtMs);
    }

    private static final Object LOCK = new Object();
    private static final Handler MAIN_HANDLER = new Handler(Looper.getMainLooper());

    private static MediaPlayer activePlayer;
    private static AudioTrack activeAudioTrack;
    private static Ringtone activeRingtone;
    private static ToneGenerator activeToneGenerator;
    private static Runnable toneRunnable;
    private static Vibrator activeVibrator;
    private static AudioFocusRequest activeAudioFocusRequest;
    private static PowerManager.WakeLock activeWakeLock;
    private static Runnable autoStopRunnable;
    private static StateListener stateListener;

    private FocusAlarmPlayer() {}

    public static void setListener(StateListener listener) {
        synchronized (LOCK) {
            stateListener = listener;
        }
    }

    public static void clearListener(StateListener listener) {
        synchronized (LOCK) {
            if (stateListener == listener) {
                stateListener = null;
            }
        }
    }

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static void setPendingTriggerAtMs(Context context, long triggerAtMs) {
        SharedPreferences.Editor editor = prefs(context).edit();
        editor.putLong(KEY_PENDING_TRIGGER, triggerAtMs);
        if (triggerAtMs > 0 && prefs(context).getLong(KEY_STOPPED_TRIGGER, 0L) != triggerAtMs) {
            editor.putLong(KEY_STOPPED_TRIGGER, 0L);
        }
        editor.apply();
    }

    public static boolean isPlaying(Context context) {
        synchronized (LOCK) {
            return activePlayer != null
                || activeAudioTrack != null
                || activeRingtone != null
                || activeToneGenerator != null
                || activeVibrator != null
                || prefs(context).getBoolean(KEY_RINGING, false);
        }
    }

    public static long getActiveTriggerAtMs(Context context) {
        return prefs(context).getLong(KEY_ACTIVE_TRIGGER, 0L);
    }

    public static long getStoppedTriggerAtMs(Context context) {
        return prefs(context).getLong(KEY_STOPPED_TRIGGER, 0L);
    }

    public static boolean wasTriggerStopped(Context context, long triggerAtMs) {
        if (triggerAtMs <= 0L) return false;
        return getStoppedTriggerAtMs(context) == triggerAtMs;
    }

    public static boolean hasCustomAudioFile(Context context) {
        File file = new File(context.getApplicationContext().getFilesDir(), CUSTOM_AUDIO_FILENAME);
        return file.exists() && file.length() > 0L;
    }

    public static void createNotificationChannel(Context context) {
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel alarmChannel = new NotificationChannel(
            CHANNEL_ID,
            "Alarma de enfoque",
            NotificationManager.IMPORTANCE_HIGH
        );
        alarmChannel.setDescription("Alarma continua al finalizar el temporizador hasta que la detengas.");
        alarmChannel.setSound(null, null);
        alarmChannel.enableVibration(false);
        alarmChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        alarmChannel.setBypassDnd(true);
        nm.createNotificationChannel(alarmChannel);

        NotificationChannel fallbackChannel = new NotificationChannel(
            FALLBACK_CHANNEL_ID,
            "Alarma de respaldo",
            NotificationManager.IMPORTANCE_HIGH
        );
        fallbackChannel.setDescription("Respaldo sonoro de alarma cuando el sistema cierra la app.");
        Uri defaultAlarm = resolveDefaultAlarmUri();
        if (defaultAlarm != null) {
            fallbackChannel.setSound(
                defaultAlarm,
                new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            );
        }
        fallbackChannel.enableVibration(true);
        fallbackChannel.setVibrationPattern(new long[] { 0, 500, 350, 500, 350 });
        fallbackChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        fallbackChannel.setBypassDnd(true);
        nm.createNotificationChannel(fallbackChannel);

        NotificationChannel countdownChannel = new NotificationChannel(
            COUNTDOWN_CHANNEL_ID,
            "Temporizador en curso",
            NotificationManager.IMPORTANCE_LOW
        );
        countdownChannel.setDescription("Mantiene activo el temporizador aunque bloquees la pantalla.");
        countdownChannel.setSound(null, null);
        countdownChannel.enableVibration(false);
        countdownChannel.setShowBadge(false);
        nm.createNotificationChannel(countdownChannel);
    }

    public static Notification buildCountdownNotification(
        Context context,
        long triggerAtMs,
        String title
    ) {
        Context appContext = context.getApplicationContext();
        createNotificationChannel(appContext);

        Intent openIntent = new Intent(appContext, MainActivity.class);
        openIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        PendingIntent openPending = PendingIntent.getActivity(
            appContext,
            4107,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String endTimeText = triggerAtMs > 0L
            ? "Termina a las " + DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date(triggerAtMs))
            : "En curso";
        String safeTitle = (title != null && !title.trim().isEmpty())
            ? title
            : "Temporizador de enfoque activo";

        return new NotificationCompat.Builder(appContext, COUNTDOWN_CHANNEL_ID)
            .setSmallIcon(appContext.getApplicationInfo().icon)
            .setContentTitle(safeTitle)
            .setContentText(endTimeText)
            .setOngoing(true)
            .setSilent(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(openPending)
            .build();
    }

    public static Notification buildNotification(Context context, String title, String body) {
        return buildNotificationOnChannel(context, CHANNEL_ID, title, body);
    }

    private static Notification buildNotificationOnChannel(
        Context context,
        String channelId,
        String title,
        String body
    ) {
        Context appContext = context.getApplicationContext();
        createNotificationChannel(appContext);

        String safeTitle = (title != null && !title.trim().isEmpty()) ? title : "¡Tiempo completado!";
        String safeBody = (body != null && !body.trim().isEmpty())
            ? body
            : "Toca «Detener alarma» para silenciar.";

        Intent openAppIntent = new Intent(appContext, MainActivity.class);
        openAppIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        PendingIntent openAppPending = PendingIntent.getActivity(
            appContext,
            4101,
            openAppIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent alarmActivityIntent = new Intent(appContext, FocusAlarmActivity.class);
        alarmActivityIntent.putExtra("title", safeTitle);
        alarmActivityIntent.putExtra("body", safeBody);
        alarmActivityIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                | Intent.FLAG_ACTIVITY_NO_USER_ACTION
        );
        PendingIntent fullScreenPending = PendingIntent.getActivity(
            appContext,
            4103,
            alarmActivityIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent stopIntent = new Intent(appContext, FocusAlarmReceiver.class);
        stopIntent.setAction(FocusAlarmReceiver.ACTION_STOP_ALARM);
        PendingIntent stopPending = PendingIntent.getBroadcast(
            appContext,
            4102,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        return new NotificationCompat.Builder(appContext, channelId)
            .setSmallIcon(appContext.getApplicationInfo().icon)
            .setContentTitle(safeTitle)
            .setContentText(safeBody)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setContentIntent(openAppPending)
            .setFullScreenIntent(fullScreenPending, true)
            .addAction(0, "Detener alarma", stopPending)
            .build();
    }

    public static void cancelCountdownNotification(Context context) {
        NotificationManager nm = (NotificationManager) context
            .getApplicationContext()
            .getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(COUNTDOWN_NOTIFICATION_ID);
        }
    }

    public static void start(
        Context context,
        String soundMode,
        boolean vibrate,
        String title,
        String body,
        long triggerAtMs
    ) {
        Context appContext = context.getApplicationContext();
        cancelCountdownNotification(appContext);
        startAudioAndVibrateOnly(appContext, soundMode, vibrate, triggerAtMs);
        NotificationManager nm = (NotificationManager) appContext.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            try {
                Notification notification = buildNotificationOnChannel(
                    appContext,
                    FALLBACK_CHANNEL_ID,
                    title,
                    body
                );
                notification.flags |= Notification.FLAG_INSISTENT;
                nm.notify(NOTIFICATION_ID, notification);
            } catch (SecurityException ignored) {
                // POST_NOTIFICATIONS might not be granted yet
            }
        }
    }

    public static void startAudioAndVibrateOnly(
        Context context,
        String soundMode,
        boolean vibrate,
        long triggerAtMs
    ) {
        Context appContext = context.getApplicationContext();
        synchronized (LOCK) {
            stopMediaAndVibratorLocked(appContext);
            acquireWakeLockLocked(appContext);

            SharedPreferences.Editor editor = prefs(appContext).edit();
            editor.putBoolean(KEY_RINGING, true);
            editor.putLong(KEY_ACTIVE_TRIGGER, triggerAtMs);
            if (triggerAtMs == 0L) {
                editor.putLong(KEY_STOPPED_TRIGGER, 0L);
            }
            editor.apply();

            AudioAttributes alarmAttrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();

            if (!"none".equals(soundMode)) {
                requestAlarmAudioFocusLocked(appContext, alarmAttrs);
                boolean started;

                if ("bell".equals(soundMode) || "chime".equals(soundMode) || "digital".equals(soundMode)) {
                    started = startAudioTrackPresetLocked(soundMode, alarmAttrs);
                } else {
                    started = startMediaPlayerLocked(appContext, soundMode, alarmAttrs);
                }

                if (!started) {
                    started = startRingtoneFallbackLocked(appContext, alarmAttrs);
                }
                if (!started) {
                    startToneGeneratorFallbackLocked();
                }
            }

            if (vibrate) {
                startVibratorLocked(appContext, alarmAttrs);
            }

            scheduleAutoStopLocked(appContext);
            notifyListenerLocked(true, triggerAtMs, getStoppedTriggerAtMs(appContext));
        }
    }

    public static void stop(Context context) {
        Context appContext = context.getApplicationContext();
        synchronized (LOCK) {
            stopMediaAndVibratorLocked(appContext);

            long activeTrigger = prefs(appContext).getLong(KEY_ACTIVE_TRIGGER, 0L);
            long prevStopped = prefs(appContext).getLong(KEY_STOPPED_TRIGGER, 0L);
            long stoppedTrigger = activeTrigger > 0L ? activeTrigger : prevStopped;

            prefs(appContext)
                .edit()
                .putBoolean(KEY_RINGING, false)
                .putLong(KEY_ACTIVE_TRIGGER, 0L)
                .putLong(KEY_STOPPED_TRIGGER, stoppedTrigger)
                .apply();

            NotificationManager nm = (NotificationManager) appContext.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(NOTIFICATION_ID);
                nm.cancel(COUNTDOWN_NOTIFICATION_ID);
            }

            try {
                appContext.stopService(new Intent(appContext, FocusAlarmService.class));
            } catch (Exception ignored) {
                // Ignore if service was not running
            }

            FocusAlarmActivity.finishIfOpen();
            notifyListenerLocked(false, 0L, stoppedTrigger);
        }
    }

    public static void stopMediaAndVibratorOnly(Context context) {
        synchronized (LOCK) {
            stopMediaAndVibratorLocked(context.getApplicationContext());
        }
    }

    private static void acquireWakeLockLocked(Context appContext) {
        try {
            PowerManager pm = (PowerManager) appContext.getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                activeWakeLock = pm.newWakeLock(
                    PowerManager.PARTIAL_WAKE_LOCK,
                    "Balance:FocusAlarmRingingLock"
                );
                activeWakeLock.setReferenceCounted(false);
                activeWakeLock.acquire(AUTO_STOP_MS + 5000L);
            }
        } catch (Exception ignored) {
            // Ignore wake lock failures
        }
    }

    private static void requestAlarmAudioFocusLocked(Context appContext, AudioAttributes alarmAttrs) {
        try {
            AudioManager am = (AudioManager) appContext.getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return;
            AudioFocusRequest req = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                .setAudioAttributes(alarmAttrs)
                .setAcceptsDelayedFocusGain(false)
                .build();
            am.requestAudioFocus(req);
            activeAudioFocusRequest = req;
        } catch (Exception ignored) {
            // Ignore audio focus errors
        }
    }

    private static boolean startAudioTrackPresetLocked(String preset, AudioAttributes alarmAttrs) {
        try {
            final int sampleRate = 22050;
            final double durationSec = 1.4;
            final int totalSamples = (int) (sampleRate * durationSec);
            short[] pcm = new short[totalSamples];

            for (int i = 0; i < totalSamples; i++) {
                double t = (double) i / sampleRate;
                double val = 0.0;

                if ("chime".equals(preset)) {
                    double[] freqs = { 523.25, 659.25, 783.99 };
                    double[] starts = { 0.0, 0.14, 0.28 };
                    for (int n = 0; n < freqs.length; n++) {
                        if (t >= starts[n]) {
                            double dt = t - starts[n];
                            double env = Math.min(1.0, dt / 0.015) * Math.exp(-dt * 4.5);
                            val += 0.35 * env * Math.sin(2.0 * Math.PI * freqs[n] * dt);
                        }
                    }
                } else if ("bell".equals(preset)) {
                    double env1 = Math.min(1.0, t / 0.012) * Math.exp(-t * 3.2);
                    val += 0.45 * env1 * Math.sin(2.0 * Math.PI * 659.25 * t);
                    if (t >= 0.08) {
                        double dt = t - 0.08;
                        double env2 = Math.min(1.0, dt / 0.012) * Math.exp(-dt * 3.2);
                        val += 0.40 * env2 * Math.sin(2.0 * Math.PI * 987.77 * dt);
                    }
                } else {
                    // digital
                    double[] starts = { 0.0, 0.24, 0.48 };
                    for (double start : starts) {
                        if (t >= start && t < start + 0.14) {
                            double dt = t - start;
                            double env = Math.min(1.0, dt / 0.006) * Math.min(1.0, (start + 0.14 - t) / 0.01);
                            double sq = Math.sin(2.0 * Math.PI * 880.0 * dt) >= 0 ? 1.0 : -1.0;
                            val += 0.32 * env * sq;
                        }
                    }
                }

                if (val > 1.0) val = 1.0;
                if (val < -1.0) val = -1.0;
                pcm[i] = (short) (val * 32767.0);
            }

            AudioFormat format = new AudioFormat.Builder()
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setSampleRate(sampleRate)
                .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                .build();

            AudioTrack track = new AudioTrack.Builder()
                .setAudioAttributes(alarmAttrs)
                .setAudioFormat(format)
                .setBufferSizeInBytes(pcm.length * 2)
                .setTransferMode(AudioTrack.MODE_STATIC)
                .build();

            if (track.getState() != AudioTrack.STATE_INITIALIZED) {
                track.release();
                return false;
            }

            track.write(pcm, 0, pcm.length);
            track.setLoopPoints(0, pcm.length, -1);
            track.play();
            activeAudioTrack = track;
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private static Uri resolveDefaultAlarmUri() {
        Uri alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (alarmUri == null) {
            alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        }
        if (alarmUri == null) {
            alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        }
        return alarmUri;
    }

    private static boolean startMediaPlayerLocked(
        Context appContext,
        String soundMode,
        AudioAttributes alarmAttrs
    ) {
        MediaPlayer player = null;
        try {
            player = new MediaPlayer();
            player.setAudioAttributes(alarmAttrs);
            player.setWakeMode(appContext, PowerManager.PARTIAL_WAKE_LOCK);

            File customFile = new File(appContext.getFilesDir(), CUSTOM_AUDIO_FILENAME);
            if ("custom".equals(soundMode) && customFile.exists() && customFile.length() > 0L) {
                try (FileInputStream fis = new FileInputStream(customFile)) {
                    player.setDataSource(fis.getFD());
                }
            } else {
                Uri alarmUri = resolveDefaultAlarmUri();
                if (alarmUri == null) {
                    player.release();
                    return false;
                }
                player.setDataSource(appContext, alarmUri);
            }

            player.setLooping(true);
            player.prepare();
            player.start();
            activePlayer = player;
            return true;
        } catch (Exception ignored) {
            if (player != null) {
                try {
                    player.release();
                } catch (Exception ignoredRelease) {
                    // Ignore release error
                }
            }
            return false;
        }
    }

    private static boolean startRingtoneFallbackLocked(Context appContext, AudioAttributes alarmAttrs) {
        try {
            Uri alarmUri = resolveDefaultAlarmUri();
            if (alarmUri == null) return false;
            Ringtone ringtone = RingtoneManager.getRingtone(appContext, alarmUri);
            if (ringtone == null) return false;
            ringtone.setAudioAttributes(alarmAttrs);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                ringtone.setLooping(true);
            }
            ringtone.play();
            activeRingtone = ringtone;
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private static void startToneGeneratorFallbackLocked() {
        try {
            ToneGenerator tg = new ToneGenerator(AudioManager.STREAM_ALARM, 100);
            activeToneGenerator = tg;
            toneRunnable = new Runnable() {
                @Override
                public void run() {
                    synchronized (LOCK) {
                        if (activeToneGenerator == null) return;
                        try {
                            activeToneGenerator.startTone(ToneGenerator.TONE_CDMA_ALERT_CALL_GUARD, 500);
                        } catch (Exception ignored) {
                            // Ignore tone play error
                        }
                        MAIN_HANDLER.postDelayed(this, 1000L);
                    }
                }
            };
            MAIN_HANDLER.post(toneRunnable);
        } catch (Exception ignored) {
            // Ignore ToneGenerator failure
        }
    }

    private static void startVibratorLocked(Context appContext, AudioAttributes alarmAttrs) {
        try {
            Vibrator vib;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) appContext.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                vib = vm != null ? vm.getDefaultVibrator() : null;
            } else {
                vib = (Vibrator) appContext.getSystemService(Context.VIBRATOR_SERVICE);
            }

            if (vib != null && vib.hasVibrator()) {
                VibrationEffect effect = VibrationEffect.createWaveform(new long[] { 0, 450, 350 }, 0);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    VibrationAttributes vibAttrs = new VibrationAttributes.Builder()
                        .setUsage(VibrationAttributes.USAGE_ALARM)
                        .build();
                    vib.vibrate(effect, vibAttrs);
                } else {
                    vib.vibrate(effect, alarmAttrs);
                }
                activeVibrator = vib;
            }
        } catch (Exception ignored) {
            // Ignore vibration failures
        }
    }

    private static void scheduleAutoStopLocked(Context appContext) {
        if (autoStopRunnable != null) {
            MAIN_HANDLER.removeCallbacks(autoStopRunnable);
        }
        autoStopRunnable = () -> stop(appContext);
        MAIN_HANDLER.postDelayed(autoStopRunnable, AUTO_STOP_MS);
    }

    private static void stopMediaAndVibratorLocked(Context appContext) {
        if (autoStopRunnable != null) {
            MAIN_HANDLER.removeCallbacks(autoStopRunnable);
            autoStopRunnable = null;
        }
        if (toneRunnable != null) {
            MAIN_HANDLER.removeCallbacks(toneRunnable);
            toneRunnable = null;
        }
        if (activeToneGenerator != null) {
            try {
                activeToneGenerator.stopTone();
            } catch (Exception ignored) {
                // Ignore
            }
            try {
                activeToneGenerator.release();
            } catch (Exception ignored) {
                // Ignore
            }
            activeToneGenerator = null;
        }
        if (activeAudioTrack != null) {
            try {
                activeAudioTrack.stop();
            } catch (Exception ignored) {
                // Ignore
            }
            try {
                activeAudioTrack.release();
            } catch (Exception ignored) {
                // Ignore
            }
            activeAudioTrack = null;
        }
        if (activeRingtone != null) {
            try {
                activeRingtone.stop();
            } catch (Exception ignored) {
                // Ignore
            }
            activeRingtone = null;
        }
        if (activePlayer != null) {
            try {
                if (activePlayer.isPlaying()) {
                    activePlayer.stop();
                }
            } catch (Exception ignored) {
                // Ignore stop errors
            }
            try {
                activePlayer.release();
            } catch (Exception ignored) {
                // Ignore release errors
            }
            activePlayer = null;
        }
        if (activeVibrator != null) {
            try {
                activeVibrator.cancel();
            } catch (Exception ignored) {
                // Ignore cancel errors
            }
            activeVibrator = null;
        }
        if (activeAudioFocusRequest != null) {
            try {
                AudioManager am = (AudioManager) appContext.getSystemService(Context.AUDIO_SERVICE);
                if (am != null) {
                    am.abandonAudioFocusRequest(activeAudioFocusRequest);
                }
            } catch (Exception ignored) {
                // Ignore focus release errors
            }
            activeAudioFocusRequest = null;
        }
        if (activeWakeLock != null) {
            try {
                if (activeWakeLock.isHeld()) {
                    activeWakeLock.release();
                }
            } catch (Exception ignored) {
                // Ignore wake lock release errors
            }
            activeWakeLock = null;
        }
    }

    private static void notifyListenerLocked(
        boolean ringing,
        long activeTriggerAtMs,
        long stoppedTriggerAtMs
    ) {
        final StateListener listener = stateListener;
        if (listener == null) return;
        MAIN_HANDLER.post(() -> listener.onAlarmStateChanged(ringing, activeTriggerAtMs, stoppedTriggerAtMs));
    }
}