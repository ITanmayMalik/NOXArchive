package com.tldr.workspace.feature.sheets.data

import java.math.BigDecimal
import java.math.MathContext
import java.math.RoundingMode
import java.text.NumberFormat
import java.util.Locale
import kotlin.math.abs

/*
 * The website's spreadsheet formula engine, ported so both apps show the same results:
 * a hand-written tokenizer and parser, evaluated directly with no reflection or scripting.
 */

internal const val MAX_FORMULA = 500
internal const val MAX_CELL_TEXT = 5000
internal const val MAX_SHEET_ROWS = 5000
internal const val MAX_SHEET_COLS = 250
/** A sheet grows to this many rows; [MAX_SHEET_ROWS] is what is still read from older, taller sheets. */
internal const val SHEET_ROWS = 2000
private const val MAX_DEPTH = 64

internal enum class SheetError(val code: String) { Ref("#REF!"), Div0("#DIV/0!"), Name("#NAME?"), Value("#VALUE!") }

private class ParseFailure(val error: SheetError) : RuntimeException()

private fun fail(error: SheetError = SheetError.Value): Nothing = throw ParseFailure(error)

internal fun columnName(column: Int): String {
    var n = column + 1
    var name = ""
    while (n > 0) {
        val m = (n - 1) % 26
        name = ('A' + m) + name
        n = (n - 1) / 26
    }
    return name
}

private val reference = Regex("^\\$?([A-Za-z]{1,3})\\$?(\\d{1,6})$")
private val numeric = Regex("^\\s*[-+]?(\\d+\\.?\\d*|\\.\\d+)([eE][+-]?\\d+)?\\s*$")

private fun columnIndex(letters: String): Int =
    letters.uppercase(Locale.ROOT).fold(0) { n, ch -> n * 26 + (ch - 'A' + 1) } - 1

private fun number(text: String): Double? =
    if (numeric.matches(text)) text.trim().toDoubleOrNull()?.takeIf(Double::isFinite) else null

/** @return The literal value of a cell: a number, text, or null when empty. A leading apostrophe forces text. */
internal fun parseLiteral(raw: String?): Any? {
    if (raw.isNullOrEmpty()) return null
    if (raw.length > 1 && raw[0] == '\'' && raw[1] in "=+-@.0123456789") return raw.substring(1)
    return number(raw) ?: raw
}

internal fun isFormula(raw: String?): Boolean = raw != null && raw.length > 1 && raw[0] == '='

private sealed interface Token {
    data class Num(val value: Double) : Token
    data class Str(val value: String) : Token
    data class Id(val value: String) : Token
    data class Op(val value: String) : Token
}

private val numberToken = Regex("(\\d+\\.?\\d*|\\.\\d+)([eE][+-]?\\d+)?")
private val identifier = Regex("[A-Za-z_$][A-Za-z0-9_$]*")

private fun tokenize(source: String): List<Token> {
    val out = mutableListOf<Token>()
    var i = 0
    while (i < source.length) {
        val ch = source[i]
        if (ch == ' ' || ch == '\t') { i++; continue }
        if (ch == '"') {
            val text = StringBuilder()
            var j = i + 1
            var closed = false
            while (j < source.length) {
                if (source[j] == '"') {
                    if (source.getOrNull(j + 1) == '"') { text.append('"'); j += 2; continue }
                    closed = true; j++; break
                }
                text.append(source[j++])
            }
            if (!closed) fail()
            out.add(Token.Str(text.toString())); i = j; continue
        }
        if (ch in '0'..'9' || (ch == '.' && source.getOrNull(i + 1)?.let { it in '0'..'9' } == true)) {
            val match = numberToken.matchAt(source, i) ?: fail()
            out.add(Token.Num(match.value.toDouble())); i += match.value.length; continue
        }
        if (ch in 'A'..'Z' || ch in 'a'..'z' || ch == '_' || ch == '$') {
            val match = identifier.matchAt(source, i) ?: fail(SheetError.Name)
            out.add(Token.Id(match.value)); i += match.value.length; continue
        }
        val two = source.substring(i, minOf(i + 2, source.length))
        if (two == "<=" || two == ">=" || two == "<>") { out.add(Token.Op(two)); i += 2; continue }
        if (ch in "+-*/^&=<>(),:%") { out.add(Token.Op(ch.toString())); i++; continue }
        fail(SheetError.Name)
    }
    return out
}

private sealed interface Node {
    data class Literal(val value: Any) : Node
    data class Cell(val row: Int, val column: Int) : Node
    data class Range(val top: Int, val left: Int, val bottom: Int, val right: Int) : Node
    data object Bad : Node
    data class Unary(val op: String, val value: Node) : Node
    data class Binary(val op: String, val left: Node, val right: Node) : Node
    data class Call(val name: String, val args: List<Node>) : Node
}

