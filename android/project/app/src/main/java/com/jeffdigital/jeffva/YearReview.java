package com.jeffdigital.jeffva;

import org.json.JSONObject;
import org.json.JSONArray;
import java.util.*;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.SimpleDateFormat;
import static com.jeffdigital.jeffva.WorkspaceModel.*;

/** Counts dated events, not record updates. The monthly buckets also drive the PDF. */
final class YearReview {
    static final String[] MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
    enum Metric {
        APPLICATIONS("Applications"), INTERVIEWS("Interviews scheduled"),
        OFFERS("Applications now at offer"), REJECTED("Applications now rejected"),
        CLIENTS("New clients"), ENDED("Contract end dates"),
        DAILY("Daily tasks done"), CLIENT_TASKS("Client tasks done"),
        HOURS("Hours logged"), FOLLOW("Follow-ups sent"),
        SENT("Emails sent"), REPLIES("Mail from saved contacts"),
        PAID("Invoices paid"), UNPAID("Sent invoices still unpaid"),
        EXPIRIES("Subscription end dates"), COMPLETED("Subscriptions completed"),
        INCOME("Other income"), SALARY("Salary received"),
        EXPENSE("Expenses"), DUE("To be paid"), NET("Net earnings");
        final String title;
        Metric(String title) { this.title = title; }
    }
    final int year, months;
    final String end;
    private final long[][] values = new long[13][Metric.values().length];
    private final SimpleDateFormat day = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
    private final SimpleDateFormat instant = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX", Locale.US);

