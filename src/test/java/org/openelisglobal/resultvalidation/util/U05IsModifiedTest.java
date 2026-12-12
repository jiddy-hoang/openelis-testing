
package org.openelisglobal.resultvalidation.util;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class U05IsModifiedTest {

    // TC_U05_01: revision = null
    @Test
    public void testNullRevision() {
        assertFalse(ValidationSignals.isModified(null));
    }

    // TC_U05_02: revision = chuoi rong
    @Test
    public void testEmptyRevision() {
        assertFalse(ValidationSignals.isModified(""));
    }

    // TC_U05_03: revision chi co khoang trang
    @Test
    public void testBlankRevision() {
        assertFalse(ValidationSignals.isModified("   "));
    }

    // TC_U05_04: revision = 0
    @Test
    public void testRevisionZero() {
        assertFalse(ValidationSignals.isModified("0"));
    }

    // TC_U05_05: revision = 1 (bien duoi)
    @Test
    public void testRevisionAtThreshold() {
        assertFalse(ValidationSignals.isModified("1"));
    }

    // TC_U05_06: revision = 2 (bien tren)
    @Test
    public void testRevisionAboveThreshold() {
        assertTrue(ValidationSignals.isModified("2"));
    }

    // TC_U05_07: revision lon hon 2
    @Test
    public void testRevisionGreaterThanTwo() {
        assertTrue(ValidationSignals.isModified("5"));
    }

    // TC_U05_08: revision co khoang trang
    @Test
    public void testRevisionWithWhitespace() {
        assertTrue(ValidationSignals.isModified(" 2 "));
    }

    // TC_U05_09: revision khong phai so
    @Test
    public void testNonNumericRevision() {
        assertFalse(ValidationSignals.isModified("abc"));
    }

    // TC_U05_10: revision vuot gioi han int
    @Test
    public void testRevisionIntegerOverflow() {
        assertFalse(ValidationSignals.isModified("2147483648"));
    }

    @Test
    public void TC_U05_11_negativeRevision() {
        assertFalse(ValidationSignals.isModified("-1"));
    }

    @Test
    public void TC_U05_12_largestIntegerRevision() {
        assertTrue(ValidationSignals.isModified("2147483647"));
    }
}
