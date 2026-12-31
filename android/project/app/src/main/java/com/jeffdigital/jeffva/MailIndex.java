package com.jeffdigital.jeffva;

import org.json.JSONArray;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import static com.jeffdigital.jeffva.WorkspaceModel.text;

/** One searchable header index per workspace snapshot. Bodies stay out of the search path. */
final class MailIndex {
    private static final class Entry {
        final JSONObject message;
        final String date, searchable;
        final boolean sent, archived, starred;
        Entry(JSONObject item) {
            message = item;
            date = text(item, "date");
            searchable = (text(item, "from") + " " + text(item, "to") + " " + text(item, "subject")).toLowerCase(Locale.ROOT);
            sent = "sent".equals(text(item, "direction"));
            archived = item.optBoolean("mobileArchived");
            starred = item.optBoolean("mobileStarred");
        }
        boolean matches(String folder) {
            switch (folder) {
                case "Starred": return starred;
                case "Archived": return archived;
                case "Sent": return sent && !archived;
                default: return !sent && !archived;
            }
        }
    }

    private final List<Entry> entries = new ArrayList<>();
    MailIndex(JSONObject snapshot) {
        Set<String> removed = new HashSet<>();
        JSONArray ids = WorkspaceModel.array(snapshot, "deletedGmailIds");
        for (int i = 0; i < ids.length(); i++) removed.add(ids.optString(i));
        for (JSONObject item : WorkspaceModel.records(snapshot, "emails")) {
            if (!removed.contains(text(item, "gmailId"))) entries.add(new Entry(item));
        }
        entries.sort((a, b) -> b.date.compareTo(a.date));
    }

    List<JSONObject> filter(String folder, String query) {
        String term = query.trim().toLowerCase(Locale.ROOT);
        List<JSONObject> results = new ArrayList<>();
        for (Entry entry : entries) {
            if (entry.matches(folder) && entry.searchable.contains(term)) results.add(entry.message);
        }
        return results;
    }

    static String excerpt(JSONObject item) {
        String source = text(item, "snippet");
        if (source.isEmpty()) source = text(item, "body");
        return source.substring(0, Math.min(512, source.length()));
    }
}
