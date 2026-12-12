package com.balance.habitos;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

public class MissionReminderReceiver extends BroadcastReceiver {
    public static final String ACTION_SHOW_REMINDER = "com.balance.habitos.ACTION_SHOW_MISSION_REMINDER";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !ACTION_SHOW_REMINDER.equals(intent.getAction())) {
            return;
        }

        Context appContext = context.getApplicationContext();
        MissionReminderPlugin.ensureNotificationChannel(appContext);

        if (!NotificationManagerCompat.from(appContext).areNotificationsEnabled()) {
            return;
        }

        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");
        int requestCode = intent.getIntExtra("requestCode", 900001);

        String safeTitle = (title != null && !title.trim().isEmpty()) ? title : "Recordatorio de misión";
        String safeBody = (body != null && !body.trim().isEmpty()) ? body : "Tienes una misión programada en Balance.";

        Intent openIntent = new Intent(appContext, MainActivity.class);
        openIntent.setFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        PendingIntent openPending = PendingIntent.getActivity(
            appContext,
            requestCode,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(appContext, MissionReminderPlugin.CHANNEL_ID)
            .setSmallIcon(appContext.getApplicationInfo().icon)
            .setContentTitle(safeTitle)
            .setContentText(safeBody)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(safeBody))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setContentIntent(openPending);

        try {
            NotificationManagerCompat.from(appContext).notify(requestCode, builder.build());
        } catch (SecurityException ignored) {
            // Permission revoked at runtime
        }
    }
}