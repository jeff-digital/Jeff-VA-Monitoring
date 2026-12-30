package com.jeffdigital.jeffva;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.Build;
import org.json.JSONObject;
import java.util.Calendar;

/** Opt-in daily summaries from the last synced snapshot; no background network access. */
public final class ReminderNotifications extends BroadcastReceiver {
    private static final String CHANNEL = "workspace_reminders";
    static void createChannel(Context context) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "Tasks and renewals", NotificationManager.IMPORTANCE_DEFAULT);
            channel.setDescription("Daily reminders and newly synced tasks and renewals");
            context.getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
    }
    static boolean allowed(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = manager.getNotificationChannel(CHANNEL);
            if (channel != null && channel.getImportance() == NotificationManager.IMPORTANCE_NONE) return false;
        }
        return (Build.VERSION.SDK_INT < 33 || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)
            && context.getSystemService(NotificationManager.class).areNotificationsEnabled();
    }
    static void update(Context context, JSONObject data) {
        if (context.getSharedPreferences("appearance", Context.MODE_PRIVATE).getBoolean("notifications", false))
            try {
                JSONObject snapshot = new JSONObject();
                for (String collection : new String[]{"dailyTasks", "clientTasks", "subscriptions"}) {
                    org.json.JSONArray items = new org.json.JSONArray();
                    for (JSONObject item : WorkspaceModel.records(data, collection)) {
                        JSONObject reminder = new JSONObject();
                        for (String key : new String[]{"taskDate", "dueDate", "completedAt", "status", "expiryDate", "tracking", "completed"}) if (item.has(key)) reminder.put(key, item.opt(key));
                        items.put(reminder);
                    }
                    snapshot.put(collection, items);
                }
                new SessionVault(context).put("reminderSnapshot", snapshot.toString());
            } catch (Exception ignored) { }
        else { clear(context); return; }
        schedule(context);
    }
    private static PendingIntent alarm(Context context) {
        return PendingIntent.getBroadcast(context, 410, new Intent(context, ReminderNotifications.class).setAction("com.jeffdigital.jeffva.REMIND"), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static void schedule(Context context) {
        SharedPreferences settings = context.getSharedPreferences("appearance", Context.MODE_PRIVATE);
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        alarms.cancel(alarm(context));
        if (!settings.getBoolean("notifications", false)) return;
        Calendar next = Calendar.getInstance(); next.set(Calendar.HOUR_OF_DAY, 9); next.set(Calendar.MINUTE, 0); next.set(Calendar.SECOND, 0);
        if (next.getTimeInMillis() <= System.currentTimeMillis()) next.add(Calendar.DAY_OF_YEAR, 1);
        alarms.setInexactRepeating(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), AlarmManager.INTERVAL_DAY, alarm(context));
    }
    static void clear(Context context) {
        context.getSystemService(AlarmManager.class).cancel(alarm(context));
        context.getSystemService(NotificationManager.class).cancel(411);
        context.getSystemService(NotificationManager.class).cancel(412);
        try { new SessionVault(context).put("reminderSnapshot", ""); } catch (Exception ignored) { }
    }
    static void notifyChanges(Context context, JSONObject before, JSONObject after) {
        SharedPreferences prefs = context.getSharedPreferences("appearance", Context.MODE_PRIVATE);
        if (!prefs.getBoolean("notifications", false) || !allowed(context)) return;
        Calendar next = Calendar.getInstance();
        next.add(Calendar.DAY_OF_YEAR, 7);
        String soon = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(next.getTime());
        int[] added = WorkspaceModel.newReminders(before, after, WorkspaceModel.today(), soon,
            prefs.getBoolean("notifyTasks", true), prefs.getBoolean("notifyRenewals", true));
        if (added[0] + added[1] > 0) post(context, false, true, added[0], added[1]);
    }
    static boolean notifyNow(Context context, boolean test) {
        SharedPreferences settings = context.getSharedPreferences("appearance", Context.MODE_PRIVATE);
        if (!settings.getBoolean("notifications", false) || !allowed(context)) return false;
        if (Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        createChannel(context);
        int tasks = 0, renewals = 0;
        try {
            JSONObject data = new JSONObject(new SessionVault(context).get("reminderSnapshot"));
            Calendar next = Calendar.getInstance(); next.add(Calendar.DAY_OF_YEAR, 7);
            String today = WorkspaceModel.today(), soon = new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(next.getTime());
            int[] counts = WorkspaceModel.reminderCounts(data, today, soon, settings.getBoolean("notifyTasks", true), settings.getBoolean("notifyRenewals", true));
            tasks = counts[0]; renewals = counts[1];
        } catch (Exception ignored) { if (!test) return false; }
        if (!test && tasks + renewals == 0) return false;
        return post(context, test, false, tasks, renewals);
    }
    private static boolean post(Context context, boolean test, boolean live, int tasks, int renewals) {
        if (!allowed(context) || !context.getSharedPreferences("appearance", Context.MODE_PRIVATE).getBoolean("notifications", false)) return false;
        int id = live ? 412 : 411;
        Intent open = new Intent(context, MainActivity.class).putExtra("notificationPage", tasks > 0 ? "Daily tasks" : "Subscriptions");
        PendingIntent pending = PendingIntent.getActivity(context, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(context, CHANNEL) : new Notification.Builder(context);
        String message = test ? "Notifications are ready. Daily reminders arrive around 9 AM." : tasks + (tasks == 1 ? " task due" : " tasks due") + " · " + renewals + (renewals == 1 ? " renewal" : " renewals") + " in the next 7 days";
        builder.setSmallIcon(R.drawable.ic_notification).setContentTitle(test ? "Jeff VA reminders enabled" : live ? "New reminders from Jeff VA" : "Your workspace today")
            .setContentText(message).setStyle(new Notification.BigTextStyle().bigText(message)).setContentIntent(pending)
            .setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE).setColor(0xFF4F46E5);
        if (Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        try {
            context.getSystemService(NotificationManager.class).notify(id, builder.build());
            return true;
        } catch (SecurityException blocked) { return false; }
    }
    @Override public void onReceive(Context context, Intent intent) {
        if ("com.jeffdigital.jeffva.REMIND".equals(intent.getAction())) notifyNow(context, false);
        else schedule(context);
    }
}