private val functions = setOf("SUM", "AVERAGE", "MIN", "MAX", "COUNT", "IF", "ROUND", "ABS")
private val comparisons = setOf("=", "<>", "<", ">", "<=", ">=")

private class Parser(private val tokens: List<Token>) {
    private var position = 0
    private var depth = 0

    fun parse(): Node = comparison().also { if (position < tokens.size) fail() }

    private fun isOp(value: String) = (tokens.getOrNull(position) as? Token.Op)?.value == value
    private fun enter() { if (++depth > MAX_DEPTH) fail() }

    private fun binary(next: () -> Node, ops: Set<String>): Node {
        var left = next()
        var chain = 0
        while (true) {
            val op = (tokens.getOrNull(position) as? Token.Op)?.value?.takeIf { it in ops } ?: return left
            if (++chain > MAX_FORMULA) fail()
            position++
            left = Node.Binary(op, left, next())
        }
    }

    private fun comparison(): Node = binary(::concat, comparisons)
    private fun concat(): Node = binary(::additive, setOf("&"))
    private fun additive(): Node = binary(::multiplicative, setOf("+", "-"))
    private fun multiplicative(): Node = binary(::power, setOf("*", "/"))
    private fun power(): Node = binary(::unary, setOf("^"))

    private fun unary(): Node {
        if (isOp("-") || isOp("+")) {
            enter()
            val op = (tokens[position++] as Token.Op).value
            val value = unary()
            depth--
            return Node.Unary(op, value)
        }
        var node = primary()
        while (isOp("%")) { position++; node = Node.Binary("/", node, Node.Literal(100.0)) }
        return node
    }

    private fun cell(text: String): Node? {
        val match = reference.matchEntire(text) ?: return null
        val column = columnIndex(match.groupValues[1])
        val row = match.groupValues[2].toInt() - 1
        return if (row in 0 until MAX_SHEET_ROWS && column in 0 until MAX_SHEET_COLS) Node.Cell(row, column) else Node.Bad
    }

    private fun primary(): Node {
        val token = tokens.getOrNull(position++) ?: fail()
        return when (token) {
            is Token.Num -> Node.Literal(token.value)
            is Token.Str -> Node.Literal(token.value)
            is Token.Op -> {
                if (token.value != "(") fail()
                enter()
                val inner = comparison()
                depth--
                if (!isOp(")")) fail()
                position++
                inner
            }
            is Token.Id -> if (isOp("(")) call(token.value) else named(token.value)
        }
    }

    private fun call(text: String): Node {
        val name = text.uppercase(Locale.ROOT)
        if (name !in functions) fail(SheetError.Name)
        position++
        val args = mutableListOf<Node>()
        enter()
        if (!isOp(")")) {
            while (true) {
                args.add(comparison())
                if (!isOp(",")) break
                position++
            }
        }
        depth--
        if (!isOp(")")) fail()
        position++
        return Node.Call(name, args)
    }

    private fun named(text: String): Node {
        val upper = text.uppercase(Locale.ROOT)
        if (upper == "TRUE" || upper == "FALSE") return Node.Literal(upper == "TRUE")
        val first = cell(text) ?: fail(SheetError.Name)
        if (!isOp(":")) return first
        position++
        val end = tokens.getOrNull(position++) as? Token.Id ?: fail()
        val second = cell(end.value) ?: fail(SheetError.Name)
        if (first !is Node.Cell || second !is Node.Cell) return Node.Bad
        return Node.Range(minOf(first.row, second.row), minOf(first.column, second.column),
            maxOf(first.row, second.row), maxOf(first.column, second.column))
    }
}

/** A lazy, memoising evaluator over rows of raw cell text. Long chains use an explicit stack; cycles give #REF!. */
internal class Evaluator(private val rows: List<List<String>>) {
    private val memo = HashMap<Int, Any?>()
    private val parsed = HashMap<String, Result<Node>>()

    private fun key(row: Int, column: Int) = row * 1000 + column
    private fun raw(row: Int, column: Int): String? = rows.getOrNull(row)?.getOrNull(column)
    private fun known(row: Int, column: Int): Any? =
        key(row, column).let { if (memo.containsKey(it)) memo[it] else parseLiteral(raw(row, column)) }

    private fun parse(text: String): Result<Node> = parsed.getOrPut(text) {
        runCatching {
            if (text.length > MAX_FORMULA + 1) fail()
            Parser(tokenize(text.substring(1))).parse()
        }
    }

    private class Frame(val row: Int, val column: Int) {
        var node: Node? = null
        var needs: List<Pair<Int, Int>> = emptyList()
        var next = 0
        var cycle = false
    }

