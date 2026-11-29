package it.riabilapp.reporting;

import it.riabilapp.identity.OrganizationContext;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
class FinancialReport {
    record Position(UUID id,String kind,UUID patientId,String patient,String label,LocalDate periodOn,
                    String originalDue,String amountDue,String paid,String remaining,String terms,LocalDate dueOn,int version) {}
    record Payment(UUID id,String kind,UUID positionId,String originalAmount,String amount,LocalDate paidOn,String method) {}
    record Correction(UUID id,String kind,UUID positionId,UUID paymentId,String previousAmount,String newAmount,
                      String actor,String reason,OffsetDateTime recordedAt) {}
    record Totals(String due,String collected,String outstanding) {}
    record Report(UUID organizationId,String organization,String timezone,LocalDate from,LocalDate to,UUID patientId,
                  List<ReportPatients.Patient> patients,List<Position> positions,List<Payment> payments,List<Correction> corrections,Totals totals) {}

    private static final String SELECTED="""
            WITH selected AS (
                SELECT b.*,p.name AS patient FROM billing_position b JOIN patient p ON (p.org_id,p.id)=(b.org_id,b.patient_id)
                WHERE b.org_id=current_org() AND (CAST(:patient AS uuid) IS NULL OR p.id=:patient)
                  AND (b.period_on BETWEEN :since AND :until OR EXISTS (
                    SELECT 1 FROM billing_payment e WHERE e.org_id=b.org_id AND e.paid_on BETWEEN :since AND :until AND
                    ((b.kind='VISIT' AND e.appointment_id=b.id) OR (b.kind='SUBSCRIPTION' AND e.subscription_id=b.id))))
            )
            """;
    private static final String JOIN_PAYMENTS="""
            JOIN effective_payment e ON e.org_id=s.org_id AND
            ((s.kind='VISIT' AND e.appointment_id=s.id) OR (s.kind='SUBSCRIPTION' AND e.subscription_id=s.id))
            """;
    private final OrganizationContext organizations;
    private final JdbcClient jdbc;
    private final ReportPatients directory;
    FinancialReport(OrganizationContext organizations,JdbcClient jdbc,ReportPatients directory) {
        this.organizations=organizations; this.jdbc=jdbc; this.directory=directory;
    }

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Report read(String actor,LocalDate from,LocalDate to,UUID patientId) {
        var org=organizations.open(actor);
        if (from==null || to==null || from.isAfter(to)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Indica un intervallo di date valido.");
        var patients=directory.inCurrentOrganization();
        if (patientId!=null && patients.stream().noneMatch(p -> p.id().equals(patientId)))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Posizione non disponibile.");
        var positions=query("""
                SELECT id,kind,patient_id,patient,label,period_on,original_due::text,amount_due::text,
                       coalesce(amount_paid,0.00)::text AS paid,remaining::text,terms,due_on,version
                FROM selected ORDER BY period_on,patient,kind,id
                """,from,to,patientId).query(Position.class).list();
        var payments=query("""
                SELECT e.id,s.kind,s.id AS position_id,e.amount::text AS original_amount,
                       e.effective_amount::text AS amount,e.paid_on,e.method FROM selected s
                """+JOIN_PAYMENTS+" ORDER BY e.paid_on,e.id",from,to,patientId).query(Payment.class).list();
        var corrections=query("""
                , targets AS (
                    SELECT s.kind,s.id AS position_id,c.* FROM selected s JOIN billing_correction c
                      ON c.org_id=s.org_id AND ((s.kind='VISIT' AND c.appointment_id=s.id)
                        OR (s.kind='SUBSCRIPTION' AND c.subscription_id=s.id))
                    UNION ALL
                    SELECT s.kind,s.id AS position_id,c.* FROM selected s
                """+JOIN_PAYMENTS+"""
                    JOIN billing_correction c ON (c.org_id,c.payment_id)=(e.org_id,e.id)
                )
                SELECT id,kind,position_id,payment_id,previous_amount::text,new_amount::text,actor,reason,recorded_at
                FROM targets ORDER BY seq
                """,from,to,patientId).query(Correction.class).list();
        BigDecimal due=BigDecimal.ZERO, collected=BigDecimal.ZERO, outstanding=BigDecimal.ZERO;
        for (var p: positions) if (p.amountDue()!=null && within(p.periodOn(),from,to)) {
            due=due.add(new BigDecimal(p.amountDue()));
            outstanding=outstanding.add(new BigDecimal(p.remaining()));
        }
        for (var p: payments) if (within(p.paidOn(),from,to)) collected=collected.add(new BigDecimal(p.amount()));
        return new Report(org.id(),org.name(),org.timezone(),from,to,patientId,patients,positions,payments,corrections,
                new Totals(money(due),money(collected),money(outstanding)));
    }

    private JdbcClient.StatementSpec query(String sql,LocalDate from,LocalDate to,UUID patient) {
        return jdbc.sql(SELECTED+sql).param("since",from).param("until",to).param("patient",patient);
    }
    private static boolean within(LocalDate day,LocalDate from,LocalDate to) { return !day.isBefore(from) && !day.isAfter(to); }
    private static String money(BigDecimal value) { return value.setScale(2).toPlainString(); }
}
