/**
 * Gallery template definitions — shared between GalleryHome and TemplatesTab.
 */

export const GALLERY_ITEMS = [
  {
    id: 'flight-route',
    icon: '✈️',
    title: 'Global Flight Route',
    desc: 'Animated arc from Manila to Tokyo with country highlights.',
    category: 'Map Video',
    accent: '#06b6d4',
    filename: 'flight-route.mapvideo',
    content: JSON.stringify({
      version: 1, title: 'Manila to Tokyo Flight', map: 'world',
      style: { bgColor: '#0f172a', landColor: '#5b8a72', borderColor: '#8fbca7', highlightColor: '#e94560', labelColor: '#ffffff' },
      scenes: [
        { type: 'show_map', duration: 1 },
        { type: 'zoom', target: { lat: 25, lng: 130 }, scale: 0.3, duration: 1.5 },
        { type: 'highlight', regions: ['PH'], color: '#e94560', duration: 0.5 },
        { type: 'marker', position: { lat: 14.6, lng: 121.0 }, icon: 'pin', label: 'Manila', color: '#e94560', duration: 0.3 },
        { type: 'arrow', from: { lat: 14.6, lng: 121.0 }, to: { lat: 35.7, lng: 139.7 }, curved: true, transport: 'airplane', color: '#4cc9f0', duration: 1.5 },
        { type: 'highlight', regions: ['JP'], color: '#4cc9f0', duration: 0.5 },
        { type: 'marker', position: { lat: 35.7, lng: 139.7 }, icon: 'pin', label: 'Tokyo', color: '#4cc9f0', duration: 0.3 },
        { type: 'pause', duration: 2 },
      ],
    }, null, 2),
  },
  {
    id: 'supply-chain',
    icon: '🏭',
    title: 'Global Supply Chain',
    desc: 'Trace a product\'s journey: Shanghai → Singapore → London → New York.',
    category: 'Map Video',
    accent: '#06b6d4',
    filename: 'supply-chain.mapvideo',
    content: JSON.stringify({
      version: 1, title: 'Global Supply Chain', map: 'world',
      style: { bgColor: '#0f172a', landColor: '#5b8a72', borderColor: '#8fbca7', highlightColor: '#ffd60a', labelColor: '#ffffff' },
      scenes: [
        { type: 'show_map', duration: 1 },
        { type: 'marker', position: { lat: 31.2, lng: 121.5 }, icon: 'pin', label: 'Shanghai', color: '#ffd60a', duration: 0.3 },
        { type: 'arrow', from: { lat: 31.2, lng: 121.5 }, to: { lat: 1.3, lng: 103.8 }, curved: true, transport: 'boat', color: '#ffd60a', duration: 1 },
        { type: 'marker', position: { lat: 1.3, lng: 103.8 }, icon: 'pin', label: 'Singapore', color: '#ffd60a', duration: 0.3 },
        { type: 'arrow', from: { lat: 1.3, lng: 103.8 }, to: { lat: 51.5, lng: -0.1 }, curved: true, transport: 'boat', color: '#ffd60a', duration: 1.5 },
        { type: 'marker', position: { lat: 51.5, lng: -0.1 }, icon: 'pin', label: 'London', color: '#ffd60a', duration: 0.3 },
        { type: 'arrow', from: { lat: 51.5, lng: -0.1 }, to: { lat: 40.7, lng: -74.0 }, curved: true, transport: 'airplane', color: '#e94560', duration: 1.5 },
        { type: 'marker', position: { lat: 40.7, lng: -74.0 }, icon: 'star', label: 'New York', color: '#e94560', duration: 0.3 },
        { type: 'pause', duration: 2 },
      ],
    }, null, 2),
  },
  {
    id: 'asean-trade',
    icon: '🌏',
    title: 'ASEAN Member States',
    desc: 'Highlight each ASEAN nation with flags and regional shipping routes.',
    category: 'Map Video',
    accent: '#06b6d4',
    filename: 'asean-trade.mapvideo',
    content: JSON.stringify({
      version: 1, title: 'ASEAN Member States', map: 'asean',
      style: { bgColor: '#0f172a', landColor: '#64748b', borderColor: '#94a3b8', highlightColor: '#58a6ff', labelColor: '#f0f6fc' },
      scenes: [
        { type: 'show_map', duration: 1 },
        { type: 'highlight', regions: ['ID'], color: '#f97583', duration: 0.3 },
        { type: 'marker', position: { lat: -2, lng: 118 }, icon: 'flag', label: 'Indonesia', color: '#f97583', duration: 0.3 },
        { type: 'highlight', regions: ['PH'], color: '#56d364', duration: 0.3 },
        { type: 'marker', position: { lat: 13, lng: 122 }, icon: 'flag', label: 'Philippines', color: '#56d364', duration: 0.3 },
        { type: 'highlight', regions: ['TH'], color: '#d2a8ff', duration: 0.3 },
        { type: 'marker', position: { lat: 13.5, lng: 101 }, icon: 'flag', label: 'Thailand', color: '#d2a8ff', duration: 0.3 },
        { type: 'highlight', regions: ['VN'], color: '#ffa657', duration: 0.3 },
        { type: 'marker', position: { lat: 16, lng: 108 }, icon: 'flag', label: 'Vietnam', color: '#ffa657', duration: 0.3 },
        { type: 'arrow', from: { lat: 1.3, lng: 103.8 }, to: { lat: -2, lng: 118 }, curved: true, transport: 'boat', color: '#58a6ff', duration: 1 },
        { type: 'pause', duration: 2 },
      ],
    }, null, 2),
  },
  {
    id: 'eu-vs-asean',
    icon: '🌍',
    title: 'EU vs ASEAN Comparison',
    desc: 'Camera pans from Europe to Southeast Asia, highlighting both economic blocs.',
    category: 'Map Video',
    accent: '#06b6d4',
    filename: 'eu-vs-asean.mapvideo',
    content: JSON.stringify({
      version: 1, title: 'EU vs ASEAN', map: 'world',
      style: { bgColor: '#0f172a', landColor: '#64748b', borderColor: '#94a3b8', highlightColor: '#00d4aa', labelColor: '#ffffff' },
      scenes: [
        { type: 'show_map', duration: 1 },
        { type: 'zoom', target: { lat: 48, lng: 15 }, scale: 0.35, duration: 1 },
        { type: 'highlight', regions: ['DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'PL'], color: '#4cc9f0', duration: 0.5 },
        { type: 'marker', position: { lat: 48, lng: 15 }, icon: 'flag', label: 'European Union', color: '#4cc9f0', duration: 0.3 },
        { type: 'zoom', target: { lat: 5, lng: 115 }, scale: 0.35, duration: 1.5 },
        { type: 'highlight', regions: ['ID', 'TH', 'VN', 'PH', 'MY', 'SG'], color: '#f72585', duration: 0.5 },
        { type: 'marker', position: { lat: 5, lng: 115 }, icon: 'flag', label: 'ASEAN', color: '#f72585', duration: 0.3 },
        { type: 'zoom', target: { lat: 25, lng: 60 }, scale: 1, duration: 1 },
        { type: 'pause', duration: 2 },
      ],
    }, null, 2),
  },
  {
    id: 'bar-chart',
    icon: '📊',
    title: 'Animated Bar Chart',
    desc: 'Compare categories side-by-side with a clean, data-bound bar chart.',
    category: 'Chart',
    accent: '#f59e0b',
    filename: 'comparison.chart',
    content: JSON.stringify({
      type: 'bar',
      title: 'Category Comparison',
      data: [
        { label: 'Category A', value: 420 },
        { label: 'Category B', value: 380 },
        { label: 'Category C', value: 290 },
        { label: 'Category D', value: 510 },
        { label: 'Category E', value: 340 },
      ],
    }, null, 2),
  },
  {
    id: 'mermaid-flow',
    icon: '🔷',
    title: 'Process Flowchart',
    desc: 'Document a system or workflow with a Mermaid flowchart diagram.',
    category: 'Diagram',
    accent: '#8b5cf6',
    filename: 'process-flow.mermaid',
    content: `flowchart TD
    A([Start]) --> B{Input valid?}
    B -- Yes --> C[Process data]
    B -- No --> D[Show error]
    C --> E[Save result]
    E --> F([End])
    D --> A`,
  },
  {
    id: 'research-notebook',
    icon: '📓',
    title: 'Research Notebook',
    desc: 'Combine markdown notes, a chart, and a diagram in one multi-cell document.',
    category: 'Notebook',
    accent: '#22c55e',
    filename: 'research.notebook',
    content: JSON.stringify({
      version: 1,
      cells: [
        { id: 'c1', type: 'md', source: '# Research Report\n\nWrite your analysis here. This notebook combines multiple content types in a single document.' },
        { id: 'c2', type: 'chart', source: JSON.stringify({ type: 'bar', title: 'Key Metrics', data: [{ label: 'Q1', value: 120 }, { label: 'Q2', value: 185 }, { label: 'Q3', value: 210 }, { label: 'Q4', value: 170 }] }) },
        { id: 'c3', type: 'mermaid', source: 'graph LR\n  Data --> Analysis\n  Analysis --> Insights\n  Insights --> Report' },
        { id: 'c4', type: 'md', source: '## Conclusions\n\nSummarize your findings here.' },
      ],
    }, null, 2),
  },
  {
    id: 'asean-infographic',
    icon: '🗺️',
    title: 'ASEAN GDP Infographic',
    desc: 'Choropleth map + bar chart + legend — light background, Lena-approved.',
    category: 'Infographic',
    accent: '#6366f1',
    filename: 'asean-gdp.infographic',
    content: JSON.stringify({
      version: 1, title: 'ASEAN GDP 2022', width: 1200, height: 630,
      background: '#ffffff',
      elements: [
        { id: 'e1', type: 'text', x: 40, y: 20, w: 1120, h: 52,
          data: { content: 'ASEAN Economies by GDP', fontSize: 38, fontWeight: '700', color: '#0f172a', align: 'left', fontFamily: 'system-ui' } },
        { id: 'e2', type: 'text', x: 40, y: 74, w: 700, h: 24,
          data: { content: 'Gross Domestic Product (USD billions), 2022', fontSize: 13, fontWeight: '400', color: '#475569', align: 'left', fontFamily: 'system-ui' } },
        { id: 'e3', type: 'map', x: 40, y: 108, w: 580, h: 460,
          data: { map: 'asean', colorScale: 'greens', nullColor: '#e2e8f0', unit: 'USD bn',
                  values: { ID: 1319, PH: 404, VN: 409, TH: 495, MY: 399, SG: 466, MM: 65, KH: 28, LA: 15, BN: 14 },
                  dataSource: { type: 'worldbank', indicator: 'NY.GDP.MKTP.CD', year: 2022 } } },
        { id: 'e4', type: 'chart', x: 640, y: 108, w: 520, h: 420,
          data: { chartType: 'bar', title: 'GDP by Country (USD billions)', barColor: '#16a34a', labelColor: '#374151',
                  data: [{ label: 'Indonesia', value: 1319 }, { label: 'Thailand', value: 495 }, { label: 'Singapore', value: 466 }, { label: 'Vietnam', value: 409 }, { label: 'Philippines', value: 404 }, { label: 'Malaysia', value: 399 }] } },
        { id: 'e5', type: 'legend', x: 40, y: 588, w: 280, h: 28,
          data: { style: 'gradient', title: 'GDP', colorRange: ['#bbf7d0', '#14532d'], minLabel: 'Lower', maxLabel: 'Higher', labelColor: '#374151' } },
        { id: 'e6', type: 'text', x: 640, y: 546, w: 520, h: 20,
          data: { content: 'Source: World Bank, 2022', fontSize: 11, fontWeight: '400', color: '#94a3b8', align: 'left', fontFamily: 'system-ui' } },
      ],
    }, null, 2),
  },
  {
    id: 'event-timeline',
    icon: '⏱',
    title: 'Event Timeline',
    desc: 'Visualize a sequence of milestones in chronological order.',
    category: 'Timeline',
    accent: '#e94560',
    filename: 'events.timeline',
    content: JSON.stringify([
      { date: '2024-01-15', title: 'Project Kickoff', description: 'Initial planning and team formation' },
      { date: '2024-03-01', title: 'Phase 1 Complete', description: 'Core features shipped and tested' },
      { date: '2024-06-15', title: 'Beta Launch', description: 'Public beta with early adopters' },
      { date: '2024-09-01', title: 'v1.0 Release', description: 'Full public launch' },
      { date: '2025-01-01', title: 'Series A', description: 'Funding round completed' },
    ], null, 2),
  },
  // ── Animated Slides ─────────────────────────────────────────────────────────
  {
    id: 'product-launch-slides',
    icon: '🚀',
    title: 'Product Launch Deck',
    desc: 'Dark cinematic pitch deck — headline fades in, features scale in on each click.',
    category: 'Animated Slides',
    accent: '#2563eb',
    filename: 'product-launch.rslides',
    content: JSON.stringify({
      version: 1, width: 1920, height: 1080,
      slides: [
        {
          id: 's1', label: 'Title', background: '#060a14', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Circle', left: 860, top: -280, radius: 660, fill: 'rgba(37,99,235,0.06)', stroke: 'rgba(37,99,235,0.10)', strokeWidth: 1 },
            { type: 'Circle', left: 1380, top: 380, radius: 320, fill: 'rgba(6,182,212,0.04)', stroke: 'rgba(6,182,212,0.08)', strokeWidth: 1 },
            { type: 'Rect', left: 80, top: 546, width: 480, height: 4, fill: '#2563eb', rx: 2, ry: 2, enterAnimation: { type: 'slideLeft', delay: 0, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 200, width: 1300, text: 'INTRODUCING\nRENDER STUDIO', fontSize: 106, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '800', fill: '#ffffff', lineHeight: 1.08, enterAnimation: { type: 'fadeIn', delay: 0.25, duration: 0.9 } },
            { type: 'Textbox', left: 80, top: 574, width: 940, text: 'Turn data and ideas into animated visuals — no coding required.', fontSize: 30, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '400', fill: '#8ba0bb', enterAnimation: { type: 'slideUp', delay: 0.55, duration: 0.7 } },
            { type: 'Rect', left: 80, top: 688, width: 210, height: 54, fill: '#2563eb', rx: 27, ry: 27, enterAnimation: { type: 'fadeIn', delay: 0.85, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 700, width: 210, text: 'v1.0  Launch', fontSize: 20, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '600', fill: '#ffffff', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 0.85, duration: 0.5 } },
          ] },
        },
        {
          id: 's2', label: 'Features', background: '#060a14', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Textbox', left: 80, top: 60, width: 500, text: '02  /  FEATURES', fontSize: 15, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '600', fill: '#2563eb', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 108, width: 980, text: 'Everything you need\nto tell your story.', fontSize: 68, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '700', fill: '#ffffff', lineHeight: 1.15, enterAnimation: { type: 'slideUp', delay: 0.2, duration: 0.6 } },
            { type: 'Rect', left: 80, top: 380, width: 540, height: 264, fill: 'rgba(255,255,255,0.10)', rx: 14, ry: 14, enterAnimation: { type: 'scaleIn', delay: 0.4, duration: 0.5 } },
            { type: 'Textbox', left: 114, top: 416, width: 480, text: '🗺️  Animated Maps', fontSize: 24, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '700', fill: '#ffffff', enterAnimation: { type: 'scaleIn', delay: 0.4, duration: 0.5 } },
            { type: 'Textbox', left: 114, top: 462, width: 478, text: 'Render flight routes, supply chains, and geopolitical stories as MP4 or GIF.', fontSize: 17, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '400', fill: '#94a3b8', enterAnimation: { type: 'scaleIn', delay: 0.4, duration: 0.5 } },
            { type: 'Rect', left: 680, top: 380, width: 540, height: 264, fill: 'rgba(255,255,255,0.10)', rx: 14, ry: 14, enterAnimation: { type: 'scaleIn', delay: 0.6, duration: 0.5 } },
            { type: 'Textbox', left: 714, top: 416, width: 480, text: '📊  Live Charts', fontSize: 24, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '700', fill: '#ffffff', enterAnimation: { type: 'scaleIn', delay: 0.6, duration: 0.5 } },
            { type: 'Textbox', left: 714, top: 462, width: 478, text: 'Bind data to beautiful bar, line, and pie charts that update live as you type.', fontSize: 17, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '400', fill: '#94a3b8', enterAnimation: { type: 'scaleIn', delay: 0.6, duration: 0.5 } },
            { type: 'Rect', left: 1280, top: 380, width: 560, height: 264, fill: 'rgba(255,255,255,0.10)', rx: 14, ry: 14, enterAnimation: { type: 'scaleIn', delay: 0.8, duration: 0.5 } },
            { type: 'Textbox', left: 1314, top: 416, width: 500, text: '🎞️  Slide Animations', fontSize: 24, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '700', fill: '#ffffff', enterAnimation: { type: 'scaleIn', delay: 0.8, duration: 0.5 } },
            { type: 'Textbox', left: 1314, top: 462, width: 498, text: 'Click-to-reveal entrance animations. Present in the browser or export to PNG.', fontSize: 17, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '400', fill: '#8ba0bb', enterAnimation: { type: 'scaleIn', delay: 0.8, duration: 0.5 } },
          ] },
        },
        {
          id: 's3', label: 'CTA', background: '#060a14', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Circle', left: 560, top: 140, radius: 400, fill: 'rgba(37,99,235,0.07)', stroke: 'rgba(37,99,235,0.12)', strokeWidth: 2 },
            { type: 'Textbox', left: 80, top: 300, width: 1750, text: 'Start building today.', fontSize: 116, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '800', fill: '#ffffff', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.9 } },
            { type: 'Rect', left: 760, top: 568, width: 400, height: 2, fill: 'rgba(37,99,235,0.45)', enterAnimation: { type: 'slideLeft', delay: 0.6, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 594, width: 1750, text: 'Maps · Charts · Diagrams · Infographics · Slides', fontSize: 20, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '500', fill: '#94a3b8', textAlign: 'center', charSpacing: 40, enterAnimation: { type: 'fadeIn', delay: 0.8, duration: 0.6 } },
          ] },
        },
      ],
    }, null, 2),
  },
  {
    id: 'metrics-slides',
    icon: '📈',
    title: 'Metrics Report',
    desc: 'Clean light-mode KPI deck — each stat card zooms in on click.',
    category: 'Animated Slides',
    accent: '#6366f1',
    filename: 'metrics-report.rslides',
    content: JSON.stringify({
      version: 1, width: 1920, height: 1080,
      slides: [
        {
          id: 's1', label: 'Cover', background: '#f8fafc', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 12, height: 1080, fill: '#6366f1' },
            { type: 'Textbox', left: 80, top: 80, width: 700, text: 'Q1 2025  ·  BUSINESS REVIEW', fontSize: 15, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '600', fill: '#6366f1', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 196, width: 1080, text: 'Growth at a\nGlance.', fontSize: 116, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '800', fill: '#0f172a', lineHeight: 1.05, enterAnimation: { type: 'slideUp', delay: 0.2, duration: 0.7 } },
            { type: 'Rect', left: 80, top: 516, width: 560, height: 3, fill: '#6366f1', enterAnimation: { type: 'slideLeft', delay: 0.5, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 554, width: 960, text: 'Revenue  ·  Retention  ·  NPS  ·  Activation  ·  Churn', fontSize: 22, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '400', fill: '#64748b', charSpacing: 20, enterAnimation: { type: 'fadeIn', delay: 0.7, duration: 0.6 } },
            { type: 'Circle', left: 1100, top: 60, radius: 440, fill: 'rgba(99,102,241,0.07)', stroke: 'rgba(99,102,241,0.15)', strokeWidth: 2, enterAnimation: { type: 'zoomIn', delay: 0.3, duration: 0.8 } },
            { type: 'Circle', left: 1260, top: 200, radius: 280, fill: 'rgba(99,102,241,0.05)', stroke: 'rgba(99,102,241,0.10)', strokeWidth: 1 },
          ] },
        },
        {
          id: 's2', label: 'KPIs', background: '#f8fafc', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 12, height: 1080, fill: '#6366f1' },
            { type: 'Textbox', left: 80, top: 58, width: 600, text: 'KEY METRICS', fontSize: 15, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '600', fill: '#6366f1', charSpacing: 80, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 96, width: 860, text: 'Q1 at a Glance', fontSize: 56, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '700', fill: '#0f172a', enterAnimation: { type: 'slideUp', delay: 0.15, duration: 0.6 } },
            { type: 'Rect', left: 80, top: 236, width: 840, height: 330, fill: '#ffffff', rx: 16, ry: 16, enterAnimation: { type: 'zoomIn', delay: 0.3, duration: 0.5 } },
            { type: 'Textbox', left: 120, top: 274, width: 760, text: '$2.4M', fontSize: 80, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '800', fill: '#6366f1', enterAnimation: { type: 'zoomIn', delay: 0.3, duration: 0.5 } },
            { type: 'Textbox', left: 120, top: 386, width: 760, text: 'Total Revenue  ↑ 18% vs Q4', fontSize: 22, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '400', fill: '#64748b', enterAnimation: { type: 'zoomIn', delay: 0.3, duration: 0.5 } },
            { type: 'Rect', left: 1000, top: 236, width: 840, height: 330, fill: '#ffffff', rx: 16, ry: 16, enterAnimation: { type: 'zoomIn', delay: 0.45, duration: 0.5 } },
            { type: 'Textbox', left: 1040, top: 274, width: 760, text: '+72', fontSize: 80, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '800', fill: '#22c55e', enterAnimation: { type: 'zoomIn', delay: 0.45, duration: 0.5 } },
            { type: 'Textbox', left: 1040, top: 386, width: 760, text: 'Net Promoter Score  ↑ 9 pts', fontSize: 22, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '400', fill: '#64748b', enterAnimation: { type: 'zoomIn', delay: 0.45, duration: 0.5 } },
            { type: 'Rect', left: 80, top: 614, width: 840, height: 330, fill: '#ffffff', rx: 16, ry: 16, enterAnimation: { type: 'zoomIn', delay: 0.6, duration: 0.5 } },
            { type: 'Textbox', left: 120, top: 652, width: 760, text: '84%', fontSize: 80, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '800', fill: '#f59e0b', enterAnimation: { type: 'zoomIn', delay: 0.6, duration: 0.5 } },
            { type: 'Textbox', left: 120, top: 764, width: 760, text: 'Day-30 Retention  ↑ 6 pp', fontSize: 22, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '400', fill: '#64748b', enterAnimation: { type: 'zoomIn', delay: 0.6, duration: 0.5 } },
            { type: 'Rect', left: 1000, top: 614, width: 840, height: 330, fill: '#ffffff', rx: 16, ry: 16, enterAnimation: { type: 'zoomIn', delay: 0.75, duration: 0.5 } },
            { type: 'Textbox', left: 1040, top: 652, width: 760, text: '2.1%', fontSize: 80, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '800', fill: '#ef4444', enterAnimation: { type: 'zoomIn', delay: 0.75, duration: 0.5 } },
            { type: 'Textbox', left: 1040, top: 764, width: 760, text: 'Monthly Churn  ↓ 0.4 pp', fontSize: 22, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '400', fill: '#64748b', enterAnimation: { type: 'zoomIn', delay: 0.75, duration: 0.5 } },
          ] },
        },
      ],
    }, null, 2),
  },
  {
    id: 'team-intro-slides',
    icon: '👥',
    title: 'Team Introduction',
    desc: 'Introduce your team with portrait cards that slide in from the right.',
    category: 'Animated Slides',
    accent: '#f59e0b',
    filename: 'team-intro.rslides',
    content: JSON.stringify({
      version: 1, width: 1920, height: 1080,
      slides: [
        {
          id: 's1', label: 'Cover', background: '#0c0a05', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 1920, height: 6, fill: '#f59e0b' },
            { type: 'Textbox', left: 80, top: 130, width: 300, text: 'MEET THE TEAM', fontSize: 15, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '600', fill: '#f59e0b', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 208, width: 1400, text: 'The people building\nthe future with you.', fontSize: 96, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '800', fill: '#ffffff', lineHeight: 1.1, enterAnimation: { type: 'fadeIn', delay: 0.25, duration: 0.9 } },
            { type: 'Textbox', left: 80, top: 520, width: 900, text: 'Passionate. Experienced. Relentlessly customer-focused.', fontSize: 26, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '400', fill: '#fcd34d', enterAnimation: { type: 'slideUp', delay: 0.55, duration: 0.7 } },
            { type: 'Rect', left: 80, top: 610, width: 340, height: 3, fill: '#f59e0b', enterAnimation: { type: 'slideLeft', delay: 0.8, duration: 0.5 } },
          ] },
        },
        {
          id: 's2', label: 'Team', background: '#0c0a05', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 1920, height: 6, fill: '#f59e0b' },
            { type: 'Textbox', left: 80, top: 60, width: 400, text: 'THE TEAM', fontSize: 15, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '600', fill: '#f59e0b', charSpacing: 80, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Rect', left: 80, top: 160, width: 520, height: 720, fill: 'rgba(255,255,255,0.10)', rx: 16, ry: 16, enterAnimation: { type: 'slideRight', delay: 0.2, duration: 0.6 } },
            { type: 'Circle', left: 230, top: 200, radius: 110, fill: '#1e1209', stroke: '#f59e0b', strokeWidth: 3, enterAnimation: { type: 'slideRight', delay: 0.2, duration: 0.6 } },
            { type: 'Textbox', left: 100, top: 450, width: 480, text: 'Alex Rivera', fontSize: 32, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '700', fill: '#ffffff', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.2, duration: 0.6 } },
            { type: 'Textbox', left: 100, top: 496, width: 480, text: 'CEO & Co-Founder', fontSize: 18, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '400', fill: '#f59e0b', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.2, duration: 0.6 } },
            { type: 'Textbox', left: 100, top: 540, width: 480, text: 'Former VP Product at Scale AI. 12 years building data tools.', fontSize: 16, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '400', fill: '#fbbf24', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.2, duration: 0.6 } },
            { type: 'Rect', left: 700, top: 160, width: 520, height: 720, fill: 'rgba(255,255,255,0.10)', rx: 16, ry: 16, enterAnimation: { type: 'slideRight', delay: 0.4, duration: 0.6 } },
            { type: 'Circle', left: 850, top: 200, radius: 110, fill: '#1e1209', stroke: '#f59e0b', strokeWidth: 3, enterAnimation: { type: 'slideRight', delay: 0.4, duration: 0.6 } },
            { type: 'Textbox', left: 720, top: 450, width: 480, text: 'Sam Chen', fontSize: 32, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '700', fill: '#ffffff', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.4, duration: 0.6 } },
            { type: 'Textbox', left: 720, top: 496, width: 480, text: 'CTO & Co-Founder', fontSize: 18, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '400', fill: '#f59e0b', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.4, duration: 0.6 } },
            { type: 'Textbox', left: 720, top: 540, width: 480, text: 'Ex-Google Brain. Led infrastructure for 3 unicorn startups.', fontSize: 16, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '400', fill: '#fbbf24', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.4, duration: 0.6 } },
            { type: 'Rect', left: 1320, top: 160, width: 520, height: 720, fill: 'rgba(255,255,255,0.10)', rx: 16, ry: 16, enterAnimation: { type: 'slideRight', delay: 0.6, duration: 0.6 } },
            { type: 'Circle', left: 1470, top: 200, radius: 110, fill: '#1e1209', stroke: '#f59e0b', strokeWidth: 3, enterAnimation: { type: 'slideRight', delay: 0.6, duration: 0.6 } },
            { type: 'Textbox', left: 1340, top: 450, width: 480, text: 'Jordan Kim', fontSize: 32, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '700', fill: '#ffffff', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.6, duration: 0.6 } },
            { type: 'Textbox', left: 1340, top: 496, width: 480, text: 'Head of Design', fontSize: 18, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '400', fill: '#f59e0b', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.6, duration: 0.6 } },
            { type: 'Textbox', left: 1340, top: 540, width: 480, text: 'Previously Figma, Canva. Obsessed with tool UX and motion.', fontSize: 16, fontFamily: 'Inter, system-ui, sans-serif', fontWeight: '400', fill: '#fbbf24', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.6, duration: 0.6 } },
          ] },
        },
      ],
    }, null, 2),
  },
];

