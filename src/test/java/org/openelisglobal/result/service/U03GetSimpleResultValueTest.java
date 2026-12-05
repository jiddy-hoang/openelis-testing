package org.openelisglobal.result.service;

import static org.junit.Assert.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.verifyZeroInteractions;
import static org.mockito.Mockito.when;

import java.util.Arrays;
import java.util.Collection;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.junit.runners.Parameterized;
import org.openelisglobal.dictionary.service.DictionaryService;
import org.openelisglobal.dictionary.valueholder.Dictionary;
import org.openelisglobal.result.valueholder.Result;
import org.springframework.test.util.ReflectionTestUtils;

/** U03: exact display strings, with real Result and formatting helpers. */
@RunWith(Parameterized.class)
public class U03GetSimpleResultValueTest {

    @Parameterized.Parameters(name = "{0}")
    public static Collection<Object[]> cases() {
        return Arrays.asList(new Object[][] {
                { "TC_U03_01", "N", null, null, "" },
                { "TC_U03_02", "D", "", null, "" },
                { "TC_U03_03", "A", " \t ", null, "" },
                { "TC_U03_04", "D", "101", null, "Positive" },
                { "TC_U03_05", "M", "101", null, "Positive" },
                { "TC_U03_06", "C", "101", null, "Positive" },
                { "TC_U03_07", "D", "missing", null, "" },
                { "TC_U03_08", "N", "12.345", null, "12.345" },
                { "TC_U03_09", "N", "12", null, "12." },
                { "TC_U03_10", "N", "12.999", 0, "12" },
                { "TC_U03_11", "N", "12", 0, "12" },
                { "TC_U03_12", "N", "-12.999", 0, "-12" },
                { "TC_U03_13", "N", "12", 1, "12.0" },
                { "TC_U03_14", "N", "12", 2, "12.00" },
                { "TC_U03_15", "N", "12.3", 2, "12.30" },
                { "TC_U03_16", "N", "12.34", 2, "12.34" },
                { "TC_U03_17", "N", "12.345", 2, "12.345" },
                { "TC_U03_18", "N", "12.", 2, "12.00" },
                { "TC_U03_19", "N", "1.5e5", null, "1.5e5" },
                { "TC_U03_20", "N", "1.5e5", 0, "1.5e5" },
                { "TC_U03_21", "N", "1.5e5", 2, "1.50e5" },
                { "TC_U03_22", "N", "1.56e5", 2, "1.56e5" },
                { "TC_U03_23", "N", "1.567e5", 2, "1.567e5" },
                { "TC_U03_24", "N", "<2E-3", 2, "<2.00E-3" },
                { "TC_U03_25", "N", "1.5 x 10^5", 2, "1.50 x 10^5" },
                { "TC_U03_26", "N", "10\u207b\u00b3", 2, "10\u207b\u00b3" },
                { "TC_U03_27", "A", "  Detected (qualified)", null, "Detected" },
                { "TC_U03_28", "A", "  Detected  ", null, "Detected" },
                { "TC_U03_29", "R", "  free text (note)  ", null, "  free text (note)  " },
                { "TC_U03_30", "T", "1:80", null, "1:80" },
                { "TC_U03_31", "X", "unknown", null, "unknown" },
                { "TC_U03_32", null, "untyped", null, "untyped" },
                { "TC_U03_33", "", "untyped", null, "untyped" } });
    }

    private final String id;
    private final String type;
    private final String value;
    private final Integer digits;
    private final String expected;
    private ResultServiceImpl service;
    private DictionaryService dictionaryService;

    public U03GetSimpleResultValueTest(String id, String type, String value, Integer digits, String expected) {
        this.id = id;
        this.type = type;
        this.value = value;
        this.digits = digits;
        this.expected = expected;
    }

    @Before
    public void setUp() {
        service = new ResultServiceImpl();
        dictionaryService = mock(DictionaryService.class);
        ReflectionTestUtils.setField(service, "dictionaryService", dictionaryService);
    }

    @Test
    public void returnsExactSimpleValue() {
        Result result = new Result();
        result.setResultType(type);
        result.setValue(value);
        if (digits != null) {
            result.setSignificantDigits(digits);
        }
        boolean dictionaryLookup = "101".equals(value) || "missing".equals(value);
        if ("101".equals(value)) {
            Dictionary dictionary = new Dictionary();
            dictionary.setDictEntry("Positive");
            when(dictionaryService.getDataForId("101")).thenReturn(dictionary);
        }

        assertEquals(id, expected, service.getSimpleResultValue(result));

        if (dictionaryLookup) {
            verify(dictionaryService).getDataForId(value);
            verifyNoMoreInteractions(dictionaryService);
        } else {
            verifyZeroInteractions(dictionaryService);
        }
    }
}
