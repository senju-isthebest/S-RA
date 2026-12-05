package com.example.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.example.core.AppLanguage

@Immutable
data class SoraSemanticColors(
    val isDark: Boolean = true,
    val accent: Color = SoraVioletBright,
    val info: Color = SoraSoftBlue,
    val success: Color = SoraSuccess,
    val warning: Color = SoraWarning,
    val danger: Color = SoraError,
    val heroStart: Color = Color(0xEE101320),
    val heroEnd: Color = Color(0xB81B2036),
    val subtleStroke: Color = SoraDarkOutline
)

private val DarkSoraSemanticColors = SoraSemanticColors(
    isDark = true,
    accent = SoraVioletBright,
    info = SoraSoftBlue,
    success = SoraSuccess,
    warning = SoraWarning,
    danger = SoraError,
    heroStart = Color(0xF00E111D),
    heroEnd = Color(0xC21B2038),
    subtleStroke = SoraDarkOutline
)

private val LightSoraSemanticColors = SoraSemanticColors(
    isDark = false,
    accent = SoraLightAccent,
    info = SoraLightInfo,
    success = SoraLightSuccess,
    warning = SoraLightWarning,
    danger = Color(0xFFB91C1C),
    heroStart = Color(0xF0151A2E),
    heroEnd = Color(0xC7252C4B),
    subtleStroke = SoraLightOutline
)

val LocalSoraColors = staticCompositionLocalOf { DarkSoraSemanticColors }

private val SoraDarkColorScheme = darkColorScheme(
    primary = SoraViolet,
    onPrimary = Color(0xFF0E0D1A),
    primaryContainer = SoraIndigoContainer,
    onPrimaryContainer = Color(0xFFE6E1FF),
    secondary = SoraSoftBlue,
    onSecondary = Color(0xFF0A192F),
    secondaryContainer = SoraSoftBlueContainer,
    onSecondaryContainer = Color(0xFFD6E9FF),
    tertiary = SoraSuccess,
    onTertiary = Color(0xFF052418),
    tertiaryContainer = SoraSuccessContainer,
    onTertiaryContainer = Color(0xFFA7F3D0),
    background = SoraDarkBg,
    onBackground = SoraDarkText,
    surface = SoraDarkSurface,
    onSurface = SoraDarkText,
    surfaceVariant = SoraDarkSurfaceElevated,
    onSurfaceVariant = SoraDarkTextMuted,
    surfaceContainerLow = SoraDarkSurface,
    surfaceContainer = SoraDarkSurfaceElevated,
    surfaceContainerHigh = SoraDarkSurfaceHighest,
    outline = SoraDarkOutline,
    outlineVariant = Color(0xFF23283B),
    error = SoraError,
    onError = Color(0xFF2B0B0E),
    errorContainer = SoraErrorContainer,
    onErrorContainer = Color(0xFFFECACA)
)

private val SoraLightColorScheme = lightColorScheme(
    primary = SoraLightPrimary,
    onPrimary = Color.White,
    primaryContainer = SoraLightPrimaryContainer,
    onPrimaryContainer = Color(0xFF23187A),
    secondary = SoraLightSecondary,
    onSecondary = Color.White,
    secondaryContainer = SoraLightSecondaryContainer,
    onSecondaryContainer = Color(0xFF102B65),
    tertiary = SoraLightSuccess,
    onTertiary = Color.White,
    tertiaryContainer = SoraLightSuccessContainer,
    onTertiaryContainer = Color(0xFF064E3B),
    background = SoraLightBg,
    onBackground = SoraLightText,
    surface = SoraLightSurface,
    onSurface = SoraLightText,
    surfaceVariant = SoraLightSurfaceElevated,
    onSurfaceVariant = SoraLightTextMuted,
    surfaceContainerLow = SoraLightSurface,
    surfaceContainer = SoraLightSurfaceElevated,
    surfaceContainerHigh = SoraLightSurfaceHighest,
    outline = SoraLightOutline,
    outlineVariant = Color(0xFFE2E6F0),
    error = Color(0xFFDC2626),
    onError = Color.White,
    errorContainer = Color(0xFFFEE2E2),
    onErrorContainer = Color(0xFF7F1D1D)
)

val SoraShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(18.dp),
    large = RoundedCornerShape(22.dp),
    extraLarge = RoundedCornerShape(28.dp)
)

enum class SoraThemeMode {
    SYSTEM, DARK, LIGHT
}

object SoraThemeTokens {
    val colors: SoraSemanticColors
        @Composable
        @ReadOnlyComposable
        get() = LocalSoraColors.current
}

@Composable
fun SoraTheme(
    themeMode: SoraThemeMode = SoraThemeMode.DARK,
    appLanguage: AppLanguage = AppLanguage.ENGLISH,
    content: @Composable () -> Unit
) {
    val useDark = when (themeMode) {
        SoraThemeMode.DARK -> true
        SoraThemeMode.LIGHT -> false
        SoraThemeMode.SYSTEM -> isSystemInDarkTheme()
    }
    val typography = remember(appLanguage) { soraTypographyFor(appLanguage) }
    val semanticColors = if (useDark) DarkSoraSemanticColors else LightSoraSemanticColors

    CompositionLocalProvider(LocalSoraColors provides semanticColors) {
        MaterialTheme(
            colorScheme = if (useDark) SoraDarkColorScheme else SoraLightColorScheme,
            typography = typography,
            shapes = SoraShapes,
            content = content
        )
    }
}
