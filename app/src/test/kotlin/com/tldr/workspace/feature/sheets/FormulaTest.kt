package com.tldr.workspace.feature.sheets

import com.tldr.workspace.feature.sheets.data.Evaluator
import com.tldr.workspace.feature.sheets.data.SheetError
import com.tldr.workspace.feature.sheets.data.displayValue
import org.junit.Assert.assertEquals
import org.junit.Test

/** The same expectations as the website's formula tests. */
class FormulaTest {
    private fun value(text: String): Any? = Evaluator(listOf(listOf(text))).value(0, 0)

    @Test fun arithmeticAndErrors() {
        assertEquals(7.0, value("=1+2*3"))
        assertEquals(64.0, value("=2^3^2"))
        assertEquals(4.0, value("=-2^2"))
        assertEquals(0.5, value("=50%"))
        assertEquals(SheetError.Div0, value("=1/0"))
        assertEquals(SheetError.Value, value("=\"abc\"+1"))
        assertEquals(SheetError.Value, value("=10^1000"))
        assertEquals(SheetError.Name, value("=FOO(1)"))
        assertEquals(SheetError.Ref, value("=A5001"))
    }

    @Test fun functionsSkipTextInRanges() {
        val rows = listOf(listOf("=SUM(B1:B4)", "10"), listOf("=AVERAGE(B1:B4)", "20"), listOf("=COUNT(B1:B4)", "abc"), listOf("", "30"))
        val sheet = Evaluator(rows)
        assertEquals(60.0, sheet.value(0, 0))
        assertEquals(20.0, sheet.value(1, 0))
        assertEquals(3.0, sheet.value(2, 0))
        assertEquals("yes", value("=IF(2>1,\"yes\",1/0)"))
        assertEquals(-3.0, value("=ROUND(-2.5)"))
        assertEquals(1200.0, value("=ROUND(1234,-2)"))
        assertEquals("x1y", value("=\"x\"&1&\"y\""))
    }

    @Test fun cyclesAndLongChains() {
        assertEquals(SheetError.Ref, value("=A1"))
        val cycle = Evaluator(listOf(listOf("=B1", "=A1", "=A1+1")))
        assertEquals(SheetError.Ref, cycle.value(0, 2))
        val rows = List(5000) { i -> listOf("1", if (i == 0) "=A1" else "=B$i+A${i + 1}") }
        assertEquals(5000.0, Evaluator(rows).value(4999, 1))
    }

    @Test fun deepNestingIsRejected() {
        assertEquals(SheetError.Value, value("=" + "(".repeat(200) + "1" + ")".repeat(200)))
        assertEquals(SheetError.Value, value("=" + "-".repeat(400) + "1"))
    }

    @Test fun display() {
        assertEquals("0.3", displayValue(0.1 + 0.2))
        assertEquals("$1,234.50", displayValue(1234.5, "cur"))
        assertEquals("25.6%", displayValue(0.256, "pct"))
        assertEquals("100", displayValue(100.0))
        assertEquals("=1+1", value("'=1+1"))
    }
}
