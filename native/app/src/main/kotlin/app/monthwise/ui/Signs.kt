package app.monthwise.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.Dp

/** Nova's line icons (vendor/nova/icons/icons.js), on a grid of 24: lines 1.5 wide, 2 when chosen; a few small parts are filled. */
enum class Sign(private val lines: List<String>, private val dot: List<String> = emptyList()) {
    CALENDAR(listOf("M3.5 5.5h17v15h-17z", "M3.5 10h17M8 3v5M16 3v5"), dot = listOf("M7 13h2v2h-2Z")),
    CASH(listOf("M2.5 6.5h19v11h-19z", "M9.4 12a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0 -5.2 0Z")),
    LEVELS(listOf("M5 20V14M9.67 20V8M14.33 20V11M19 20V4")),
    SETTINGS(listOf("M4 7h10M18 7h2M4 17h2M10 17h10", "M14 4.5h4v5h-4zM6 14.5h4v5H6z")),
    PENCIL(listOf("M14.5 5.5l4 4L8.5 19.5h-4v-4z")), PLUS(listOf("M12 5v14M5 12h14")), MINUS(listOf("M5 12h14")), EQUAL(listOf("M5 9h14M5 15h14")),
    INFO(listOf("M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0 -17 0Z", "M12 11v5"), dot = listOf("M11.2 7.4h1.6v1.6h-1.6Z")),
    CHECK(listOf("M5 12.5l4.5 4.5L19 7.5")), UPLOAD(listOf("M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19.5h14")), DOWNLOAD(listOf("M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14")),
    SHARE(listOf("M12 15V3.5M8 7.5l4-4 4 4", "M6 11H4.5v9.5h15V11H18")), PERSON(listOf("M8.5 8a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0Z", "M5 20.5c0-4 3-7 7-7s7 3 7 7")),
    SWAP(listOf("M8 20V5L4 9", "M16 4v15l4-4")), ARROW(listOf("M4 12h15M13 5l7 7-7 7")),
    TRASH(listOf("M4.5 6.5h15M9.5 6.5v-2h5v2M6.5 6.5l1 14h9l1-14M10.5 10v7M13.5 10v7")), CLOSE(listOf("M6 6l12 12M18 6L6 18")), CHEVRON(listOf("M9 6l6 6-6 6")),
    ALERT(listOf("M12 3.5L21.5 20h-19z", "M12 10v4.5"), dot = listOf("M11.2 16.2h1.6v1.6h-1.6Z")),
    PRINT(listOf("M4.9 17.4C4.5 15.7 4.3 13.9 4.3 12V11A7.7 7.7 0 0 1 15.9 4.35M18.5 6.9A7.7 7.7 0 0 1 19.7 11V12.4C19.7 13.8 19.8 15 20.1 16.2M9.7 20.8C8.6 18.2 8.1 15.3 8.1 12.2V11A3.9 3.9 0 0 1 15.9 11V12.6C15.9 15 16.3 17 17.2 18.9M12 11V13C12 16 12.6 18.6 13.8 21"));

    private fun read(all: List<String>): Path = PathParser().parsePathString(all.joinToString("")).toPath()
    val line by lazy { read(lines) }
    val fill by lazy { read(dot) }
}

@Composable
fun Icon(sign: Sign, size: Dp, color: Color, modifier: Modifier = Modifier, on: Boolean = false, weight: Float = if (on) 2f else 1.5f) = Canvas(modifier.size(size)) {
    scale(this.size.width / 24, androidx.compose.ui.geometry.Offset.Zero) {
        drawPath(sign.line, color, style = Stroke(weight, cap = StrokeCap.Square, join = StrokeJoin.Miter))
        drawPath(sign.fill, color)
    }
}
