package com.jeffdigital.jeffva;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

public class MailIndexTest {
    @Test public void matchesFoldersAndSkipsDeletedMessages() throws Exception {
        JSONObject incoming = new JSONObject().put("from", "Jane").put("date", "2026-12-02").put("subject", "Quote");
        JSONObject sent = new JSONObject().put("direction", "sent").put("to", "Jane").put("mobileStarred", true);
        JSONObject archived = new JSONObject().put("mobileArchived", true).put("mobileStarred", true);
        JSONObject removed = new JSONObject().put("gmailId", "removed").put("mobileStarred", true);
        JSONArray items = new JSONArray().put(incoming).put(sent).put(archived).put(removed);
        MailIndex index = new MailIndex(new JSONObject().put("emails", items).put("deletedGmailIds", new JSONArray().put("removed")));
        assertEquals(1, index.filter("Inbox", "").size());
        assertSame(incoming, index.filter("Inbox", " JANE ").get(0));
        assertSame(incoming, index.filter("Inbox", "quote").get(0));
        assertSame(sent, index.filter("Sent", "jane").get(0));
        assertSame(archived, index.filter("Archived", "").get(0));
        assertEquals(2, index.filter("Starred", "").size());
        assertTrue(index.filter("Sent", "quote").isEmpty());
    }

    @Test public void largeInboxIsOrderedAndFullySearchableWithoutReadingBodies() throws Exception {
        JSONArray items = new JSONArray();
        for (int i = 0; i < 5000; i++) {
            items.put(new JSONObject().put("subject", "Invoice " + i).put("body", "private body")
                .put("date", String.valueOf(10000 + i)));
        }
        MailIndex index = new MailIndex(new JSONObject().put("emails", items));
        assertEquals(5000, index.filter("Inbox", "").size());
        assertSame(items.getJSONObject(4999), index.filter("Inbox", "invoice").get(0));
        assertSame(items.getJSONObject(0), index.filter("Inbox", "invoice 0").get(0));
        assertTrue(index.filter("Inbox", "private body").isEmpty());
    }

    @Test public void previewIsBoundedAndDoesNotModifyTheOriginal() throws Exception {
        String body = new String(new char[100000]).replace((char)0, 'x');
        JSONObject mail = new JSONObject().put("body", body);
        assertEquals(512, MailIndex.excerpt(mail).length());
        assertEquals(body, mail.getString("body"));
        assertEquals("Short", MailIndex.excerpt(mail.put("snippet", "Short")));
        assertEquals("", MailIndex.excerpt(new JSONObject()));
    }
}