    private String date(String value) {
        if (value.length() > 18 && value.charAt(10) == 'T') {
            try { return day.format(instant.parse(value.replaceFirst("\\.\\d+", ""))); }
            catch (java.text.ParseException ignored) { return value.substring(0, 10); }
        }
        if (value.contains("/") || value.contains(" ")) {
            for (String format : new String[]{"d/M/yyyy","MMM d, yyyy","MMM d yyyy"}) {
                try { return day.format(new SimpleDateFormat(format, Locale.US).parse(value)); }
                catch (java.text.ParseException ignored) { }
            }
        }
        return value;
    }
    private void add(Metric metric, String when, long amount) {
        if (when.length() != 10 || !when.startsWith(year + "-") || when.compareTo(end) > 0) return;
        int month = Character.digit(when.charAt(5), 10) * 10 + Character.digit(when.charAt(6), 10);
        if (month < 1 || month > months) return;
        int k = metric.ordinal();
        values[month][k] = Math.addExact(values[month][k], amount);
        values[0][k] = Math.addExact(values[0][k], amount);
    }
    long get(int month, Metric metric) { return values[month][metric.ordinal()]; }
    long tasks(int month) { return get(month, Metric.DAILY) + get(month, Metric.CLIENT_TASKS); }
    String format(int month, Metric metric) {
        long n = get(month, metric);
        if (metric == Metric.HOURS) return String.format(Locale.US, "%,.1f", n / 3600000.0);
        if (metric.ordinal() >= Metric.INCOME.ordinal()) return String.format(Locale.US, "%,.2f", BigDecimal.valueOf(n, 2));
        return String.format(Locale.US, "%,d", n);
    }
    YearReview(JSONObject data, int year, String today) {
        this.year = year;
        end = today.startsWith(year + "-") ? today : year + "-12-31";
        months = Integer.parseInt(end.substring(5, 7));
        Set<String> contacts = new HashSet<>();
        for (JSONObject a : records(data,"applications")) {
            String submitted = date(text(a,"appliedDate")), status = text(a,"status");
            add(Metric.APPLICATIONS, submitted, 1);
            if ("Offer".equals(status)) add(Metric.OFFERS, submitted, 1);
            if ("Rejected".equals(status) || "Not selected".equals(status)) add(Metric.REJECTED, submitted, 1);
            add(Metric.INTERVIEWS, date(text(a,"interviewDate")), 1);
            add(Metric.FOLLOW, date(text(a,"followUpSentAt")), 1);
            String started = date(text(a,"activeAt"));
            if (!started.isEmpty() || "Active client".equals(status)) {
                add(Metric.CLIENTS, started.isEmpty() ? submitted : started, 1);
                add(Metric.ENDED, date(text(a,"contractEndDate")), 1);
            }
            String email = text(a,"email").trim().toLowerCase(Locale.ROOT);
            if (!email.isEmpty()) contacts.add(email);
        }
        for (String key : new String[]{"dailyTasks", "clientTasks"}) {
            for (JSONObject task : records(data,key)) {
                add(key.equals("dailyTasks") ? Metric.DAILY : Metric.CLIENT_TASKS, date(text(task,"completedAt")), 1);
                for (JSONObject entry : records(task,"timeEntries"))
                    add(Metric.HOURS, date(text(entry,"start")), Math.max(0,entry.optLong("durationMs")));
            }
        }
        Set<String> removed = new HashSet<>();
        JSONArray ids = array(data, "deletedGmailIds");
        for (int i=0; i<ids.length(); i++) removed.add(ids.optString(i));
        for (JSONObject mail : records(data,"emails")) {
            if (removed.contains(text(mail,"gmailId"))) continue;
            String when = date(text(mail,"date"));
            if ("sent".equals(text(mail,"direction")) || "sent".equals(text(mail,"source"))) add(Metric.SENT, when, 1);
            else {
                String from = text(mail,"from").toLowerCase(Locale.ROOT);
                int left = from.indexOf('<'), right = from.indexOf('>');
                if (left >= 0 && right > left) from = from.substring(left+1,right);
                if (contacts.contains(from.trim())) add(Metric.REPLIES, when, 1);
            }
        }
        for (JSONObject sub : records(data,"subscriptions")) {
            if (!"cancelled".equals(text(sub,"tracking"))) add(Metric.EXPIRIES, date(text(sub,"expiryDate")), 1);
            add(Metric.COMPLETED, date(text(sub,"completedAt")), 1);
        }
        for (JSONObject e : records(data,"walletEntries")) {
            long cents = e.optLong("cents");
            if (cents <= 0 || cents > 9007199254740991L || cents != e.optDouble("cents")) continue;
            String when = date(text(e,"date"));
            switch (text(e,"type")) {
                case "salary": add(Metric.SALARY, when, cents); break;
                case "income": add(Metric.INCOME, when, cents); break;
                case "expense": add(Metric.EXPENSE, when, cents); break;
                case "payable": add(Metric.DUE, when, cents); break;
            }
        }
        Set<String> seen = new HashSet<>();
        for (JSONObject invoice : records(data,"invoices")) {
            if (invoice.optBoolean("invoiceDraft") || !text(invoice,"deletedAt").isEmpty()) continue;
            String id = text(invoice,"id"), paid = date(text(invoice,"paidAt"));
            if (!id.isEmpty() && !seen.add(id)) continue;
            if (paid.isEmpty()) { add(Metric.UNPAID, date(text(invoice,"sentAt")), 1); continue; }
            add(Metric.PAID, paid, 1);
            String amount = text(invoice,"amountReceivedPhp");
            if (amount.isEmpty() && "PHP".equalsIgnoreCase(text(invoice,"paymentCurrency"))) amount = text(invoice,"amountReceived");
            if (!amount.isEmpty()) {
                try {
                    long cents = new BigDecimal(amount).movePointRight(2).setScale(0,RoundingMode.HALF_UP).longValueExact();
                    if (cents > 0 && cents <= 9007199254740991L) add(Metric.SALARY, paid, cents);
                } catch (NumberFormatException | ArithmeticException invalidAmount) { /* No usable PHP amount. */ }
            }
        }
        for (int i=0; i<=months; i++)
            values[i][Metric.NET.ordinal()] = Math.subtractExact(Math.addExact(get(i,Metric.INCOME),get(i,Metric.SALARY)),get(i,Metric.EXPENSE));
    }
}