    fun value(row: Int, column: Int): Any? {
        if (!isFormula(raw(row, column))) return parseLiteral(raw(row, column))
        val root = key(row, column)
        if (memo.containsKey(root)) return memo[root]
        val stack = mutableListOf(Frame(row, column))
        val active = HashSet<Int>()
        while (stack.isNotEmpty()) {
            val frame = stack.last()
            val frameKey = key(frame.row, frame.column)
            if (frame.node == null) {
                val result = parse(raw(frame.row, frame.column).orEmpty())
                val node = result.getOrNull()
                if (node == null) {
                    memo[frameKey] = (result.exceptionOrNull() as? ParseFailure)?.error ?: SheetError.Value
                    stack.removeAt(stack.lastIndex)
                    continue
                }
                frame.node = node
                frame.needs = dependencies(node)
                active.add(frameKey)
            }
            var pushed = false
            while (frame.next < frame.needs.size) {
                val (r, c) = frame.needs[frame.next++]
                val dependency = key(r, c)
                if (memo.containsKey(dependency)) continue
                if (dependency in active) { frame.cycle = true; continue }
                stack.add(Frame(r, c)); pushed = true
                break
            }
            if (pushed) continue
            memo[frameKey] = if (frame.cycle) SheetError.Ref else scalar(evaluate(frame.node!!))
            active.remove(frameKey)
            stack.removeAt(stack.lastIndex)
        }
        return memo[root]
    }

    private fun dependencies(root: Node): List<Pair<Int, Int>> {
        val out = LinkedHashSet<Pair<Int, Int>>()
        fun add(r: Int, c: Int) { if (isFormula(raw(r, c))) out.add(r to c) }
        fun walk(node: Node) {
            when (node) {
                is Node.Cell -> add(node.row, node.column)
                is Node.Range -> for (r in node.top..minOf(node.bottom, rows.lastIndex)) {
                    for (c in node.left..minOf(node.right, rows[r].lastIndex)) add(r, c)
                }
                is Node.Unary -> walk(node.value)
                is Node.Binary -> { walk(node.left); walk(node.right) }
                is Node.Call -> node.args.forEach(::walk)
                is Node.Literal, Node.Bad -> Unit
            }
        }
        walk(root)
        return out.toList()
    }

    private fun scalar(value: Any?): Any? = when {
        value !is Node.Range -> value
        value.top == value.bottom && value.left == value.right -> known(value.top, value.left)
        else -> SheetError.Value
    }

    private fun toNumber(value: Any?): Any = when (value) {
        is SheetError -> value
        null, "" -> 0.0
        is Double -> value
        is Boolean -> if (value) 1.0 else 0.0
        else -> number(value.toString()) ?: SheetError.Value
    }

    private fun toBool(value: Any?): Any = when (value) {
        is SheetError -> value
        null -> false
        is Boolean -> value
        is Double -> value != 0.0
        else -> when (value.toString().uppercase(Locale.ROOT)) { "TRUE" -> true; "FALSE" -> false; else -> SheetError.Value }
    }

    private fun finite(value: Double): Any = if (value.isFinite()) value else SheetError.Value

    private fun rank(value: Any) = when (value) { is Double -> 0; is String -> 1; else -> 2 }

    private fun compare(first: Any?, second: Any?): Int {
        fun blank(other: Any?): Any = when (other) { is String -> ""; is Boolean -> false; else -> 0.0 }
        val a = first ?: blank(second)
        val b = second ?: blank(a)
        if (rank(a) != rank(b)) return rank(a) - rank(b)
        return when (a) {
            is Double -> a.compareTo(b as Double)
            is String -> a.lowercase(Locale.ROOT).compareTo((b as String).lowercase(Locale.ROOT))
            else -> (a as Boolean).compareTo(b as Boolean)
        }
    }

    private fun evaluate(node: Node): Any? = when (node) {
        is Node.Literal -> node.value
        Node.Bad -> SheetError.Ref
        is Node.Cell -> known(node.row, node.column)
        is Node.Range -> node
        is Node.Unary -> when (val x = toNumber(scalar(evaluate(node.value)))) {
            is Double -> if (node.op == "-") -x else x
            else -> x
        }
        is Node.Call -> call(node)
        is Node.Binary -> binary(node)
    }

    private fun binary(node: Node.Binary): Any? {
        val a = scalar(evaluate(node.left)); if (a is SheetError) return a
        val b = scalar(evaluate(node.right)); if (b is SheetError) return b
        if (node.op == "&") return (plainText(a) + plainText(b)).take(MAX_CELL_TEXT)
        if (node.op in comparisons) {
            val d = compare(a, b)
            return when (node.op) { "=" -> d == 0; "<>" -> d != 0; "<" -> d < 0; ">" -> d > 0; "<=" -> d <= 0; else -> d >= 0 }
        }
        val x = toNumber(a); if (x !is Double) return x
        val y = toNumber(b); if (y !is Double) return y
        return when (node.op) {
            "+" -> finite(x + y)
            "-" -> finite(x - y)
            "*" -> finite(x * y)
            "/" -> if (y == 0.0) SheetError.Div0 else finite(x / y)
            else -> finite(Math.pow(x, y))
        }
    }

