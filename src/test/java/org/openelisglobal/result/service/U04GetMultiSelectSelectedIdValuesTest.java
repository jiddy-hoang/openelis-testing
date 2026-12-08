package org.openelisglobal.result.service;

import static org.junit.Assert.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.verifyZeroInteractions;
import static org.mockito.Mockito.when;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.junit.runners.Parameterized;
import org.openelisglobal.analysis.valueholder.Analysis;
import org.openelisglobal.result.dao.ResultDAO;
import org.openelisglobal.result.valueholder.Result;
import org.springframework.test.util.ReflectionTestUtils;

/** U04: filter, preserve order, and delimit actual selected IDs. */
@RunWith(Parameterized.class)
public class U04GetMultiSelectSelectedIdValuesTest {

    @Parameterized.Parameters(name = "{0}")
    public static Collection<Object[]> cases() {
        return Arrays.asList(new Object[][] { { "TC_U04_01", "M", null, new String[][] {}, "" },
                { "TC_U04_02", "M", "", new String[][] {}, "" }, { "TC_U04_03", "M", " \t ", new String[][] {}, "" },
                { "TC_U04_04", "D", "101", new String[][] {}, "" }, { "TC_U04_05", "C", "101", new String[][] {}, "" },
                { "TC_U04_06", null, "101", new String[][] {}, "" },
                { "TC_U04_07", "M", "root", new String[][] {}, "" },
                { "TC_U04_08", "M", "root", new String[][] { { "M", "101" } }, "101" }, { "TC_U04_09", "M", "root",
                        new String[][] { { "M", "303" }, { "M", "101" }, { "M", "202" } }, "303,101,202" },
                { "TC_U04_10", "M", "root", new String[][] { { "C", "202" } }, "202" },
                { "TC_U04_11", "M", "root",
                        new String[][] { { "M", null }, { "M", "" }, { "M", " \t " }, { "D", "999" }, { null, "999" },
                                { "", "999" } },
                        "" },
                { "TC_U04_12", "M", "root",
                        new String[][] { { "D", "999" }, { "M", "" }, { "M", "303" }, { "M", null }, { "A", "text" },
                                { "C", "101" }, { "M", " " } },
                        "303,101" },
                { "TC_U04_13", "M", "root", new String[][] { { "M", "101" }, { "C", "101" } }, "101,101" } });
    }

    private final String id;
    private final String type;
    private final String value;
    private final String[][] rows;
    private final String expected;
    private ResultServiceImpl service;
    private ResultDAO resultDAO;

    public U04GetMultiSelectSelectedIdValuesTest(String id, String type, String value, String[][] rows,
            String expected) {
        this.id = id;
        this.type = type;
        this.value = value;
        this.rows = rows;
        this.expected = expected;
    }

    @Before
    public void setUp() {
        service = new ResultServiceImpl();
        resultDAO = mock(ResultDAO.class);
        ReflectionTestUtils.setField(service, "baseObjectDAO", resultDAO);
    }

    @Test
    public void returnsOnlySelectedIdsInDaoOrder() {
        Analysis analysis = new Analysis();
        analysis.setId("uyen-analysis");
        Result input = result(type, value);
        input.setAnalysis(analysis);
        boolean daoLookup = "M".equals(type) && value != null && !value.trim().isEmpty();
        if (daoLookup) {
            List<Result> results = new ArrayList<>();
            for (String[] row : rows) {
                results.add(result(row[0], row[1]));
            }
            when(resultDAO.getResultsByAnalysis(analysis)).thenReturn(results);
        }

        assertEquals(id, expected, service.getMultiSelectSelectedIdValues(input));

        if (daoLookup) {
            verify(resultDAO).getResultsByAnalysis(analysis);
            verifyNoMoreInteractions(resultDAO);
        } else {
            verifyZeroInteractions(resultDAO);
        }
    }

    private static Result result(String type, String value) {
        Result result = new Result();
        result.setResultType(type);
        result.setValue(value);
        return result;
    }
}
