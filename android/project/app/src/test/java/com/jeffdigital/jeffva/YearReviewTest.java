package com.jeffdigital.jeffva;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;
import static com.jeffdigital.jeffva.YearReview.Metric.*;

public class YearReviewTest {
    @Test public void calendarBoundariesAndYearToDate() throws Exception {
        JSONObject data = new JSONObject();
        JSONArray apps = new JSONArray();
        for (String date : new String[]{"2025-12-31","2026-01-01","2026-12-31","2027-01-01"})
            apps.put(new JSONObject().put("appliedDate",date).put("status","Offer"));
        data.put("applications",apps);
        YearReview full = new YearReview(data,2026,"2027-01-01");
        assertEquals(2,full.get(0,APPLICATIONS));
        assertEquals(1,full.get(12,OFFERS));
        assertEquals(1,new YearReview(data,2026,"2026-02-21").get(0,APPLICATIONS));
        assertEquals("0.00",new YearReview(new JSONObject(),2026,"2027-01-01").format(0,NET));
    }

    @Test public void moneyExcludesOpeningUnpaidDraftAndDuplicateInvoices() throws Exception {
        JSONArray entries = new JSONArray();
        for(String kind : new String[]{"opening","income","salary","expense","payable"})
            entries.put(new JSONObject().put("date","2026-04-01").put("cents",100).put("type",kind));
        JSONObject paid = new JSONObject().put("id","x").put("paidAt","31/12/2026").put("amountReceivedPhp","1200.50");
        JSONArray invoices = new JSONArray().put(paid).put(paid).put(new JSONObject().put("invoiceDraft",true).put("sentAt","2026-01-01"));
        YearReview r = new YearReview(new JSONObject().put("walletEntries",entries).put("invoices",invoices),2026,"2027-01-01");
        assertEquals(1,r.get(0,PAID));
        assertEquals(0,r.get(0,UNPAID));
        assertEquals(100,r.get(4,DUE));
        assertEquals("1,201.50",r.format(0,NET));
    }

    @Test public void separateTaskAndMailActivity() throws Exception {
        JSONObject data = new JSONObject().put("clientTasks",new JSONArray().put(new JSONObject()
            .put("completedAt","2026-04-02").put("timeEntries",new JSONArray().put(new JSONObject()
            .put("start","2026-04-01").put("durationMs",5400000)))))
            .put("applications",new JSONArray().put(new JSONObject().put("email","hello@example.org")))
            .put("emails",new JSONArray().put(new JSONObject().put("from","Test <HELLO@example.org>").put("date","2026-03-01")));
        YearReview r = new YearReview(data,2026,"2027-01-01");
        assertEquals(1,r.tasks(4));
        assertEquals("1.5",r.format(4,HOURS));
        assertEquals(1,r.get(3,REPLIES));
    }
}
