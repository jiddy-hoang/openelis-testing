package org.openelisglobal.sample.service;

import static org.junit.Assert.assertSame;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.same;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.sql.Timestamp;
import java.util.NoSuchElementException;
import java.util.Optional;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.mockito.InOrder;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.MockitoJUnitRunner;
import org.openelisglobal.sample.dao.SampleAdditionalFieldDAO;
import org.openelisglobal.sample.valueholder.SampleAdditionalField;
import org.openelisglobal.sample.valueholder.SampleAdditionalField.AdditionalFieldName;
import org.openelisglobal.sample.valueholder.SampleAdditionalField.SampleAdditionalFieldId;

/**
 * U02 - SampleServiceImpl.saveSampleAdditionalField(SampleAdditionalField)
 * Ky thuat: EC + CFT. Mock SampleAdditionalFieldDAO; SampleAdditionalField la doi tuong that.
 *
 * Nhanh can phu (C2 = 2 huong):
 *   B1: lastupdated == null (T -> insert roi get) / != null (F -> update)
 */
@RunWith(MockitoJUnitRunner.class)
public class U02SaveSampleAdditionalFieldTest {

    @Mock
    private SampleAdditionalFieldDAO sampleAdditionalFieldDAO;

    @InjectMocks
    private SampleServiceImpl sampleService;

    private static SampleAdditionalField newField(String sampleId, String value) {
        SampleAdditionalField field = new SampleAdditionalField();
        field.setFieldName(AdditionalFieldName.CONTACT_TRACING_INDEX_NAME);
        field.getId().setSampleId(sampleId);
        field.setFieldValue(value);
        return field;
    }

    private static SampleAdditionalFieldId idOf(String sampleId) {
        SampleAdditionalFieldId id = new SampleAdditionalFieldId();
        id.setSampleId(sampleId);
        id.setFieldName(AdditionalFieldName.CONTACT_TRACING_INDEX_NAME);
        return id;
    }

    // TC_U02_01: EC - ban ghi moi (lastupdated = null) -> insert, doc lai bang ID vua tao, tra ban doc lai.
    // Khong goi update; thu tu insert truoc get. B1=T
    @Test
    public void tc01_newField_insertsThenReadsBack() {
        SampleAdditionalField input = newField("S01", "Nguyen Van A");
        SampleAdditionalFieldId generatedId = idOf("S01");
        SampleAdditionalField saved = newField("S01", "Nguyen Van A");
        saved.setLastupdated(Timestamp.valueOf("2026-12-05 10:00:00"));

        when(sampleAdditionalFieldDAO.insert(same(input))).thenReturn(generatedId);
        when(sampleAdditionalFieldDAO.get(same(generatedId))).thenReturn(Optional.of(saved));

        SampleAdditionalField result = sampleService.saveSampleAdditionalField(input);

        assertSame(saved, result);
        InOrder order = inOrder(sampleAdditionalFieldDAO);
        order.verify(sampleAdditionalFieldDAO).insert(same(input));
        order.verify(sampleAdditionalFieldDAO).get(same(generatedId));
        verify(sampleAdditionalFieldDAO, never()).update(any(SampleAdditionalField.class));
    }

    // TC_U02_02: EC - ban ghi da ton tai (lastupdated != null) -> goi update, tra dung doi tuong DAO tra ve.
    // Khong goi insert/get. B1=F
    @Test
    public void tc02_existingField_updates() {
        SampleAdditionalField input = newField("S01", "Gia tri moi");
        input.setLastupdated(Timestamp.valueOf("2026-12-01 08:00:00"));
        SampleAdditionalField updated = newField("S01", "Gia tri moi");

        when(sampleAdditionalFieldDAO.update(same(input))).thenReturn(updated);

        SampleAdditionalField result = sampleService.saveSampleAdditionalField(input);

        assertSame(updated, result);
        verify(sampleAdditionalFieldDAO).update(same(input));
        verify(sampleAdditionalFieldDAO, never()).insert(any(SampleAdditionalField.class));
        verify(sampleAdditionalFieldDAO, never()).get(any(SampleAdditionalFieldId.class));
    }

    // TC_U02_03: EC (lop khong hop le) - insert xong nhung get tra Optional rong.
    // Theo ma nguon, Optional.get() nem NoSuchElementException. B1=T
    @Test(expected = NoSuchElementException.class)
    public void tc03_newField_notFoundAfterInsert_throws() {
        SampleAdditionalField input = newField("S01", "Nguyen Van A");
        SampleAdditionalFieldId generatedId = idOf("S01");

        when(sampleAdditionalFieldDAO.insert(same(input))).thenReturn(generatedId);
        when(sampleAdditionalFieldDAO.get(same(generatedId))).thenReturn(Optional.<SampleAdditionalField>empty());

        sampleService.saveSampleAdditionalField(input);
    }
}
