package org.openelisglobal.resultvalidation.util;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;
import org.openelisglobal.resultlimits.valueholder.ResultLimit;

/**
 * U07 — ValidationSignals.resultFlag(ResultLimit, String, String).
 *
 * <p>
 * Team-written unit test (not part of the upstream suite). Techniques: EC + BVA
 * + DT + CFT. No mock: isCritical and normalizeScientificNotation run for real.
 * Test case table: team/unit-test/U07-U08-Trung.md
 */
public class U07ResultFlagTest {

    private static final String NUMERIC = "N";

    /** valid [0, 1000], critical [10, 200], normal [20, 100]. */
    private static ResultLimit limit() {
        ResultLimit limit = new ResultLimit();
        limit.setId("1");
        limit.setLowValid(0);
        limit.setHighValid(1000);
        limit.setLowCritical(10);
        limit.setHighCritical(200);
        limit.setLowNormal(20);
        limit.setHighNormal(100);
        return limit;
    }

    private static String flag(String value) {
        return ValidationSignals.resultFlag(limit(), NUMERIC, value);
    }

    // ---- DT/EC: nothing to judge (guard conditions) ----------------------------

    @Test
    public void TC_U07_01_nullLimit_noFlag() {
        assertNull(ValidationSignals.resultFlag(null, NUMERIC, "50"));
    }

    @Test
    public void TC_U07_02_nullLimitId_noFlag() {
        ResultLimit limit = limit();
        limit.setId(null);
        assertNull(ValidationSignals.resultFlag(limit, NUMERIC, "50"));
    }

    @Test
    public void TC_U07_03_blankLimitId_noFlag() {
        ResultLimit limit = limit();
        limit.setId("  ");
        assertNull(ValidationSignals.resultFlag(limit, NUMERIC, "50"));
    }

    @Test
    public void TC_U07_04_dictionaryType_noFlag() {
        assertNull(ValidationSignals.resultFlag(limit(), "D", "50"));
    }

    @Test
    public void TC_U07_05_nullType_noFlag() {
        assertNull(ValidationSignals.resultFlag(limit(), null, "50"));
    }

    @Test
    public void TC_U07_06_nullValue_noFlag() {
        assertNull(flag(null));
    }

    @Test
    public void TC_U07_07_blankValue_noFlag() {
        assertNull(flag("   "));
    }

    // ---- EC: value that is not a finite number ---------------------------------

    @Test
    public void TC_U07_08_text_noFlag() {
        assertNull(flag("abc"));
    }

    @Test
    public void TC_U07_09_commaDecimal_noFlag() {
        assertNull(flag("50,5"));
    }

    @Test
    public void TC_U07_10_nanLiteral_noFlag() {
        assertNull(flag("NaN"));
    }

    @Test
    public void TC_U07_11_positiveInfinity_noFlag() {
        assertNull(flag("Infinity"));
    }

    @Test
    public void TC_U07_12_overflowingExponent_noFlag() {
        assertNull(flag("-1e400"));
    }

    // ---- BVA: valid range [0, 1000] --------------------------------------------

    @Test
    public void TC_U07_13_justBelowLowValid_invalid() {
        assertEquals(ValidationSignals.FLAG_INVALID, flag("-0.001"));
    }

    /** 0 is valid, and still below lowCritical. */
    @Test
    public void TC_U07_14_atLowValid_critical() {
        assertEquals(ValidationSignals.FLAG_CRITICAL, flag("0"));
    }

    @Test
    public void TC_U07_15_atHighValid_critical() {
        assertEquals(ValidationSignals.FLAG_CRITICAL, flag("1000"));
    }

    @Test
    public void TC_U07_16_justAboveHighValid_invalid() {
        assertEquals(ValidationSignals.FLAG_INVALID, flag("1000.001"));
    }

    // ---- BVA: critical bounds [10, 200] ----------------------------------------

    @Test
    public void TC_U07_17_justBelowLowCritical_critical() {
        assertEquals(ValidationSignals.FLAG_CRITICAL, flag("9.999"));
    }

    @Test
    public void TC_U07_18_atLowCritical_abnormal() {
        assertEquals(ValidationSignals.FLAG_ABNORMAL, flag("10"));
    }

    @Test
    public void TC_U07_19_atHighCritical_abnormal() {
        assertEquals(ValidationSignals.FLAG_ABNORMAL, flag("200"));
    }

    @Test
    public void TC_U07_20_justAboveHighCritical_critical() {
        assertEquals(ValidationSignals.FLAG_CRITICAL, flag("200.001"));
    }

    // ---- BVA: normal range [20, 100] -------------------------------------------

    @Test
    public void TC_U07_21_justBelowLowNormal_abnormal() {
        assertEquals(ValidationSignals.FLAG_ABNORMAL, flag("19.999"));
    }

    @Test
    public void TC_U07_22_atLowNormal_normal() {
        assertEquals(ValidationSignals.FLAG_NORMAL, flag("20"));
    }

    @Test
    public void TC_U07_23_insideNormal_normal() {
        assertEquals(ValidationSignals.FLAG_NORMAL, flag("50"));
    }

    @Test
    public void TC_U07_24_atHighNormal_normal() {
        assertEquals(ValidationSignals.FLAG_NORMAL, flag("100"));
    }

    @Test
    public void TC_U07_25_justAboveHighNormal_abnormal() {
        assertEquals(ValidationSignals.FLAG_ABNORMAL, flag("100.001"));
    }

    // ---- DT: unauthored (infinite) bounds --------------------------------------

    /** A new ResultLimit has no authored bound at all, only an id. */
    @Test
    public void TC_U07_26_noAuthoredBounds_normal() {
        ResultLimit limit = new ResultLimit();
        limit.setId("1");
        assertEquals(ValidationSignals.FLAG_NORMAL, ValidationSignals.resultFlag(limit, NUMERIC, "-999999"));
    }

    @Test
    public void TC_U07_27_noCriticalBounds_abnormalNotCritical() {
        ResultLimit limit = new ResultLimit();
        limit.setId("1");
        limit.setLowNormal(20);
        limit.setHighNormal(100);
        assertEquals(ValidationSignals.FLAG_ABNORMAL, ValidationSignals.resultFlag(limit, NUMERIC, "500"));
    }

    // ---- EC: other ways of writing a number ------------------------------------

    @Test
    public void TC_U07_28_surroundingSpaces_normal() {
        assertEquals(ValidationSignals.FLAG_NORMAL, flag("  50  "));
    }

    @Test
    public void TC_U07_29_writtenScientificNotation_normal() {
        // 5×10¹ = 50
        assertEquals(ValidationSignals.FLAG_NORMAL, flag("5×10¹"));
    }

    @Test
    public void TC_U07_30_caretScientificNotation_critical() {
        // 5 x 10^2 = 500
        assertEquals(ValidationSignals.FLAG_CRITICAL, flag("5 x 10^2"));
    }

    /** Current behaviour: a comparator prefix is not parsed, so no flag. */
    @Test
    public void TC_U07_31_comparatorPrefix_noFlag() {
        assertNull(flag(">1000"));
    }

    /** Current behaviour: the Java type suffix is accepted by parseDouble. */
    @Test
    public void TC_U07_32_javaDoubleSuffix_treatedAsNumber() {
        assertEquals(ValidationSignals.FLAG_NORMAL, flag("50d"));
    }
}
