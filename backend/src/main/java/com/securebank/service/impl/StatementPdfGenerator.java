package com.securebank.service.impl;

import com.lowagie.text.Document;
import com.lowagie.text.DocumentException;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import com.securebank.dto.transaction.TransactionDto;
import com.securebank.entity.Account;
import com.securebank.entity.enums.TransactionStatus;
import com.securebank.util.MaskingUtils;
import com.securebank.util.MoneyUtils;
import org.springframework.stereotype.Component;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;

/** Renders an account statement as PDF with OpenPDF. */
@Component
public class StatementPdfGenerator {

    private static final Color NAVY = new Color(13, 18, 32);
    private static final Color ACCENT = new Color(34, 211, 238);
    private static final Color MUTED = new Color(100, 116, 139);
    private static final Color STRIPE = new Color(241, 245, 249);
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd MMM yyyy");
    private static final DateTimeFormatter DATE_TIME = DateTimeFormatter.ofPattern("dd MMM yyyy, HH:mm");

    public byte[] generate(Account account, List<TransactionDto> rows, LocalDate from, LocalDate to, ZoneId zone) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document doc = new Document(PageSize.A4.rotate(), 36, 36, 36, 36);
        try {
            PdfWriter.getInstance(doc, out);
            doc.addTitle("SecureBank statement");
            doc.open();

            Font brand = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 20, NAVY);
            Font accent = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10, ACCENT);
            Font label = FontFactory.getFont(FontFactory.HELVETICA, 9, MUTED);
            Font value = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10, NAVY);

            Paragraph title = new Paragraph("SecureBank", brand);
            doc.add(title);
            doc.add(new Paragraph("ACCOUNT STATEMENT", accent));
            doc.add(new Paragraph(" "));

            PdfPTable meta = new PdfPTable(4);
            meta.setWidthPercentage(100);
            addMeta(meta, "Account holder", account.getOwner().getFullName(), label, value);
            addMeta(meta, "Account", MaskingUtils.maskAccountNumber(account.getAccountNumber())
                    + " (" + account.getAccountType().name().charAt(0) + account.getAccountType().name().substring(1).toLowerCase() + ")", label, value);
            addMeta(meta, "Period", DATE.format(from) + " - " + DATE.format(to), label, value);
            addMeta(meta, "Current balance", MoneyUtils.formatInr(account.getBalance()), label, value);
            doc.add(meta);
            doc.add(new Paragraph(" "));

            BigDecimal credits = BigDecimal.ZERO;
            BigDecimal debits = BigDecimal.ZERO;

            PdfPTable table = new PdfPTable(new float[]{2.2f, 2.6f, 3.6f, 2.6f, 1.6f, 1.8f, 1.8f});
            table.setWidthPercentage(100);
            table.setHeaderRows(1);
            for (String h : new String[]{"Date", "Reference", "Description", "Counterparty", "Status", "Debit", "Credit"}) {
                PdfPCell cell = new PdfPCell(new Phrase(h, FontFactory.getFont(FontFactory.HELVETICA_BOLD, 9, Color.WHITE)));
                cell.setBackgroundColor(NAVY);
                cell.setPadding(6);
                cell.setBorder(0);
                table.addCell(cell);
            }

            Font cellFont = FontFactory.getFont(FontFactory.HELVETICA, 8.5f, NAVY);
            int index = 0;
            for (TransactionDto tx : rows) {
                boolean credit = "CREDIT".equals(tx.direction());
                boolean success = tx.status() == TransactionStatus.SUCCESS;
                if (success) {
                    if (credit) credits = credits.add(tx.amount());
                    else debits = debits.add(tx.amount());
                }
                Color bg = index++ % 2 == 0 ? Color.WHITE : STRIPE;
                addCell(table, DATE_TIME.format(tx.timestamp().atZone(zone)), cellFont, bg, Element.ALIGN_LEFT);
                addCell(table, tx.referenceId().substring(0, 8).toUpperCase(), cellFont, bg, Element.ALIGN_LEFT);
                addCell(table, tx.description() == null ? tx.type().name() : tx.description(), cellFont, bg, Element.ALIGN_LEFT);
                addCell(table, tx.counterpartyName() == null ? "-" : tx.counterpartyName(), cellFont, bg, Element.ALIGN_LEFT);
                addCell(table, tx.status().name(), cellFont, bg, Element.ALIGN_LEFT);
                addCell(table, credit ? "" : MoneyUtils.formatInr(tx.amount()), cellFont, bg, Element.ALIGN_RIGHT);
                addCell(table, credit ? MoneyUtils.formatInr(tx.amount()) : "", cellFont, bg, Element.ALIGN_RIGHT);
            }
            if (rows.isEmpty()) {
                PdfPCell empty = new PdfPCell(new Phrase("No transactions in this period.", cellFont));
                empty.setColspan(7);
                empty.setPadding(10);
                empty.setBorder(0);
                table.addCell(empty);
            }
            doc.add(table);
            doc.add(new Paragraph(" "));

            PdfPTable totals = new PdfPTable(3);
            totals.setWidthPercentage(60);
            totals.setHorizontalAlignment(Element.ALIGN_RIGHT);
            addMeta(totals, "Total credits", MoneyUtils.formatInr(credits), label, value);
            addMeta(totals, "Total debits", MoneyUtils.formatInr(debits), label, value);
            addMeta(totals, "Net", MoneyUtils.formatInr(credits.subtract(debits)), label, value);
            doc.add(totals);

            doc.add(new Paragraph(" "));
            doc.add(new Paragraph("Totals include completed transactions only. Held, cancelled and failed transfers are listed for "
                    + "your records. If you see a transaction you don't recognise, use Panic Freeze in the app and call 1930.", label));
            doc.close();
        } catch (DocumentException ex) {
            throw new IllegalStateException("Could not generate the statement", ex);
        }
        return out.toByteArray();
    }

    private void addMeta(PdfPTable table, String label, String value, Font labelFont, Font valueFont) {
        PdfPCell cell = new PdfPCell();
        cell.setBorder(0);
        cell.setPadding(4);
        cell.addElement(new Paragraph(label, labelFont));
        cell.addElement(new Paragraph(value, valueFont));
        table.addCell(cell);
    }

    private void addCell(PdfPTable table, String text, Font font, Color bg, int align) {
        PdfPCell cell = new PdfPCell(new Phrase(text, font));
        cell.setBackgroundColor(bg);
        cell.setPadding(5);
        cell.setBorder(0);
        cell.setHorizontalAlignment(align);
        table.addCell(cell);
    }
}