export function applyBrandToContent(item, brand) {
  if (!brand) return item.content;

  if (item.category === 'Map Video') {
    try {
      const doc = JSON.parse(item.content);
      doc.style = {
        bgColor: brand.background,
        landColor: brand.surface,
        borderColor: brand.border,
        highlightColor: brand.primary,
        labelColor: brand.text,
      };
      return JSON.stringify(doc, null, 2);
    } catch { return item.content; }
  }

  if (item.category === 'Chart') {
    try {
      const doc = JSON.parse(item.content);
      const palette = [brand.primary, brand.secondary, brand.accent, brand.surface, brand.border];
      if (doc.type === 'bar' && Array.isArray(doc.data)) {
        doc.data = doc.data.map((d, i) => ({ ...d, color: palette[i % palette.length] }));
      }
      return JSON.stringify(doc, null, 2);
    } catch { return item.content; }
  }

  if (item.category === 'Diagram' && item.filename.endsWith('.mermaid')) {
    const initBlock = `%%{init: {'theme': 'base', 'themeVariables': {
  'primaryColor': '${brand.primary}',
  'primaryTextColor': '${brand.text}',
  'primaryBorderColor': '${brand.border}',
  'lineColor': '${brand.secondary}',
  'secondaryColor': '${brand.secondary}',
  'tertiaryColor': '${brand.background}',
  'background': '${brand.background}',
  'mainBkg': '${brand.surface}',
  'fontFamily': '${brand.font}'
}}}%%`;
    return `${initBlock}\n${item.content}`;
  }

  return item.content;
}
