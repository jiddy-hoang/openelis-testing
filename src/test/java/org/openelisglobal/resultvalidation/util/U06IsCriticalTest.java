
package org.openelisglobal.resultvalidation.util;

import org.junit.Test;
import org.openelisglobal.resultlimits.valueholder.ResultLimit;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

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
}
