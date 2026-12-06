package org.openelisglobal.resultvalidation.util;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.sql.Timestamp;
import org.junit.Test;

/**
 * U10 — ValidationSignals.isStale(String clientToken, Timestamp
 * currentLastupdated).
 *
 * <p>
 * Team-written unit test (not part of the upstream suite). Techniques: EC + BVA
 * + CFT (branch and condition coverage of the guard). Test case table:
 * team/unit-test/U09-U10-Van.md
 */
public class U10IsStaleTest {

    /** Reference "current lastupdated" T, in epoch millis. */
    private static final long T = 1_700_000_000_000L;
    private static final Timestamp NOW = new Timestamp(T);

    // ---- d1: guard (token blank/null || timestamp null) -> not checked ---------

    @Test
    public void TC_U10_01_nullToken_notStale() {
        assertFalse(ValidationSignals.isStale(null, NOW));
    }

    @Test
    public void TC_U10_02_emptyToken_notStale() {
        assertFalse(ValidationSignals.isStale("", NOW));
    }

    @Test
    public void TC_U10_03_whitespaceOnlyToken_notStale() {
        assertFalse(ValidationSignals.isStale("   ", NOW));
    }

    @Test
    public void TC_U10_04_nullTimestamp_notStale() {
        assertFalse(ValidationSignals.isStale(String.valueOf(T), null));
    }

    @Test
    public void TC_U10_05_nullTokenAndNullTimestamp_notStale() {
        assertFalse(ValidationSignals.isStale(null, null));
    }

    // ---- d3: BVA around T --------------------------------------------------------

    @Test
    public void TC_U10_06_tokenEqualsTimestamp_notStale() {
        assertFalse(ValidationSignals.isStale(String.valueOf(T), NOW));
    }

    @Test
    public void TC_U10_07_tokenOneMilliBefore_stale() {
        assertTrue(ValidationSignals.isStale(String.valueOf(T - 1), NOW));
    }

    @Test
    public void TC_U10_08_tokenOneMilliAfter_stale() {
        assertTrue(ValidationSignals.isStale(String.valueOf(T + 1), NOW));
    }

    @Test
    public void TC_U10_09_tokenFarOlder_stale() {
        assertTrue(ValidationSignals.isStale("0", NOW));
    }

    @Test
    public void TC_U10_10_epochZeroOnBothSides_notStale() {
        assertFalse(ValidationSignals.isStale("0", new Timestamp(0L)));
    }

    // ---- EC: token formatting that still parses -----------------------------------

    @Test
    public void TC_U10_11_tokenWithSurroundingSpaces_notStale() {
        assertFalse(ValidationSignals.isStale("  " + T + "  ", NOW));
    }

    @Test
    public void TC_U10_12_tokenWithPlusSign_notStale() {
        // Long.parseLong accepts a leading '+'
        assertFalse(ValidationSignals.isStale("+" + T, NOW));
    }

    @Test
    public void TC_U10_13_negativeTokenMatchingPreEpochTimestamp_notStale() {
        assertFalse(ValidationSignals.isStale("-1000", new Timestamp(-1000L)));
    }

    @Test
    public void TC_U10_14_longMaxValueToken_stale() {
        // upper boundary of the long domain: parses, differs from T
        assertTrue(ValidationSignals.isStale(String.valueOf(Long.MAX_VALUE), NOW));
    }

    // ---- d2: token cannot be parsed -> fail-safe stale ----------------------------

    @Test
    public void TC_U10_15_nonNumericToken_stale() {
        assertTrue(ValidationSignals.isStale("not-a-number", NOW));
    }

    @Test
    public void TC_U10_16_tokenAboveLongRange_stale() {
        // Long.MAX_VALUE + 1 overflows -> NumberFormatException
        assertTrue(ValidationSignals.isStale("9223372036854775808", NOW));
    }

    @Test
    public void TC_U10_17_decimalToken_stale() {
        assertTrue(ValidationSignals.isStale(T + ".0", NOW));
    }

    @Test
    public void TC_U10_18_timestampToStringToken_stale() {
        // Unlike StaleSaveGuard, this rule only reads epoch millis: the
        // Timestamp.toString() form of the very same instant is unreadable -> stale.
        assertTrue(ValidationSignals.isStale(NOW.toString(), NOW));
    }

    @Test
    public void TC_U10_19_tokenWithInnerSpace_stale() {
        assertTrue(ValidationSignals.isStale("1700000 000000", NOW));
    }
}
