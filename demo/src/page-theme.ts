// The demo pages' light or dark: `?theme=light|dark`, else the OS's (following changes). `<Plot>`'s `useTheme` reads
// `<html data-theme>` too, so a page and its plots match (themed plots leave their backgrounds to the page).
import './page.css'

const asked = new URLSearchParams(location.search).get('theme')
const dark = matchMedia('(prefers-color-scheme: dark)')
const apply = () => { document.documentElement.dataset.theme = asked === 'light' || asked === 'dark' ? asked : dark.matches ? 'dark' : 'light' }
apply()
dark.addEventListener('change', apply)