    /** @return The numbers in the arguments, or the first error. Empty and text cells inside ranges are skipped. */
    private fun numbers(args: List<Node>, strict: Boolean): Any {
        val out = mutableListOf<Double>()
        for (arg in args) {
            val value = evaluate(arg)
            if (value is Node.Range) {
                for (r in value.top..minOf(value.bottom, rows.lastIndex)) {
                    for (c in value.left..minOf(value.right, rows[r].lastIndex)) {
                        when (val x = known(r, c)) { is SheetError -> return x; is Double -> out.add(x) }
                    }
                }
                continue
            }
            if (value is SheetError) return value
            if (value == null) continue
            if (value is String && number(value) == null) { if (strict) return SheetError.Value else continue }
            when (val x = toNumber(value)) { is Double -> out.add(x); else -> return x }
        }
        return out
    }

    private fun call(node: Node.Call): Any? {
        val args = node.args
        if (node.name == "IF") {
            if (args.size !in 2..3) return SheetError.Value
            val condition = toBool(scalar(evaluate(args[0])))
            if (condition !is Boolean) return condition
            return if (condition) scalar(evaluate(args[1])) else if (args.size == 3) scalar(evaluate(args[2])) else false
        }
        if (node.name == "ROUND") {
            if (args.size !in 1..2) return SheetError.Value
            val x = toNumber(scalar(evaluate(args[0]))); if (x !is Double) return x
            val d = if (args.size == 2) toNumber(scalar(evaluate(args[1]))) else 0.0
            if (d !is Double) return d
            return BigDecimal.valueOf(x).setScale(d.toInt().coerceIn(-15, 15), RoundingMode.HALF_UP).toDouble()
        }
        if (node.name == "ABS") {
            if (args.size != 1) return SheetError.Value
            val x = toNumber(scalar(evaluate(args[0])))
            return if (x is Double) abs(x) else x
        }
        val found = numbers(args, strict = node.name != "COUNT")
        if (found !is List<*>) return found
        val list = found.filterIsInstance<Double>()
        return when (node.name) {
            "SUM" -> finite(list.sum())
            "AVERAGE" -> if (list.isEmpty()) SheetError.Div0 else finite(list.sum() / list.size)
            "MIN" -> list.minOrNull() ?: 0.0
            "MAX" -> list.maxOrNull() ?: 0.0
            else -> list.size.toDouble()
        }
    }
}

private fun plainText(value: Any?): String = when (value) {
    null -> ""
    is Boolean -> if (value) "TRUE" else "FALSE"
    is Double -> displayValue(value)
    is SheetError -> value.code
    else -> value.toString()
}

/** @return The text a cell shows for a computed value and optional number format, one of [NUMBER_KINDS]. */
internal fun displayValue(value: Any?, format: String? = null): String = when (value) {
    null -> ""
    is SheetError -> value.code
    is Boolean -> if (value) "TRUE" else "FALSE"
    is Double -> when (format) {
        "cur" -> NumberFormat.getCurrencyInstance(Locale.US).format(value)
        "eur", "gbp" -> NumberFormat.getCurrencyInstance(Locale.US).apply { currency = java.util.Currency.getInstance(if (format == "eur") "EUR" else "GBP") }.format(value)
        "int" -> NumberFormat.getIntegerInstance(Locale.US).format(value)
        "sci" -> String.format(Locale.US, "%.2E", value)
        "date", "mdy", "long" -> java.time.LocalDate.of(1899, 12, 30).plusDays(value.toLong().coerceIn(-700_000, 2_900_000))
            .format(java.time.format.DateTimeFormatter.ofPattern(if (format == "date") "yyyy-MM-dd" else if (format == "mdy") "M/d/yyyy" else "MMM d, yyyy", Locale.US))
        "pct" -> NumberFormat.getPercentInstance(Locale.US).apply { maximumFractionDigits = 2 }.format(value)
        "num" -> NumberFormat.getNumberInstance(Locale.US).apply { minimumFractionDigits = 2; maximumFractionDigits = 2 }.format(value)
        else -> if (value == 0.0) "0" else BigDecimal(value).round(MathContext(12)).stripTrailingZeros()
            .let { if (abs(value) >= 1e21 || abs(value) < 1e-7) it.toString() else it.toPlainString() }
    }
    else -> value.toString()
}
