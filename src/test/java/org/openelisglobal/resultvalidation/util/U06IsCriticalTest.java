
package org.openelisglobal.resultvalidation.util;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;
import org.openelisglobal.resultlimits.valueholder.ResultLimit;

public class U06IsCriticalTest {

    @Test
    public void testNullLimit() {
        assertFalse(ValidationSignals.isCritical(null, 15));
    }

    @Test
    public void testNoFiniteCriticalLimits() {
        ResultLimit limit = new ResultLimit();

        assertFalse(ValidationSignals.isCritical(limit, 15));
    }

    @Test
    public void testBelowLowCritical() {
        ResultLimit limit = new ResultLimit();
        limit.setLowCritical(10);

        assertTrue(ValidationSignals.isCritical(limit, 5));
    }

    @Test
    public void testEqualToLowCritical() {
        ResultLimit limit = new ResultLimit();
        limit.setLowCritical(10);

        assertFalse(ValidationSignals.isCritical(limit, 10));
    }

    @Test
    public void testAboveLowCritical() {
        ResultLimit limit = new ResultLimit();
        limit.setLowCritical(10);

        assertFalse(ValidationSignals.isCritical(limit, 15));
    }

    @Test
    public void testAboveHighCritical() {
        ResultLimit limit = new ResultLimit();
        limit.setHighCritical(20);

        assertTrue(ValidationSignals.isCritical(limit, 25));
    }

    @Test
    public void testEqualToHighCritical() {
        ResultLimit limit = new ResultLimit();
        limit.setHighCritical(20);

        assertFalse(ValidationSignals.isCritical(limit, 20));
    }

    @Test
    public void testBelowHighCritical() {
        ResultLimit limit = new ResultLimit();
        limit.setHighCritical(20);

        assertFalse(ValidationSignals.isCritical(limit, 15));
    }

    @Test
    public void testWithinCriticalRange() {
        ResultLimit limit = new ResultLimit();
        limit.setLowCritical(10);
        limit.setHighCritical(20);

        assertFalse(ValidationSignals.isCritical(limit, 15));
    }

    @Test
    public void testBelowBothCriticalLimits() {
        ResultLimit limit = new ResultLimit();
        limit.setLowCritical(10);
        limit.setHighCritical(20);

        assertTrue(ValidationSignals.isCritical(limit, 5));
    }

    @Test
    public void testAboveBothCriticalLimits() {
        ResultLimit limit = new ResultLimit();
        limit.setLowCritical(10);
        limit.setHighCritical(20);

        assertTrue(ValidationSignals.isCritical(limit, 25));
    }

    @Test
    public void TC_U06_12_bothLimits_value9_999() {
        ResultLimit limit = new ResultLimit();
        limit.setLowCritical(10);
        limit.setHighCritical(20);

        assertTrue(ValidationSignals.isCritical(limit, 9.999));
    }

    @Test
    public void TC_U06_13_bothLimits_value10_001() {
        ResultLimit limit = new ResultLimit();
        limit.setLowCritical(10);
        limit.setHighCritical(20);

        assertFalse(ValidationSignals.isCritical(limit, 10.001));
    }

    @Test
    public void TC_U06_14_bothLimits_value19_9999() {
        ResultLimit limit = new ResultLimit();
        limit.setLowCritical(10);
        limit.setHighCritical(20);

        assertFalse(ValidationSignals.isCritical(limit, 19.9999));
    }

    @Test
    public void TC_U06_15_bothLimits_value20_001() {
        ResultLimit limit = new ResultLimit();
        limit.setLowCritical(10);
        limit.setHighCritical(20);

        assertTrue(ValidationSignals.isCritical(limit, 20.001));
    }
}
