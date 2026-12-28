package com.balance.habitos;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationCompat;

public class HabitReminderReceiver extends BroadcastReceiver {
    public static final String ACTION_HABIT_REMINDER = "com.balance.habitos.ACTION_HABIT_REMINDER";
    public static final String ACTION_NIGHTLY_REMINDER = "com.balance.habitos.ACTION_NIGHTLY_REMINDER";
    public static final String ACTION_DANGER_REMINDER = "com.balance.habitos.ACTION_DANGER_REMINDER";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        Context appContext = context.getApplicationContext();
        String action = intent.getAction();

        if (
            Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_TIME_CHANGED.equals(action)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(action)
        ) {
            HabitReminderStore.rescheduleAllFromStorage(appContext);
            return;
        }

        FocusAlarmPlayer.createNotificationChannel(appContext);

        if (ACTION_HABIT_REMINDER.equals(action)) {
            String habitId = intent.getStringExtra("habitId");
            String name = intent.getStringExtra("name");
            String identityLabel = intent.getStringExtra("identityLabel");
            int hour = intent.getIntExtra("hour", 9);
            int minute = intent.getIntExtra("minute", 0);
            int notificationId = intent.getIntExtra("notificationId", 5001);

            String safeTitle = (name != null && !name.trim().isEmpty())
                ? name
                : "Recordatorio de hábito";
            String safeBody = (identityLabel != null && !identityLabel.trim().isEmpty())
                ? "Hora de marcar tu hábito y avanzar hacia «" + identityLabel + "»."
                : "Es hora de practicar y marcar tu hábito de hoy.";

            showReminderNotification(appContext, notificationId, safeTitle, safeBody);
            HabitReminderStore.rescheduleSingleHabitForTomorrow(
                appContext,
                habitId,
                name,
                identityLabel,
                hour,
                minute
            );
            return;
        }

        if (ACTION_NIGHTLY_REMINDER.equals(action)) {
            int pendingCount = HabitReminderStore.evaluateNightlyPendingCount(appContext);
            NotificationManager nm = (NotificationManager) appContext.getSystemService(Context.NOTIFICATION_SERVICE);
            if (pendingCount > 0) {
                String message = "⚠️ Te quedan " + pendingCount + " hábitos sin marcar. A medianoche retrocederán un día.";
                showReminderNotification(
                    appContext,
                    HabitReminderStore.NIGHTLY_NOTIFICATION_ID,
                    "Balance · Recordatorio nocturno",
                    message
                );
            } else if (nm != null) {
                nm.cancel(HabitReminderStore.NIGHTLY_NOTIFICATION_ID);
            }
            HabitReminderStore.scheduleNextNightlyAlert(appContext, true);
            return;
        }

        if (ACTION_DANGER_REMINDER.equals(action)) {
            HabitReminderStore.DangerEvaluation eval = HabitReminderStore.evaluateDangerHabits(appContext);
            NotificationManager nm = (NotificationManager) appContext.getSystemService(Context.NOTIFICATION_SERVICE);
            if (eval.count > 0) {
                String message;
                if (eval.count == 1 && eval.singleName != null && !eval.singleName.trim().isEmpty()) {
                    message = "⚠️ " + eval.singleName + " lleva " + eval.singleDays
                        + " días retrocediendo. Rescátalo hoy.";
                } else {
                    message = "⚠️ Tienes " + eval.count + " hábitos retrocediendo "
                        + eval.minDays + " o más días. Rescátalos hoy para frenar la caída.";
                }
                showReminderNotification(
                    appContext,
                    HabitReminderStore.DANGER_NOTIFICATION_ID,
                    "Balance · Hábitos en peligro",
                    message
                );
            } else if (nm != null) {
                nm.cancel(HabitReminderStore.DANGER_NOTIFICATION_ID);
            }
            HabitReminderStore.scheduleNextDangerAlert(appContext, true);
        }
    }

    private void showReminderNotification(
        Context appContext,
        int notificationId,
        String title,
        String body
    ) {
        NotificationManager nm = (NotificationManager) appContext.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Intent openIntent = new Intent(appContext, MainActivity.class);
        openIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        PendingIntent openPending = PendingIntent.getActivity(
            appContext,
            notificationId,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification notification = new NotificationCompat.Builder(
            appContext,
            FocusAlarmPlayer.HABIT_REMINDER_CHANNEL_ID
        )
            .setSmallIcon(appContext.getApplicationInfo().icon)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(openPending)
            .build();

        try {
            nm.notify(notificationId, notification);
        } catch (SecurityException ignored) {
            // POST_NOTIFICATIONS might not be granted yet
        }
    }
}