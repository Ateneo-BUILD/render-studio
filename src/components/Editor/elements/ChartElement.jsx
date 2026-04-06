/**
 * ChartElement — bar chart widget for InfographicCanvas.
 * Renders immediately (no transition delay) using D3.
 */

import { useEffect, useRef } from 'react';
import * as d3 from 'd3';

export default function ChartElement({ data, w, h }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const chartData = data.data || [];
    if (chartData.length === 0) {
      el.innerHTML = '<div style="color:#64748b;font-size:11px;padding:12px">No data</div>';
      return;
    }

    const margin = { top: 28, right: 12, bottom: 8, left: 8 };
    const W = el.clientWidth  || w || 300;
    const H = el.clientHeight || h || 200;
    const innerW = W - margin.left - margin.right;
    const innerH = H - margin.top  - margin.bottom;

    d3.select(el).selectAll('*').remove();

    const svg = d3.select(el).append('svg')
      .attr('width', W).attr('height', H);

    const g = svg.append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    // Title
    if (data.title) {
      svg.append('text')
        .attr('x', W / 2).attr('y', 16)
        .attr('text-anchor', 'middle')
        .attr('fill', data.titleColor || '#0f172a')
        .attr('font-size', 12).attr('font-weight', 700)
        .attr('font-family', '"DM Sans", system-ui, sans-serif')
        .text(data.title);
    }

    const maxVal = d3.max(chartData, d => d.value) || 1;
    const barH   = Math.max(4, (innerH / chartData.length) - 4);

    const xScale = d3.scaleLinear().domain([0, maxVal]).range([0, innerW - 60]);
    const yScale = d3.scaleBand()
      .domain(chartData.map(d => d.label))
      .range([0, innerH])
      .padding(0.25);

    const defaultColor = data.barColor || '#38bdf8';

    // Bars
    g.selectAll('.bar')
      .data(chartData)
      .enter().append('rect')
      .attr('class', 'bar')
      .attr('x', 0)
      .attr('y', d => yScale(d.label))
      .attr('width', d => xScale(d.value))
      .attr('height', yScale.bandwidth())
      .attr('fill', d => d.color || defaultColor)
      .attr('rx', 2);

    // Value labels
    g.selectAll('.val-label')
      .data(chartData)
      .enter().append('text')
      .attr('class', 'val-label')
      .attr('x', d => xScale(d.value) + 4)
      .attr('y', d => yScale(d.label) + yScale.bandwidth() / 2 + 4)
      .attr('fill', data.labelColor || '#475569')
      .attr('font-size', 10)
      .attr('font-family', '"DM Sans", system-ui, sans-serif')
      .text(d => typeof d.value === 'number' ? d.value.toLocaleString() : d.value);

    // Row labels (left side)
    g.selectAll('.row-label')
      .data(chartData)
      .enter().append('text')
      .attr('class', 'row-label')
      .attr('x', -4)
      .attr('y', d => yScale(d.label) + yScale.bandwidth() / 2 + 4)
      .attr('text-anchor', 'end')
      .attr('fill', data.labelColor || '#475569')
      .attr('font-size', 10)
      .attr('font-family', '"DM Sans", system-ui, sans-serif')
      .text(d => d.label);

    // Shift bars/values to make room for row labels
    const maxLabelW = Math.max(...chartData.map(d => String(d.label).length)) * 6.5 + 8;
    g.attr('transform', `translate(${margin.left + maxLabelW},${margin.top})`);

  }, [data, w, h]);

  return <div ref={ref} style={{ width: '100%', height: '100%', overflow: 'hidden' }} />;
}
