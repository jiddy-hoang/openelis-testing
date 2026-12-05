package org.openelisglobal.sample.service;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Arrays;
import java.util.Collections;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.MockitoJUnitRunner;
import org.openelisglobal.analysis.service.AnalysisService;
import org.openelisglobal.analysis.valueholder.Analysis;

/**
 * U01 - SampleServiceImpl.sampleContainsTest(String sampleId, String testId)
 * Ky thuat: EC + CFT. Mock AnalysisService; Analysis/Test la doi tuong that.
 *
 * Nhanh can phu (C2 = 4 huong):
 *   B1: vong for con phan tu (T) / het phan tu (F)
 *   B2: if testId khop (T) / khong khop (F)
 */
@RunWith(MockitoJUnitRunner.class)
public class U01SampleContainsTest {

    private static final String SAMPLE_ID = "S01";

    @Mock
    private AnalysisService analysisService;

    @InjectMocks
    private SampleServiceImpl sampleService;

    // Lop Test cua OpenELIS trung ten voi @Test cua JUnit nen dung ten day du
    private static Analysis analysisWithTest(String testId) {
        org.openelisglobal.test.valueholder.Test test = new org.openelisglobal.test.valueholder.Test();
        test.setId(testId);
        Analysis analysis = new Analysis();
        analysis.setTest(test);
        return analysis;
    }

    // TC_U01_01: EC - mau chua co xet nghiem nao (danh sach rong) -> false; B1=F ngay lan dau
    @Test
    public void tc01_emptyAnalysisList_returnsFalse() {
        when(analysisService.getAnalysesBySampleId(SAMPLE_ID)).thenReturn(Collections.<Analysis>emptyList());

        assertFalse(sampleService.sampleContainsTest(SAMPLE_ID, "T1"));
        verify(analysisService, times(1)).getAnalysesBySampleId(SAMPLE_ID);
    }

    // TC_U01_02: EC - khop o phan tu dau -> true; B1=T, B2=T.
    // Phan tu thu 2 khong co Test: neu ham khong dung som se nem NullPointerException
    @Test
    public void tc02_matchAtFirst_returnsTrueAndStopsEarly() {
        when(analysisService.getAnalysesBySampleId(SAMPLE_ID))
                .thenReturn(Arrays.asList(analysisWithTest("T1"), new Analysis()));

        assertTrue(sampleService.sampleContainsTest(SAMPLE_ID, "T1"));
    }

    // TC_U01_03: EC - khop o phan tu cuoi -> true; B2=F, F roi T
    @Test
    public void tc03_matchAtLast_returnsTrue() {
        when(analysisService.getAnalysesBySampleId(SAMPLE_ID))
                .thenReturn(Arrays.asList(analysisWithTest("T1"), analysisWithTest("T2"), analysisWithTest("T3")));

        assertTrue(sampleService.sampleContainsTest(SAMPLE_ID, "T3"));
    }

    // TC_U01_04: EC - co du lieu nhung khong khop -> false; B2 luon F, B1=F khi het danh sach
    @Test
    public void tc04_noMatch_returnsFalse() {
        when(analysisService.getAnalysesBySampleId(SAMPLE_ID))
                .thenReturn(Arrays.asList(analysisWithTest("T1"), analysisWithTest("T2")));

        assertFalse(sampleService.sampleContainsTest(SAMPLE_ID, "T9"));
    }

    // TC_U01_05: EC - testId = null -> false ("T1".equals(null) la false); B2=F
    @Test
    public void tc05_nullTestId_returnsFalse() {
        when(analysisService.getAnalysesBySampleId(SAMPLE_ID)).thenReturn(Arrays.asList(analysisWithTest("T1")));

        assertFalse(sampleService.sampleContainsTest(SAMPLE_ID, null));
    }

    // TC_U01_06: EC (lop khong hop le) - Analysis chua gan Test.
    // Theo ma nguon, ham khong kiem tra null nen nem NullPointerException
    @Test(expected = NullPointerException.class)
    public void tc06_analysisWithoutTest_throwsNullPointerException() {
        when(analysisService.getAnalysesBySampleId(SAMPLE_ID)).thenReturn(Arrays.asList(new Analysis()));

        sampleService.sampleContainsTest(SAMPLE_ID, "T1");
    }
}
