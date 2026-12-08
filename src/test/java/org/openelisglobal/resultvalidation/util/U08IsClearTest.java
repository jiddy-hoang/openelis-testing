package org.openelisglobal.resultvalidation.util;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/**
 * U08 — ValidationSignals.isClear (8-parameter overload).
 *
 * <p>
 * Team-written unit test (not part of the upstream suite). Techniques: DT + EC
 * + CFT. No mock. Test case table: team/unit-test/U07-U08-Trung.md
 *
 * <p>
 * Argument order: rangeKnown, inRange, qcStatus, nceOpen, modified, critical,
 * nonconforming, ackPending.
 */
public class U08IsClearTest {

    private static final String PASS = ValidationSignals.QC_PASS;

    private static boolean isClearWithQc(String qcStatus) {
        return ValidationSignals.isClear(true, true, qcStatus, false, false, false, false, false);
    }

    // ---- DT: every condition allows --------------------------------------------

    @Test
    public void TC_U08_01_allConditionsAllow_clear() {
        assertTrue(isClearWithQc(PASS));
    }

    // ---- DT: one blocker at a time, earlier conditions still allow -------------

    @Test
    public void TC_U08_02_rangeUnknown_notClear() {
        assertFalse(ValidationSignals.isClear(false, true, PASS, false, false, false, false, false));
    }

    @Test
    public void TC_U08_03_outOfRange_notClear() {
        assertFalse(ValidationSignals.isClear(true, false, PASS, false, false, false, false, false));
    }

    @Test
    public void TC_U08_04_qcFail_notClear() {
        assertFalse(isClearWithQc(ValidationSignals.QC_FAIL));
    }

    @Test
    public void TC_U08_05_nceOpen_notClear() {
        assertFalse(ValidationSignals.isClear(true, true, PASS, true, false, false, false, false));
    }

    @Test
    public void TC_U08_06_modified_notClear() {
        assertFalse(ValidationSignals.isClear(true, true, PASS, false, true, false, false, false));
    }

    @Test
    public void TC_U08_07_critical_notClear() {
        assertFalse(ValidationSignals.isClear(true, true, PASS, false, false, true, false, false));
    }

    @Test
    public void TC_U08_08_nonconforming_notClear() {
        assertFalse(ValidationSignals.isClear(true, true, PASS, false, false, false, true, false));
    }

    @Test
    public void TC_U08_09_ackPending_notClear() {
        assertFalse(ValidationSignals.isClear(true, true, PASS, false, false, false, false, true));
    }

    // ---- EC: qcStatus classes other than FAIL do not block ---------------------

    @Test
    public void TC_U08_10_qcUnknown_clear() {
        assertTrue(isClearWithQc(ValidationSignals.QC_UNKNOWN));
    }

    @Test
    public void TC_U08_11_qcNull_clear() {
        assertTrue(isClearWithQc(null));
    }

    @Test
    public void TC_U08_12_qcEmpty_clear() {
        assertTrue(isClearWithQc(""));
    }

    /** Current behaviour: the comparison with FAIL is exact and case-sensitive. */
    @Test
    public void TC_U08_13_qcLowerCaseFail_clear() {
        assertTrue(isClearWithQc("fail"));
    }

    // ---- DT: full table, 2^8 combinations --------------------------------------

    /** Of all 256 combinations, only the all-allowing one is clear. */
    @Test
    public void TC_U08_14_fullDecisionTable_onlyOneCombinationIsClear() {
        int clearCount = 0;
        for (int mask = 0; mask < 256; mask++) {
            boolean clear = ValidationSignals.isClear(bit(mask, 0), bit(mask, 1),
                    bit(mask, 2) ? ValidationSignals.QC_FAIL : PASS, bit(mask, 3), bit(mask, 4), bit(mask, 5),
                    bit(mask, 6), bit(mask, 7));
            if (clear) {
                clearCount++;
                // rangeKnown and inRange set, no blocker set
                assertEquals(0b00000011, mask);
            }
        }
        assertEquals(1, clearCount);
    }

    private static boolean bit(int mask, int position) {
        return (mask & (1 << position)) != 0;
    }
}
