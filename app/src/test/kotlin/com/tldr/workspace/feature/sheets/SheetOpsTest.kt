package com.tldr.workspace.feature.sheets

import com.tldr.workspace.feature.sheets.data.CellFormat
import com.tldr.workspace.feature.sheets.data.Sheet
import com.tldr.workspace.feature.sheets.data.deleteColumn
import com.tldr.workspace.feature.sheets.data.deleteRow
import com.tldr.workspace.feature.sheets.data.insertRow
import com.tldr.workspace.feature.sheets.data.parseDelimited
import com.tldr.workspace.feature.sheets.data.sortByColumn
import com.tldr.workspace.feature.sheets.data.toCsv
import com.tldr.workspace.feature.sheets.data.hiddenByView
import com.tldr.workspace.feature.sheets.data.shiftSettings
import org.junit.Assert.assertEquals
import org.junit.Test

class SheetOpsTest {
    @Test fun websiteSettingsMoveWithTheirRows() {
        val meta = org.json.JSONObject("""{"rules":[{"id":"a","r1":1,"c1":0,"r2":3,"c2":0}],"merges":[{"r1":2,"c1":0,"r2":2,"c2":1}],
            "names":[{"name":"N","r1":0,"c1":1,"r2":0,"c2":1}],"hidRows":[2,5],"frozenCols":2,"charts":[{"id":"c","type":"pie","range":{"r1":1,"c1":0,"r2":3,"c2":1}}],
            "filter":{"r1":0,"c1":0,"r2":3,"c2":2,"hide":{"2":["x"]}}}""")
        meta.shiftSettings(com.tldr.workspace.feature.sheets.data.Shift(true, 1, 1))
        assertEquals(2, meta.getJSONArray("rules").getJSONObject(0).getInt("r1"))
        assertEquals(3, meta.getJSONArray("merges").getJSONObject(0).getInt("r1"))
        assertEquals(0, meta.getJSONArray("names").getJSONObject(0).getInt("r1"))
        assertEquals("[3,6]", meta.getJSONArray("hidRows").toString())
        assertEquals(4, meta.getJSONArray("charts").getJSONObject(0).getJSONObject("range").getInt("r2"))
        meta.shiftSettings(com.tldr.workspace.feature.sheets.data.Shift(false, 0, -1))
        assertEquals(1, meta.getInt("frozenCols"))
        assertEquals(0, meta.getJSONArray("rules").length())
        assertEquals("[\"x\"]", meta.getJSONObject("filter").getJSONObject("hide").getJSONArray("1").toString())
    }

    @Test fun savingAnInsertedRowMovesTheFilterAndCharts() {
        val web = org.json.JSONObject("""{"kind":"sheet","rows":[["h"],["1"],["2"]],"sheet":{"filter":{"r1":0,"c1":0,"r2":2,"c2":0,"hide":{}},
            "charts":[{"id":"c","type":"line","x":5,"range":{"r1":0,"c1":0,"r2":2,"c2":0}}]}}""")
        val book = requireNotNull(com.tldr.workspace.feature.sheets.data.readSheet(web))
        com.tldr.workspace.feature.sheets.data.writeGrid(web, book.insertRow(0))
        val meta = web.getJSONObject("sheet")
        assertEquals(1, meta.getJSONObject("filter").getInt("r1"))
        assertEquals(3, meta.getJSONObject("filter").getInt("r2"))
        val chart = meta.getJSONArray("charts").getJSONObject(0)
        assertEquals(3, chart.getJSONObject("range").getInt("r2"))
        assertEquals(5, chart.getInt("x"))
    }

    @Test fun keepsTabsFiltersAndUnfamiliarCellSettings() {
        val web = org.json.JSONObject("""{"kind":"sheet","rows":[["h"],["x"],["y"]],"sheet":{"name":"Sales","fmt":{"1,0":{"n":"eur","dv":["x","y"],"note":"hi"}},
            "filter":{"r1":0,"c1":0,"r2":2,"c2":0,"hide":{"0":["x"]}},"tabs":[{"id":"t1","name":"More","rows":[["7"]],"sheet":{}}]}}""")
        val book = requireNotNull(com.tldr.workspace.feature.sheets.data.readSheet(web))
        assertEquals("Sales", book.name)
        assertEquals("7", book.others.single().sheet.raw(0, 0))
        assertEquals("eur", book.format(1, 0)?.number)
        assertEquals(setOf(1), book.hiddenByView(com.tldr.workspace.feature.sheets.data.Evaluator(book.rows)))
        val moved = book.insertRow(0)
        assertEquals(true, moved.format(2, 0)?.extra?.contains("note"))
    }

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
