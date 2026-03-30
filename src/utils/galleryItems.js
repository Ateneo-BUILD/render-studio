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
