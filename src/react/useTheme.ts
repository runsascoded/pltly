import { useState, useEffect, useMemo } from 'react'
import { DARK_THEME, LIGHT_THEME } from '../plotly/theme'
import type { PlotTheme } from '../plotly/theme'

export interface UseThemeOptions {
  /** Map PlotTheme property names to CSS custom property names */
  cssVars?: Partial<Record<keyof PlotTheme, string>>
  /** Static overrides applied on top of the resolved theme */
  overrides?: Partial<PlotTheme>
  /** Full theme override for dark mode */
  dark?: PlotTheme
  /** Full theme override for light mode */
  light?: PlotTheme
}

/**
 * Detect dark/light theme from `data-theme` attribute on `<html>` or
 * `prefers-color-scheme` media query. Re-renders on changes.
 *
 * Optionally accepts CSS variable mappings and/or theme overrides.
 */
export function useTheme(opts?: UseThemeOptions): { isDark: boolean; theme: PlotTheme } {
  const [isDark, setIsDark] = useState(() => detectDark())
  // Counter to force re-read of CSS vars on theme change
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const update = () => {
      setIsDark(detectDark())
      setRevision(r => r + 1)
    }
    // Watch `data-theme` attribute on <html>
    const observer = new MutationObserver(update)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    })

    // Watch `prefers-color-scheme`
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', update)

    return () => {
      observer.disconnect()
      mq.removeEventListener('change', update)
    }
  }, [])

  const theme = useMemo(() => {
    const base = isDark
      ? (opts?.dark ?? DARK_THEME)
      : (opts?.light ?? LIGHT_THEME)

    if (!opts?.cssVars && !opts?.overrides) return base

    const resolved = { ...base }

    if (opts?.cssVars && typeof document !== 'undefined') {
      const style = getComputedStyle(document.documentElement)
      for (const [prop, varName] of Object.entries(opts.cssVars) as [keyof PlotTheme, string][]) {
        const val = style.getPropertyValue(varName).trim()
        if (val) {
          resolved[prop] = val
        }
      }
    }

    if (opts?.overrides) {
      Object.assign(resolved, opts.overrides)
    }

    return resolved
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDark, revision, opts?.dark, opts?.light, opts?.cssVars, opts?.overrides])

  return { isDark, theme }
}

function detectDark(): boolean {
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.getAttribute('data-theme')
    if (attr === 'dark') return true
    if (attr === 'light') return false
  }
  if (typeof window !== 'undefined') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  }
  return false
}
