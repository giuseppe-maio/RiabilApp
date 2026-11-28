package it.riabilapp.billing;

import it.riabilapp.groups.GroupCommands;
import it.riabilapp.groups.GroupCommands.Result;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
class Administration {
    enum Kind { VISIT, SUBSCRIPTION }
    record Obligation(UUID subscriptionId, String amount, String terms, LocalDate dueOn) {}
    record Collection(Kind kind, UUID id, Integer version, String amount, LocalDate paidOn, String method) {}
    record Correction(Kind kind, UUID id, Integer version, UUID paymentId, String amount, String reason) {}
    private record Balance(BigDecimal amountDue, BigDecimal amountPaid, int version) {}
    private final JdbcClient jdbc;
    private final GroupCommands commands;

    Administration(JdbcClient jdbc, GroupCommands commands) { this.jdbc=jdbc; this.commands=commands; }

    Result obligation(String actor, UUID key, Obligation request) {
        return commands.runForOrganization(actor,key,"billing-obligation",request,org -> {
            GroupCommands.center(org);
            var id=request.subscriptionId();
            if (balance(Kind.SUBSCRIPTION,id).amountDue()!=null) throw conflict("Dovuto già registrato. Usa la rettifica.");
            var amount=IndividualBilling.amount(request.amount());
            String terms=requiredNote(request.terms(),"Indica le condizioni concordate.");
            jdbc.sql("""
                    INSERT INTO subscription_charge(org_id,subscription_id,amount,terms,due_on,actor)
                    VALUES(current_org(),:id,:amount,:terms,:due,:actor)
                    """).param("id",id).param("amount",amount).param("terms",terms)
                    .param("due",request.dueOn()).param("actor",actor).update();
            return new Result(id,1);
        });
    }

    Result collect(String actor, UUID key, Collection request) {
        return commands.runForOrganization(actor,key,"billing-collection",request,org -> {
            var b=priced(request.kind(),request.id(),request.version());
            var amount=IndividualBilling.amount(request.amount());
            if (amount.signum()==0 || amount.compareTo(b.amountDue().subtract(b.amountPaid()))>0)
                throw invalid("L’incasso deve essere maggiore di zero e al massimo pari al residuo.");
            boolean visit=request.kind()==Kind.VISIT;
            var payment=IndividualBilling.recordPayment(jdbc,visit?request.id():null,visit?null:request.id(),amount,
                    request.paidOn(),request.method(),org.timezone());
            advanceVisit(request.kind(),request.id());
            return new Result(payment,1);
        });
    }

    Result correct(String actor, UUID key, Correction request) {
        return commands.runForOrganization(actor,key,"billing-correction",request,org -> {
            var b=priced(request.kind(),request.id(),request.version());
            String reason=requiredNote(request.reason(),"Indica il motivo della rettifica.");
            var amount=IndividualBilling.amount(request.amount());
            var payment=request.paymentId();
            var previous=b.amountDue();
            if (payment==null) {
                if (amount.compareTo(b.amountPaid())<0) throw conflict("Il dovuto sarebbe inferiore agli incassi già imputati.");
            } else {
                previous=jdbc.sql("""
                        SELECT effective_amount FROM effective_payment WHERE org_id=current_org() AND id=:payment
                        AND ((:kind='VISIT' AND appointment_id=:id) OR (:kind='SUBSCRIPTION' AND subscription_id=:id))
                        """).param("payment",payment).param("kind",request.kind().name()).param("id",request.id())
                        .query(BigDecimal.class).optional().orElseThrow(Administration::unavailable);
                if (b.amountPaid().subtract(previous).add(amount).compareTo(b.amountDue())>0)
                    throw conflict("Gli incassi rettificati supererebbero il dovuto.");
            }
            if (amount.compareTo(previous)==0) throw invalid("L’importo corretto coincide con quello attuale.");
            var id=UUID.randomUUID();
            jdbc.sql("""
                    INSERT INTO billing_correction(org_id,id,appointment_id,subscription_id,payment_id,
                        previous_amount,new_amount,reason,actor)
                    VALUES(current_org(),:id,:visit,:subscription,:payment,:previous,:amount,:reason,:actor)
                    """).param("id",id).param("visit",payment==null && request.kind()==Kind.VISIT?request.id():null)
                    .param("subscription",payment==null && request.kind()==Kind.SUBSCRIPTION?request.id():null)
                    .param("payment",payment).param("previous",previous).param("amount",amount)
                    .param("reason",reason).param("actor",actor).update();
            advanceVisit(request.kind(),request.id());
            return new Result(id,1);
        });
    }

    private Balance balance(Kind kind, UUID id) {
        if (kind==null || id==null) throw invalid("Seleziona la posizione economica.");
        return jdbc.sql("""
                SELECT amount_due,coalesce(amount_paid,0) AS amount_paid,version FROM billing_position
                WHERE org_id=current_org() AND kind=? AND id=?
                """).params(kind.name(),id).query(Balance.class).optional().orElseThrow(Administration::unavailable);
    }
    private Balance priced(Kind kind, UUID id, Integer version) {
        var balance=balance(kind,id);
        if (version==null || version!=balance.version()) throw conflict("La posizione è cambiata. Aggiorna il riepilogo.");
        if (balance.amountDue()==null) throw conflict("Registra prima il dovuto.");
        return balance;
    }
    private void advanceVisit(Kind kind, UUID id) {
        if (kind==Kind.VISIT) jdbc.sql("UPDATE appointment SET version=version+1 WHERE org_id=current_org() AND id=?").param(id).update();
    }
    private static String requiredNote(String text,String message) {
        if (text==null || text.isBlank() || text.strip().length()>300) throw invalid(message+" Massimo 300 caratteri.");
        return text.strip();
    }
    static ResponseStatusException unavailable() { return new ResponseStatusException(HttpStatus.NOT_FOUND,"Posizione non disponibile."); }
    static ResponseStatusException invalid(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST,message); }
    private static ResponseStatusException conflict(String message) { return new ResponseStatusException(HttpStatus.CONFLICT,message); }
}
