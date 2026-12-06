package org.openelisglobal.resultvalidation.util;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.List;
import java.util.function.Consumer;
import org.junit.Test;
import org.openelisglobal.resultvalidation.bean.AnalysisItem;

/**
 * U09 — ValidationSignals.allClear(Collection&lt;AnalysisItem&gt;).
 *
 * <p>
 * Team-written unit test (not part of the upstream suite). Techniques: EC + DT +
 * CFT. isClear(AnalysisItem) runs for real (no mock) so the aggregate rule is
 * checked against the real per-row rule. Test case table: team/unit-test/U09-U10-Van.md
 */
public class U09AllClearTest {

    /** A row that satisfies every clearance input. */
    private static AnalysisItem clearRow() {
        AnalysisItem row = new AnalysisItem();
        row.setNormalRange("10 - 20");
        row.setNormal(true);
        row.setQcStatus(ValidationSignals.QC_UNKNOWN);
        row.setNceOpen(false);
        row.setModified(false);
        row.setCritical(false);
        row.setNonconforming(false);
        row.setAckPending(false);
        return row;
    }

    private static AnalysisItem rowWith(Consumer<AnalysisItem> change) {
        AnalysisItem row = clearRow();
        change.accept(row);
        return row;
    }

    private static AnalysisItem blockedRow() {
        return rowWith(row -> row.setNormal(false));
    }

    // ---- EC: invalid collection (d1 / d2 false) --------------------------------

    @Test
    public void TC_U09_01_nullCollection_notClear() {
        assertFalse(ValidationSignals.allClear(null));
    }

    @Test
    public void TC_U09_02_emptyCollection_notClear() {
        assertFalse(ValidationSignals.allClear(Collections.emptyList()));
    }

    // ---- EC: every row clear (d3 true) ----------------------------------------

    @Test
    public void TC_U09_03_singleClearRow_clear() {
        assertTrue(ValidationSignals.allClear(Collections.singletonList(clearRow())));
    }

    @Test
    public void TC_U09_04_manyClearRows_clear() {
        assertTrue(ValidationSignals.allClear(Arrays.asList(clearRow(), clearRow(), clearRow())));
    }

    @Test
    public void TC_U09_05_clearRowsWithQcPassOrNull_clear() {
        // QC PASS and missing QC are both "not a failure" for isClear
        assertTrue(ValidationSignals.allClear(Arrays.asList(clearRow(),
                rowWith(row -> row.setQcStatus(ValidationSignals.QC_PASS)), rowWith(row -> row.setQcStatus(null)))));
    }

    @Test
    public void TC_U09_06_nonListCollection_clear() {
        // the parameter is a Collection: a non-List implementation must behave the same
        Collection<AnalysisItem> rows = new ArrayDeque<>(Arrays.asList(clearRow(), clearRow()));
        assertTrue(ValidationSignals.allClear(rows));
    }

    // ---- EC: at least one row not clear (d3 false), by position -----------------

    @Test
    public void TC_U09_07_singleBlockedRow_notClear() {
        assertFalse(ValidationSignals.allClear(Collections.singletonList(blockedRow())));
    }

    @Test
    public void TC_U09_08_blockedRowFirst_notClear() {
        assertFalse(ValidationSignals.allClear(Arrays.asList(blockedRow(), clearRow(), clearRow())));
    }

    @Test
    public void TC_U09_09_blockedRowMiddle_notClear() {
        assertFalse(ValidationSignals.allClear(Arrays.asList(clearRow(), blockedRow(), clearRow())));
    }

    @Test
    public void TC_U09_10_blockedRowLast_notClear() {
        assertFalse(ValidationSignals.allClear(Arrays.asList(clearRow(), clearRow(), blockedRow())));
    }

    @Test
    public void TC_U09_11_allRowsBlocked_notClear() {
        assertFalse(ValidationSignals.allClear(Arrays.asList(blockedRow(), blockedRow())));
    }

    @Test
    public void TC_U09_12_nullElementInCollection_notClear() {
        // isClear(null) is false, so a null row must block the whole analysis
        List<AnalysisItem> rows = new ArrayList<>(Arrays.asList(clearRow(), null));
        assertFalse(ValidationSignals.allClear(rows));
    }

    // ---- DT: each per-row blocking reason blocks the aggregate -------------------

    @Test
    public void TC_U09_13_eachBlockingReasonInOneRow_notClear() {
        List<Consumer<AnalysisItem>> reasons = Arrays.asList( //
                row -> row.setNormalRange(null), // range unknown
                row -> row.setNormalRange(""), // range blank
                row -> row.setRangeNotAppliedReason("no matching range"), // range not applied
                row -> row.setNormal(false), // out of range
                row -> row.setQcStatus(ValidationSignals.QC_FAIL), // QC failure
                row -> row.setNceOpen(true), // open non-conformity
                row -> row.setModified(true), // modified after first save
                row -> row.setCritical(true), // critical value
                row -> row.setNonconforming(true), // nonconforming sample
                row -> row.setAckPending(true)); // critical ack pending
        for (int i = 0; i < reasons.size(); i++) {
            assertFalse("reason #" + (i + 1) + " must block the analysis",
                    ValidationSignals.allClear(Arrays.asList(clearRow(), rowWith(reasons.get(i)))));
        }
    }
}
