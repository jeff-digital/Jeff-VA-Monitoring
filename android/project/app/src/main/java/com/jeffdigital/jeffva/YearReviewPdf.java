package com.jeffdigital.jeffva;

import android.content.Context;
import android.graphics.*;
import android.graphics.pdf.PdfDocument;
import java.io.IOException;
import java.io.OutputStream;
import static com.jeffdigital.jeffva.YearReview.Metric.*;

final class YearReviewPdf {
    private static final int NAVY=0xFF192747, BLUE=0xFF355CC8, MUTED=0xFF52627D, PALE=0xFFF1F5FC, GREEN=0xFF087454;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final Canvas page;
    private YearReviewPdf(Canvas page) { this.page = page; }
    private void rect(float x,float y,float w,float h,int color) {
        paint.setColor(color);
        page.drawRect(x,y,x+w,y+h,paint);
    }
    private void text(String value,float x,float y,float size,int color,boolean bold,boolean right,float max) {
        paint.setTypeface(bold ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT);
        paint.setTextSize(size);
        paint.setColor(color);
        paint.setTextAlign(right ? Paint.Align.RIGHT : Paint.Align.LEFT);
        float width = paint.measureText(value);
        if (width>max) paint.setTextSize(size*max/width);
        page.drawText(value,x,y,paint);
    }
    private void draw(Context context, YearReview report) {
        rect(0,0,595,104,NAVY);
        Bitmap logo = BitmapFactory.decodeResource(context.getResources(), R.drawable.year_logo);
        page.drawBitmap(logo,null,new Rect(35,28,83,76),paint);
        text("JEFF VA   /   ANNUAL REPORT",98,41,9,0xFFBDD2FF,true,false,250);
        text(report.year + " Year in Review",98,71,24,Color.WHITE,true,false,285);
        text("Through " + report.end,558,53,10,Color.WHITE,true,true,150);
        text("Amounts in PHP",558,70,9,0xFFDCE7FF,false,true,150);
        text("Your year at a glance",36,132,15,NAVY,true,false,250);
        YearReview.Metric[] metrics = YearReview.Metric.values();
        for(int i=0;i<metrics.length-1;i++) {
            int x=36+(i%2)*268, y=145+(i/2)*20;
            if ((i/2)%2==0) rect(x,y,255,20,PALE);
            text(metrics[i].title,x+7,y+14,9,MUTED,false,false,149);
            text(report.format(0,metrics[i]),x+248,y+14,10,NAVY,true,true,89);
        }
        rect(36,353,523,33,NAVY);
        text("Net earnings",45,374,11,Color.WHITE,true,false,160);
        text("PHP "+report.format(0,NET),550,375,14,Color.WHITE,true,true,290);
        text("Monthly activity",36,416,15,NAVY,true,false,200);
        rect(357,408,8,8,BLUE); text("Applications",371,416,9,MUTED,false,false,80);
        rect(455,408,8,8,GREEN); text("Tasks done",469,416,9,MUTED,false,false,90);
        long max=1;
        for(int i=1;i<=report.months;i++) max=Math.max(max,Math.max(report.get(i,APPLICATIONS),report.tasks(i)));
        for(int i=1;i<=report.months;i++) {
            int x=36+(i-1)*44;
            float a=68f*report.get(i,APPLICATIONS)/max, b=68f*report.tasks(i)/max;
            rect(x+6,503-a,11,a,BLUE); rect(x+20,503-b,11,b,GREEN);
        }
        rect(36,503,523,1,0xFFD5DEEC);
        for(int i=1;i<=12;i++) text(YearReview.MONTHS[i-1],44+(i-1)*44,518,9,MUTED,false,false,35);
        String[] headings={"Month","Applied","Tasks","Hours","Sent","Income + salary","Expenses","Net"};
        int[] edges={43,132,183,232,274,380,464,552};
        rect(36,533,523,20,NAVY);
        for(int i=0;i<headings.length;i++) text(headings[i],edges[i],547,9,Color.WHITE,true,i>0,100);
        for(int m=1;m<=report.months;m++) {
            int y=553+(m-1)*17;
            if(m%2==1) rect(36,y,523,17,PALE);
            String[] row={YearReview.MONTHS[m-1],report.format(m,APPLICATIONS),String.valueOf(report.tasks(m)),report.format(m,HOURS),
                report.format(m,SENT),String.format(java.util.Locale.US,"%,.2f",java.math.BigDecimal.valueOf(report.get(m,INCOME)+report.get(m,SALARY),2)),
                report.format(m,EXPENSE),report.format(m,NET)};
            for(int i=0;i<row.length;i++) text(row[i],edges[i],y+12,9,NAVY,i==7,i>0,i==0?40:edges[i]-edges[i-1]-9);
        }
        text("Based on saved records. Outcomes reflect current status. Net excludes opening balances and unpaid items.",36,779,9,MUTED,false,false,523);
        text("Salary includes paid invoices with recorded PHP amounts. Subscription dates are not a renewal history.",36,793,9,MUTED,false,false,523);
        text("JEFF VA    /    "+report.year,36,819,9,BLUE,true,false,200);
        text("Generated "+WorkspaceModel.today(),559,819,9,MUTED,false,true,200);
    }
    static void write(Context context, YearReview report, OutputStream target) throws IOException {
        PdfDocument pdf = new PdfDocument();
        try {
            PdfDocument.Page page = pdf.startPage(new PdfDocument.PageInfo.Builder(595,842,1).create());
            try { new YearReviewPdf(page.getCanvas()).draw(context,report); }
            finally { pdf.finishPage(page); }
            pdf.writeTo(target);
        } finally { pdf.close(); }
    }
}
