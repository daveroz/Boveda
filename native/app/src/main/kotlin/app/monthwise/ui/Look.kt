package app.monthwise.ui

import android.content.res.AssetManager
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.layout
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.text.style.TextMotion
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import app.monthwise.model.AccountKind
import app.monthwise.model.Group
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.roundToInt

/*
 * Bóveda's look, as css/app.css has it. 60: a banknote's green let down almost to black. 30: ecru, for words and figures.
 * 10: old gold, for what is chosen and the one filled button. Copper is what runs short, and nothing else. Only money has
 * more colours, a family for each kind of it.
 */
object Ink {
    val BG = Color(0xFF010504); val CARD = Color(0xFF040D0A); val GROUND = Color(0xFF081914); val RAISED = Color(0xFF0D1E19)
    val CHOSEN = Color(0xFF192B25); val PICKED = Color(0xFF2A3C36); val PRESS = GROUND
    val DIV = Color(0xFF0F201B); val EDGE = CHOSEN; val TRACK = Color(0xFF1D2D28); val RING = Color(0xFF455751)
    val ECRU = Color(0xFFE9E0D0); val SOFT = Color(0xFFBDB6A9); val LABEL = Color(0xFF9C958A); val TICK = Color(0xFF7F796F)
    val ACCENT = Color(0xFFC2A25F); val FILL = Color(0xFF745D2B); val HELD = Color(0xFF59461E); val RESTS = Color(0xFF35290F)
    val SHORT = Color(0xFFC18B68); val OK = Color(0xFF86C4AB)
    val SALARY = Color(0xFFA87F4F); val SALARY_DOT = Color(0xFFB5A18A); val FREE = Color(0xFF231E1C); val NOW_ON = Color(0xFFF6E6B4); val PAST = Color(0xFF8B5333)
    val SPENT = Color(0xFF99A4AE)
}

/** A kind of money: its colours in the charts, light to dark, and what a total in its light wears. */
enum class Tone(val light: Int, val soft: Color, val label: Color, val track: Color, vararg val shades: Int) {
    SILVER(1, Color(0xFFDEE4E9), Color(0xFFBAC3CB), Color(0xFF515C67), 0xBAC3CB, 0x99A4AE, 0x7B8792, 0x515C67),
    EMERALD(2, Color(0xFFC8EDDE), Color(0xFFC8EDDE), Color(0xFF4A7564), 0x9FD9C2, 0x86C4AB, 0x6AAA91, 0x4A7564),
    BURGUNDY(3, Color(0xFFDDBEC2), Color(0xFFDDBEC2), Color(0xFF7C3746), 0xD196A0, 0xBC6F7E, 0xA65063, 0x7C3746),
    HEATHER(4, Color(0xFFD8D1DE), Color(0xFFD8D1DE), Color(0xFF847790), 0xBDB3C6, 0xA296AD, 0x847790, 0x665B72),
    SAND(5, Color(0xFFD6C3A5), Color(0xFFD6C3A5), Color(0xFF6F5D44), 0xB5A18A, 0x8D7A61, 0x6F5D44);

    /** n of its colours, light to dark, as far apart as they go; with more parts than it has colours, colours in between them, evenly. */
    fun of(n: Int): List<Color> {
        val s = shades.size
        fun whole(c: Int) = Color(0xFF000000.toInt() or c)
        if (n < 2) return shades.take(n).map(::whole)
        if (n <= s) return List(n) { whole(shades[Math.round(it * (s - 1).toFloat() / (n - 1))]) }
        return List(n) { k ->
            val t = k * (s - 1).toFloat() / (n - 1); val i = minOf(s - 2, t.toInt()); val u = t - i
            whole(listOf(16, 8, 0).fold(0) { all, b -> val a = shades[i] shr b and 255; val z = shades[i + 1] shr b and 255; all or (Math.round(a + (z - a) * u) shl b) })
        }
    }
}
val Group.tone get() = when (this) { Group.INCOME -> Tone.SAND; Group.EXPENSE -> Tone.SILVER; Group.SAVING -> Tone.EMERALD; Group.DEBT -> Tone.BURGUNDY }
val AccountKind.tone get() = when (this) { AccountKind.SPENDING -> Tone.SILVER; AccountKind.SAVINGS -> Tone.EMERALD; else -> null }

/**
 * The type: Futura 100 where the build had it, else Jost. Every size was set in Jost, and Futura draws larger at the same
 * size, so it is scaled to Jost's capital height. Seven sizes: 44 34 22 16 14 12 11.
 */
object Type {
    private var scale = 1f
    private var words: FontFamily = FontFamily.SansSerif
    private var figures: FontFamily = FontFamily.SansSerif
    fun load(assets: AssetManager) {
        if (words != FontFamily.SansSerif) return
        fun face(name: String, weight: Int) = Font("fonts/$name.ttf", assets, FontWeight(weight))
        words = FontFamily(listOf(400, 500, 600, 700).map { face("text-$it", it) })
        figures = FontFamily(face("figures-500", 500))
        scale = if (assets.list("fonts")?.contains("futura") == true) .928f else 1f
        made.clear()
    }
    private val made = HashMap<List<Any>, TextStyle>()
    /** As CSS has it: weight, size, line height (times the size), the space between letters (in sizes); `even`: every digit as wide as the next. */
    operator fun invoke(weight: Int, size: Int, line: Double, apart: Double = 0.0, fig: Boolean = false, even: Boolean = false): TextStyle = made.getOrPut(listOf(weight, size, line, apart, fig, even)) {
        TextStyle(fontFamily = if (fig) figures else words, fontWeight = FontWeight(weight), fontSize = (size * scale).sp, lineHeight = (size * line).sp,
            letterSpacing = if (apart == 0.0) 0.sp else (apart / scale).em, fontFeatureSettings = if (even) "tnum" else null, platformStyle = PlatformTextStyle(includeFontPadding = false), textMotion = TextMotion.Animated, // letters where they fall, not on whole pixels
           
            lineHeightStyle = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None))
    }
    val name get() = this(400, 16, 1.25); val detail get() = this(400, 14, 1.4); val value get() = this(400, 16, 1.2); val label get() = this(400, 14, 1.2)
    val hint get() = this(400, 14, 1.5); val section get() = this(600, 12, 1.0, .1); val button get() = this(700, 12, 1.0, .1); val text get() = this(400, 16, 1.5)
    val tag get() = this(500, 11, 1.0, .04); val small get() = this(400, 12, 1.0)
    val fig34 get() = this(500, 34, 1.0, -.02, true, true); val free get() = this(500, 34, 1.0, -.02, true); val fig22 get() = this(500, 22, 1.0, -.01, true, true); val fig16 get() = this(500, 16, 1.0, -.01, true)
}

/**
 * A line of text as tall as its style says, as on a page: Compose keeps a font's whole height around the first and the last
 * line, however close the lines are set, and rounds each line up, so what it adds goes, half above and half below.
 */
fun Modifier.trimmed(style: TextStyle): Modifier = layout { it, c ->
    val p = it.measure(c); val extra = spare(p.height, style)
    layout(p.width, p.height - extra) { p.place(0, -extra / 2) }
}
/** What a text this tall, in px, has over its lines' own height. */
fun Density.spare(height: Int, style: TextStyle): Int { val line = style.lineHeight.toPx(); val lines = (height / ceil(line)).toInt(); return if (lines < 1) 0 else max(0, height - (line * lines).roundToInt()) }
