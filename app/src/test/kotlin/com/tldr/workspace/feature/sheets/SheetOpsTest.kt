package com.tldr.workspace.feature.sheets

import com.tldr.workspace.feature.sheets.data.CellFormat
import com.tldr.workspace.feature.sheets.data.Sheet
import com.tldr.workspace.feature.sheets.data.deleteColumn
import com.tldr.workspace.feature.sheets.data.deleteRow
import com.tldr.workspace.feature.sheets.data.insertRow
import com.tldr.workspace.feature.sheets.data.parseDelimited
import com.tldr.workspace.feature.sheets.data.sortByColumn
import com.tldr.workspace.feature.sheets.data.toCsv
import org.junit.Assert.assertEquals
import org.junit.Test

class SheetOpsTest {
    private fun sheet(vararg rows: List<String>, formats: Map<String, CellFormat> = emptyMap()) =
        Sheet(rows.toList(), formats, 100, 26)

    @Test fun insertingARowMovesReferencesAndFormats() {
        val result = sheet(listOf("1"), listOf("2"), listOf("=SUM(A1:A2)", "=\"A1\""), formats = mapOf("2,0" to CellFormat(bold = true)))
            .insertRow(1)
        assertEquals("=SUM(A1:A3)", result.raw(3, 0))
        assertEquals("=\"A1\"", result.raw(3, 1))
        assertEquals(CellFormat(bold = true), result.format(3, 0))
    }

    @Test fun deletingAReferencedCellBreaksOnlyThatReference() {
        val rows = sheet(listOf("1"), listOf("2"), listOf("3"), listOf("=SUM(A1:A3)", "=A2"))
        val result = rows.deleteRow(1)
        assertEquals("=SUM(A1:A2)", result.raw(2, 0))
        assertEquals("=A0", result.raw(2, 1))
    }

    @Test fun referencesIntoAnotherTabAreLeftAlone() {
        val result = sheet(listOf("1"), listOf("=A1+Sales!A1+'My tab'!A1:B2")).insertRow(0)
        assertEquals("=A2+Sales!A1+'My tab'!A1:B2", result.raw(2, 0))
    }

    @Test fun tabReferencesShowAnErrorInsteadOfCrashing() {
        val evaluator = com.tldr.workspace.feature.sheets.data.Evaluator(listOf(listOf("=Sales!A1", "=SUM('My tab'!A1:B2)")))
        val name = com.tldr.workspace.feature.sheets.data.SheetError.Name
        assertEquals(name, evaluator.value(0, 0))
        assertEquals(name, evaluator.value(0, 1))
    }

    @Test fun deletingAColumnShiftsLaterReferences() {
        assertEquals("=A1*2", sheet(listOf("x", "4", "=\$B1*2")).deleteColumn(0).raw(0, 1).replace("\$", ""))
    }

    @Test fun sortKeepsAFrozenHeaderAndMovesRowFormulas() {
        val result = sheet(listOf("Name", "Twice"), listOf("3", "=A2*2"), listOf("1", "=A3*2"), listOf(""))
            .copy(frozen = true).sortByColumn(0, false)
        assertEquals("Name", result.raw(0, 0))
        assertEquals(listOf("1", "=A2*2"), listOf(result.raw(1, 0), result.raw(1, 1)))
        assertEquals(listOf("3", "=A3*2"), listOf(result.raw(2, 0), result.raw(2, 1)))
    }

    @Test fun csvRoundTripEscapesTextThatLooksLikeAFormula() {
        assertEquals(listOf(listOf("a,b", "say \"hi\""), listOf("2")), parseDelimited("\"a,b\",\"say \"\"hi\"\"\"\r\n2\n", ','))
        assertEquals("'@run,-2,\"a,b\"", sheet(listOf("@run", "-2", "a,b")).toCsv())
    }
}
