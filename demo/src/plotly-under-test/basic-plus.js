// A fork `lib/index-basic.js` (what consumers import as `plotly.js/basic`), plus the traces tomat registers on top
// of it (`histogram`, `heatmap`, `scattergl`), from the same `lib/`: `vite.config.ts` points `plotly-under-test`
// here when `PLOTLY_UNDER_TEST` is such an entry. (The fork's `index-cartesian.js` also registers `image`, whose
// `probe-image-size` needs Node.)
import Plotly from 'plotly-under-test-basic'
import histogram from 'plotly-under-test-lib/histogram.js'
import heatmap from 'plotly-under-test-lib/heatmap.js'
import scattergl from 'plotly-under-test-lib/scattergl.js'

Plotly.register([histogram, heatmap, scattergl])

export default Plotly
