/**
 * Gallery template definitions — shared between GalleryHome and TemplatesTab.
 */

export const GALLERY_ITEMS = [
  {
    id: 'flight-route',
    icon: 'Plane',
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
    icon: 'Truck',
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
    icon: 'Globe',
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
    icon: 'Map',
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
    icon: 'BarChart2',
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
    id: 'line-chart',
    icon: 'TrendingUp',
    title: 'Multi-Series Line Chart',
    desc: 'Track trends over time with animated line series and data points.',
    category: 'Chart',
    accent: '#3b82f6',
    filename: 'revenue-trend.chart',
    content: JSON.stringify({
      type: 'line', title: 'Monthly Revenue by Product',
      xLabel: 'Month', labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
      series: [
        { label: 'Product A', values: [42, 55, 38, 67, 71, 83], color: '#3b82f6' },
        { label: 'Product B', values: [28, 32, 45, 41, 52, 60], color: '#22c55e' },
      ],
    }, null, 2),
  },
  {
    id: 'pie-chart',
    icon: 'PieChart',
    title: 'Donut Chart',
    desc: 'Show proportional data as an animated donut with a center KPI label.',
    category: 'Chart',
    accent: '#6366f1',
    filename: 'budget.chart',
    content: JSON.stringify({
      type: 'donut', title: 'Q4 Budget Allocation', centerLabel: '$2.4M',
      data: [
        { label: 'Engineering', value: 980, color: '#6366f1' },
        { label: 'Marketing', value: 540, color: '#f59e0b' },
        { label: 'Sales', value: 420, color: '#22c55e' },
        { label: 'Operations', value: 310, color: '#ef4444' },
        { label: 'R&D', value: 150, color: '#06b6d4' },
      ],
    }, null, 2),
  },
  {
    id: 'radar-chart',
    icon: 'Hexagon',
    title: 'Radar Chart',
    desc: 'Compare multiple dimensions across teams or products on a spider diagram.',
    category: 'Chart',
    accent: '#22c55e',
    filename: 'skills.chart',
    content: JSON.stringify({
      type: 'radar', title: 'Team Capability Assessment',
      axes: ['Frontend', 'Backend', 'DevOps', 'Design', 'Data', 'Security'],
      series: [
        { label: 'Current', values: [85, 90, 60, 70, 55, 65], color: '#3b82f6' },
        { label: 'Target', values: [90, 90, 85, 80, 80, 85], color: '#22c55e' },
      ],
    }, null, 2),
  },
  {
    id: 'funnel-chart',
    icon: 'Filter',
    title: 'Sales Funnel',
    desc: 'Visualise conversion rates through each stage of a pipeline.',
    category: 'Chart',
    accent: '#a855f7',
    filename: 'pipeline.chart',
    content: JSON.stringify({
      type: 'funnel', title: 'Sales Pipeline',
      data: [
        { label: 'Leads', value: 12000, color: '#3b82f6' },
        { label: 'Qualified', value: 7200, color: '#6366f1' },
        { label: 'Proposal', value: 3100, color: '#8b5cf6' },
        { label: 'Negotiation', value: 1400, color: '#a855f7' },
        { label: 'Closed Won', value: 680, color: '#22c55e' },
      ],
    }, null, 2),
  },
  {
    id: 'treemap-chart',
    icon: 'LayoutGrid',
    title: 'Treemap',
    desc: 'Show hierarchical data as nested, proportionally-sized rectangles.',
    category: 'Chart',
    accent: '#f59e0b',
    filename: 'disk-usage.chart',
    content: JSON.stringify({
      type: 'treemap', title: 'Disk Usage by Category',
      data: { name: 'root', children: [
        { name: 'Videos', value: 42000, color: '#6366f1' },
        { name: 'Photos', value: 28000, color: '#3b82f6' },
        { name: 'Documents', value: 12000, color: '#22c55e' },
        { name: 'Apps', value: 18000, color: '#f59e0b' },
        { name: 'Music', value: 8000, color: '#ef4444' },
        { name: 'System', value: 15000, color: '#64748b' },
      ]},
    }, null, 2),
  },
  {
    id: 'sankey-chart',
    icon: 'GitMerge',
    title: 'Sankey Diagram',
    desc: 'Map flows between sources and destinations with proportional link widths.',
    category: 'Chart',
    accent: '#06b6d4',
    filename: 'energy-flow.chart',
    content: JSON.stringify({
      type: 'sankey', title: 'Energy Sources \u2192 Usage',
      nodes: ['Solar', 'Wind', 'Gas', 'Electricity', 'Heat', 'Transport'],
      links: [
        { source: 0, target: 3, value: 40 },
        { source: 1, target: 3, value: 30 },
        { source: 2, target: 3, value: 20 },
        { source: 2, target: 4, value: 35 },
        { source: 3, target: 5, value: 50 },
        { source: 3, target: 4, value: 25 },
      ],
    }, null, 2),
  },
  {
    id: 'choropleth-chart',
    icon: 'Globe',
    title: 'World Choropleth',
    desc: 'Colour countries by data values on an interactive world map.',
    category: 'Chart',
    accent: '#1e3a8a',
    filename: 'world-gdp.chart',
    content: JSON.stringify({
      type: 'choropleth', title: 'GDP by Country (trillions USD)', map: 'world',
      data: {
        US: 25.5, CN: 18.0, JP: 4.2, DE: 4.1, GB: 3.1, IN: 3.4,
        FR: 2.8, BR: 1.9, CA: 2.1, KR: 1.7, AU: 1.7, RU: 1.8,
      },
      colorRange: ['#dbeafe', '#1e3a8a'],
    }, null, 2),
  },
  {
    id: 'mermaid-flow',
    icon: 'GitBranch',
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
    icon: 'BookOpen',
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
    icon: 'LayoutDashboard',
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
          data: { content: 'ASEAN Economies by GDP', fontSize: 38, fontWeight: '700', color: '#0f172a', align: 'left', fontFamily: 'DM Sans' } },
        { id: 'e2', type: 'text', x: 40, y: 74, w: 700, h: 24,
          data: { content: 'Gross Domestic Product (USD billions), 2022', fontSize: 13, fontWeight: '400', color: '#475569', align: 'left', fontFamily: 'DM Sans' } },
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
          data: { content: 'Source: World Bank, 2022', fontSize: 11, fontWeight: '400', color: '#94a3b8', align: 'left', fontFamily: 'DM Sans' } },
      ],
    }, null, 2),
  },
  {
    id: 'event-timeline',
    icon: 'Clock',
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
    id: 'venture-pitch-slides',
    icon: 'Rocket',
    title: 'Venture Pitch Deck',
    desc: '7-slide investor pitch — problem, solution, market, traction, team & the ask. Full staggered entrances.',
    category: 'Animated Slides',
    accent: '#6366f1',
    filename: 'venture-pitch.rslides',
    content: JSON.stringify({
      version: 1, width: 1920, height: 1080,
      slides: [
        // ── Slide 1: Cover ───────────────────────────────────────────────────
        {
          id: 's1', label: 'Cover', background: '#080c18', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 1920, height: 4, fill: '#6366f1' },
            { type: 'Circle', left: 900, top: -380, radius: 700, fill: 'rgba(99,102,241,0.06)', stroke: 'rgba(99,102,241,0.10)', strokeWidth: 1 },
            { type: 'Circle', left: 1440, top: 520, radius: 280, fill: 'rgba(6,182,212,0.05)', stroke: 'rgba(6,182,212,0.09)', strokeWidth: 1 },
            { type: 'Rect', left: 80, top: 256, width: 168, height: 38, fill: 'rgba(99,102,241,0.22)', rx: 19, ry: 19, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 264, width: 168, text: 'SERIES A', fontSize: 13, fontWeight: '700', fontFamily: 'Inter, system-ui, sans-serif', fill: '#a5b4fc', textAlign: 'center', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 322, width: 1400, text: 'Acme AI', fontSize: 124, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#ffffff', lineHeight: 1.0, enterAnimation: { type: 'fadeIn', delay: 0.25, duration: 0.85 } },
            { type: 'Textbox', left: 80, top: 564, width: 1060, text: 'The AI-native workflow platform that eliminates\nmanual ops — at scale.', fontSize: 34, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', lineHeight: 1.5, enterAnimation: { type: 'slideUp', delay: 0.55, duration: 0.7 } },
            { type: 'Rect', left: 80, top: 714, width: 360, height: 2, fill: 'rgba(99,102,241,0.5)', enterAnimation: { type: 'slideLeft', delay: 0.8, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 744, width: 720, text: '$5M Seed  ·  Raising Now  ·  hello@acme.ai', fontSize: 18, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', charSpacing: 20, enterAnimation: { type: 'fadeIn', delay: 1.0, duration: 0.6 } },
          ] },
        },
        // ── Slide 2: Problem ─────────────────────────────────────────────────
        {
          id: 's2', label: 'Problem', background: '#080c18', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 1920, height: 4, fill: '#6366f1' },
            { type: 'Textbox', left: 80, top: 68, width: 500, text: '01  /  THE PROBLEM', fontSize: 13, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif', fill: '#818cf8', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 116, width: 1400, text: 'Ops teams are drowning\nin manual, repetitive work.', fontSize: 72, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#ffffff', lineHeight: 1.12, enterAnimation: { type: 'slideUp', delay: 0.2, duration: 0.65 } },
            { type: 'Rect', left: 80, top: 396, width: 540, height: 276, fill: 'rgba(239,68,68,0.10)', rx: 14, ry: 14, enterAnimation: { type: 'scaleIn', delay: 0.45, duration: 0.5 } },
            { type: 'Textbox', left: 116, top: 434, width: 480, text: '⚡  4.7 hrs/day', fontSize: 28, fontWeight: '700', fontFamily: 'Inter, system-ui, sans-serif', fill: '#fca5a5', enterAnimation: { type: 'scaleIn', delay: 0.45, duration: 0.5 } },
            { type: 'Textbox', left: 116, top: 488, width: 476, text: 'Average ops pro spends nearly half their day on tasks that don\'t require human judgment.', fontSize: 16, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', lineHeight: 1.5, enterAnimation: { type: 'scaleIn', delay: 0.45, duration: 0.5 } },
            { type: 'Rect', left: 690, top: 396, width: 540, height: 276, fill: 'rgba(251,146,60,0.10)', rx: 14, ry: 14, enterAnimation: { type: 'scaleIn', delay: 0.65, duration: 0.5 } },
            { type: 'Textbox', left: 726, top: 434, width: 480, text: '💸  $42K/year', fontSize: 28, fontWeight: '700', fontFamily: 'Inter, system-ui, sans-serif', fill: '#fdba74', enterAnimation: { type: 'scaleIn', delay: 0.65, duration: 0.5 } },
            { type: 'Textbox', left: 726, top: 488, width: 476, text: 'Cost per ops hire just to handle workflow routing, data entry, and status reporting.', fontSize: 16, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', lineHeight: 1.5, enterAnimation: { type: 'scaleIn', delay: 0.65, duration: 0.5 } },
            { type: 'Rect', left: 1300, top: 396, width: 540, height: 276, fill: 'rgba(250,204,21,0.08)', rx: 14, ry: 14, enterAnimation: { type: 'scaleIn', delay: 0.85, duration: 0.5 } },
            { type: 'Textbox', left: 1336, top: 434, width: 480, text: '🔁  3.2 tool switches', fontSize: 28, fontWeight: '700', fontFamily: 'Inter, system-ui, sans-serif', fill: '#fde047', enterAnimation: { type: 'scaleIn', delay: 0.85, duration: 0.5 } },
            { type: 'Textbox', left: 1336, top: 488, width: 476, text: 'Per task, on average. Context switching costs 23 minutes of focus per interruption.', fontSize: 16, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', lineHeight: 1.5, enterAnimation: { type: 'scaleIn', delay: 0.85, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 728, width: 1640, text: '"We have 6 tools, 3 spreadsheets, and a Slack channel just to track one process." — Head of Ops, Fortune 500', fontSize: 19, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', fontStyle: 'italic', enterAnimation: { type: 'fadeIn', delay: 1.1, duration: 0.7 } },
          ] },
        },
        // ── Slide 3: Solution ────────────────────────────────────────────────
        {
          id: 's3', label: 'Solution', background: '#080c18', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 1920, height: 4, fill: '#6366f1' },
            { type: 'Textbox', left: 80, top: 68, width: 500, text: '02  /  THE SOLUTION', fontSize: 13, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif', fill: '#818cf8', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 116, width: 780, text: 'One AI layer.\nZero manual ops.', fontSize: 72, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#ffffff', lineHeight: 1.12, enterAnimation: { type: 'slideUp', delay: 0.2, duration: 0.65 } },
            { type: 'Rect', left: 940, top: 68, width: 900, height: 940, fill: 'rgba(99,102,241,0.10)', rx: 16, ry: 16, enterAnimation: { type: 'slideLeft', delay: 0.3, duration: 0.7 } },
            { type: 'Rect', left: 960, top: 88, width: 860, height: 52, fill: 'rgba(255,255,255,0.07)', rx: 8, ry: 8, enterAnimation: { type: 'slideLeft', delay: 0.3, duration: 0.7 } },
            { type: 'Circle', left: 974, top: 102, radius: 10, fill: '#ef4444', enterAnimation: { type: 'slideLeft', delay: 0.3, duration: 0.7 } },
            { type: 'Circle', left: 1002, top: 102, radius: 10, fill: '#f59e0b', enterAnimation: { type: 'slideLeft', delay: 0.3, duration: 0.7 } },
            { type: 'Circle', left: 1030, top: 102, radius: 10, fill: '#22c55e', enterAnimation: { type: 'slideLeft', delay: 0.3, duration: 0.7 } },
            { type: 'Textbox', left: 970, top: 160, width: 840, text: 'Acme AI  ·  Workflow Intelligence', fontSize: 14, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#818cf8', enterAnimation: { type: 'slideLeft', delay: 0.3, duration: 0.7 } },
            { type: 'Rect', left: 970, top: 196, width: 840, height: 2, fill: 'rgba(99,102,241,0.3)', enterAnimation: { type: 'slideLeft', delay: 0.3, duration: 0.7 } },
            { type: 'Textbox', left: 970, top: 218, width: 840, text: '✅  Approve vendor invoice  —  auto-routed by AI\n✅  Update CRM after call  —  handled automatically\n✅  Weekly status report  —  generated + sent\n⏳  Q4 budget reforecast  —  in progress (ETA 3 min)\n🔵  Onboard new contractor  —  queued', fontSize: 17, fontWeight: '400', fontFamily: 'Courier New, monospace', fill: '#94a3b8', lineHeight: 1.9, enterAnimation: { type: 'slideLeft', delay: 0.3, duration: 0.7 } },
            { type: 'Textbox', left: 80, top: 378, width: 820, text: '→  Connects to 120+ tools in minutes', fontSize: 20, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#e2e8f0', enterAnimation: { type: 'fadeIn', delay: 0.7, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 440, width: 820, text: '→  AI understands context, not just keywords', fontSize: 20, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#e2e8f0', enterAnimation: { type: 'fadeIn', delay: 0.88, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 502, width: 820, text: '→  Every action is auditable and reversible', fontSize: 20, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#e2e8f0', enterAnimation: { type: 'fadeIn', delay: 1.06, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 564, width: 820, text: '→  SOC 2 Type II certified, HIPAA-ready', fontSize: 20, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#e2e8f0', enterAnimation: { type: 'fadeIn', delay: 1.24, duration: 0.5 } },
          ] },
        },
        // ── Slide 4: Market Size ─────────────────────────────────────────────
        {
          id: 's4', label: 'Market', background: '#080c18', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 1920, height: 4, fill: '#6366f1' },
            { type: 'Textbox', left: 80, top: 68, width: 500, text: '03  /  MARKET SIZE', fontSize: 13, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif', fill: '#818cf8', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 116, width: 1400, text: 'A $50B market still\nrunning on spreadsheets.', fontSize: 72, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#ffffff', lineHeight: 1.12, enterAnimation: { type: 'slideUp', delay: 0.2, duration: 0.65 } },
            { type: 'Circle', left: 80, top: 370, radius: 290, fill: 'rgba(99,102,241,0.16)', stroke: 'rgba(99,102,241,0.40)', strokeWidth: 2, enterAnimation: { type: 'zoomIn', delay: 0.45, duration: 0.7 } },
            { type: 'Textbox', left: 80, top: 476, width: 580, text: '$50B', fontSize: 60, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#a5b4fc', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 0.55, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 550, width: 580, text: 'TAM', fontSize: 20, fontWeight: '700', fontFamily: 'Inter, system-ui, sans-serif', fill: '#c7d2fe', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 0.55, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 580, width: 580, text: 'Enterprise ops software globally', fontSize: 14, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 0.55, duration: 0.5 } },
            { type: 'Circle', left: 760, top: 440, radius: 210, fill: 'rgba(6,182,212,0.14)', stroke: 'rgba(6,182,212,0.38)', strokeWidth: 2, enterAnimation: { type: 'zoomIn', delay: 0.7, duration: 0.6 } },
            { type: 'Textbox', left: 760, top: 520, width: 420, text: '$8B', fontSize: 46, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#67e8f9', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 0.8, duration: 0.5 } },
            { type: 'Textbox', left: 760, top: 578, width: 420, text: 'SAM', fontSize: 18, fontWeight: '700', fontFamily: 'Inter, system-ui, sans-serif', fill: '#a5f3fc', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 0.8, duration: 0.5 } },
            { type: 'Textbox', left: 760, top: 606, width: 420, text: 'US + EU SMB & mid-market', fontSize: 13, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 0.8, duration: 0.5 } },
            { type: 'Circle', left: 1246, top: 492, radius: 148, fill: 'rgba(34,197,94,0.14)', stroke: 'rgba(34,197,94,0.38)', strokeWidth: 2, enterAnimation: { type: 'zoomIn', delay: 0.95, duration: 0.55 } },
            { type: 'Textbox', left: 1246, top: 552, width: 296, text: '$400M', fontSize: 34, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#86efac', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 1.05, duration: 0.45 } },
            { type: 'Textbox', left: 1246, top: 596, width: 296, text: 'SOM', fontSize: 16, fontWeight: '700', fontFamily: 'Inter, system-ui, sans-serif', fill: '#bbf7d0', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 1.05, duration: 0.45 } },
            { type: 'Textbox', left: 1246, top: 622, width: 296, text: 'Reachable in 3 years', fontSize: 13, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 1.05, duration: 0.45 } },
            { type: 'Textbox', left: 1600, top: 500, width: 240, text: 'BVP Nasdaq Emerging Cloud Index: 40% CAGR in workflow automation through 2027.', fontSize: 13, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', lineHeight: 1.5, enterAnimation: { type: 'fadeIn', delay: 1.2, duration: 0.6 } },
          ] },
        },
        // ── Slide 5: Traction ────────────────────────────────────────────────
        {
          id: 's5', label: 'Traction', background: '#080c18', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 1920, height: 4, fill: '#6366f1' },
            { type: 'Textbox', left: 80, top: 68, width: 500, text: '04  /  TRACTION', fontSize: 13, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif', fill: '#818cf8', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 116, width: 1200, text: '$2.4M ARR.\n18 months from zero.', fontSize: 72, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#ffffff', lineHeight: 1.12, enterAnimation: { type: 'slideUp', delay: 0.2, duration: 0.65 } },
            { type: 'Rect', left: 80, top: 420, width: 540, height: 260, fill: 'rgba(99,102,241,0.14)', rx: 14, ry: 14, enterAnimation: { type: 'zoomIn', delay: 0.45, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 458, width: 540, text: '$2.4M', fontSize: 68, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#a5b4fc', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.45, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 546, width: 540, text: 'ARR  ↑ 3× YoY', fontSize: 20, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.45, duration: 0.5 } },
            { type: 'Rect', left: 690, top: 420, width: 540, height: 260, fill: 'rgba(6,182,212,0.12)', rx: 14, ry: 14, enterAnimation: { type: 'zoomIn', delay: 0.65, duration: 0.5 } },
            { type: 'Textbox', left: 690, top: 458, width: 540, text: '94%', fontSize: 68, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#67e8f9', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.65, duration: 0.5 } },
            { type: 'Textbox', left: 690, top: 546, width: 540, text: 'Net Revenue Retention', fontSize: 20, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.65, duration: 0.5 } },
            { type: 'Rect', left: 1300, top: 420, width: 540, height: 260, fill: 'rgba(34,197,94,0.12)', rx: 14, ry: 14, enterAnimation: { type: 'zoomIn', delay: 0.85, duration: 0.5 } },
            { type: 'Textbox', left: 1300, top: 458, width: 540, text: '47', fontSize: 68, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#86efac', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.85, duration: 0.5 } },
            { type: 'Textbox', left: 1300, top: 546, width: 540, text: 'Enterprise customers', fontSize: 20, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.85, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 742, width: 1760, text: 'Including: Stripe  ·  Notion  ·  Figma  ·  Shopify  ·  Vercel  ·  Linear  ·  Cloudflare', fontSize: 18, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', charSpacing: 10, enterAnimation: { type: 'fadeIn', delay: 1.1, duration: 0.7 } },
          ] },
        },
        // ── Slide 6: Team ────────────────────────────────────────────────────
        {
          id: 's6', label: 'Team', background: '#080c18', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 1920, height: 4, fill: '#6366f1' },
            { type: 'Textbox', left: 80, top: 68, width: 500, text: '05  /  THE TEAM', fontSize: 13, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif', fill: '#818cf8', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 116, width: 1200, text: 'Built this before.\nDoing it better.', fontSize: 72, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#ffffff', lineHeight: 1.12, enterAnimation: { type: 'slideUp', delay: 0.2, duration: 0.65 } },
            { type: 'Rect', left: 80, top: 380, width: 400, height: 540, fill: 'rgba(255,255,255,0.07)', rx: 16, ry: 16, enterAnimation: { type: 'slideRight', delay: 0.4, duration: 0.6 } },
            { type: 'Circle', left: 200, top: 410, radius: 80, fill: '#1e1b4b', stroke: '#6366f1', strokeWidth: 3, enterAnimation: { type: 'slideRight', delay: 0.4, duration: 0.6 } },
            { type: 'Textbox', left: 80, top: 606, width: 400, text: 'Sarah Lin', fontSize: 26, fontWeight: '700', fontFamily: 'Inter, system-ui, sans-serif', fill: '#ffffff', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.4, duration: 0.6 } },
            { type: 'Textbox', left: 80, top: 644, width: 400, text: 'CEO & Co-Founder', fontSize: 16, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif', fill: '#a5b4fc', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.4, duration: 0.6 } },
            { type: 'Textbox', left: 100, top: 682, width: 360, text: 'Ex-Head of Ops Product at Stripe. Built internal automation tools used by 1,200 employees.', fontSize: 14, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', lineHeight: 1.5, enterAnimation: { type: 'slideRight', delay: 0.4, duration: 0.6 } },
            { type: 'Rect', left: 560, top: 380, width: 400, height: 540, fill: 'rgba(255,255,255,0.07)', rx: 16, ry: 16, enterAnimation: { type: 'slideRight', delay: 0.6, duration: 0.6 } },
            { type: 'Circle', left: 680, top: 410, radius: 80, fill: '#0c1a2e', stroke: '#0ea5e9', strokeWidth: 3, enterAnimation: { type: 'slideRight', delay: 0.6, duration: 0.6 } },
            { type: 'Textbox', left: 560, top: 606, width: 400, text: 'Marcus Reyes', fontSize: 26, fontWeight: '700', fontFamily: 'Inter, system-ui, sans-serif', fill: '#ffffff', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.6, duration: 0.6 } },
            { type: 'Textbox', left: 560, top: 644, width: 400, text: 'CTO & Co-Founder', fontSize: 16, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif', fill: '#67e8f9', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.6, duration: 0.6 } },
            { type: 'Textbox', left: 580, top: 682, width: 360, text: 'Ex-Staff Engineer, Google DeepMind. Led infra for 10B-parameter model serving pipeline.', fontSize: 14, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', lineHeight: 1.5, enterAnimation: { type: 'slideRight', delay: 0.6, duration: 0.6 } },
            { type: 'Rect', left: 1040, top: 380, width: 400, height: 540, fill: 'rgba(255,255,255,0.07)', rx: 16, ry: 16, enterAnimation: { type: 'slideRight', delay: 0.8, duration: 0.6 } },
            { type: 'Circle', left: 1160, top: 410, radius: 80, fill: '#1a1207', stroke: '#f59e0b', strokeWidth: 3, enterAnimation: { type: 'slideRight', delay: 0.8, duration: 0.6 } },
            { type: 'Textbox', left: 1040, top: 606, width: 400, text: 'Priya Mehta', fontSize: 26, fontWeight: '700', fontFamily: 'Inter, system-ui, sans-serif', fill: '#ffffff', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.8, duration: 0.6 } },
            { type: 'Textbox', left: 1040, top: 644, width: 400, text: 'Head of Growth', fontSize: 16, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif', fill: '#fcd34d', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.8, duration: 0.6 } },
            { type: 'Textbox', left: 1060, top: 682, width: 360, text: 'Built 0→$10M ARR at Notion. Scaled enterprise motion from 3 to 300 accounts in 18 months.', fontSize: 14, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', lineHeight: 1.5, enterAnimation: { type: 'slideRight', delay: 0.8, duration: 0.6 } },
            { type: 'Rect', left: 1520, top: 380, width: 320, height: 540, fill: 'rgba(255,255,255,0.07)', rx: 16, ry: 16, enterAnimation: { type: 'slideRight', delay: 1.0, duration: 0.6 } },
            { type: 'Textbox', left: 1520, top: 478, width: 320, text: '+12', fontSize: 72, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#818cf8', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 1.0, duration: 0.6 } },
            { type: 'Textbox', left: 1520, top: 572, width: 320, text: 'engineers,\ndesigners &\ncustomer success', fontSize: 18, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', lineHeight: 1.5, enterAnimation: { type: 'slideRight', delay: 1.0, duration: 0.6 } },
            { type: 'Textbox', left: 1520, top: 700, width: 320, text: '8 more open\nroles this round', fontSize: 15, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 1.0, duration: 0.6 } },
          ] },
        },
        // ── Slide 7: The Ask ─────────────────────────────────────────────────
        {
          id: 's7', label: 'The Ask', background: '#080c18', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 1920, height: 4, fill: '#6366f1' },
            { type: 'Circle', left: 820, top: 60, radius: 480, fill: 'rgba(99,102,241,0.07)', stroke: 'rgba(99,102,241,0.12)', strokeWidth: 2 },
            { type: 'Textbox', left: 80, top: 68, width: 500, text: '06  /  THE ASK', fontSize: 13, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif', fill: '#818cf8', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 156, width: 1100, text: 'Raising $5M Seed', fontSize: 82, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#ffffff', enterAnimation: { type: 'fadeIn', delay: 0.2, duration: 0.8 } },
            { type: 'Textbox', left: 80, top: 278, width: 900, text: 'Closing Q2 2025  ·  $1.5M committed  ·  Lead TBD', fontSize: 22, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', enterAnimation: { type: 'slideUp', delay: 0.45, duration: 0.6 } },
            { type: 'Rect', left: 80, top: 358, width: 6, height: 52, fill: '#6366f1', enterAnimation: { type: 'slideUp', delay: 0.65, duration: 0.4 } },
            { type: 'Textbox', left: 110, top: 358, width: 700, text: '40%  Engineering', fontSize: 24, fontWeight: '700', fontFamily: 'Inter, system-ui, sans-serif', fill: '#e2e8f0', enterAnimation: { type: 'slideUp', delay: 0.65, duration: 0.4 } },
            { type: 'Textbox', left: 110, top: 396, width: 700, text: 'Core product, AI models, 120+ integrations', fontSize: 15, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', enterAnimation: { type: 'slideUp', delay: 0.65, duration: 0.4 } },
            { type: 'Rect', left: 80, top: 468, width: 6, height: 52, fill: '#0ea5e9', enterAnimation: { type: 'slideUp', delay: 0.85, duration: 0.4 } },
            { type: 'Textbox', left: 110, top: 468, width: 700, text: '30%  Sales & Marketing', fontSize: 24, fontWeight: '700', fontFamily: 'Inter, system-ui, sans-serif', fill: '#e2e8f0', enterAnimation: { type: 'slideUp', delay: 0.85, duration: 0.4 } },
            { type: 'Textbox', left: 110, top: 506, width: 700, text: 'Enterprise AE team, content, SEO, conferences', fontSize: 15, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', enterAnimation: { type: 'slideUp', delay: 0.85, duration: 0.4 } },
            { type: 'Rect', left: 80, top: 578, width: 6, height: 52, fill: '#22c55e', enterAnimation: { type: 'slideUp', delay: 1.05, duration: 0.4 } },
            { type: 'Textbox', left: 110, top: 578, width: 700, text: '20%  Customer Success', fontSize: 24, fontWeight: '700', fontFamily: 'Inter, system-ui, sans-serif', fill: '#e2e8f0', enterAnimation: { type: 'slideUp', delay: 1.05, duration: 0.4 } },
            { type: 'Textbox', left: 110, top: 616, width: 700, text: 'Onboarding, dedicated CSM for enterprise', fontSize: 15, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', enterAnimation: { type: 'slideUp', delay: 1.05, duration: 0.4 } },
            { type: 'Rect', left: 80, top: 688, width: 6, height: 52, fill: '#f59e0b', enterAnimation: { type: 'slideUp', delay: 1.25, duration: 0.4 } },
            { type: 'Textbox', left: 110, top: 688, width: 700, text: '10%  Operations & Legal', fontSize: 24, fontWeight: '700', fontFamily: 'Inter, system-ui, sans-serif', fill: '#e2e8f0', enterAnimation: { type: 'slideUp', delay: 1.25, duration: 0.4 } },
            { type: 'Textbox', left: 110, top: 726, width: 700, text: 'Finance, compliance, SOC 2 renewal', fontSize: 15, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', enterAnimation: { type: 'slideUp', delay: 1.25, duration: 0.4 } },
            { type: 'Rect', left: 1160, top: 356, width: 680, height: 440, fill: 'rgba(99,102,241,0.14)', rx: 20, ry: 20, enterAnimation: { type: 'zoomIn', delay: 0.5, duration: 0.7 } },
            { type: 'Textbox', left: 1160, top: 400, width: 680, text: "Let's talk.", fontSize: 48, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#ffffff', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.5, duration: 0.7 } },
            { type: 'Textbox', left: 1160, top: 476, width: 680, text: 'sarah@acme.ai', fontSize: 26, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#a5b4fc', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.5, duration: 0.7 } },
            { type: 'Textbox', left: 1160, top: 526, width: 680, text: 'acme.ai  ·  /company/acme-ai', fontSize: 17, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.5, duration: 0.7 } },
            { type: 'Rect', left: 1220, top: 602, width: 560, height: 56, fill: '#6366f1', rx: 28, ry: 28, enterAnimation: { type: 'zoomIn', delay: 0.72, duration: 0.5 } },
            { type: 'Textbox', left: 1220, top: 616, width: 560, text: 'Book a 30-min call  →', fontSize: 20, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif', fill: '#ffffff', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.72, duration: 0.5 } },
          ] },
        },
      ],
    }, null, 2),
  },
  {
    id: 'metrics-slides',
    icon: 'TrendingUp',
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
    id: 'product-demo-slides',
    icon: 'Clapperboard',
    title: 'Product Demo Deck',
    desc: '5-slide demo with annotated screen walkthrough — before/after, feature callouts, proof, and CTA.',
    category: 'Animated Slides',
    accent: '#0ea5e9',
    filename: 'product-demo.rslides',
    content: JSON.stringify({
      version: 1, width: 1920, height: 1080,
      slides: [
        // ── Slide 1: Hook ────────────────────────────────────────────────────
        {
          id: 's1', label: 'Hook', background: '#050d14', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 6, height: 1080, fill: '#0ea5e9' },
            { type: 'Circle', left: 1100, top: 100, radius: 520, fill: 'rgba(14,165,233,0.06)', stroke: 'rgba(14,165,233,0.10)', strokeWidth: 1 },
            { type: 'Textbox', left: 80, top: 80, width: 420, text: 'PRODUCT WALKTHROUGH', fontSize: 13, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif', fill: '#0ea5e9', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 200, width: 1200, text: 'How does your team\nactually know what\'s happening?', fontSize: 80, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#ffffff', lineHeight: 1.1, enterAnimation: { type: 'fadeIn', delay: 0.3, duration: 0.9 } },
            { type: 'Textbox', left: 80, top: 500, width: 940, text: 'Most teams have the data. The problem is getting it to the right person at the right moment — without a weekly meeting to explain it.', fontSize: 28, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', lineHeight: 1.5, enterAnimation: { type: 'slideUp', delay: 0.65, duration: 0.7 } },
            { type: 'Rect', left: 80, top: 680, width: 240, height: 3, fill: 'rgba(14,165,233,0.5)', enterAnimation: { type: 'slideLeft', delay: 0.9, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 716, width: 840, text: 'Clarity gives every stakeholder a live, personalized view — automatically.', fontSize: 22, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#7dd3fc', enterAnimation: { type: 'fadeIn', delay: 1.1, duration: 0.6 } },
          ] },
        },
        // ── Slide 2: The Before ──────────────────────────────────────────────
        {
          id: 's2', label: 'Before', background: '#050d14', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 6, height: 1080, fill: '#0ea5e9' },
            { type: 'Textbox', left: 80, top: 68, width: 600, text: 'RIGHT NOW, YOU PROBABLY…', fontSize: 13, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif', fill: '#0ea5e9', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 116, width: 1200, text: 'Sound familiar?', fontSize: 80, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#ffffff', enterAnimation: { type: 'slideUp', delay: 0.2, duration: 0.65 } },
            { type: 'Rect', left: 80, top: 302, width: 840, height: 156, fill: 'rgba(239,68,68,0.10)', rx: 12, ry: 12, enterAnimation: { type: 'slideLeft', delay: 0.4, duration: 0.55 } },
            { type: 'Textbox', left: 114, top: 326, width: 780, text: '🔴  Pull reports manually from 4 different tools every Monday morning', fontSize: 21, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#fca5a5', lineHeight: 1.4, enterAnimation: { type: 'slideLeft', delay: 0.4, duration: 0.55 } },
            { type: 'Rect', left: 1000, top: 302, width: 840, height: 156, fill: 'rgba(239,68,68,0.10)', rx: 12, ry: 12, enterAnimation: { type: 'slideLeft', delay: 0.6, duration: 0.55 } },
            { type: 'Textbox', left: 1034, top: 326, width: 780, text: '🔴  Stakeholders ask "what\'s the status?" in Slack before you\'ve had coffee', fontSize: 21, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#fca5a5', lineHeight: 1.4, enterAnimation: { type: 'slideLeft', delay: 0.6, duration: 0.55 } },
            { type: 'Rect', left: 80, top: 490, width: 840, height: 156, fill: 'rgba(239,68,68,0.10)', rx: 12, ry: 12, enterAnimation: { type: 'slideLeft', delay: 0.8, duration: 0.55 } },
            { type: 'Textbox', left: 114, top: 514, width: 780, text: '🔴  Numbers in the deck don\'t match the numbers in the spreadsheet', fontSize: 21, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#fca5a5', lineHeight: 1.4, enterAnimation: { type: 'slideLeft', delay: 0.8, duration: 0.55 } },
            { type: 'Rect', left: 1000, top: 490, width: 840, height: 156, fill: 'rgba(239,68,68,0.10)', rx: 12, ry: 12, enterAnimation: { type: 'slideLeft', delay: 1.0, duration: 0.55 } },
            { type: 'Textbox', left: 1034, top: 514, width: 780, text: '🔴  Every quarterly review starts with 2 hours of data cleanup', fontSize: 21, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#fca5a5', lineHeight: 1.4, enterAnimation: { type: 'slideLeft', delay: 1.0, duration: 0.55 } },
            { type: 'Textbox', left: 80, top: 720, width: 1760, text: 'This is the reporting tax. Clarity eliminates it.', fontSize: 26, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 1.25, duration: 0.7 } },
          ] },
        },
        // ── Slide 3: The Product (annotated walkthrough) ─────────────────────
        {
          id: 's3', label: 'Product', background: '#050d14', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 6, height: 1080, fill: '#0ea5e9' },
            { type: 'Textbox', left: 80, top: 68, width: 500, text: 'HOW CLARITY WORKS', fontSize: 13, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif', fill: '#0ea5e9', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            // Screen mock — always visible (no enterAnimation = always on)
            { type: 'Rect', left: 860, top: 60, width: 980, height: 960, fill: '#0a1628', rx: 12, ry: 12, stroke: 'rgba(14,165,233,0.22)', strokeWidth: 1 },
            { type: 'Rect', left: 860, top: 60, width: 980, height: 52, fill: 'rgba(14,165,233,0.10)', rx: 12, ry: 12 },
            { type: 'Textbox', left: 880, top: 74, width: 600, text: 'clarity.io  —  Revenue Dashboard', fontSize: 13, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8' },
            { type: 'Rect', left: 880, top: 132, width: 440, height: 110, fill: 'rgba(14,165,233,0.08)', rx: 8, ry: 8 },
            { type: 'Textbox', left: 900, top: 148, width: 400, text: '$847K MRR', fontSize: 36, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#38bdf8' },
            { type: 'Textbox', left: 900, top: 198, width: 400, text: '↑ 14% vs last month', fontSize: 14, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#22c55e' },
            { type: 'Rect', left: 1360, top: 132, width: 440, height: 110, fill: 'rgba(34,197,94,0.08)', rx: 8, ry: 8 },
            { type: 'Textbox', left: 1380, top: 148, width: 400, text: '1,247 active', fontSize: 36, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#86efac' },
            { type: 'Textbox', left: 1380, top: 198, width: 400, text: '94% retention', fontSize: 14, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#4ade80' },
            { type: 'Rect', left: 880, top: 264, width: 920, height: 340, fill: 'rgba(255,255,255,0.03)', rx: 8, ry: 8 },
            { type: 'Textbox', left: 900, top: 282, width: 400, text: 'Revenue trend (12 months)', fontSize: 13, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8' },
            { type: 'Rect', left: 892, top: 510, width: 60, height: 80, fill: 'rgba(14,165,233,0.4)', rx: 3, ry: 3 },
            { type: 'Rect', left: 972, top: 490, width: 60, height: 100, fill: 'rgba(14,165,233,0.5)', rx: 3, ry: 3 },
            { type: 'Rect', left: 1052, top: 470, width: 60, height: 120, fill: 'rgba(14,165,233,0.55)', rx: 3, ry: 3 },
            { type: 'Rect', left: 1132, top: 450, width: 60, height: 140, fill: 'rgba(14,165,233,0.65)', rx: 3, ry: 3 },
            { type: 'Rect', left: 1212, top: 420, width: 60, height: 170, fill: 'rgba(14,165,233,0.72)', rx: 3, ry: 3 },
            { type: 'Rect', left: 1292, top: 388, width: 60, height: 202, fill: 'rgba(14,165,233,0.80)', rx: 3, ry: 3 },
            { type: 'Rect', left: 1372, top: 356, width: 60, height: 234, fill: '#0ea5e9', rx: 3, ry: 3 },
            { type: 'Rect', left: 1452, top: 330, width: 60, height: 260, fill: '#38bdf8', rx: 3, ry: 3 },
            { type: 'Rect', left: 1532, top: 320, width: 60, height: 270, fill: '#7dd3fc', rx: 3, ry: 3 },
            // Annotations — slide in from left one by one
            { type: 'Rect', left: 80, top: 136, width: 730, height: 92, fill: 'rgba(14,165,233,0.12)', rx: 10, ry: 10, stroke: 'rgba(14,165,233,0.35)', strokeWidth: 1, enterAnimation: { type: 'slideLeft', delay: 0.3, duration: 0.55 } },
            { type: 'Textbox', left: 100, top: 148, width: 680, text: '① Live KPI tiles  —  auto-refresh every 5 min from your connected sources.', fontSize: 19, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#e2e8f0', lineHeight: 1.4, enterAnimation: { type: 'slideLeft', delay: 0.3, duration: 0.55 } },
            { type: 'Rect', left: 80, top: 264, width: 730, height: 92, fill: 'rgba(34,197,94,0.10)', rx: 10, ry: 10, stroke: 'rgba(34,197,94,0.30)', strokeWidth: 1, enterAnimation: { type: 'slideLeft', delay: 0.6, duration: 0.55 } },
            { type: 'Textbox', left: 100, top: 276, width: 680, text: '② Smart alerts  —  Clarity notifies the right person when a KPI crosses a threshold.', fontSize: 19, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#e2e8f0', lineHeight: 1.4, enterAnimation: { type: 'slideLeft', delay: 0.6, duration: 0.55 } },
            { type: 'Rect', left: 80, top: 392, width: 730, height: 92, fill: 'rgba(168,85,247,0.10)', rx: 10, ry: 10, stroke: 'rgba(168,85,247,0.30)', strokeWidth: 1, enterAnimation: { type: 'slideLeft', delay: 0.9, duration: 0.55 } },
            { type: 'Textbox', left: 100, top: 404, width: 680, text: '③ Trend charts  —  drag to compare any two time ranges side-by-side.', fontSize: 19, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#e2e8f0', lineHeight: 1.4, enterAnimation: { type: 'slideLeft', delay: 0.9, duration: 0.55 } },
            { type: 'Rect', left: 80, top: 520, width: 730, height: 92, fill: 'rgba(245,158,11,0.10)', rx: 10, ry: 10, stroke: 'rgba(245,158,11,0.30)', strokeWidth: 1, enterAnimation: { type: 'slideLeft', delay: 1.2, duration: 0.55 } },
            { type: 'Textbox', left: 100, top: 532, width: 680, text: '④ One-click reports  —  export a board-ready PDF with your branding in seconds.', fontSize: 19, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#e2e8f0', lineHeight: 1.4, enterAnimation: { type: 'slideLeft', delay: 1.2, duration: 0.55 } },
          ] },
        },
        // ── Slide 4: Proof ───────────────────────────────────────────────────
        {
          id: 's4', label: 'Results', background: '#050d14', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 6, height: 1080, fill: '#0ea5e9' },
            { type: 'Textbox', left: 80, top: 68, width: 500, text: 'CUSTOMER RESULTS', fontSize: 13, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif', fill: '#0ea5e9', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 116, width: 1400, text: 'Teams that switch to Clarity.', fontSize: 72, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#ffffff', enterAnimation: { type: 'slideUp', delay: 0.2, duration: 0.65 } },
            // Quote card 1
            { type: 'Rect', left: 80, top: 360, width: 560, height: 440, fill: 'rgba(14,165,233,0.10)', rx: 16, ry: 16, stroke: 'rgba(14,165,233,0.20)', strokeWidth: 1, enterAnimation: { type: 'zoomIn', delay: 0.4, duration: 0.55 } },
            { type: 'Textbox', left: 80, top: 392, width: 560, text: '47%', fontSize: 80, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#38bdf8', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.4, duration: 0.55 } },
            { type: 'Textbox', left: 80, top: 490, width: 560, text: 'reduction in reporting\nprep time per week', fontSize: 22, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif', fill: '#e2e8f0', textAlign: 'center', lineHeight: 1.3, enterAnimation: { type: 'zoomIn', delay: 0.4, duration: 0.55 } },
            { type: 'Textbox', left: 80, top: 600, width: 560, text: '"We went from 6-hour Monday data pulls to a dashboard that\'s just… there."', fontSize: 16, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#7dd3fc', textAlign: 'center', fontStyle: 'italic', lineHeight: 1.4, enterAnimation: { type: 'zoomIn', delay: 0.4, duration: 0.55 } },
            { type: 'Textbox', left: 80, top: 716, width: 560, text: '— Ops Director, Series B SaaS', fontSize: 14, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.4, duration: 0.55 } },
            // Quote card 2
            { type: 'Rect', left: 700, top: 360, width: 560, height: 440, fill: 'rgba(34,197,94,0.10)', rx: 16, ry: 16, stroke: 'rgba(34,197,94,0.20)', strokeWidth: 1, enterAnimation: { type: 'zoomIn', delay: 0.62, duration: 0.55 } },
            { type: 'Textbox', left: 700, top: 392, width: 560, text: '3×', fontSize: 80, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#4ade80', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.62, duration: 0.55 } },
            { type: 'Textbox', left: 700, top: 490, width: 560, text: 'faster board decks\nwith zero data cleanup', fontSize: 22, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif', fill: '#e2e8f0', textAlign: 'center', lineHeight: 1.3, enterAnimation: { type: 'zoomIn', delay: 0.62, duration: 0.55 } },
            { type: 'Textbox', left: 700, top: 600, width: 560, text: '"Our CFO asked why the slides looked so good this quarter. I just said Clarity."', fontSize: 16, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#86efac', textAlign: 'center', fontStyle: 'italic', lineHeight: 1.4, enterAnimation: { type: 'zoomIn', delay: 0.62, duration: 0.55 } },
            { type: 'Textbox', left: 700, top: 716, width: 560, text: '— CEO, Growth-stage fintech', fontSize: 14, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.62, duration: 0.55 } },
            // Quote card 3
            { type: 'Rect', left: 1320, top: 360, width: 520, height: 440, fill: 'rgba(168,85,247,0.10)', rx: 16, ry: 16, stroke: 'rgba(168,85,247,0.20)', strokeWidth: 1, enterAnimation: { type: 'zoomIn', delay: 0.84, duration: 0.55 } },
            { type: 'Textbox', left: 1320, top: 392, width: 520, text: '89%', fontSize: 80, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#d8b4fe', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.84, duration: 0.55 } },
            { type: 'Textbox', left: 1320, top: 490, width: 520, text: 'of stakeholders report\nbetter visibility in week 1', fontSize: 22, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif', fill: '#e2e8f0', textAlign: 'center', lineHeight: 1.3, enterAnimation: { type: 'zoomIn', delay: 0.84, duration: 0.55 } },
            { type: 'Textbox', left: 1320, top: 600, width: 520, text: '"First time our VP of Sales and VP of Finance agreed on a number in three years."', fontSize: 16, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#e9d5ff', textAlign: 'center', fontStyle: 'italic', lineHeight: 1.4, enterAnimation: { type: 'zoomIn', delay: 0.84, duration: 0.55 } },
            { type: 'Textbox', left: 1320, top: 716, width: 520, text: '— RevOps Lead, Enterprise SaaS', fontSize: 14, fontWeight: '500', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.84, duration: 0.55 } },
          ] },
        },
        // ── Slide 5: CTA ─────────────────────────────────────────────────────
        {
          id: 's5', label: 'Get Started', background: '#050d14', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 6, height: 1080, fill: '#0ea5e9' },
            { type: 'Circle', left: 800, top: -100, radius: 600, fill: 'rgba(14,165,233,0.06)', stroke: 'rgba(14,165,233,0.09)', strokeWidth: 1 },
            { type: 'Textbox', left: 80, top: 180, width: 1760, text: 'See Clarity in your stack\nin under 24 hours.', fontSize: 86, fontWeight: '800', fontFamily: 'Inter, system-ui, sans-serif', fill: '#ffffff', lineHeight: 1.1, textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.9 } },
            { type: 'Rect', left: 660, top: 460, width: 600, height: 3, fill: 'rgba(14,165,233,0.45)', enterAnimation: { type: 'slideLeft', delay: 0.65, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 500, width: 1760, text: 'No CSV exports. No engineer required. Connect your tools and go live today.', fontSize: 26, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 0.85, duration: 0.6 } },
            // Steps
            { type: 'Rect', left: 360, top: 620, width: 380, height: 120, fill: 'rgba(255,255,255,0.06)', rx: 12, ry: 12, enterAnimation: { type: 'slideUp', delay: 1.05, duration: 0.5 } },
            { type: 'Textbox', left: 360, top: 642, width: 380, text: '① Connect', fontSize: 22, fontWeight: '700', fontFamily: 'Inter, system-ui, sans-serif', fill: '#38bdf8', textAlign: 'center', enterAnimation: { type: 'slideUp', delay: 1.05, duration: 0.5 } },
            { type: 'Textbox', left: 360, top: 678, width: 380, text: 'Link Salesforce, HubSpot,\nor any CSV source', fontSize: 15, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', lineHeight: 1.4, enterAnimation: { type: 'slideUp', delay: 1.05, duration: 0.5 } },
            { type: 'Rect', left: 770, top: 620, width: 380, height: 120, fill: 'rgba(255,255,255,0.06)', rx: 12, ry: 12, enterAnimation: { type: 'slideUp', delay: 1.2, duration: 0.5 } },
            { type: 'Textbox', left: 770, top: 642, width: 380, text: '② Configure', fontSize: 22, fontWeight: '700', fontFamily: 'Inter, system-ui, sans-serif', fill: '#a78bfa', textAlign: 'center', enterAnimation: { type: 'slideUp', delay: 1.2, duration: 0.5 } },
            { type: 'Textbox', left: 770, top: 678, width: 380, text: 'Pick your KPIs and\nset alert thresholds', fontSize: 15, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', lineHeight: 1.4, enterAnimation: { type: 'slideUp', delay: 1.2, duration: 0.5 } },
            { type: 'Rect', left: 1180, top: 620, width: 380, height: 120, fill: 'rgba(255,255,255,0.06)', rx: 12, ry: 12, enterAnimation: { type: 'slideUp', delay: 1.35, duration: 0.5 } },
            { type: 'Textbox', left: 1180, top: 642, width: 380, text: '③ Go live', fontSize: 22, fontWeight: '700', fontFamily: 'Inter, system-ui, sans-serif', fill: '#4ade80', textAlign: 'center', enterAnimation: { type: 'slideUp', delay: 1.35, duration: 0.5 } },
            { type: 'Textbox', left: 1180, top: 678, width: 380, text: 'Share dashboards with\nyour whole team in minutes', fontSize: 15, fontWeight: '400', fontFamily: 'Inter, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', lineHeight: 1.4, enterAnimation: { type: 'slideUp', delay: 1.35, duration: 0.5 } },
            { type: 'Rect', left: 660, top: 800, width: 600, height: 66, fill: '#0ea5e9', rx: 33, ry: 33, enterAnimation: { type: 'zoomIn', delay: 1.55, duration: 0.55 } },
            { type: 'Textbox', left: 660, top: 817, width: 600, text: 'Start free trial  →  clarity.io', fontSize: 24, fontWeight: '600', fontFamily: 'Inter, system-ui, sans-serif', fill: '#ffffff', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 1.55, duration: 0.55 } },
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
